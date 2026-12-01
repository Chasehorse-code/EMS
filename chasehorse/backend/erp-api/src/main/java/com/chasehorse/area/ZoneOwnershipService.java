package com.chasehorse.area;

import com.chasehorse.tasks.GeoDistance;
import java.math.BigDecimal;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

/**
 * Who owns field work: every task and every field worker belongs to one operations manager.
 *
 * <ul>
 *   <li>A task created by a manager belongs to that manager. Any other task (Admin, Customer) belongs
 *       to the nearest manager, measured from the task to the manager's zone location, among the
 *       managers covering the task's state. Managers without a zone location are used only when no
 *       covering manager has one (then the earliest-assigned one).</li>
 *   <li>A field worker belongs to the nearest manager from their registered zone location (or their
 *       live location when they have no zone), chosen the same way. It happens automatically the
 *       first time they are seen without a manager; that manager then approves them.</li>
 * </ul>
 * Mappings are kept once made, so teams stay stable when a new manager joins; Admin can still move
 * people. Unmappable records (no coordinates and no manager for the state) stay unowned and are
 * visible to Admin only.
 */
@Service
public class ZoneOwnershipService {

    private static final Logger log = LoggerFactory.getLogger(ZoneOwnershipService.class);

    private final JdbcTemplate jdbc;

    public ZoneOwnershipService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** An active operations manager and where their zone is (null when not set). */
    record Manager(UUID id, Double lat, Double lng, boolean coversState, java.time.OffsetDateTime assignedAt) {}

    private List<Manager> managers(String stateCode) {
        return jdbc.query("""
            SELECT p.id, p.zone_lat, p.zone_lng,
                   (SELECT MIN(ma.assigned_at) FROM manager_areas ma WHERE ma.manager_id = p.id AND ma.state_code = ?) AS covers_at
            FROM app_profiles p
            WHERE p.account_status = 'ACTIVE'
              AND EXISTS (SELECT 1 FROM app_role_assignments r WHERE r.user_id = p.id AND r.role IN ('MANAGER', 'OPERATIONS'))
              AND NOT EXISTS (SELECT 1 FROM app_role_assignments r WHERE r.user_id = p.id AND r.role = 'ADMIN')
            """,
            (rs, n) -> {
                BigDecimal lat = rs.getBigDecimal("zone_lat");
                BigDecimal lng = rs.getBigDecimal("zone_lng");
                java.time.OffsetDateTime at = rs.getObject("covers_at", java.time.OffsetDateTime.class);
                return new Manager(rs.getObject("id", UUID.class),
                    lat == null ? null : lat.doubleValue(), lng == null ? null : lng.doubleValue(), at != null, at);
            },
            stateCode == null ? "" : stateCode.trim().toUpperCase());
    }

    /**
     * The manager a point belongs to: nearest covering manager with a zone location; otherwise the
     * earliest-assigned covering manager; otherwise (no manager covers the state) the nearest manager
     * anywhere; null when nobody qualifies.
     */
    public UUID nearestManager(Double lat, Double lng, String stateCode) {
        List<Manager> all = managers(stateCode);
        List<Manager> covering = all.stream().filter(Manager::coversState).toList();
        boolean hasPoint = lat != null && lng != null;
        if (hasPoint) {
            var nearestCovering = covering.stream().filter(m -> m.lat() != null && m.lng() != null)
                .min(Comparator.comparingDouble(m -> GeoDistance.km(lat, lng, m.lat(), m.lng())));
            if (nearestCovering.isPresent()) return nearestCovering.get().id();
        }
        var firstCovering = covering.stream()
            .min(Comparator.comparing(Manager::assignedAt, Comparator.nullsLast(Comparator.naturalOrder())));
        if (firstCovering.isPresent()) return firstCovering.get().id();
        if (hasPoint) {
            return all.stream().filter(m -> m.lat() != null && m.lng() != null)
                .min(Comparator.comparingDouble(m -> GeoDistance.km(lat, lng, m.lat(), m.lng())))
                .map(Manager::id).orElse(null);
        }
        return null;
    }

    /** Owner for a new task: the creating manager, else the nearest manager to the task. */
    public UUID ownerForNewTask(UUID creatorId, boolean creatorIsManager, Double lat, Double lng, String stateCode) {
        if (creatorIsManager && creatorId != null) return creatorId;
        return nearestManager(lat, lng, stateCode);
    }

    /** Field workers (not staff) without a manager get the nearest one. Returns how many were mapped. */
    public int mapUnassignedWorkers() {
        record Worker(UUID id, String state, Double lat, Double lng) {}
        List<Worker> workers = jdbc.query("""
            SELECT p.id, p.state_code,
                   COALESCE(p.zone_lat, p.current_lat) AS lat, COALESCE(p.zone_lng, p.current_lng) AS lng
            FROM app_profiles p
            WHERE p.manager_id IS NULL
              AND EXISTS (SELECT 1 FROM app_role_assignments r WHERE r.user_id = p.id AND r.role IN ('FIELD_WORKER', 'EMPLOYEE'))
              AND NOT EXISTS (SELECT 1 FROM app_role_assignments r WHERE r.user_id = p.id
                              AND r.role IN ('ADMIN', 'MANAGER', 'OPERATIONS', 'PARTNER'))
            """,
            (rs, n) -> new Worker(rs.getObject("id", UUID.class), rs.getString("state_code"),
                rs.getBigDecimal("lat") == null ? null : rs.getBigDecimal("lat").doubleValue(),
                rs.getBigDecimal("lng") == null ? null : rs.getBigDecimal("lng").doubleValue()));
        int mapped = 0;
        for (Worker w : workers) {
            UUID manager = nearestManager(w.lat(), w.lng(), w.state());
            if (manager != null) {
                mapped += jdbc.update("UPDATE app_profiles SET manager_id = ? WHERE id = ? AND manager_id IS NULL", manager, w.id());
            }
        }
        return mapped;
    }

