package com.chasehorse.platform;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.Signature;
import java.time.OffsetDateTime;
import java.util.Arrays;
import java.util.Base64;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;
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
import org.springframework.mock.web.MockHttpServletRequest;

import com.chasehorse.area.AdminAreaController;
import com.chasehorse.area.AreaScopeService;
import com.chasehorse.auth.RoleAuthorization;
import com.chasehorse.common.ApiException;
import com.chasehorse.common.AuditService;
import com.chasehorse.notifications.InAppNotifier;
import com.chasehorse.platform.access.ModuleAccessService;
import com.chasehorse.platform.access.ModuleAccessService.Module;
import com.chasehorse.platform.devices.DeviceService;
import com.chasehorse.platform.devices.DeviceSignature;
import com.chasehorse.platform.location.LocationIngestService;
import com.chasehorse.platform.location.LocationSettings;
import com.chasehorse.platform.location.WorkSessionService;
import com.chasehorse.tmsapp.DriverService;
import com.chasehorse.tmsapp.HandoverService;
import com.chasehorse.tmsapp.SmsSender;
import com.chasehorse.tmsapp.TmsAccess;
import org.springframework.security.oauth2.jwt.Jwt;

/**
 * Real SQL (H2, PostgreSQL mode) for phases 1-5: module switches, approved phones with signed
 * requests, work sessions, GPS upload, driver linking and OTP driver handover.
 */
@JdbcTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import({
    RoleAuthorization.class, AuditService.class, AreaScopeService.class, InAppNotifier.class,
    ModuleAccessService.class, DeviceService.class, WorkSessionService.class, LocationIngestService.class,
    TmsAccess.class, DriverService.class, HandoverService.class, PlatformPhasesIntegrationTest.Beans.class
})
class PlatformPhasesIntegrationTest {

    /** Captures the last OTP instead of sending an SMS. */
    static class CapturingSms extends SmsSender {
        final AtomicReference<String> lastCode = new AtomicReference<>();
        CapturingSms() { super("log", "", ""); }
        @Override public void sendOtp(String phone, String code) { lastCode.set(code); }
    }

    @TestConfiguration
    static class Beans {
        @Bean LocationSettings locationSettings() { return LocationSettings.defaults(); }
        @Bean CapturingSms smsSender() { return new CapturingSms(); }
    }

    @Autowired JdbcTemplate jdbc;
    @Autowired AuditService audit;
    @Autowired ModuleAccessService modules;
    @Autowired DeviceService devices;
    @Autowired WorkSessionService sessions;
    @Autowired LocationIngestService ingest;
    @Autowired DriverService drivers;
    @Autowired HandoverService handovers;
    @Autowired CapturingSms sms;

    UUID admin, apManager, kaManager, worker;

    @BeforeEach
    void seed() {
        admin = profile("ACTIVE", "AP", "admin@chasehorse.com", "ADMIN");
        apManager = profile("ACTIVE", "AP", "ap.manager@chasehorse.com", "OPERATIONS");
        kaManager = profile("ACTIVE", "KA", "ka.manager@chasehorse.com", "MANAGER");
        AdminAreaController zones = new AdminAreaController(jdbc, audit);
        zones.assignManagerArea(apManager, new AdminAreaController.AssignAreaRequest("AP", null), jwt(admin));
        zones.assignManagerArea(kaManager, new AdminAreaController.AssignAreaRequest("KA", null), jwt(admin));
        worker = profile("ACTIVE", "AP", "ravi@example.com", "EMPLOYEE", "FIELD_WORKER");
    }

    // ================================================================ Phase 1: module access

    @Test
    @DisplayName("Modules default to on; an admin switches one off with an audited reason")
    void moduleSwitchIsAudited() {
        assertThat(modules.isEnabled(worker, Module.TMS)).isTrue();
        modules.setEnabled(admin, worker, Module.TMS, false, "Not part of transport team");
        assertThat(modules.isEnabled(worker, Module.TMS)).isFalse();
        assertThat(modules.isEnabled(worker, Module.EMS)).isTrue();
        assertThat(modules.tmsRole(worker)).isEqualTo("pending");
        Integer audits = jdbc.queryForObject(
            "SELECT COUNT(*) FROM audit_events WHERE action = 'MODULE_ACCESS_REVOKED' AND entity_id = ?", Integer.class, worker);
        assertEquals(1, audits);
    }

