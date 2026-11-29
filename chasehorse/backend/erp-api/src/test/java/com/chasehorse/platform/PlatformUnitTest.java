package com.chasehorse.platform;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.time.OffsetDateTime;
import java.util.UUID;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.jdbc.JdbcTest;
import org.springframework.context.annotation.Import;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;

import com.chasehorse.common.ApiException;
import com.chasehorse.common.AuditService;
import com.chasehorse.platform.access.ModuleAccessFilter;
import com.chasehorse.platform.access.ModuleAccessService.Module;
import com.chasehorse.platform.devices.DeviceSignature;
import com.chasehorse.platform.location.LocationSettings;
import com.chasehorse.platform.location.LocationSettings.Freshness;
import com.chasehorse.platform.retention.RetentionService;
import com.chasehorse.tmsapp.TmsAccess;

@JdbcTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import({AuditService.class, RetentionService.class})
class PlatformUnitTest {
    @Autowired JdbcTemplate jdbc;
    @Autowired RetentionService retention;

    @Test
    @DisplayName("EMS and TMS endpoints map to their module; shared endpoints stay open")
    void moduleForPath() {
        assertEquals(Module.EMS, ModuleAccessFilter.moduleFor("/api/v1/tasks/123"));
        assertEquals(Module.EMS, ModuleAccessFilter.moduleFor("/api/v1/wallets"));
        assertEquals(Module.TMS, ModuleAccessFilter.moduleFor("/api/v1/tms/handovers"));
        assertThat(ModuleAccessFilter.moduleFor("/api/v1/tasksfoo")).isNull();
        assertThat(ModuleAccessFilter.moduleFor("/api/v1/me/access")).isNull();
        assertThat(ModuleAccessFilter.moduleFor("/api/v1/location/batch")).isNull();
        assertThat(ModuleAccessFilter.moduleFor("/api/v1/notifications")).isNull();
    }

    @Test
    @DisplayName("Freshness: fresh ≤10 min, stale ≤30 min, offline after that or when the session ended")
    void freshness() {
        LocationSettings s = LocationSettings.defaults();
        OffsetDateTime now = OffsetDateTime.now();
        assertEquals(Freshness.FRESH, s.freshness(now.minusMinutes(5), true, now));
        assertEquals(Freshness.STALE, s.freshness(now.minusMinutes(20), true, now));
        assertEquals(Freshness.OFFLINE, s.freshness(now.minusMinutes(45), true, now));
        assertEquals(Freshness.OFFLINE, s.freshness(now.minusMinutes(1), false, now));
        assertEquals(Freshness.UNKNOWN, s.freshness(null, true, now));
    }

    @Test
    @DisplayName("Phone numbers are normalised to 10 digits and masked in messages")
    void phones() {
        assertEquals("9876543210", TmsAccess.normalisePhone("+91 98765-43210"));
        assertEquals("9876543210", TmsAccess.normalisePhone("09876543210"));
        assertThat(TmsAccess.normalisePhone("12345")).isNull();
        assertThat(TmsAccess.normalisePhone("5876543210")).isNull();
        assertEquals("******3210", TmsAccess.mask("9876543210"));
    }

    @Test
    @DisplayName("Malformed device keys are rejected")
    void badKeys() {
        assertThrows(IllegalArgumentException.class, () -> DeviceSignature.parsePublicKey("not-base64!"));
        assertThrows(IllegalArgumentException.class, () -> DeviceSignature.parsePublicKey("AAAA"));
        assertThat(DeviceSignature.verify("AAAA", "x", "AAAA")).isFalse();
    }

    @Test
    @DisplayName("Retention: reason required, bounds enforced, only GPS may auto-purge; change is audited")
    void retentionRules() {
        jdbc.update("INSERT INTO retention_policies (record_type, retention_days, auto_purge) VALUES ('GPS_RAW', 180, true)");
        jdbc.update("INSERT INTO retention_policies (record_type, retention_days, auto_purge) VALUES ('FINANCIAL', 2920, false)");
        UUID admin = UUID.randomUUID();
        jdbc.update("INSERT INTO app_profiles (id, display_name, account_status) VALUES (?, 'admin', 'ACTIVE')", admin);

        assertBad(() -> retention.update(admin, "GPS_RAW", new RetentionService.Update(90, null, null, "no")));
        assertBad(() -> retention.update(admin, "GPS_RAW", new RetentionService.Update(10, null, null, "Too short a period")));
        assertBad(() -> retention.update(admin, "FINANCIAL", new RetentionService.Update(null, null, true, "Try to purge money")));

        var updated = retention.update(admin, "GPS_RAW", new RetentionService.Update(90, true, null, "Legal asked for a hold"));
        assertEquals(90, updated.retentionDays());
        assertThat(updated.legalHold()).isTrue();
        assertEquals(2, updated.policyVersion());
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM audit_events WHERE action = 'RETENTION_POLICY_CHANGED'", Integer.class));
    }

    private static void assertBad(Runnable r) {
        ApiException ex = assertThrows(ApiException.class, r::run);
        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatus());
    }
}
