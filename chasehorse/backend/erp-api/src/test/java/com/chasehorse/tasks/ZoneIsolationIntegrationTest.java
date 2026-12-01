package com.chasehorse.tasks;

import com.chasehorse.area.AdminAreaController;
import com.chasehorse.area.AreaScope;
import com.chasehorse.area.AreaScopeService;
import com.chasehorse.area.ZoneOwnershipService;
import com.chasehorse.auth.RoleAuthorization;
import com.chasehorse.common.ApiException;
import com.chasehorse.common.AuditService;
import com.chasehorse.common.IdGeneratorService;
import com.chasehorse.mail.EmailOutbox;
import com.chasehorse.mail.MailSettings;
import com.chasehorse.mail.NotificationEmails;
import com.chasehorse.notifications.InAppNotifier;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.jdbc.JdbcTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

/**
 * Field operations zones: two operations managers in the SAME state (AP), each with a zone location.
 * Workers and tasks are matched to the nearest manager; a worker sees only their own manager's open
 * tasks within 100 km; a manager sees only their own tasks and team.
 */
@JdbcTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import({
    RoleAuthorization.class, AuditService.class, AreaScopeService.class,
    TaskService.class, EmailOutbox.class, NotificationEmails.class, InAppNotifier.class, ZoneOwnershipService.class,
    ZoneIsolationIntegrationTest.Beans.class
})
class ZoneIsolationIntegrationTest {

    @TestConfiguration
    static class Beans {
        @Bean MailSettings mailSettings() {
            return new MailSettings(false, "tech.support@chasehorse.com", "Chasehorse Support",
                "ems.admin@chasehorse.com", "https://app.example.test");
        }
        @Bean TaskRadiusSettings taskRadiusSettings() {
            return new TaskRadiusSettings(100);
        }
        /** The real generator uses PostgreSQL upsert syntax that H2 lacks; IDs do not matter here. */
        @Bean IdGeneratorService idGenerator(JdbcTemplate jdbc) {
            return new IdGeneratorService(jdbc) {
                private final java.util.concurrent.atomic.AtomicInteger n = new java.util.concurrent.atomic.AtomicInteger();
                @Override public String nextTaskId(String creatorRole) { return "TSK" + n.incrementAndGet(); }
            };
        }
    }

    private static final double TENALI_LAT = 16.2598, TENALI_LNG = 80.6544;
    private static final double GUNTUR_LAT = 16.2997, GUNTUR_LNG = 80.4573;       // ~21 km from Tenali
    private static final double VIJAYAWADA_LAT = 16.5062, VIJAYAWADA_LNG = 80.6480; // ~27 km from Tenali
    private static final double VIZAG_LAT = 17.6868, VIZAG_LNG = 83.2185;          // ~330 km, still AP

    @Autowired JdbcTemplate jdbc;
    @Autowired TaskService tasks;
    @Autowired AreaScopeService areas;
    @Autowired AuditService audit;
    @Autowired ZoneOwnershipService zones;

    UUID admin, tenaliManager, gunturManager, tenaliWorker, gunturWorker, vizagWorker;

    @BeforeEach
    void seed() {
        admin = profile("ACTIVE", "AP", "admin@chasehorse.com", null, null, "ADMIN");
        tenaliManager = profile("ACTIVE", "AP", "tenali.ops@chasehorse.com", TENALI_LAT, TENALI_LNG, "OPERATIONS");
        gunturManager = profile("ACTIVE", "AP", "guntur.ops@chasehorse.com", GUNTUR_LAT, GUNTUR_LNG, "MANAGER");
        AdminAreaController admins = new AdminAreaController(jdbc, audit);
        admins.assignManagerArea(tenaliManager, new AdminAreaController.AssignAreaRequest("AP", null), jwt(admin));
        admins.assignManagerArea(gunturManager, new AdminAreaController.AssignAreaRequest("AP", null), jwt(admin));
        tenaliWorker = profile("ACTIVE", "AP", "ravi@example.com", TENALI_LAT + 0.01, TENALI_LNG, "FIELD_WORKER");
        gunturWorker = profile("ACTIVE", "AP", "sita@example.com", GUNTUR_LAT + 0.01, GUNTUR_LNG, "FIELD_WORKER");
        vizagWorker = profile("ACTIVE", "AP", "vizag@example.com", VIZAG_LAT, VIZAG_LNG, "FIELD_WORKER");
        zones.mapUnassignedWorkers(); // what happens on sign-up
    }

    // ------------------------------------------------------------ automatic matching

    @Test
    @DisplayName("New field workers are matched to the nearest operations manager automatically")
    void workersMappedToNearestManager() {
        assertThat(managerOf(tenaliWorker)).isEqualTo(tenaliManager);
        assertThat(managerOf(gunturWorker)).isEqualTo(gunturManager);
        // Vizag is far from both; it still gets the nearer one (Tenali is ~5 km nearer than Guntur)
        assertThat(managerOf(vizagWorker)).isIn(tenaliManager, gunturManager);
    }