    @Test
    @DisplayName("A reason is required, admins keep both modules, nobody edits their own access")
    void moduleSwitchGuards() {
        assertBad(() -> modules.setEnabled(admin, worker, Module.EMS, false, "no"));
        assertBad(() -> modules.setEnabled(admin, apManager, Module.EMS, true, "self") );
        UUID otherAdmin = profile("ACTIVE", "AP", "second.admin@chasehorse.com", "ADMIN");
        assertBad(() -> modules.setEnabled(admin, otherAdmin, Module.TMS, false, "Trying to lock out an admin"));
        assertBad(() -> modules.setEnabled(admin, admin, Module.TMS, false, "Locking myself out"));
    }

    // ================================================================ Phase 2: devices

    @Test
    @DisplayName("First phone is approved automatically; a second waits and only an in-zone manager may approve")
    void secondPhoneNeedsZoneManager() {
        Phone first = new Phone();
        assertEquals("APPROVED", devices.register(worker, first.cmd()).status());
        Phone second = new Phone();
        DeviceService.DeviceView pending = devices.register(worker, second.cmd());
        assertEquals("PENDING", pending.status());

        assertThat(devices.pendingFor(kaManager)).isEmpty();
        ApiException hidden = assertThrows(ApiException.class, () -> devices.decide(kaManager, pending.id(), true, null));
        assertEquals(HttpStatus.NOT_FOUND, hidden.getStatus());

        assertThat(devices.pendingFor(apManager)).extracting(DeviceService.DeviceView::id).containsExactly(pending.id());
        devices.decide(apManager, pending.id(), true, "Old phone broken");
        List<DeviceService.DeviceView> mine = devices.mine(worker);
        assertThat(mine).filteredOn(d -> d.status().equals("APPROVED")).extracting(DeviceService.DeviceView::id)
            .containsExactly(pending.id());
        assertThat(mine).filteredOn(d -> d.status().equals("REVOKED")).hasSize(1);
    }

    @Test
    @DisplayName("Signed requests: valid passes; replay, wrong key, bad clock and pending phones are refused")
    void signedRequests() {
        Phone phone = new Phone();
        UUID deviceId = devices.register(worker, phone.cmd()).id();
        byte[] body = "{\"x\":1}".getBytes(StandardCharsets.UTF_8);

        long ts = System.currentTimeMillis();
        MockHttpServletRequest ok = phone.sign("POST", "/api/v1/location/batch", deviceId, ts, body);
        assertEquals(deviceId, devices.verifySigned(worker, ok, body).deviceId());

        assertForbidden(() -> devices.verifySigned(worker, phone.sign("POST", "/api/v1/location/batch", deviceId, ts, body), body));
        assertForbidden(() -> devices.verifySigned(worker,
            new Phone().sign("POST", "/api/v1/location/batch", deviceId, ts + 1, body), body));
        assertForbidden(() -> devices.verifySigned(worker,
            phone.sign("POST", "/api/v1/location/batch", deviceId, ts - 10 * 60_000, body), body));
        assertForbidden(() -> devices.verifySigned(worker,
            phone.sign("POST", "/api/v1/location/batch", deviceId, ts + 2, "{\"x\":2}".getBytes()), body));

        Phone second = new Phone();
        UUID pendingId = devices.register(worker, second.cmd()).id();
        assertForbidden(() -> devices.verifySigned(worker,
            second.sign("POST", "/api/v1/location/batch", pendingId, System.currentTimeMillis(), body), body));
    }

    // ================================================================ Phase 3: sessions + GPS

