package com.chasehorse.tmsapp;

import java.time.OffsetDateTime;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.chasehorse.common.ApiException;
import com.chasehorse.common.AuditService;
import com.chasehorse.notifications.InAppNotifier;

/**
 * Truck drivers as app users. The transporter already records each driver's mobile number when
 * assigning a truck; the driver signs in to the app and asks to be linked to that record. The
 * transporter (or ops) confirms it is really them. A driver-only account becomes ACTIVE on that
 * confirmation; an account that also holds other roles keeps its normal admin approval.
 */
@Service
public class DriverService {
    private final JdbcTemplate jdbc;
    private final TmsAccess tms;
    private final AuditService audit;
    private final InAppNotifier notifier;

    public DriverService(JdbcTemplate jdbc, TmsAccess tms, AuditService audit, InAppNotifier notifier) {
        this.jdbc = jdbc;
        this.tms = tms;
        this.audit = audit;
        this.notifier = notifier;
    }

    public record LinkRequest(UUID id, UUID userId, String userName, String userEmail, UUID driverId, String driverName,
                              String driverPhoneMasked, UUID vendorId, String vendorName, String status,
                              String reason, OffsetDateTime createdAt, OffsetDateTime decidedAt) {}

    private static final String LINK_SELECT = """
        SELECT r.id, r.user_id, p.display_name, p.email, r.driver_id, d.name AS driver_name, d.phone, d.vendor_id,
               o.name AS vendor_name, r.status, r.reason, r.created_at, r.decided_at
        FROM tms_driver_link_requests r
        JOIN app_profiles p ON p.id = r.user_id
        JOIN tms_drivers d ON d.id = r.driver_id
        LEFT JOIN tms_organizations o ON o.id = d.vendor_id
        """;

    private List<LinkRequest> links(String where, Object... args) {
        return jdbc.query(LINK_SELECT + where, (rs, n) -> new LinkRequest(
            rs.getObject("id", UUID.class), rs.getObject("user_id", UUID.class), rs.getString("display_name"),
            rs.getString("email"), rs.getObject("driver_id", UUID.class), rs.getString("driver_name"),
            TmsAccess.mask(rs.getString("phone")), rs.getObject("vendor_id", UUID.class), rs.getString("vendor_name"),
            rs.getString("status"), rs.getString("reason"), rs.getObject("created_at", OffsetDateTime.class),
            rs.getObject("decided_at", OffsetDateTime.class)), args);
    }

    public record DriverStatus(TmsAccess.Driver driver, String vendorName, LinkRequest pendingRequest) {}

    public DriverStatus status(UUID userId) {
        var driver = tms.driverOfUser(userId).orElse(null);
        String vendorName = driver == null ? null : jdbc.query("SELECT name FROM tms_organizations WHERE id = ?",
            (rs, n) -> java.util.Optional.ofNullable(rs.getString(1)), driver.vendorId()).stream().findFirst().flatMap(o -> o).orElse(null);
        LinkRequest pending = links("WHERE r.user_id = ? AND r.status = 'PENDING'", userId).stream().findFirst().orElse(null);
        return new DriverStatus(driver, vendorName, pending);
    }