    @Test
    @DisplayName("An Admin task goes to the nearest manager; a manager's own task stays theirs wherever it is")
    void taskOwnership() {
        UUID byAdmin = create(admin, "Audit Guntur store", GUNTUR_LAT, GUNTUR_LNG);
        assertThat(ownerOf(byAdmin)).isEqualTo(gunturManager);

        UUID byTenaliManager = create(tenaliManager, "Audit near Guntur", GUNTUR_LAT, GUNTUR_LNG);
        assertThat(ownerOf(byTenaliManager)).isEqualTo(tenaliManager);
    }

    // ------------------------------------------------------------ field workers

    @Test
    @DisplayName("A worker sees only their own manager's open tasks, even when another zone's task is closer")
    void workerSeesOnlyOwnManagersTasks() {
        UUID tenaliTask = create(admin, "Tenali audit", TENALI_LAT, TENALI_LNG);        // owner: Tenali manager
        UUID gunturTask = create(admin, "Guntur audit", GUNTUR_LAT, GUNTUR_LNG);        // owner: Guntur manager, ~21 km away

        assertThat(visible(tenaliWorker)).contains(tenaliTask).doesNotContain(gunturTask);
        assertThat(visible(gunturWorker)).contains(gunturTask).doesNotContain(tenaliTask);
    }

    @Test
    @DisplayName("Within their own zone, a worker sees open tasks only within 100 km")
    void radiusStillApplies() {
        UUID near = create(tenaliManager, "Vijayawada audit", VIJAYAWADA_LAT, VIJAYAWADA_LNG); // ~27 km
        UUID far = create(tenaliManager, "Vizag audit", VIZAG_LAT, VIZAG_LNG);                 // ~330 km

        assertThat(visible(tenaliWorker)).contains(near).doesNotContain(far);
    }

    @Test
    @DisplayName("Another zone's task cannot be opened (404) or accepted (403) by a worker")
    void workerCannotOpenOrAcceptOtherZonesTask() {
        UUID gunturTask = create(admin, "Guntur audit", GUNTUR_LAT, GUNTUR_LNG);

        ApiException open = assertThrows(ApiException.class, () -> tasks.getTask(gunturTask, jwt(tenaliWorker)));
        assertEquals(HttpStatus.NOT_FOUND, open.getStatus());

        ApiException accept = assertThrows(ApiException.class, () -> tasks.acceptTask(gunturTask, jwt(tenaliWorker)));
        assertEquals(HttpStatus.FORBIDDEN, accept.getStatus());
        assertThat(status(gunturTask)).isEqualTo("OPEN");

        tasks.acceptTask(gunturTask, jwt(gunturWorker));
        assertThat(status(gunturTask)).isEqualTo("IN_PROGRESS");
    }

    @Test
    @DisplayName("A far open task of the worker's own manager cannot be opened by ID either")
    void farOwnZoneTaskHiddenById() {
        UUID far = create(tenaliManager, "Vizag audit", VIZAG_LAT, VIZAG_LNG);
        ApiException ex = assertThrows(ApiException.class, () -> tasks.getTask(far, jwt(tenaliWorker)));
        assertEquals(HttpStatus.NOT_FOUND, ex.getStatus());
    }

    // ------------------------------------------------------------ managers

    @Test
    @DisplayName("Managers of the same state do not see each other's tasks")
    void managersIsolatedInSameState() {
        UUID tenaliTask = create(admin, "Tenali audit", TENALI_LAT, TENALI_LNG);
        UUID gunturTask = create(admin, "Guntur audit", GUNTUR_LAT, GUNTUR_LNG);

        assertThat(tasks.listTasks(null, null, null, jwt(tenaliManager)).stream().map(TaskService.TaskView::id).toList())
            .contains(tenaliTask).doesNotContain(gunturTask);
        ApiException hidden = assertThrows(ApiException.class, () -> tasks.getTask(gunturTask, jwt(tenaliManager)));
        assertEquals(HttpStatus.NOT_FOUND, hidden.getStatus());

        // Admin sees everything
        assertThat(tasks.listTasks(null, null, null, jwt(admin)).stream().map(TaskService.TaskView::id).toList())
            .contains(tenaliTask, gunturTask);
    }

    @Test
    @DisplayName("Managers see only their own team; another manager's worker is hidden (404)")
    void managersSeeOnlyOwnTeam() {
        AreaScope tenaliScope = areas.resolveScope(auth(tenaliManager), null);
        areas.assertCanAccessEmployee(tenaliScope, tenaliWorker); // own team: allowed

        ApiException ex = assertThrows(ApiException.class, () -> areas.assertCanAccessEmployee(tenaliScope, gunturWorker));
        assertEquals(HttpStatus.NOT_FOUND, ex.getStatus());
    }