    @Test
    @DisplayName("GPS upload: resends are harmless, mock points never become 'latest', task discovery gets the fix")
    void gpsUpload() {
        Phone phone = new Phone();
        UUID deviceId = devices.register(worker, phone.cmd()).id();
        var session = sessions.start(worker, deviceId, "EMS", null);
        long t0 = System.currentTimeMillis() - 60_000;

        var batch = new LocationIngestService.Batch(session.id(), List.of(
            point(1, 16.2598, 80.6544, 12.0, t0, false),
            point(2, 16.2601, 80.6550, 10.0, t0 + 30_000, false),
            point(3, 16.30, 80.70, 8.0, t0 + 40_000, true)));
        var first = ingest.ingest(worker, deviceId, batch);
        assertEquals(3, first.acceptedUpTo());
        assertEquals(3, first.stored());
        assertEquals(1, first.flagged());
        assertEquals("FRESH", first.freshness());

        var again = ingest.ingest(worker, deviceId, batch);
        assertEquals(0, again.stored());
        assertEquals(3, again.duplicates());

        Double lat = jdbc.queryForObject("SELECT lat FROM location_latest WHERE user_id = ?", Double.class, worker);
        assertEquals(16.2601, lat, 1e-9);
        Double profileLat = jdbc.queryForObject("SELECT current_lat FROM app_profiles WHERE id = ?", Double.class, worker);
        assertEquals(16.2601, profileLat, 1e-6);
    }

    @Test
    @DisplayName("Only field workers go available; one open session per user; another user's session is hidden")
    void sessionsRules() {
        Phone managerPhone = new Phone();
        UUID managerDevice = devices.register(apManager, managerPhone.cmd()).id();
        assertForbidden(() -> sessions.start(apManager, managerDevice, "EMS", null));

        UUID deviceId = devices.register(worker, new Phone().cmd()).id();
        var s1 = sessions.start(worker, deviceId, "EMS", null);
        assertEquals(s1.id(), sessions.start(worker, deviceId, "EMS", null).id());
        ApiException hidden = assertThrows(ApiException.class, () ->
            ingest.ingest(apManager, managerDevice, new LocationIngestService.Batch(s1.id(), List.of())));
        assertEquals(HttpStatus.NOT_FOUND, hidden.getStatus());

        sessions.stop(worker, null);
        assertThat(sessions.current(worker)).isEmpty();
    }

    // ================================================================ Phases 4-5: drivers + handover

    @Test
    @DisplayName("Driver link: vendor confirms; driver-only account becomes active with the DRIVER role")
    void driverLink() {
        Fleet f = fleet();
        UUID newDriverUser = profile("PENDING", null, "suresh@example.com");
        var req = drivers.requestLink(newDriverUser, "+91 98765 43211");
        assertThat(drivers.pendingFor(f.otherVendorUser)).isEmpty();
        drivers.decide(f.vendorUser, req.id(), true, null);

        assertEquals("ACTIVE", jdbc.queryForObject("SELECT account_status FROM app_profiles WHERE id = ?", String.class, newDriverUser));
        assertEquals(newDriverUser, jdbc.queryForObject("SELECT user_id FROM tms_drivers WHERE id = ?", UUID.class, f.driverB));
        assertThat(modules.tmsRole(newDriverUser)).isEqualTo("driver");
    }

    @Test
    @DisplayName("Linking never activates a pending field-worker account (its own approval stays with admins)")
    void driverLinkKeepsOtherApprovals() {
        Fleet f = fleet();
        UUID pendingWorker = profile("PENDING", "AP", "dual@example.com", "EMPLOYEE", "FIELD_WORKER");
        var req = drivers.requestLink(pendingWorker, "9876543211");
        drivers.decide(f.vendorUser, req.id(), true, null);
        assertEquals("PENDING", jdbc.queryForObject("SELECT account_status FROM app_profiles WHERE id = ?", String.class, pendingWorker));
    }

