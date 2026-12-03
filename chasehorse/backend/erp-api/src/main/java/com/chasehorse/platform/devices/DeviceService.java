package com.chasehorse.platform.devices;

import jakarta.servlet.http.HttpServletRequest;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.chasehorse.area.AreaScopeService;
import com.chasehorse.auth.RoleAuthorization;
import com.chasehorse.common.ApiException;
import com.chasehorse.common.AuditService;
import com.chasehorse.notifications.InAppNotifier;

/**
 * Phones that may share location, upload field evidence or take part in a driver handover.
 *
 * <ul>
 *   <li>The very first phone of an account is approved automatically (no onboarding friction).</li>
 *   <li>Any later phone waits for an admin, a manager of the user's zone or, for drivers, their
 *       transporter. Approving it revokes the previous phone in the same transaction; the database
 *       allows only one approved phone per user.</li>
 *   <li>Signed requests must be newer than the last one seen from that phone (replay guard) and
 *       within two minutes of server time.</li>
 * </ul>
 */
@Service
public class DeviceService {
    static final long MAX_CLOCK_SKEW_MS = 120_000;
    public static final String H_DEVICE = "X-Device-Id";
    public static final String H_TIMESTAMP = "X-Device-Timestamp";
    public static final String H_SIGNATURE = "X-Device-Signature";

    private final JdbcTemplate jdbc;
    private final AuditService audit;
    private final InAppNotifier notifier;
    private final RoleAuthorization roles;
    private final AreaScopeService areas;

    public DeviceService(JdbcTemplate jdbc, AuditService audit, InAppNotifier notifier, RoleAuthorization roles,
                         AreaScopeService areas) {
        this.jdbc = jdbc;
        this.audit = audit;
        this.notifier = notifier;
        this.roles = roles;
        this.areas = areas;
    }

    public record DeviceView(UUID id, UUID userId, String userName, String userDisplayId, String userState,
                             String label, String platform, String model, String osVersion, String appVersion,
                             String status, String requestReason, String decidedReason, UUID decidedBy,
                             OffsetDateTime decidedAt, OffsetDateTime lastSeenAt, OffsetDateTime createdAt) {}

    public record RegisterCommand(String publicKey, String label, String platform, String model, String osVersion,
                                  String appVersion, String reason) {}

    public record SignedDevice(UUID deviceId, UUID userId) {}

    private static final String SELECT_VIEW = """
        SELECT d.id, d.user_id, p.display_name, p.display_id, p.state_code, d.label, d.platform, d.model,
               d.os_version, d.app_version, d.status, d.request_reason, d.decided_reason, d.decided_by,
               d.decided_at, d.last_seen_at, d.created_at
        FROM devices d JOIN app_profiles p ON p.id = d.user_id
        """;

    private List<DeviceView> query(String where, Object... args) {
        return jdbc.query(SELECT_VIEW + where, (rs, n) -> new DeviceView(
            rs.getObject("id", UUID.class), rs.getObject("user_id", UUID.class), rs.getString("display_name"),
            rs.getString("display_id"), rs.getString("state_code"), rs.getString("label"), rs.getString("platform"),
            rs.getString("model"), rs.getString("os_version"), rs.getString("app_version"), rs.getString("status"),
            rs.getString("request_reason"), rs.getString("decided_reason"), rs.getObject("decided_by", UUID.class),
            rs.getObject("decided_at", OffsetDateTime.class), rs.getObject("last_seen_at", OffsetDateTime.class),
            rs.getObject("created_at", OffsetDateTime.class)), args);
    }

    public DeviceView get(UUID deviceId) {
        return query("WHERE d.id = ?", deviceId).stream().findFirst()
            .orElseThrow(() -> ApiException.notFound("Device", deviceId));
    }

    public List<DeviceView> mine(UUID userId) {
        return query("WHERE d.user_id = ? ORDER BY d.created_at DESC", userId);
    }

    // ------------------------------------------------------------------ register