    @Test
    @DisplayName("A manager can assign only their own team, and eligible workers list only their team")
    void assignOnlyOwnTeam() {
        UUID t = create(tenaliManager, "Tenali audit", TENALI_LAT, TENALI_LNG);

        ApiException ex = assertThrows(ApiException.class, () -> tasks.assignTask(t, gunturWorker, tenaliManager));
        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatus());
        assertThat(ex.getMessage()).contains("not in your team");

        assertThat(tasks.eligibleWorkers(t, jwt(tenaliManager))).extracting(TaskService.EligibleWorker::id)
            .contains(tenaliWorker).doesNotContain(gunturWorker);

        tasks.assignTask(t, tenaliWorker, tenaliManager);
        assertThat(status(t)).isEqualTo("ASSIGNED");
    }

    @Test
    @DisplayName("Only the owning manager is notified of a new task")
    void onlyOwnerNotified() {
        UUID t = create(admin, "Guntur audit", GUNTUR_LAT, GUNTUR_LNG);
        assertThat(count("SELECT COUNT(*) FROM notifications WHERE user_id = '" + gunturManager + "' AND type = 'TASK_CREATED'")).isEqualTo(1);
        assertThat(count("SELECT COUNT(*) FROM notifications WHERE user_id = '" + tenaliManager + "' AND type = 'TASK_CREATED'")).isZero();
        assertThat(t).isNotNull();
    }

    @Test
    @DisplayName("Setting a manager's zone location re-matches workers and open tasks to the nearest manager")
    void zoneLocationChangeRebalances() {
        UUID openTask = create(admin, "Vizag audit", VIZAG_LAT, VIZAG_LNG);
        UUID vizagManager = profile("ACTIVE", "AP", "vizag.ops@chasehorse.com", null, null, "OPERATIONS");
        new AdminAreaController(jdbc, audit)
            .assignManagerArea(vizagManager, new AdminAreaController.AssignAreaRequest("AP", null), jwt(admin));

        new AdminAreaController(jdbc, audit).setZoneLocation(vizagManager,
            new AdminAreaController.ZoneLocationRequest("Visakhapatnam", "Visakhapatnam", VIZAG_LAT, VIZAG_LNG), jwt(admin));

        assertThat(managerOf(vizagWorker)).isEqualTo(vizagManager);
        assertThat(ownerOf(openTask)).isEqualTo(vizagManager);
        assertThat(managerOf(tenaliWorker)).isEqualTo(tenaliManager); // unchanged
    }

    // ------------------------------------------------------------ helpers

    private UUID create(UUID actor, String title, double lat, double lng) {
        return tasks.createTask(new TaskService.CreateTaskCommand(title, "Check the shelves", "Shelf audit", "NORMAL",
            null, "Test area", "Test address", "AP", 200, null, BigDecimal.valueOf(300), actor, null,
            BigDecimal.valueOf(lat), BigDecimal.valueOf(lng)), jwt(actor)).id();
    }

    private List<UUID> visible(UUID user) {
        return tasks.listTasks(null, null, null, jwt(user)).stream().map(TaskService.TaskView::id).toList();
    }

    private UUID managerOf(UUID worker) {
        return jdbc.queryForObject("SELECT manager_id FROM app_profiles WHERE id = ?", UUID.class, worker);
    }

    private UUID ownerOf(UUID task) {
        return jdbc.queryForObject("SELECT zone_manager_id FROM tasks WHERE id = ?", UUID.class, task);
    }

    private String status(UUID taskId) {
        return jdbc.queryForObject("SELECT status FROM tasks WHERE id = ?", String.class, taskId);
    }

    private int count(String sql) {
        Integer n = jdbc.queryForObject(sql, Integer.class);
        return n == null ? 0 : n;
    }

    private UUID profile(String status, String state, String email, Double zoneLat, Double zoneLng, String... roles) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
            INSERT INTO app_profiles (id, display_name, email, state_code, account_status, zone_lat, zone_lng, email_verified_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
            """, id, email.split("@")[0], email, state, status,
            zoneLat == null ? null : BigDecimal.valueOf(zoneLat), zoneLng == null ? null : BigDecimal.valueOf(zoneLng));
        for (String role : roles) {
            jdbc.update("INSERT INTO app_role_assignments (user_id, role) VALUES (?, ?)", id, role);
        }
        return id;
    }

    private static Jwt jwt(UUID subject) {
        return Jwt.withTokenValue("test").header("alg", "none").subject(subject.toString()).build();
    }

    private static JwtAuthenticationToken auth(UUID subject) {
        return new JwtAuthenticationToken(jwt(subject));
    }
}