    @Test
    @DisplayName("Handover: driver requests, vendor approves, OTP verifies, exactly one active driver afterwards")
    void handoverFlow() {
        Fleet f = fleet();
        UUID userA = linkedDriver(f, f.driverA, "a@example.com");
        UUID userB = linkedDriver(f, f.driverB, "b@example.com");
        UUID phoneA = devices.register(userA, new Phone().cmd()).id();
        UUID phoneB = devices.register(userB, new Phone().cmd()).id();
        sessions.start(userA, phoneA, "TMS", f.trip);

        var h = handovers.start(userA, phoneA, new HandoverService.StartCommand(f.trip, "9876543211", "Driver A rest break", null, null));
        assertEquals("REQUESTED", h.status());
        assertThrows(ApiException.class, () -> handovers.start(userA, phoneA,
            new HandoverService.StartCommand(f.trip, "9876543211", "Second request", null, null)));

        handovers.decide(f.vendorUser, h.id(), true, null);
        String code = sms.lastCode.get();
        assertThat(code).hasSize(6);

        String wrong = code.equals("000000") ? "111111" : "000000";
        ApiException bad = assertThrows(ApiException.class, () -> handovers.verify(userB, phoneB, h.id(), wrong));
        assertThat(bad.getMessage()).contains("Wrong code");
        assertThrows(ApiException.class, () -> handovers.verify(userA, phoneA, h.id(), code));

        var done = handovers.verify(userB, phoneB, h.id(), code);
        assertEquals("COMPLETED", done.status());
        assertEquals(f.driverB, jdbc.queryForObject("SELECT driver_id FROM tms_trips WHERE id = ?", UUID.class, f.trip));
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM tms_trip_drivers WHERE trip_id = ? AND active = true", Integer.class, f.trip));
        assertEquals(f.driverB, jdbc.queryForObject("SELECT driver_id FROM tms_trip_drivers WHERE trip_id = ? AND active = true", UUID.class, f.trip));
        assertThat(sessions.current(userA)).isEmpty();
        assertThat(handovers.forTrip(f.vendorUser, f.trip)).hasSize(1);
        ApiException finished = assertThrows(ApiException.class, () -> handovers.verify(userB, phoneB, h.id(), code));
        assertEquals(HttpStatus.CONFLICT, finished.getStatus());
    }

    @Test
    @DisplayName("Handover guards: requester cannot approve own request; other transporters cannot see the trip")
    void handoverGuards() {
        Fleet f = fleet();
        UUID userB = linkedDriver(f, f.driverB, "b2@example.com");
        devices.register(userB, new Phone().cmd());
        ApiException other = assertThrows(ApiException.class, () -> handovers.start(f.otherVendorUser, null,
            new HandoverService.StartCommand(f.trip, "9876543211", "Not my truck", null, null)));
        assertEquals(HttpStatus.NOT_FOUND, other.getStatus());

        // An approver starting it is auto-approved and the code goes out at once.
        sms.lastCode.set(null);
        var h = handovers.start(f.vendorUser, null, new HandoverService.StartCommand(f.trip, "9876543211", "Driver A unwell", null, null));
        assertEquals("APPROVED", h.status());
        assertThat(sms.lastCode.get()).isNotNull();
        assertThrows(ApiException.class, () -> handovers.decide(f.vendorUser, h.id(), true, null));
    }

    // ================================================================ helpers

    record Fleet(UUID vendorOrg, UUID vendorUser, UUID otherVendorUser, UUID driverA, UUID driverB, long trip) {}

    private Fleet fleet() {
        UUID vendorOrg = org("vendor", "Godavari Roadways");
        UUID otherOrg = org("vendor", "Other Transport");
        UUID clientOrg = org("client", "Client Ltd");
        UUID vendorUser = profile("ACTIVE", null, "owner@godavari.example", "VENDOR");
        jdbc.update("UPDATE app_profiles SET tms_org_id = ? WHERE id = ?", vendorOrg, vendorUser);
        UUID otherVendorUser = profile("ACTIVE", null, "owner@other.example", "VENDOR");
        jdbc.update("UPDATE app_profiles SET tms_org_id = ? WHERE id = ?", otherOrg, otherVendorUser);
        UUID driverA = driver(vendorOrg, "Driver A", "9876543210");
        UUID driverB = driver(vendorOrg, "Driver B", "9876543211");
        jdbc.update("""
            INSERT INTO tms_trips (ref, client_id, vendor_id, from_city, to_city, vehicle_no, driver_id, status, started_at)
            VALUES ('TRP-1', ?, ?, 'VJA', 'HYD', 'AP 07 TB 1234', ?, 'in_transit', CURRENT_TIMESTAMP)
            """, clientOrg, vendorOrg, driverA);
        long trip = jdbc.queryForObject("SELECT MAX(id) FROM tms_trips", Long.class);
        jdbc.update("INSERT INTO tms_trip_drivers (trip_id, driver_id, active) VALUES (?, ?, true)", trip, driverA);
        return new Fleet(vendorOrg, vendorUser, otherVendorUser, driverA, driverB, trip);
    }

