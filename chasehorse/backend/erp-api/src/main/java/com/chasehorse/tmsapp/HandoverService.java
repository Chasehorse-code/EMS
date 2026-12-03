package com.chasehorse.tmsapp;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.OffsetDateTime;
import java.util.Base64;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.chasehorse.common.ApiException;
import com.chasehorse.common.AuditService;
import com.chasehorse.notifications.InAppNotifier;

/**
 * Driver handover on an active trip:
 * <ol>
 *   <li>the current driver (in the app) or an approver starts it with the incoming driver's mobile;</li>
 *   <li>an approver (configurable: vendor / ops / admin) approves it — automatic when an approver started it;</li>
 *   <li>a 6-digit OTP goes by SMS to the incoming driver's registered number;</li>
 *   <li>the incoming driver enters it in the app on their approved phone;</li>
 *   <li>one transaction ends the old assignment, starts the new one and moves tracking.</li>
 * </ol>
 * The database guarantees one active driver and one open handover per trip, and finished handovers
 * cannot be edited or deleted.
 */
@Service
public class HandoverService {
    private static final Logger log = LoggerFactory.getLogger(HandoverService.class);
    static final int OTP_TTL_MINUTES = 5;
    static final int MAX_ATTEMPTS = 5;
    static final int MAX_SENDS = 3;
    static final int RESEND_COOLDOWN_SECONDS = 30;
    static final int OPEN_HANDOVER_TTL_HOURS = 2;
    private static final Set<String> ACTIVE_TRIP = Set.of("scheduled", "in_transit", "arrived");

    private final JdbcTemplate jdbc;
    private final TmsAccess tms;
    private final SmsSender sms;
    private final AuditService audit;
    private final InAppNotifier notifier;
    private final byte[] otpKey;
    private final SecureRandom random = new SecureRandom();

    public HandoverService(JdbcTemplate jdbc, TmsAccess tms, SmsSender sms, AuditService audit, InAppNotifier notifier,
                           @Value("${chasehorse.otp.secret:}") String otpSecret) {
        this.jdbc = jdbc;
        this.tms = tms;
        this.sms = sms;
        this.audit = audit;
        this.notifier = notifier;
        if (otpSecret == null || otpSecret.isBlank()) {
            byte[] k = new byte[32];
            random.nextBytes(k);
            this.otpKey = k;
            log.warn("OTP_SECRET is not set; using a random key (codes become invalid after a restart)");
        } else {
            this.otpKey = otpSecret.getBytes(StandardCharsets.UTF_8);
        }
    }

    public record Handover(UUID id, long tripId, String tripRef, String vehicleNo, UUID fromDriverId, String fromDriverName,
                           UUID toDriverId, String toDriverName, String toDriverPhoneMasked, UUID requestedBy,
                           String requestedByName, UUID approvedBy, String approvedByName, String status, String reason,
                           String decisionReason, int otpAttempts, OffsetDateTime otpExpiresAt, Double lat, Double lon,
                           OffsetDateTime createdAt, OffsetDateTime approvedAt, OffsetDateTime completedAt) {}

    private static final String SELECT = """
        SELECT h.*, t.ref AS trip_ref, t.vehicle_no, fd.name AS from_name, td.name AS to_name, td.phone AS to_phone,
               rp.display_name AS requested_name, ap.display_name AS approved_name
        FROM tms_handovers h
        JOIN tms_trips t ON t.id = h.trip_id
        LEFT JOIN tms_drivers fd ON fd.id = h.from_driver_id
        JOIN tms_drivers td ON td.id = h.to_driver_id
        LEFT JOIN app_profiles rp ON rp.id = h.requested_by
        LEFT JOIN app_profiles ap ON ap.id = h.approved_by
        """;

