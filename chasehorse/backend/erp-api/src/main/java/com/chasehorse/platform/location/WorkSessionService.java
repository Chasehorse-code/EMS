package com.chasehorse.platform.location;

import java.time.OffsetDateTime;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.chasehorse.auth.RoleAuthorization;
import com.chasehorse.common.ApiException;
import com.chasehorse.common.AuditService;
import com.chasehorse.platform.access.ModuleAccessService;
import com.chasehorse.platform.access.ModuleAccessService.Module;

/**
 * A work session is the only time a phone shares location: an EMS worker who tapped
 * "Go available", or a truck driver on an active trip. One open session per user (database
 * enforced); starting a new one closes the previous one.
 */
@Service
public class WorkSessionService {
    private final JdbcTemplate jdbc;
    private final RoleAuthorization roles;
    private final ModuleAccessService modules;
    private final AuditService audit;

    public WorkSessionService(JdbcTemplate jdbc, RoleAuthorization roles, ModuleAccessService modules, AuditService audit) {
        this.jdbc = jdbc;
        this.roles = roles;
        this.modules = modules;
        this.audit = audit;
    }

    public record Session(UUID id, UUID userId, UUID deviceId, String module, Long tripId,
                          OffsetDateTime startedAt, OffsetDateTime endedAt, String endReason,
                          OffsetDateTime interruptedAt) {
        public boolean open() { return endedAt == null; }
    }

    private static final String SELECT = """
        SELECT id, user_id, device_id, module, trip_id, started_at, ended_at, end_reason, interrupted_at
        FROM work_sessions
        """;

    private Optional<Session> one(String where, Object... args) {
        return jdbc.query(SELECT + where, (rs, n) -> new Session(
            rs.getObject("id", UUID.class), rs.getObject("user_id", UUID.class), rs.getObject("device_id", UUID.class),
            rs.getString("module"), (Long) rs.getObject("trip_id", Long.class),
            rs.getObject("started_at", OffsetDateTime.class), rs.getObject("ended_at", OffsetDateTime.class),
            rs.getString("end_reason"), rs.getObject("interrupted_at", OffsetDateTime.class)), args).stream().findFirst();
    }

    public Optional<Session> current(UUID userId) {
        return one("WHERE user_id = ? AND ended_at IS NULL", userId);
    }

    public Session get(UUID sessionId) {
        return one("WHERE id = ?", sessionId).orElseThrow(() -> ApiException.notFound("Session", sessionId));
    }

    @Transactional
    public Session start(UUID userId, UUID deviceId, String moduleName, Long tripId) {
        Module module = ModuleAccessService.parse(moduleName == null ? "" : moduleName);
        String uid = userId.toString();
        Integer active = jdbc.queryForObject(
            "SELECT COUNT(*) FROM app_profiles WHERE id = ? AND account_status = 'ACTIVE'", Integer.class, userId);
        if (active == null || active == 0) throw ApiException.forbidden("Your account is not active yet");
        if (!modules.isEnabled(userId, module)) {
            throw ApiException.forbidden("Your " + module + " access is switched off. Ask a platform admin.");
        }

        if (module == Module.EMS) {
            if (tripId != null) throw ApiException.badRequest("EMS sessions are not linked to a trip");
            if (!roles.hasRole(uid, "FIELD_WORKER") && !roles.hasRole(uid, "EMPLOYEE")) {
                throw ApiException.forbidden("Only field workers can go available for tasks");
            }
        } else {
            if (tripId == null) throw ApiException.badRequest("Choose the trip you are driving");
            assertDrivingTrip(userId, tripId);
        }

        Optional<Session> open = current(userId);
        if (open.isPresent()) {
            Session s = open.get();
            if (s.deviceId().equals(deviceId) && s.module().equals(module.name())
                && java.util.Objects.equals(s.tripId(), tripId)) {
                return s; // already sharing for this purpose: idempotent
            }
            end(s.id(), "REPLACED");
        }
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO work_sessions (id, user_id, device_id, module, trip_id) VALUES (?, ?, ?, ?, ?)",
            id, userId, deviceId, module.name(), tripId);
        audit.log(userId, "WORK_SESSION_STARTED", "WORK_SESSION", id,
            tripId == null ? Map.of("module", module.name()) : Map.of("module", module.name(), "trip", tripId));
        return get(id);
    }

    /** The user is the current driver of an active trip. */
    public long assertDrivingTrip(UUID userId, long tripId) {
        var driver = jdbc.query("SELECT id FROM tms_drivers WHERE user_id = ? AND active = true",
            (rs, n) -> rs.getObject("id", UUID.class), userId);
        if (driver.isEmpty()) throw ApiException.forbidden("Your account is not linked to a driver yet");
        var trip = jdbc.query("SELECT status, driver_id FROM tms_trips WHERE id = ?",
            (rs, n) -> new Object[] { rs.getString("status"), rs.getObject("driver_id", UUID.class) }, tripId);
        if (trip.isEmpty() || !driver.get(0).equals(trip.get(0)[1])) {
            throw ApiException.notFound("Trip", "TRP-" + tripId);
        }
        String status = (String) trip.get(0)[0];
        if (!java.util.Set.of("scheduled", "in_transit", "arrived").contains(status)) {
            throw ApiException.badRequest("This trip is " + status.replace('_', ' ') + "; tracking is only for active trips");
        }
        return tripId;
    }

    @Transactional
    public Optional<Session> stop(UUID userId, String reason) {
        Optional<Session> open = current(userId);
        open.ifPresent(s -> {
            end(s.id(), reason == null || reason.isBlank() ? "STOPPED_BY_USER" : reason.trim());
            audit.log(userId, "WORK_SESSION_ENDED", "WORK_SESSION", s.id(), Map.of("reason", String.valueOf(reason)));
        });
        return open.map(s -> get(s.id()));
    }

    void end(UUID sessionId, String reason) {
        jdbc.update("UPDATE work_sessions SET ended_at = now(), end_reason = ? WHERE id = ? AND ended_at IS NULL",
            reason.length() > 60 ? reason.substring(0, 60) : reason, sessionId);
    }
}