    private UUID linkedDriver(Fleet f, UUID driverId, String email) {
        UUID user = profile("ACTIVE", null, email, "DRIVER");
        jdbc.update("UPDATE tms_drivers SET user_id = ? WHERE id = ?", user, driverId);
        return user;
    }

    private UUID org(String kind, String name) {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO tms_organizations (id, kind, name) VALUES (?, ?, ?)", id, kind, name);
        return id;
    }

    private UUID driver(UUID vendor, String name, String phone) {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO tms_drivers (id, vendor_id, name, phone, device_id) VALUES (?, ?, ?, ?, ?)", id, vendor, name, phone, phone);
        return id;
    }

    private static LocationIngestService.Point point(long seq, double lat, double lon, double acc, long at, boolean mock) {
        return new LocationIngestService.Point(seq, lat, lon, acc, 30.0, 80, at, mock);
    }

    private UUID profile(String status, String state, String email, String... roles) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
            INSERT INTO app_profiles (id, display_name, email, state_code, account_status, email_verified_at)
            VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
            """, id, email.split("@")[0], email, state, status);
        for (String role : roles) jdbc.update("INSERT INTO app_role_assignments (user_id, role) VALUES (?, ?)", id, role);
        return id;
    }

    private static Jwt jwt(UUID subject) {
        return Jwt.withTokenValue("test").header("alg", "none").subject(subject.toString()).build();
    }

    private static void assertBad(Runnable r) {
        ApiException ex = assertThrows(ApiException.class, r::run);
        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatus());
    }

    private static void assertForbidden(Runnable r) {
        ApiException ex = assertThrows(ApiException.class, r::run);
        assertEquals(HttpStatus.FORBIDDEN, ex.getStatus());
    }

    /** A phone with its own Ed25519 key, signing like the mobile app does. */
    static class Phone {
        final KeyPair keys;

        Phone() {
            try {
                keys = KeyPairGenerator.getInstance("Ed25519").generateKeyPair();
            } catch (Exception e) {
                throw new IllegalStateException(e);
            }
        }

        String publicKeyB64() {
            byte[] der = keys.getPublic().getEncoded();
            return Base64.getEncoder().encodeToString(Arrays.copyOfRange(der, der.length - 32, der.length));
        }

        DeviceService.RegisterCommand cmd() {
            return new DeviceService.RegisterCommand(publicKeyB64(), "Test phone", "android", "Pixel", "14", "1.0.0", null);
        }

        MockHttpServletRequest sign(String method, String path, UUID deviceId, long ts, byte[] body) {
            try {
                Signature s = Signature.getInstance("Ed25519");
                s.initSign(keys.getPrivate());
                s.update(DeviceSignature.canonical(method, path, ts, body).getBytes(StandardCharsets.UTF_8));
                MockHttpServletRequest req = new MockHttpServletRequest(method, path);
                req.addHeader(DeviceService.H_DEVICE, deviceId.toString());
                req.addHeader(DeviceService.H_TIMESTAMP, Long.toString(ts));
                req.addHeader(DeviceService.H_SIGNATURE, Base64.getEncoder().encodeToString(s.sign()));
                return req;
            } catch (Exception e) {
                throw new IllegalStateException(e);
            }
        }
    }

    @SuppressWarnings("unused")
    private static OffsetDateTime now() {
        return OffsetDateTime.now();
    }
}