    @Transactional
    public LinkRequest requestLink(UUID userId, String rawPhone) {
        String phone = TmsAccess.normalisePhone(rawPhone);
        if (phone == null) throw ApiException.badRequest("Enter your 10-digit mobile number");
        if (tms.driverOfUser(userId).isPresent()) throw ApiException.conflict("Your account is already linked to a driver");

        List<TmsAccess.Driver> matches = tms.drivers("WHERE (phone = ? OR device_id = ?) AND active = true", phone, phone);
        if (matches.isEmpty()) {
            throw ApiException.notFound("No transporter has added this mobile number as a driver yet. "
                + "Ask your transporter to assign you to a truck with this number, then try again.");
        }
        TmsAccess.Driver driver = matches.get(0);
        if (driver.userId() != null) {
            throw ApiException.conflict("This driver is already linked to another account. Contact your transporter.");
        }
        // Replace an earlier pending request from this user (e.g. a typo in the number).
        jdbc.update("UPDATE tms_driver_link_requests SET status = 'CANCELLED', decided_at = now() WHERE user_id = ? AND status = 'PENDING'",
            userId);
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO tms_driver_link_requests (id, user_id, driver_id) VALUES (?, ?, ?)", id, userId, driver.id());
        audit.log(userId, "DRIVER_LINK_REQUESTED", "TMS_DRIVER", driver.id(), Map.of("phone", TmsAccess.mask(phone)));

        String name = jdbc.query("SELECT display_name FROM app_profiles WHERE id = ?", (rs, n) -> java.util.Optional.ofNullable(rs.getString(1)), userId)
            .stream().findFirst().flatMap(o -> o).orElse("A driver");
        notifier.notifyAll(approvers(driver.vendorId()), "Driver wants to use the app",
            name + " asked to be linked to driver " + driver.name() + " (" + TmsAccess.mask(phone)
                + "). Confirm it is really them under Drivers & handovers.",
            "DRIVER_LINK_REQUEST", "TMS_DRIVER", driver.id());
        return links("WHERE r.id = ?", id).get(0);
    }

    /** Pending requests the caller may decide: their own drivers (vendor) or all (staff). */
    public List<LinkRequest> pendingFor(UUID actorId) {
        if (tms.isStaff(actorId)) return links("WHERE r.status = 'PENDING' ORDER BY r.created_at");
        if ("vendor".equals(tms.role(actorId))) {
            return links("WHERE r.status = 'PENDING' AND d.vendor_id = ? ORDER BY r.created_at", tms.orgOf(actorId));
        }
        return List.of();
    }

    @Transactional
    public LinkRequest decide(UUID actorId, UUID requestId, boolean approve, String reason) {
        LinkRequest req = links("WHERE r.id = ?", requestId).stream().findFirst()
            .orElseThrow(() -> ApiException.notFound("Request", requestId));
        boolean allowed = tms.isStaff(actorId)
            || ("vendor".equals(tms.role(actorId)) && req.vendorId() != null && req.vendorId().equals(tms.orgOf(actorId)));
        if (!allowed) throw ApiException.notFound("Request", requestId);
        if (!"PENDING".equals(req.status())) throw ApiException.conflict("This request was already " + req.status().toLowerCase());
        String why = reason == null ? "" : reason.trim();
        if (!approve && why.length() < 3) throw ApiException.badRequest("Say why the request is rejected");

        if (approve) {
            int linked = jdbc.update("UPDATE tms_drivers SET user_id = ? WHERE id = ? AND user_id IS NULL",
                req.userId(), req.driverId());
            if (linked == 0) throw ApiException.conflict("This driver was linked to another account in the meantime");
            jdbc.update("INSERT INTO app_role_assignments (user_id, role, granted_by) VALUES (?, 'DRIVER', ?) ON CONFLICT DO NOTHING",
                req.userId(), actorId);
            Integer otherRoles = jdbc.queryForObject(
                "SELECT COUNT(*) FROM app_role_assignments WHERE user_id = ? AND role <> 'DRIVER'", Integer.class, req.userId());
            if (otherRoles != null && otherRoles == 0) {
                jdbc.update("UPDATE app_profiles SET account_status = 'ACTIVE', updated_at = now() WHERE id = ? AND account_status = 'PENDING'",
                    req.userId());
            }
        }
        jdbc.update("""
            UPDATE tms_driver_link_requests SET status = ?, decided_by = ?, reason = ?, decided_at = now()
            WHERE id = ? AND status = 'PENDING'
            """, approve ? "APPROVED" : "REJECTED", actorId, why.isEmpty() ? null : why, requestId);
        audit.log(actorId, approve ? "DRIVER_LINK_APPROVED" : "DRIVER_LINK_REJECTED", "TMS_DRIVER", req.driverId(),
            Map.of("user", req.userId().toString(), "reason", why));
        notifier.notify(req.userId(), approve ? "You're set up as a driver" : "Driver link not confirmed",
            approve ? "Your transporter confirmed you. Open the app to see your trips."
                    : "Your transporter did not confirm the link: " + why,
            approve ? "DRIVER_LINK_APPROVED" : "DRIVER_LINK_REJECTED", "TMS_DRIVER", req.driverId());
        return links("WHERE r.id = ?", requestId).get(0);
    }