    /** Tasks without an owner (older tasks, other entry points) get one. Returns how many were mapped. */
    public int mapUnownedTasks() {
        record Task(UUID id, UUID creator, String state, Double lat, Double lng) {}
        List<Task> tasks = jdbc.query("""
            SELECT t.id, t.created_by, t.state_code, t.location_lat, t.location_lng
            FROM tasks t WHERE t.zone_manager_id IS NULL
            """,
            (rs, n) -> new Task(rs.getObject("id", UUID.class), rs.getObject("created_by", UUID.class),
                rs.getString("state_code"),
                rs.getBigDecimal("location_lat") == null ? null : rs.getBigDecimal("location_lat").doubleValue(),
                rs.getBigDecimal("location_lng") == null ? null : rs.getBigDecimal("location_lng").doubleValue()));
        int mapped = 0;
        for (Task t : tasks) {
            boolean creatorIsManager = t.creator() != null && isManager(t.creator());
            UUID owner = ownerForNewTask(t.creator(), creatorIsManager, t.lat(), t.lng(), t.state());
            if (owner != null) {
                mapped += jdbc.update("UPDATE tasks SET zone_manager_id = ? WHERE id = ? AND zone_manager_id IS NULL", owner, t.id());
            }
        }
        return mapped;
    }

    /**
     * Re-matches everyone after Admin changes a manager's zone location or states: every field worker
     * and every OPEN task not created by a manager goes to its nearest manager again. Work already in
     * progress keeps its manager. Returns {workers moved, tasks moved}.
     */
    public int[] rebalance() {
        int workers = jdbc.update("""
            UPDATE app_profiles SET manager_id = NULL
            WHERE EXISTS (SELECT 1 FROM app_role_assignments r WHERE r.user_id = app_profiles.id AND r.role IN ('FIELD_WORKER', 'EMPLOYEE'))
              AND NOT EXISTS (SELECT 1 FROM app_role_assignments r WHERE r.user_id = app_profiles.id
                              AND r.role IN ('ADMIN', 'MANAGER', 'OPERATIONS', 'PARTNER'))
            """);
        int tasks = jdbc.update("""
            UPDATE tasks SET zone_manager_id = NULL
            WHERE status = 'OPEN' AND assigned_to IS NULL
              AND NOT EXISTS (SELECT 1 FROM app_role_assignments r WHERE r.user_id = tasks.created_by AND r.role IN ('MANAGER', 'OPERATIONS'))
            """);
        mapUnassignedWorkers();
        mapUnownedTasks();
        log.info("Zone ownership re-matched {} field workers and {} open tasks", workers, tasks);
        return new int[] { workers, tasks };
    }

    public boolean isManager(UUID userId) {
        Integer n = jdbc.queryForObject("""
            SELECT COUNT(*) FROM app_role_assignments r WHERE r.user_id = ? AND r.role IN ('MANAGER', 'OPERATIONS')
              AND NOT EXISTS (SELECT 1 FROM app_role_assignments a WHERE a.user_id = r.user_id AND a.role = 'ADMIN')
            """, Integer.class, userId);
        return n != null && n > 0;
    }

    /** True when the field worker belongs to this manager. */
    public boolean ownsWorker(UUID managerId, UUID workerId) {
        Integer n = jdbc.queryForObject("SELECT COUNT(*) FROM app_profiles WHERE id = ? AND manager_id = ?",
            Integer.class, workerId, managerId);
        return n != null && n > 0;
    }

    /** True when the task is this manager's (owned by or created by them). */
    public boolean ownsTask(UUID managerId, UUID taskId) {
        Integer n = jdbc.queryForObject(
            "SELECT COUNT(*) FROM tasks WHERE id = ? AND (zone_manager_id = ? OR created_by = ?)",
            Integer.class, taskId, managerId, managerId);
        return n != null && n > 0;
    }

    /** The manager owning a task (null when unowned). */
    public UUID taskOwner(UUID taskId) {
        List<UUID> owner = jdbc.query("SELECT zone_manager_id FROM tasks WHERE id = ?",
            (rs, n) -> rs.getObject(1, UUID.class), taskId);
        return owner.isEmpty() ? null : owner.get(0); // the column may be NULL: no Optional here
    }

    /** Back-fills existing records once the API is up, and maps anyone who registered since. */
    @EventListener(ApplicationReadyEvent.class)
    public void backfill() {
        try {
            int workers = mapUnassignedWorkers();
            int tasks = mapUnownedTasks();
            if (workers + tasks > 0) log.info("Zone ownership: mapped {} field workers and {} tasks to managers", workers, tasks);
        } catch (Exception e) {
            log.warn("Zone ownership back-fill skipped: {}", e.getMessage());
        }
    }

    /** SQL: task {@code t} is this manager's. Bind the manager id twice. */
    public static final String MANAGER_TASKS_SQL = "(t.zone_manager_id = ? OR t.created_by = ?)";
    /** SQL: profile {@code p} is in this manager's team. Bind the manager id once. */
    public static final String MANAGER_TEAM_SQL = "p.manager_id = ?";
}
