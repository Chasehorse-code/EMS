package com.chasehorse.platform.location;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.LinkedHashSet;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import com.chasehorse.common.AuditService;
import com.chasehorse.notifications.InAppNotifier;

/**
 * Watches open work sessions. When a phone stops reporting (switched off, force-stopped,
 * permission revoked, no network for too long) the user and the responsible staff are told once;
 * the flag clears as soon as a good point arrives. Sessions left open with no data for a day are
 * closed so nobody appears "available" forever. Safe on several API instances: each transition
 * is a conditional update, so only one instance notifies.
 */
@Component
public class TrackingMonitorJob {
    private static final Logger log = LoggerFactory.getLogger(TrackingMonitorJob.class);

    private final JdbcTemplate jdbc;
    private final LocationSettings settings;
    private final InAppNotifier notifier;
    private final AuditService audit;
    private final boolean enabled;

    public TrackingMonitorJob(JdbcTemplate jdbc, LocationSettings settings, InAppNotifier notifier, AuditService audit,
                              @Value("${chasehorse.location.monitor-enabled:true}") boolean enabled) {
        this.jdbc = jdbc;
        this.settings = settings;
        this.notifier = notifier;
        this.audit = audit;
        this.enabled = enabled;
    }

    private record Open(UUID id, UUID userId, String module, Long tripId, String name, String state,
                        OffsetDateTime startedAt, OffsetDateTime lastPoint) {}

    @Scheduled(initialDelayString = "PT60S", fixedDelayString = "PT120S")
    public void run() {
        if (!enabled) return;
        try {
            check(OffsetDateTime.now(ZoneOffset.UTC));
        } catch (Exception e) {
            log.warn("Tracking monitor run failed: {}", e.getMessage());
        }
    }

    void check(OffsetDateTime now) {
        var open = jdbc.query("""
            SELECT s.id, s.user_id, s.module, s.trip_id, s.started_at, p.display_name, p.state_code,
                   (SELECT MAX(l.recorded_at) FROM location_latest l WHERE l.user_id = s.user_id AND l.session_id = s.id) AS last_point
            FROM work_sessions s JOIN app_profiles p ON p.id = s.user_id
            WHERE s.ended_at IS NULL AND s.interrupted_at IS NULL
            """, (rs, n) -> new Open(rs.getObject("id", UUID.class), rs.getObject("user_id", UUID.class),
                rs.getString("module"), (Long) rs.getObject("trip_id", Long.class), rs.getString("display_name"),
                rs.getString("state_code"), rs.getObject("started_at", OffsetDateTime.class),
                rs.getObject("last_point", OffsetDateTime.class)));

        OffsetDateTime offlineBefore = now.minusMinutes(settings.offlineMinutes());
        OffsetDateTime timeoutBefore = now.minusHours(settings.sessionTimeoutHours());
        for (Open s : open) {
            OffsetDateTime reference = s.lastPoint() != null ? s.lastPoint() : s.startedAt();
            if (reference.isBefore(timeoutBefore)) {
                int ended = jdbc.update("""
                    UPDATE work_sessions SET ended_at = now(), end_reason = 'AUTO_TIMEOUT' WHERE id = ? AND ended_at IS NULL
                    """, s.id());
                if (ended == 1) audit.log(null, "WORK_SESSION_TIMED_OUT", "WORK_SESSION", s.id());
                continue;
            }
            if (!reference.isBefore(offlineBefore)) continue;
            int flagged = jdbc.update("""
                UPDATE work_sessions SET interrupted_at = now() WHERE id = ? AND interrupted_at IS NULL AND ended_at IS NULL
                """, s.id());
            if (flagged != 1) continue;
            audit.log(null, "TRACKING_INTERRUPTED", "WORK_SESSION", s.id(),
                java.util.Map.of("user", s.userId().toString(), "lastPoint", String.valueOf(s.lastPoint())));

            String what = s.tripId() != null ? "TRP-" + s.tripId() : "your availability";
            notifier.notify(s.userId(), "Location sharing stopped",
                "We have not received your location for " + settings.offlineMinutes() + " minutes (" + what
                    + "). Open the Chasehorse app, check location is on and the app is allowed to use it.",
                "TRACKING_INTERRUPTED", "WORK_SESSION", s.id());

            Set<UUID> staff = new LinkedHashSet<>();
            if ("TMS".equals(s.module()) && s.tripId() != null) {
                staff.addAll(notifier.admins());
                staff.addAll(jdbc.query("""
                    SELECT p.id FROM tms_trips t JOIN app_profiles p ON p.tms_org_id = t.vendor_id
                    WHERE t.id = ? AND p.account_status = 'ACTIVE'
                    """, (rs, n) -> rs.getObject(1, UUID.class), s.tripId()));
            } else {
                staff.addAll(notifier.staffFor(s.state(), s.userId()));
            }
            staff.remove(s.userId());
            notifier.notifyAll(staff, "Tracking interrupted: " + s.name(),
                s.name() + " has not shared a location for " + settings.offlineMinutes() + " minutes ("
                    + (s.tripId() != null ? "TRP-" + s.tripId() : "available for tasks")
                    + "). Their last known position is shown as offline.",
                "TRACKING_INTERRUPTED", "WORK_SESSION", s.id());
        }
    }
}
