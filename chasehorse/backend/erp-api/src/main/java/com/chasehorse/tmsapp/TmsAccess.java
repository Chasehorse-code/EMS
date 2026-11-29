package com.chasehorse.tmsapp;

import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import com.chasehorse.common.ApiException;
import com.chasehorse.platform.access.ModuleAccessService;

/** TMS role and organisation checks for the Spring-side TMS endpoints (drivers, handovers). */
@Component
public class TmsAccess {
    private final JdbcTemplate jdbc;
    private final ModuleAccessService modules;
    private final Set<String> handoverApprovers;

    public TmsAccess(JdbcTemplate jdbc, ModuleAccessService modules,
                     @Value("${chasehorse.tms.handover-approvers:vendor,ops,admin}") String approvers) {
        this.jdbc = jdbc;
        this.modules = modules;
        this.handoverApprovers = Set.of(approvers.toLowerCase().replace(" ", "").split(","));
    }

    public String role(UUID userId) {
        return modules.tmsRole(userId);
    }

    public void requireActive(UUID userId) {
        Integer n = jdbc.queryForObject("SELECT COUNT(*) FROM app_profiles WHERE id = ? AND account_status = 'ACTIVE'",
            Integer.class, userId);
        if (n == null || n == 0) throw ApiException.forbidden("Your account is not active");
    }

    public boolean isStaff(UUID userId) {
        String r = role(userId);
        return "admin".equals(r) || "ops".equals(r);
    }

    public UUID orgOf(UUID userId) {
        List<UUID> rows = jdbc.query("SELECT tms_org_id FROM app_profiles WHERE id = ?", (rs, n) -> rs.getObject(1, UUID.class), userId);
        return rows.isEmpty() ? null : rows.get(0);
    }

    public record Trip(long id, UUID clientId, UUID vendorId, String status, UUID driverId, String vehicleNo) {}

    public Optional<Trip> trip(long tripId) {
        return jdbc.query("SELECT id, client_id, vendor_id, status, driver_id, vehicle_no FROM tms_trips WHERE id = ?",
            (rs, n) -> new Trip(rs.getLong("id"), rs.getObject("client_id", UUID.class), rs.getObject("vendor_id", UUID.class),
                rs.getString("status"), rs.getObject("driver_id", UUID.class), rs.getString("vehicle_no")), tripId)
            .stream().findFirst();
    }

    /** Admin / ops, or the vendor that runs the trip, if that role may approve handovers. */
    public boolean canApproveHandover(UUID userId, Trip trip) {
        String r = role(userId);
        if (!handoverApprovers.contains(r)) return false;
        if ("admin".equals(r) || "ops".equals(r)) return true;
        return "vendor".equals(r) && trip.vendorId().equals(orgOf(userId));
    }

    /** Staff, the trip's vendor or client, or a driver who drove it. */
    public boolean canSeeTrip(UUID userId, Trip trip) {
        if (isStaff(userId)) return true;
        UUID org = orgOf(userId);
        if (org != null && (org.equals(trip.vendorId()) || org.equals(trip.clientId()))) return true;
        Integer n = jdbc.queryForObject("""
            SELECT COUNT(*) FROM tms_trip_drivers td JOIN tms_drivers d ON d.id = td.driver_id
            WHERE td.trip_id = ? AND d.user_id = ?
            """, Integer.class, trip.id(), userId);
        return n != null && n > 0;
    }

    public Trip visibleTrip(UUID userId, long tripId) {
        Trip t = trip(tripId).orElseThrow(() -> ApiException.notFound("Trip", "TRP-" + tripId));
        if (!canSeeTrip(userId, t)) throw ApiException.notFound("Trip", "TRP-" + tripId);
        return t;
    }

    public record Driver(UUID id, UUID vendorId, String name, String phone, UUID userId, boolean active) {}

    public Optional<Driver> driverOfUser(UUID userId) {
        return drivers("WHERE user_id = ?", userId).stream().findFirst();
    }

    public Optional<Driver> driver(UUID driverId) {
        return drivers("WHERE id = ?", driverId).stream().findFirst();
    }

    public List<Driver> drivers(String where, Object... args) {
        return jdbc.query("SELECT id, vendor_id, name, phone, user_id, active FROM tms_drivers " + where,
            (rs, n) -> new Driver(rs.getObject("id", UUID.class), rs.getObject("vendor_id", UUID.class), rs.getString("name"),
                rs.getString("phone"), rs.getObject("user_id", UUID.class), rs.getBoolean("active")), args);
    }

    /** 10-digit Indian mobile number, or null. */
    public static String normalisePhone(String raw) {
        if (raw == null) return null;
        String digits = raw.replaceAll("\\D", "");
        if (digits.length() == 12 && digits.startsWith("91")) digits = digits.substring(2);
        if (digits.length() == 11 && digits.startsWith("0")) digits = digits.substring(1);
        return digits.matches("[6-9][0-9]{9}") ? digits : null;
    }

    public static String mask(String phone) {
        return phone == null || phone.length() < 4 ? "****" : "******" + phone.substring(phone.length() - 4);
    }
}