    Set<UUID> approvers(UUID vendorId) {
        Set<UUID> ids = new LinkedHashSet<>(notifier.admins());
        ids.addAll(jdbc.query("""
            SELECT DISTINCT p.id FROM app_profiles p JOIN app_role_assignments r ON r.user_id = p.id
            WHERE p.account_status = 'ACTIVE' AND ((r.role IN ('VENDOR', 'PARTNER') AND p.tms_org_id = ?) OR r.role = 'OPERATIONS')
            """, (rs, n) -> rs.getObject(1, UUID.class), vendorId));
        return ids;
    }

    // ------------------------------------------------------------------ trips

    public record DriverTrip(long id, String ref, String status, String fromCity, String fromName, String toCity,
                             String toName, String material, String vehicleNo, String clientName, String vendorName,
                             OffsetDateTime pickupAt, OffsetDateTime plannedArrival, OffsetDateTime lastPingAt,
                             UUID podToken, boolean current) {}

    /** Trips this driver drives now, plus their last week's trips. */
    public List<DriverTrip> trips(UUID userId) {
        TmsAccess.Driver driver = tms.driverOfUser(userId)
            .orElseThrow(() -> ApiException.forbidden("Your account is not linked to a driver yet"));
        return jdbc.query("""
            SELECT t.id, t.ref, t.status, t.from_city, fc.name AS from_name, t.to_city, tc.name AS to_name, t.material,
                   t.vehicle_no, c.name AS client_name, v.name AS vendor_name, t.pickup_at, t.planned_arrival,
                   t.last_ping_at, d.web_token, (t.driver_id = ?) AS is_current
            FROM tms_trips t
            JOIN tms_drivers d ON d.id = ?
            LEFT JOIN tms_cities fc ON fc.code = t.from_city
            LEFT JOIN tms_cities tc ON tc.code = t.to_city
            LEFT JOIN tms_organizations c ON c.id = t.client_id
            LEFT JOIN tms_organizations v ON v.id = t.vendor_id
            WHERE (t.driver_id = ? AND t.status IN ('scheduled', 'in_transit', 'arrived'))
               OR EXISTS (SELECT 1 FROM tms_trip_drivers td WHERE td.trip_id = t.id AND td.driver_id = ?
                          AND COALESCE(td.ended_at, CURRENT_TIMESTAMP) > ?)
            ORDER BY CASE t.status WHEN 'in_transit' THEN 0 WHEN 'scheduled' THEN 1 WHEN 'arrived' THEN 2 ELSE 3 END,
                     t.pickup_at DESC NULLS LAST
            LIMIT 50
            """, (rs, n) -> {
                boolean current = rs.getBoolean("is_current");
                String status = rs.getString("status");
                boolean active = current && List.of("scheduled", "in_transit", "arrived").contains(status);
                return new DriverTrip(rs.getLong("id"), rs.getString("ref"), status, rs.getString("from_city"),
                    rs.getString("from_name"), rs.getString("to_city"), rs.getString("to_name"), rs.getString("material"),
                    rs.getString("vehicle_no"), rs.getString("client_name"), rs.getString("vendor_name"),
                    rs.getObject("pickup_at", OffsetDateTime.class), rs.getObject("planned_arrival", OffsetDateTime.class),
                    rs.getObject("last_ping_at", OffsetDateTime.class),
                    active ? rs.getObject("web_token", UUID.class) : null, active);
            }, driver.id(), driver.id(), driver.id(), driver.id(), OffsetDateTime.now().minusDays(7));
    }
}