    @Transactional
    public DeviceView register(UUID userId, RegisterCommand cmd) {
        if (cmd == null || cmd.publicKey() == null || cmd.publicKey().isBlank()) {
            throw ApiException.badRequest("The app did not send a device key. Update the app and try again.");
        }
        String key = cmd.publicKey().trim();
        try {
            DeviceSignature.parsePublicKey(key);
        } catch (IllegalArgumentException e) {
            throw ApiException.badRequest(e.getMessage());
        }

        var existing = jdbc.query("SELECT id, user_id FROM devices WHERE public_key = ?",
            (rs, n) -> new UUID[] { rs.getObject("id", UUID.class), rs.getObject("user_id", UUID.class) }, key);
        if (!existing.isEmpty()) {
            if (!existing.get(0)[1].equals(userId)) {
                throw ApiException.conflict("This phone is registered to another account. Sign out there first.");
            }
            return get(existing.get(0)[0]); // same phone re-registering: idempotent
        }

        Integer previous = jdbc.queryForObject("SELECT COUNT(*) FROM devices WHERE user_id = ?", Integer.class, userId);
        boolean firstDevice = previous == null || previous == 0;
        UUID id = UUID.randomUUID();
        jdbc.update("""
            INSERT INTO devices (id, user_id, public_key, label, platform, model, os_version, app_version, status,
                                 request_reason, decided_reason, decided_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, id, userId, key, clip(cmd.label(), 80), clip(cmd.platform(), 20), clip(cmd.model(), 80),
            clip(cmd.osVersion(), 40), clip(cmd.appVersion(), 40), firstDevice ? "APPROVED" : "PENDING",
            clip(cmd.reason(), 300), firstDevice ? "First phone on this account (approved automatically)" : null,
            firstDevice ? OffsetDateTime.now() : null);
        audit.log(userId, firstDevice ? "DEVICE_AUTO_APPROVED" : "DEVICE_REQUESTED", "DEVICE", id,
            Map.of("model", String.valueOf(cmd.model()), "platform", String.valueOf(cmd.platform())));

        if (!firstDevice) {
            String name = jdbc.query("SELECT display_name FROM app_profiles WHERE id = ?", (rs, n) -> java.util.Optional.ofNullable(rs.getString(1)), userId)
                .stream().findFirst().flatMap(o -> o).orElse("A user");
            notifier.notifyAll(approversFor(userId), "New phone needs approval",
                name + " signed in on a new phone (" + (cmd.model() == null ? "unknown model" : cmd.model())
                    + "). Approve it under Devices so they can share location and upload evidence.",
                "DEVICE_REQUEST", "DEVICE", id);
        }
        return get(id);
    }

    // ------------------------------------------------------------------ approvals

    /** Pending phones the actor may decide on. */
    public List<DeviceView> pendingFor(UUID actorId) {
        // Workers who registered a phone before being matched to a manager are matched now, so their
        // manager sees the request.
        new com.chasehorse.area.ZoneOwnershipService(jdbc).mapUnassignedWorkers();
        List<DeviceView> all = query("WHERE d.status = 'PENDING' ORDER BY d.created_at ASC");
        List<DeviceView> out = new ArrayList<>();
        for (DeviceView d : all) if (canDecide(actorId, d.userId())) out.add(d);
        return out;
    }

    /** Recent decisions and approved phones visible to the actor (for the history tab). */
    public List<DeviceView> recentFor(UUID actorId) {
        List<DeviceView> all = query("WHERE d.status <> 'PENDING' ORDER BY COALESCE(d.decided_at, d.created_at) DESC LIMIT 300");
        List<DeviceView> out = new ArrayList<>();
        for (DeviceView d : all) if (canDecide(actorId, d.userId())) out.add(d);
        return out;
    }

    @Transactional
    public DeviceView decide(UUID actorId, UUID deviceId, boolean approve, String reason) {
        DeviceView d = get(deviceId);
        if (!canDecide(actorId, d.userId())) throw ApiException.notFound("Device", deviceId);
        if (actorId.equals(d.userId())) throw ApiException.forbidden("You cannot approve your own phone");
        if (!"PENDING".equals(d.status())) {
            throw ApiException.conflict("This phone was already " + d.status().toLowerCase());
        }
        String why = reason == null ? "" : reason.trim();
        if (!approve && why.length() < 3) throw ApiException.badRequest("Say why the phone is rejected");

        if (approve) {
            // Revoke the old phone first: the unique index allows one approved phone per user.
            List<UUID> old = jdbc.query("SELECT id FROM devices WHERE user_id = ? AND status = 'APPROVED'",
                (rs, n) -> rs.getObject("id", UUID.class), d.userId());
            for (UUID oldId : old) {
                jdbc.update("""
                    UPDATE devices SET status = 'REVOKED', decided_by = ?, decided_reason = ?, decided_at = now()
                    WHERE id = ?
                    """, actorId, "Replaced by a newly approved phone", oldId);
                endSessionsOn(oldId, "DEVICE_REPLACED");
                audit.log(actorId, "DEVICE_REVOKED", "DEVICE", oldId, Map.of("reason", "replaced", "user", d.userId().toString()));
            }
        }
        int rows = jdbc.update("""
            UPDATE devices SET status = ?, decided_by = ?, decided_reason = ?, decided_at = now()
            WHERE id = ? AND status = 'PENDING'
            """, approve ? "APPROVED" : "REJECTED", actorId, why.isEmpty() ? null : why, deviceId);
        if (rows == 0) throw ApiException.conflict("This phone was decided by someone else just now");
        audit.log(actorId, approve ? "DEVICE_APPROVED" : "DEVICE_REJECTED", "DEVICE", deviceId,
            Map.of("user", d.userId().toString(), "reason", why));
        notifier.notify(d.userId(), approve ? "Your new phone is approved" : "Your new phone was not approved",
            approve ? "You can now share location and upload evidence from this phone."
                    : "Reason: " + why + ". Contact your manager if this is a mistake.",
            approve ? "DEVICE_APPROVED" : "DEVICE_REJECTED", "DEVICE", deviceId);
        return get(deviceId);
    }

    /** Revoke a phone (lost / stolen / left the company). The owner can revoke their own. */
    @Transactional
    public DeviceView revoke(UUID actorId, UUID deviceId, String reason) {
        DeviceView d = get(deviceId);
        boolean own = actorId.equals(d.userId());
        if (!own && !canDecide(actorId, d.userId())) throw ApiException.notFound("Device", deviceId);
        if ("REVOKED".equals(d.status()) || "REJECTED".equals(d.status())) return d;
        String why = reason == null || reason.isBlank() ? (own ? "Removed by owner" : null) : reason.trim();
        if (why == null) throw ApiException.badRequest("Say why the phone is revoked");
        jdbc.update("""
            UPDATE devices SET status = 'REVOKED', decided_by = ?, decided_reason = ?, decided_at = now() WHERE id = ?
            """, actorId, why, deviceId);
        endSessionsOn(deviceId, "DEVICE_REVOKED");
        audit.log(actorId, "DEVICE_REVOKED", "DEVICE", deviceId, Map.of("user", d.userId().toString(), "reason", why));
        return get(deviceId);
    }

    private void endSessionsOn(UUID deviceId, String reason) {
        jdbc.update("UPDATE work_sessions SET ended_at = now(), end_reason = ? WHERE device_id = ? AND ended_at IS NULL",
            reason, deviceId);
    }

    /** Admin; the user's own operations manager; or the transporter of a driver. */
    public boolean canDecide(UUID actorId, UUID userId) {
        String actor = actorId.toString();
        if (!roles.hasRole(actor, "ADMIN") && !roles.hasRole(actor, "MANAGER") && !roles.hasRole(actor, "OPERATIONS")
            && !roles.hasRole(actor, "VENDOR")) return false;
        if (!isActive(actorId)) return false;
        if (roles.hasRole(actor, "ADMIN")) return true;
        // A manager approves phones of their own team only (workers mapped to them by location).
        if ((roles.hasRole(actor, "MANAGER") || roles.hasRole(actor, "OPERATIONS"))
            && new com.chasehorse.area.ZoneOwnershipService(jdbc).ownsWorker(actorId, userId)) return true;
        if (roles.hasRole(actor, "VENDOR")) {
            Integer n = jdbc.queryForObject("""
                SELECT COUNT(*) FROM tms_drivers d JOIN app_profiles v ON v.tms_org_id = d.vendor_id
                WHERE d.user_id = ? AND v.id = ?
                """, Integer.class, userId, actorId);
            return n != null && n > 0;
        }
        return false;
    }

    Set<UUID> approversFor(UUID userId) {
        String state = jdbc.query("SELECT state_code FROM app_profiles WHERE id = ?", (rs, n) -> java.util.Optional.ofNullable(rs.getString(1)), userId)
            .stream().findFirst().flatMap(o -> o).orElse(null);
        Set<UUID> ids = new LinkedHashSet<>(notifier.staffFor(state, userId));
        ids.addAll(jdbc.query("""
            SELECT v.id FROM tms_drivers d JOIN app_profiles v ON v.tms_org_id = d.vendor_id
            JOIN app_role_assignments r ON r.user_id = v.id AND r.role IN ('VENDOR', 'PARTNER')
            WHERE d.user_id = ? AND v.account_status = 'ACTIVE'
            """, (rs, n) -> rs.getObject(1, UUID.class), userId));
        ids.remove(userId);
        return ids;
    }

    private boolean isActive(UUID userId) {
        Integer n = jdbc.queryForObject("SELECT COUNT(*) FROM app_profiles WHERE id = ? AND account_status = 'ACTIVE'",
            Integer.class, userId);
        return n != null && n > 0;
    }

    // ------------------------------------------------------------------ signed requests

    /**
     * Verifies that the request comes from the caller's approved phone. Throws 403 with a message
     * the app can show (pending approval, revoked, clock wrong, replay).
     */
    public SignedDevice verifySigned(UUID userId, HttpServletRequest request, byte[] body) {
        String idHeader = request.getHeader(H_DEVICE);
        String tsHeader = request.getHeader(H_TIMESTAMP);
        String sigHeader = request.getHeader(H_SIGNATURE);
        if (idHeader == null || tsHeader == null || sigHeader == null) {
            throw ApiException.forbidden("This action needs the Chasehorse mobile app on an approved phone");
        }
        UUID deviceId;
        long ts;
        try {
            deviceId = UUID.fromString(idHeader.trim());
            ts = Long.parseLong(tsHeader.trim());
        } catch (RuntimeException e) {
            throw ApiException.forbidden("Invalid device headers");
        }
        long now = System.currentTimeMillis();
        if (Math.abs(now - ts) > MAX_CLOCK_SKEW_MS) {
            throw ApiException.forbidden("Your phone's clock is wrong. Turn on automatic date & time and try again.");
        }

        var rows = jdbc.query("SELECT user_id, public_key, status FROM devices WHERE id = ?",
            (rs, n) -> new String[] { rs.getString("user_id"), rs.getString("public_key"), rs.getString("status") }, deviceId);
        if (rows.isEmpty() || !rows.get(0)[0].equalsIgnoreCase(userId.toString())) {
            throw ApiException.forbidden("This phone is not registered to your account");
        }
        String status = rows.get(0)[2];
        if ("PENDING".equals(status)) throw ApiException.forbidden("This phone is waiting for approval by your manager");
        if (!"APPROVED".equals(status)) throw ApiException.forbidden("This phone is no longer approved for your account");

        String message = DeviceSignature.canonical(request.getMethod(), request.getRequestURI(), ts, body);
        if (!DeviceSignature.verify(rows.get(0)[1], message, sigHeader)) {
            throw ApiException.forbidden("Device signature check failed");
        }
        int fresh = jdbc.update("""
            UPDATE devices SET last_request_ms = ?, last_seen_at = now()
            WHERE id = ? AND status = 'APPROVED' AND last_request_ms < ?
            """, ts, deviceId, ts);
        if (fresh == 0) throw ApiException.forbidden("This request was already used. Try again.");
        return new SignedDevice(deviceId, userId);
    }

    private static String clip(String s, int max) {
        if (s == null) return null;
        String t = s.trim();
        return t.length() <= max ? t : t.substring(0, max);
    }
}