    private List<Handover> query(String where, Object... args) {
        return jdbc.query(SELECT + where, (rs, n) -> new Handover(
            rs.getObject("id", UUID.class), rs.getLong("trip_id"), rs.getString("trip_ref"), rs.getString("vehicle_no"),
            rs.getObject("from_driver_id", UUID.class), rs.getString("from_name"), rs.getObject("to_driver_id", UUID.class),
            rs.getString("to_name"), TmsAccess.mask(rs.getString("to_phone")), rs.getObject("requested_by", UUID.class),
            rs.getString("requested_name"), rs.getObject("approved_by", UUID.class), rs.getString("approved_name"),
            rs.getString("status"), rs.getString("reason"), rs.getString("decision_reason"), rs.getInt("otp_attempts"),
            rs.getObject("otp_expires_at", OffsetDateTime.class),
            rs.getObject("lat") == null ? null : rs.getDouble("lat"), rs.getObject("lon") == null ? null : rs.getDouble("lon"),
            rs.getObject("created_at", OffsetDateTime.class), rs.getObject("approved_at", OffsetDateTime.class),
            rs.getObject("completed_at", OffsetDateTime.class)), args);
    }

    public Handover get(UUID id) {
        return query("WHERE h.id = ?", id).stream().findFirst().orElseThrow(() -> ApiException.notFound("Handover", id));
    }

    // ------------------------------------------------------------------ start

    public record StartCommand(Long tripId, String incomingPhone, String reason, Double lat, Double lon) {}

