package com.chasehorse.enquiries;

import com.chasehorse.accounts.AuthAdmin;
import com.chasehorse.common.ApiException;
import com.chasehorse.tmsapp.SmsSender;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.jdbc.JdbcTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

@JdbcTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
class MobileVerificationIntegrationTest {

    static class CapturingMailer implements OtpMailer {
        final List<String[]> sent = new ArrayList<>();
        @Override public void sendCode(String email, String code, int validMinutes) {
            sent.add(new String[] { email, code });
        }
        String lastCode() { return sent.get(sent.size() - 1)[1]; }
    }

    static class CapturingSms extends SmsSender {
        boolean configured = true;
        final List<String[]> sent = new ArrayList<>();
        CapturingSms() { super("log", "", ""); }
        @Override public boolean enabled() { return configured; }
        @Override public void sendOtp(String phone, String code) {
            if (!configured) throw new IllegalStateException("SMS is not configured");
            sent.add(new String[] { phone, code });
        }
        String lastCode() { return sent.get(sent.size() - 1)[1]; }
    }

    static class StubAuthAdmin implements AuthAdmin {
        boolean configured = true;
        @Override public boolean isConfigured() { return configured; }
        @Override public Link invite(String email, Map<String, Object> metadata) {
            return new Link(UUID.randomUUID(), "invite-hash", "invite");
        }
        @Override public Link passwordLink(String email) {
            return new Link(UUID.randomUUID(), "recovery-hash", "recovery");
        }
        @Override public Link magicLink(String email) {
            return new Link(UUID.randomUUID(), "magic-" + email, "magiclink");
        }
    }

    @TestConfiguration
    static class Beans {
        @Bean CapturingMailer mailer() { return new CapturingMailer(); }
        @Bean CapturingSms sms() { return new CapturingSms(); }
        @Bean StubAuthAdmin authAdmin() { return new StubAuthAdmin(); }
        @Bean EnquirySettings settings() {
            return new EnquirySettings("alerts@chasehorse.example", "y".repeat(48), "noreply@chasehorse.com",
                "Chasehorse", "", false);
        }
        @Bean MobileVerificationService service(JdbcTemplate jdbc, CapturingSms sms, CapturingMailer mailer,
                                              StubAuthAdmin authAdmin, EnquirySettings settings) {
            return new MobileVerificationService(jdbc, sms, mailer, authAdmin, settings);
        }
    }

    @Autowired JdbcTemplate jdbc;
    @Autowired CapturingMailer mailer;
    @Autowired CapturingSms sms;
    @Autowired StubAuthAdmin authAdmin;
    @Autowired MobileVerificationService service;

    @BeforeEach
    void setup() {
        mailer.sent.clear();
        sms.sent.clear();
        sms.configured = true;
        authAdmin.configured = true;
        UUID userId = UUID.randomUUID();
        jdbc.update("""
            INSERT INTO app_profiles (id, display_id, display_name, email, phone, account_status)
            VALUES (?, 'CUS001', 'Priya Sharma', 'priya@apex.example', '+91 98765 43210', 'ACTIVE')
            """, userId);
    }

    @Test
    @DisplayName("Strict 10-digit validation rejects 9 or 11 digits and sends OTP to 10-digit mobile")
    void sendAndVerifyMobileOtp() {
        ApiException tooShort = assertThrows(ApiException.class, () -> service.requestMobileCode("987654321", "c1"));
        assertEquals(HttpStatus.BAD_REQUEST, tooShort.getStatus());

        ApiException tooLong = assertThrows(ApiException.class, () -> service.requestMobileCode("98765432101", "c1"));
        assertEquals(HttpStatus.BAD_REQUEST, tooLong.getStatus());

        var sent = service.requestMobileCode("9876543210", "c1");
        assertThat(sent.phone()).isEqualTo("9876543210");
        assertThat(sent.maskedPhone()).isEqualTo("******3210");
        assertThat(sms.sent).hasSize(1);

        String code = sms.lastCode();
        var verified = service.verifyMobileCode("9876543210", code);
        assertThat(service.requireVerifiedPhone(verified.token(), "9876543210")).isEqualTo("9876543210");
    }

    @Test
    @DisplayName("Login OTP matches stored +91 profile via 10-digit mobile, sends via SMS or falls back cleanly to email")
    void loginOtpFlow() {
        var smsSent = service.requestLoginOtp("9876543210", "auto", "c1");
        assertThat(smsSent.channel()).isEqualTo("sms");
        assertThat(smsSent.maskedTarget()).isEqualTo("******3210");

        var verified = service.verifyLoginOtp("9876543210", sms.lastCode());
        assertThat(verified.email()).isEqualTo("priya@apex.example");
        assertThat(verified.hashedToken()).isEqualTo("magic-priya@apex.example");

        // Now test when SMS provider is disabled: delivers transparently to registered email
        sms.configured = false;
        jdbc.update("DELETE FROM mobile_otps");
        var mailSent = service.requestLoginOtp("9876543210", "auto", "c2");
        assertThat(mailSent.channel()).isEqualTo("email");
        assertThat(mailSent.maskedTarget()).isEqualTo("pr***@apex.example");
        assertThat(mailer.sent).hasSize(1);

        var verifiedViaMail = service.verifyLoginOtp("9876543210", mailer.lastCode());
        assertThat(verifiedViaMail.email()).isEqualTo("priya@apex.example");

        authAdmin.configured = false;
        assertThat(service.isOtpSignInReady()).isFalse();
        ApiException unavailable = assertThrows(ApiException.class,
            () -> service.requestLoginOtp("priya@apex.example", "auto", "c3"));
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, unavailable.getStatus());
        assertThat(mailer.sent).hasSize(1);
    }
}
