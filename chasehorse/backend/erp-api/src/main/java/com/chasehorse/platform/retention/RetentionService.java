package com.chasehorse.platform.retention;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.chasehorse.common.ApiException;
import com.chasehorse.common.AuditService;

/**
 * Admin-configured retention. Only GPS history is ever purged automatically, and never while a
 * legal hold is set; evidence, handovers, money and audit records are kept until someone acts.
 * The nightly run also creates next months' location partitions. Every run is audited.
 */
@Service
public class RetentionService {
    private static final Logger log = LoggerFactory.getLogger(RetentionService.class);
    private static final Set<String> PURGEABLE = Set.of("GPS_RAW", "TMS_TRIP_LOCATIONS");

    private final JdbcTemplate jdbc;
    private final AuditService audit;
    private final boolean enabled;

    public RetentionService(JdbcTemplate jdbc, AuditService audit,
                            @Value("${chasehorse.retention.enabled:true}") boolean enabled) {
        this.jdbc = jdbc;
        this.audit = audit;
        this.enabled = enabled;
    }

    public record Policy(String recordType, int retentionDays, boolean legalHold, boolean autoPurge, int policyVersion,
                         UUID updatedBy, String updatedByName, OffsetDateTime updatedAt, String note, boolean purgeable) {}

    public List<Policy> list() {
        return jdbc.query("""
            SELECT r.*, p.display_name FROM retention_policies r LEFT JOIN app_profiles p ON p.id = r.updated_by
            ORDER BY r.record_type
            """, (rs, n) -> new Policy(rs.getString("record_type"), rs.getInt("retention_days"), rs.getBoolean("legal_hold"),
                rs.getBoolean("auto_purge"), rs.getInt("policy_version"), rs.getObject("updated_by", UUID.class),
                rs.getString("display_name"), rs.getObject("updated_at", OffsetDateTime.class), rs.getString("note"),
                PURGEABLE.contains(rs.getString("record_type"))));
    }

    public record Update(Integer retentionDays, Boolean legalHold, Boolean autoPurge, String reason) {}

    @Transactional
    public Policy update(UUID actorId, String recordType, Update body) {
        String type = recordType == null ? "" : recordType.trim().toUpperCase();
        Policy before = list().stream().filter(p -> p.recordType().equals(type)).findFirst()
            .orElseThrow(() -> ApiException.notFound("Retention policy", type));
        if (body == null) throw ApiException.badRequest("Nothing to change");
        String why = body.reason() == null ? "" : body.reason().trim();
        if (why.length() < 5) throw ApiException.badRequest("Give a reason of at least 5 characters; it is kept in the audit log");
        int days = body.retentionDays() != null ? body.retentionDays() : before.retentionDays();
        if (days < 30 || days > 7300) throw ApiException.badRequest("Retention must be between 30 days and 20 years");
        boolean hold = body.legalHold() != null ? body.legalHold() : before.legalHold();
        boolean purge = body.autoPurge() != null ? body.autoPurge() : before.autoPurge();
        if (purge && !PURGEABLE.contains(type)) {
            throw ApiException.badRequest("Only GPS history can be deleted automatically");
        }
        jdbc.update("""
            UPDATE retention_policies SET retention_days = ?, legal_hold = ?, auto_purge = ?,
                   policy_version = policy_version + 1, updated_by = ?, updated_at = now()
            WHERE record_type = ?
            """, days, hold, purge, actorId, type);
        Map<String, Object> meta = new LinkedHashMap<>();
        meta.put("type", type);
        meta.put("before", Map.of("days", before.retentionDays(), "legalHold", before.legalHold(), "autoPurge", before.autoPurge()));
        meta.put("after", Map.of("days", days, "legalHold", hold, "autoPurge", purge));
        meta.put("reason", why);
        audit.log(actorId, "RETENTION_POLICY_CHANGED", "RETENTION_POLICY", null, meta);
        return list().stream().filter(p -> p.recordType().equals(type)).findFirst().orElseThrow();
    }

    /** 02:30 IST every night. */
    @Scheduled(cron = "${chasehorse.retention.cron:0 30 2 * * *}", zone = "Asia/Kolkata")
    public void nightly() {
        if (!enabled) return;
        try {
            Map<String, Object> result = runOnce();
            audit.log(null, "RETENTION_RUN", "RETENTION_POLICY", null, result);
            log.info("Retention run: {}", result);
        } catch (Exception e) {
            log.error("Retention run failed", e);
            audit.log(null, "RETENTION_RUN_FAILED", "RETENTION_POLICY", null, Map.of("error", String.valueOf(e.getMessage())));
        }
    }

    Map<String, Object> runOnce() {
        Map<String, Object> out = new LinkedHashMap<>();
        LocalDate month = LocalDate.now(ZoneOffset.UTC).withDayOfMonth(1);
        for (int i = 0; i <= 3; i++) {
            jdbc.queryForObject("SELECT location_points_ensure_partition(?)", String.class, month.plusMonths(i));
        }
        out.put("partitionsEnsured", 4);

        for (Policy p : list()) {
            if (!p.autoPurge() || p.legalHold() || !PURGEABLE.contains(p.recordType())) continue;
            OffsetDateTime cutoff = OffsetDateTime.now(ZoneOffset.UTC).minusDays(p.retentionDays());
            if ("GPS_RAW".equals(p.recordType())) {
                Integer dropped = jdbc.queryForObject("SELECT location_points_drop_before(?)", Integer.class, cutoff);
                out.put("gpsPartitionsDropped", dropped);
            } else if ("TMS_TRIP_LOCATIONS".equals(p.recordType())) {
                int deleted = jdbc.update("""
                    DELETE FROM tms_locations WHERE id IN (
                      SELECT l.id FROM tms_locations l JOIN tms_trips t ON t.id = l.trip_id
                      WHERE l.recorded_at < ? AND t.status IN ('delivered', 'cancelled')
                      LIMIT 50000)
                    """, cutoff);
                out.put("tripLocationsDeleted", deleted);
            }
            out.put(p.recordType() + "_cutoff", cutoff.toString());
        }
        return out;
    }
}