    /**
     * @param deviceId the requester's approved phone when the current driver starts it from the app;
     *                 null when an approver starts it from the website.
     */
    @Transactional
    public Handover start(UUID actorId, UUID deviceId, StartCommand cmd) {
        if (cmd == null || cmd.tripId() == null) throw ApiException.badRequest("Choose the trip");
        String why = cmd.reason() == null ? "" : cmd.reason().trim();
        if (why.length() < 3) throw ApiException.badRequest("Say why the truck is being handed over");
        String phone = TmsAccess.normalisePhone(cmd.incomingPhone());
        if (phone == null) throw ApiException.badRequest("Enter the incoming driver's 10-digit mobile number");

        TmsAccess.Trip trip = tms.visibleTrip(actorId, cmd.tripId());
        jdbc.queryForObject("SELECT id FROM tms_trips WHERE id = ? FOR UPDATE", Long.class, trip.id());
        trip = tms.trip(trip.id()).orElseThrow();
        if (!ACTIVE_TRIP.contains(trip.status())) {
            throw ApiException.badRequest("Handover is only possible on an active trip (this one is " + trip.status().replace('_', ' ') + ")");
        }

        Integer open = jdbc.queryForObject(
            "SELECT COUNT(*) FROM tms_handovers WHERE trip_id = ? AND status IN ('REQUESTED', 'APPROVED')", Integer.class, trip.id());
        if (open != null && open > 0) {
            throw ApiException.conflict("A handover is already in progress on this trip. Finish or cancel it first.");
        }

        TmsAccess.Driver requesterDriver = tms.driverOfUser(actorId).orElse(null);
        boolean isCurrentDriver = requesterDriver != null && requesterDriver.id().equals(trip.driverId());
        boolean isApprover = tms.canApproveHandover(actorId, trip);
        if (isCurrentDriver && deviceId == null) {
            throw ApiException.forbidden("Start the handover from the Chasehorse app on your approved phone");
        }
        if (!isCurrentDriver && !isApprover) {
            throw ApiException.forbidden("Only the current driver or an authorised approver can start a handover");
        }

        List<TmsAccess.Driver> incoming = tms.drivers("WHERE (phone = ? OR device_id = ?) AND vendor_id = ? AND active = true",
            phone, phone, trip.vendorId());
        if (incoming.isEmpty()) {
            throw ApiException.badRequest("No driver of this transporter is registered with that number. "
                + "The transporter must add the driver first.");
        }
        TmsAccess.Driver to = incoming.get(0);
        if (to.id().equals(trip.driverId())) throw ApiException.badRequest("That driver is already driving this truck");
        if (to.userId() == null) {
            throw ApiException.badRequest(to.name() + " has not set up the Chasehorse app yet. "
                + "Ask them to sign in and link their number before the handover.");
        }
        Integer busy = jdbc.queryForObject("""
            SELECT COUNT(*) FROM tms_trips WHERE driver_id = ? AND status = 'in_transit' AND id <> ?
            """, Integer.class, to.id(), trip.id());
        if (busy != null && busy > 0) throw ApiException.conflict(to.name() + " is driving another trip right now");

        boolean autoApproved = isApprover;
        if (autoApproved && !sms.enabled()) {
            throw ApiException.badRequest("SMS is not configured, so the incoming driver cannot receive the code. "
                + "Ask an admin to set up the SMS provider.");
        }
        UUID id = UUID.randomUUID();
        jdbc.update("""
            INSERT INTO tms_handovers (id, trip_id, from_driver_id, to_driver_id, requested_by, approved_by, status, reason,
                                       lat, lon, device_id, approved_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, id, trip.id(), trip.driverId(), to.id(), actorId, autoApproved ? actorId : null,
            autoApproved ? "APPROVED" : "REQUESTED", why, cmd.lat(), cmd.lon(), deviceId,
            autoApproved ? OffsetDateTime.now() : null);
        event(trip.id(), "Driver handover requested to " + to.name() + (autoApproved ? " (approved)" : ""), actorId);
        audit.log(actorId, "HANDOVER_REQUESTED", "TMS_HANDOVER", id,
            Map.of("trip", trip.id(), "to", to.id().toString(), "autoApproved", autoApproved));

        if (autoApproved) {
            sendOtp(id, to);
        } else {
            notifier.notifyAll(approvers(trip, actorId), "Approve driver handover on TRP-" + trip.id(),
                (requesterDriver == null ? "The driver" : requesterDriver.name()) + " wants to hand truck "
                    + (trip.vehicleNo() == null ? "" : trip.vehicleNo() + " ") + "to " + to.name() + ". Reason: " + why,
                "HANDOVER_REQUEST", "TMS_HANDOVER", id);
        }
        return get(id);
    }

    // ------------------------------------------------------------------ approve / reject / cancel

    @Transactional
    public Handover decide(UUID actorId, UUID handoverId, boolean approve, String reason) {
        Handover h = lockOpen(handoverId);
        TmsAccess.Trip trip = tms.trip(h.tripId()).orElseThrow();
        if (!tms.canApproveHandover(actorId, trip)) throw ApiException.notFound("Handover", handoverId);
        if (!"REQUESTED".equals(h.status())) throw ApiException.conflict("This handover is already " + h.status().toLowerCase());
        if (actorId.equals(h.requestedBy())) throw ApiException.forbidden("Someone else must approve your own handover request");
        String why = reason == null ? "" : reason.trim();
        if (!approve && why.length() < 3) throw ApiException.badRequest("Say why the handover is rejected");
        if (approve && !sms.enabled()) {
            throw ApiException.badRequest("SMS is not configured, so the incoming driver cannot receive the code");
        }

        jdbc.update("""
            UPDATE tms_handovers SET status = ?, approved_by = ?, decision_reason = ?, approved_at = CASE WHEN ? THEN now() END
            WHERE id = ?
            """, approve ? "APPROVED" : "REJECTED", actorId, why.isEmpty() ? null : why, approve, handoverId);
        event(h.tripId(), "Driver handover to " + h.toDriverName() + (approve ? " approved" : " rejected: " + why), actorId);
        audit.log(actorId, approve ? "HANDOVER_APPROVED" : "HANDOVER_REJECTED", "TMS_HANDOVER", handoverId,
            Map.of("trip", h.tripId(), "reason", why));
        if (approve) {
            sendOtp(handoverId, tms.driver(h.toDriverId()).orElseThrow());
        } else {
            notifier.notify(h.requestedBy(), "Handover rejected on TRP-" + h.tripId(), "Reason: " + why,
                "HANDOVER_REJECTED", "TMS_HANDOVER", handoverId);
        }
        return get(handoverId);
    }

    @Transactional
    public Handover cancel(UUID actorId, UUID handoverId, String reason) {
        Handover h = lockOpen(handoverId);
        TmsAccess.Trip trip = tms.trip(h.tripId()).orElseThrow();
        if (!actorId.equals(h.requestedBy()) && !tms.canApproveHandover(actorId, trip)) {
            throw ApiException.notFound("Handover", handoverId);
        }
        String why = reason == null || reason.isBlank() ? "Cancelled" : reason.trim();
        jdbc.update("UPDATE tms_handovers SET status = 'CANCELLED', decision_reason = ? WHERE id = ?", why, handoverId);
        event(h.tripId(), "Driver handover to " + h.toDriverName() + " cancelled", actorId);
        audit.log(actorId, "HANDOVER_CANCELLED", "TMS_HANDOVER", handoverId, Map.of("reason", why));
        return get(handoverId);
    }

    @Transactional
    public Handover resend(UUID actorId, UUID handoverId) {
        Handover h = lockOpen(handoverId);
        TmsAccess.Trip trip = tms.trip(h.tripId()).orElseThrow();
        TmsAccess.Driver to = tms.driver(h.toDriverId()).orElseThrow();
        boolean allowed = actorId.equals(to.userId()) || actorId.equals(h.requestedBy()) || tms.canApproveHandover(actorId, trip);
        if (!allowed) throw ApiException.notFound("Handover", handoverId);
        if (!"APPROVED".equals(h.status())) throw ApiException.badRequest("The handover has not been approved yet");
        sendOtp(handoverId, to);
        return get(handoverId);
    }

    // ------------------------------------------------------------------ verify (incoming driver)

    @Transactional(noRollbackFor = ApiException.class)
    public Handover verify(UUID actorId, UUID deviceId, UUID handoverId, String otp) {
        Handover h = lockOpen(handoverId);
        TmsAccess.Driver to = tms.driver(h.toDriverId()).orElseThrow();
        if (!actorId.equals(to.userId())) throw ApiException.notFound("Handover", handoverId);
        if (!"APPROVED".equals(h.status())) throw ApiException.badRequest("Wait until the handover is approved");

        var row = jdbc.queryForMap("SELECT otp_hash, otp_expires_at, otp_attempts FROM tms_handovers WHERE id = ?", handoverId);
        String hash = (String) row.get("otp_hash");
        OffsetDateTime expires = toOffset(row.get("otp_expires_at"));
        int attempts = ((Number) row.get("otp_attempts")).intValue();
        if (hash == null || expires == null || expires.isBefore(OffsetDateTime.now())) {
            throw ApiException.badRequest("The code has expired. Tap \"Send a new code\".");
        }
        if (attempts >= MAX_ATTEMPTS) throw ApiException.badRequest("Too many wrong codes. Tap \"Send a new code\".");
        String code = otp == null ? "" : otp.replaceAll("\\D", "");
        if (!MessageDigest.isEqual(hash.getBytes(StandardCharsets.UTF_8), hmac(handoverId, code).getBytes(StandardCharsets.UTF_8))) {
            jdbc.update("UPDATE tms_handovers SET otp_attempts = otp_attempts + 1 WHERE id = ?", handoverId);
            int left = MAX_ATTEMPTS - attempts - 1;
            throw ApiException.badRequest(left > 0 ? "Wrong code. " + left + " attempt" + (left == 1 ? "" : "s") + " left."
                : "Too many wrong codes. Tap \"Send a new code\".");
        }

        // Re-check the trip under lock: still active, driver unchanged since the request.
        jdbc.queryForObject("SELECT id FROM tms_trips WHERE id = ? FOR UPDATE", Long.class, h.tripId());
        TmsAccess.Trip trip = tms.trip(h.tripId()).orElseThrow();
        if (!ACTIVE_TRIP.contains(trip.status())) throw ApiException.conflict("The trip is no longer active");
        if (h.fromDriverId() != null && !h.fromDriverId().equals(trip.driverId())) {
            throw ApiException.conflict("The trip's driver changed since this handover was requested; start a new one");
        }

        jdbc.update("UPDATE tms_trip_drivers SET active = false, ended_at = now(), handover_id = ? WHERE trip_id = ? AND active = true",
            handoverId, h.tripId());
        jdbc.update("INSERT INTO tms_trip_drivers (id, trip_id, driver_id, active, handover_id) VALUES (?, ?, ?, true, ?)",
            UUID.randomUUID(), h.tripId(), to.id(), handoverId);
        jdbc.update("UPDATE tms_trips SET driver_id = ? WHERE id = ?", to.id(), h.tripId());
        jdbc.update("""
            UPDATE tms_handovers SET status = 'COMPLETED', completed_at = now(), otp_hash = NULL,
                   device_id = COALESCE(device_id, ?)
            WHERE id = ?
            """, deviceId, handoverId);
        // The previous driver's phone stops tracking this trip; the new driver starts their own session.
        if (h.fromDriverId() != null) {
            tms.driver(h.fromDriverId()).map(TmsAccess.Driver::userId).ifPresent(prevUser -> jdbc.update("""
                UPDATE work_sessions SET ended_at = now(), end_reason = 'HANDOVER'
                WHERE user_id = ? AND trip_id = ? AND ended_at IS NULL
                """, prevUser, h.tripId()));
        }
        event(h.tripId(), "Driver handover completed: " + (h.fromDriverName() == null ? "—" : h.fromDriverName())
            + " → " + to.name(), actorId);
        audit.log(actorId, "HANDOVER_COMPLETED", "TMS_HANDOVER", handoverId,
            Map.of("trip", h.tripId(), "from", String.valueOf(h.fromDriverId()), "to", to.id().toString()));

        Set<UUID> tell = approvers(trip, actorId);
        if (h.fromDriverId() != null) tms.driver(h.fromDriverId()).map(TmsAccess.Driver::userId).ifPresent(tell::add);
        tell.remove(actorId);
        notifier.notifyAll(tell, "Handover completed on TRP-" + h.tripId(),
            to.name() + " is now driving" + (trip.vehicleNo() == null ? "" : " " + trip.vehicleNo()) + ".",
            "HANDOVER_COMPLETED", "TMS_HANDOVER", handoverId);
        return get(handoverId);
    }

    // ------------------------------------------------------------------ lists

    public List<Handover> forTrip(UUID actorId, long tripId) {
        tms.visibleTrip(actorId, tripId);
        return query("WHERE h.trip_id = ? ORDER BY h.created_at DESC", tripId);
    }

    /** Requests waiting for this approver. */
    public List<Handover> pendingFor(UUID actorId) {
        return query("WHERE h.status IN ('REQUESTED', 'APPROVED') ORDER BY h.created_at").stream()
            .filter(h -> tms.trip(h.tripId()).map(t -> tms.canApproveHandover(actorId, t)).orElse(false))
            .toList();
    }

    /** Handovers where the caller is the incoming driver and must enter the code, or the outgoing one. */
    public List<Handover> mine(UUID actorId) {
        var driver = tms.driverOfUser(actorId);
        if (driver.isEmpty()) return List.of();
        UUID d = driver.get().id();
        return query("""
            WHERE (h.to_driver_id = ? OR h.from_driver_id = ?)
              AND (h.status IN ('REQUESTED', 'APPROVED') OR h.created_at > ?)
            ORDER BY h.created_at DESC
            """, d, d, OffsetDateTime.now().minusDays(7));
    }

    /** Recent handovers visible to an approver (history tab). */
    public List<Handover> recentFor(UUID actorId) {
        return query("WHERE h.created_at > ? ORDER BY h.created_at DESC LIMIT 300", OffsetDateTime.now().minusDays(30)).stream()
            .filter(h -> tms.trip(h.tripId()).map(t -> tms.canApproveHandover(actorId, t) || tms.canSeeTrip(actorId, t)).orElse(false))
            .toList();
    }

    // ------------------------------------------------------------------ housekeeping

    @Scheduled(initialDelayString = "PT90S", fixedDelayString = "PT300S")
    public void expireStale() {
        try {
            int n = jdbc.update("""
                UPDATE tms_handovers SET status = 'EXPIRED', decision_reason = ?
                WHERE status IN ('REQUESTED', 'APPROVED') AND created_at < ?
                """, "Not completed within " + OPEN_HANDOVER_TTL_HOURS + " hours",
                OffsetDateTime.now().minusHours(OPEN_HANDOVER_TTL_HOURS));
            if (n > 0) log.info("Expired {} stale driver handover(s)", n);
        } catch (Exception e) {
            log.warn("Handover expiry failed: {}", e.getMessage());
        }
    }

    // ------------------------------------------------------------------ helpers

    private Handover lockOpen(UUID handoverId) {
        var rows = jdbc.query("SELECT status, created_at FROM tms_handovers WHERE id = ? FOR UPDATE",
            (rs, n) -> new Object[] { rs.getString("status"), rs.getObject("created_at", OffsetDateTime.class) }, handoverId);
        if (rows.isEmpty()) throw ApiException.notFound("Handover", handoverId);
        String status = (String) rows.get(0)[0];
        if (!"REQUESTED".equals(status) && !"APPROVED".equals(status)) {
            throw ApiException.conflict("This handover is already " + status.toLowerCase());
        }
        OffsetDateTime created = (OffsetDateTime) rows.get(0)[1];
        if (created.isBefore(OffsetDateTime.now().minusHours(OPEN_HANDOVER_TTL_HOURS))) {
            jdbc.update("UPDATE tms_handovers SET status = 'EXPIRED', decision_reason = 'Timed out' WHERE id = ?", handoverId);
            throw ApiException.conflict("This handover timed out. Start a new one.");
        }
        return get(handoverId);
    }

    private void sendOtp(UUID handoverId, TmsAccess.Driver to) {
        if (!sms.enabled()) throw ApiException.badRequest("SMS is not configured, so the code cannot be sent");
        var row = jdbc.queryForMap("SELECT otp_sends, otp_last_sent_at FROM tms_handovers WHERE id = ?", handoverId);
        int sends = ((Number) row.get("otp_sends")).intValue();
        OffsetDateTime last = toOffset(row.get("otp_last_sent_at"));
        if (sends >= MAX_SENDS) throw ApiException.badRequest("The code was sent " + MAX_SENDS + " times. Start a new handover.");
        if (last != null && last.isAfter(OffsetDateTime.now().minusSeconds(RESEND_COOLDOWN_SECONDS))) {
            throw ApiException.badRequest("Wait " + RESEND_COOLDOWN_SECONDS + " seconds before asking for another code");
        }
        String code = String.format("%06d", random.nextInt(1_000_000));
        OffsetDateTime now = OffsetDateTime.now();
        jdbc.update("""
            UPDATE tms_handovers SET otp_hash = ?, otp_expires_at = ?, otp_attempts = 0,
                   otp_sends = otp_sends + 1, otp_last_sent_at = ?
            WHERE id = ?
            """, hmac(handoverId, code), now.plusMinutes(OTP_TTL_MINUTES), now, handoverId);
        try {
            sms.sendOtp(to.phone(), code);
        } catch (Exception e) {
            log.error("OTP SMS failed for handover {}: {}", handoverId, e.getMessage());
            throw ApiException.badRequest("The code could not be sent by SMS. Try again in a minute.");
        }
        notifier.notify(to.userId(), "Enter the handover code",
            "A 6-digit code was sent to " + TmsAccess.mask(to.phone()) + ". Open the app and enter it to take over the truck.",
            "HANDOVER_OTP", "TMS_HANDOVER", handoverId);
    }

    String hmac(UUID handoverId, String code) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(otpKey, "HmacSHA256"));
            return Base64.getEncoder().encodeToString(
                mac.doFinal((handoverId + ":" + code).getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private Set<UUID> approvers(TmsAccess.Trip trip, UUID except) {
        Set<UUID> ids = new LinkedHashSet<>(notifier.admins());
        ids.addAll(jdbc.query("""
            SELECT DISTINCT p.id FROM app_profiles p JOIN app_role_assignments r ON r.user_id = p.id
            WHERE p.account_status = 'ACTIVE' AND ((r.role IN ('VENDOR', 'PARTNER') AND p.tms_org_id = ?) OR r.role = 'OPERATIONS')
            """, (rs, n) -> rs.getObject(1, UUID.class), trip.vendorId()));
        ids.removeIf(id -> !tms.canApproveHandover(id, trip));
        ids.remove(except);
        return ids;
    }

    private void event(long tripId, String text, UUID actorId) {
        jdbc.update("INSERT INTO tms_trip_events (trip_id, text, actor) VALUES (?, ?, ?)", tripId, text,
            actorId == null ? "system" : actorId.toString());
    }

    private static OffsetDateTime toOffset(Object o) {
        if (o == null) return null;
        if (o instanceof OffsetDateTime odt) return odt;
        if (o instanceof java.sql.Timestamp ts) return ts.toInstant().atOffset(java.time.ZoneOffset.UTC);
        if (o instanceof java.time.Instant i) return i.atOffset(java.time.ZoneOffset.UTC);
        return OffsetDateTime.parse(o.toString());
    }
}
