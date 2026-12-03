package com.chasehorse.enquiries;

import com.chasehorse.accounts.AuthAdmin;
import com.chasehorse.common.ApiException;
import com.chasehorse.tmsapp.SmsSender;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

/**
 * Mobile OTP verification for website forms, tracking access registration, and passwordless OTP sign-in.
 * Uses {@link SmsSender} (MSG91 in production) for 10-digit Indian mobile numbers. For account login,
 * when SMS is not configured yet, delivers the OTP to the account's verified registered e-mail address
 * and reports the actual delivery channel transparently.
 */
@Service
public class MobileVerificationService {
    private static final Logger log = LoggerFactory.getLogger(MobileVerificationService.class);

    static final int CODE_VALID_MINUTES = 10;
    static final int MAX_ATTEMPTS = 5;
    static final int MAX_CODES_PER_TARGET_PER_HOUR = 5;
    static final int MAX_CODES_PER_CLIENT_PER_HOUR = 20;
    static final Duration RESEND_COOLDOWN = Duration.ofSeconds(60);
    static final Duration TOKEN_TTL = Duration.ofMinutes(60);

    private static final SecureRandom RANDOM = new SecureRandom();

    private final JdbcTemplate jdbc;
    private final SmsSender sms;
    private final OtpMailer mailer;
    private final AuthAdmin authAdmin;
    private final byte[] secret;
    private final Clock clock;

    @Autowired
    public MobileVerificationService(JdbcTemplate jdbc, SmsSender sms, OtpMailer mailer, AuthAdmin authAdmin, EnquirySettings settings) {
        this(jdbc, sms, mailer, authAdmin, settings, Clock.systemUTC());
    }

    MobileVerificationService(JdbcTemplate jdbc, SmsSender sms, OtpMailer mailer, AuthAdmin authAdmin, EnquirySettings settings, Clock clock) {
        this.jdbc = jdbc;
        this.sms = sms;
        this.mailer = mailer;
        this.authAdmin = authAdmin;
        this.secret = settings.otpSecret().getBytes(StandardCharsets.UTF_8);
        this.clock = clock;
    }

    public record CodeSent(String phone, String maskedPhone, int validMinutes, int resendAfterSeconds) {}
    public record Verified(String phone, String token, OffsetDateTime expiresAt) {}
    public record LoginOtpSent(String channel, String maskedTarget, boolean smsEnabled, int validMinutes, int resendAfterSeconds) {}
    public record LoginOtpVerified(String email, String hashedToken, String verificationType) {}

    public boolean isSmsEnabled() {
        return sms.enabled();
    }

    public boolean isOtpSignInReady() {
        return authAdmin.isConfigured();
    }

    /** Requires strictly 10 numeric digits. */
    public static String normalisePhone10Strict(String raw) {
        String digits = raw == null ? "" : raw.replaceAll("\\D", "");
        if (!digits.matches("\\d{10}")) {
            throw ApiException.badRequest("Mobile number must be exactly 10 digits.");
        }
        return digits;
    }

    /** Extracts a 10-digit Indian number from stored profile strings (accepts "+91 98765 43210" or "9876543210"). */
    static String extractPhone10(String raw) {
        if (raw == null) return null;
        String digits = raw.replaceAll("\\D", "");
        if (digits.length() == 10) return digits;
        if (digits.length() == 12 && digits.startsWith("91")) return digits.substring(2);
        if (digits.length() == 11 && digits.startsWith("0")) return digits.substring(1);
        return null;
    }

    static String maskPhone(String phone10) {
        if (phone10 == null || phone10.length() < 4) return "******";
        return "******" + phone10.substring(phone10.length() - 4);
    }

    // ------------------------------------------------------------------ 1. Public mobile OTP (registration / forms)

    public CodeSent requestMobileCode(String rawPhone, String clientHash) {
        if (!sms.enabled()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE,
                "Mobile SMS OTP is not configured on the server yet. Please verify using your e-mail OTP below.");
        }
        String phone = normalisePhone10Strict(rawPhone);
        String targetKey = "phone:" + phone;
        OffsetDateTime now = now();
        enforceLimits(targetKey, clientHash, now);

        String code = generateCode();
        UUID otpId = UUID.randomUUID();
        jdbc.update("""
            INSERT INTO mobile_otps (id, phone, purpose, code_hash, expires_at, client_ip_hash, created_at)
            VALUES (?, ?, 'VERIFY', ?, ?, ?, ?)
            """, otpId, targetKey, hashCode(targetKey, "VERIFY", code), now.plusMinutes(CODE_VALID_MINUTES), clientHash, now);

        try {
            sms.sendOtp(phone, code);
        } catch (RuntimeException e) {
            jdbc.update("DELETE FROM mobile_otps WHERE id = ?", otpId);
            log.warn("SMS OTP to {} failed: {}", maskPhone(phone), e.toString());
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "We couldn't send the SMS OTP right now. Please try again shortly.");
        }
        return new CodeSent(phone, maskPhone(phone), CODE_VALID_MINUTES, (int) RESEND_COOLDOWN.toSeconds());
    }

    @Transactional(noRollbackFor = ApiException.class)
    public Verified verifyMobileCode(String rawPhone, String rawCode) {
        String phone = normalisePhone10Strict(rawPhone);
        String targetKey = "phone:" + phone;
        verifyRow(targetKey, "VERIFY", rawCode);

        OffsetDateTime expires = now().plus(TOKEN_TTL);
        return new Verified(phone, issueToken(phone, expires), expires);
    }

    public String requireVerifiedPhone(String token, String rawPhone) {
        String phone = normalisePhone10Strict(rawPhone);
        String tokenPhone = readToken(token);
        if (tokenPhone == null || !tokenPhone.equals(phone)) {
            throw ApiException.forbidden("Please verify your 10-digit mobile number with the OTP sent to your phone.");
        }
        return phone;
    }

    // ------------------------------------------------------------------ 2. Login OTP (registered account)

    private record AccountMatch(UUID id, String email, String phone10) {}

    private AccountMatch findActiveAccount(String rawIdentifier) {
        String trimmed = rawIdentifier == null ? "" : rawIdentifier.trim();
        if (trimmed.isEmpty()) {
            throw ApiException.badRequest("Enter your registered 10-digit mobile number or e-mail address.");
        }
        if (trimmed.contains("@")) {
            String email = EmailVerificationService.normaliseEmail(trimmed);
            List<AccountMatch> rows = jdbc.query("""
                SELECT id, email, phone FROM app_profiles
                WHERE lower(email) = ? AND account_status = 'ACTIVE'
                """,
                (rs, n) -> new AccountMatch(
                    rs.getObject("id", UUID.class),
                    rs.getString("email").toLowerCase(Locale.ROOT),
                    extractPhone10(rs.getString("phone"))),
                email);
            if (rows.isEmpty()) {
                throw new ApiException(HttpStatus.NOT_FOUND, "No active account found for that e-mail address.");
            }
            return rows.get(0);
        }

        String phone10 = normalisePhone10Strict(trimmed);
        String suffix = phone10.substring(6);
        List<AccountMatch> candidates = jdbc.query("""
            SELECT id, email, phone FROM app_profiles
            WHERE account_status = 'ACTIVE' AND phone IS NOT NULL AND phone LIKE ?
            """,
            (rs, n) -> new AccountMatch(
                rs.getObject("id", UUID.class),
                rs.getString("email") != null ? rs.getString("email").toLowerCase(Locale.ROOT) : null,
                extractPhone10(rs.getString("phone"))),
            "%" + suffix + "%");
        return candidates.stream()
            .filter(c -> phone10.equals(c.phone10()) && c.email() != null && !c.email().isBlank())
            .findFirst()
            .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "No active account found for that 10-digit mobile number."));
    }

    public LoginOtpSent requestLoginOtp(String rawIdentifier, String preferredChannel, String clientHash) {
        if (!authAdmin.isConfigured()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE,
                "OTP session issuance requires SUPABASE_SECRET_KEY on the API server.");
        }
        AccountMatch account = findActiveAccount(rawIdentifier);
        boolean wantEmail = "email".equalsIgnoreCase(preferredChannel);
        boolean canSms = sms.enabled() && account.phone10() != null;

        if (!wantEmail && !canSms && "sms".equalsIgnoreCase(preferredChannel)) {
            if (!sms.enabled()) {
                throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE,
                    "SMS OTP gateway is not configured on the server yet. Choose e-mail OTP to receive the code at your registered address.");
            }
            throw ApiException.badRequest("No 10-digit mobile number is registered on this account.");
        }

        String channel = (canSms && !wantEmail) ? "sms" : "email";
        String targetKey = "login:" + account.id();
        String maskedTarget = "sms".equals(channel)
            ? maskPhone(account.phone10())
            : EmailVerificationService.maskEmail(account.email());

        OffsetDateTime now = now();
        enforceLimits(targetKey, clientHash, now);

        String code = generateCode();
        UUID otpId = UUID.randomUUID();
        jdbc.update("""
            INSERT INTO mobile_otps (id, phone, purpose, code_hash, expires_at, client_ip_hash, created_at)
            VALUES (?, ?, 'LOGIN', ?, ?, ?, ?)
            """, otpId, targetKey, hashCode(targetKey, "LOGIN", code), now.plusMinutes(CODE_VALID_MINUTES), clientHash, now);

        try {
            if ("sms".equals(channel)) {
                sms.sendOtp(account.phone10(), code);
            } else {
                mailer.sendCode(account.email(), code, CODE_VALID_MINUTES);
            }
        } catch (RuntimeException e) {
            jdbc.update("DELETE FROM mobile_otps WHERE id = ?", otpId);
            log.warn("Login OTP via {} failed for {}: {}", channel, maskedTarget, e.toString());
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "We couldn't send the login OTP right now. Please try again shortly.");
        }
        return new LoginOtpSent(channel, maskedTarget, sms.enabled(), CODE_VALID_MINUTES, (int) RESEND_COOLDOWN.toSeconds());
    }

    @Transactional(noRollbackFor = ApiException.class)
    public LoginOtpVerified verifyLoginOtp(String rawIdentifier, String rawCode) {
        if (!authAdmin.isConfigured()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE,
                "OTP session issuance requires SUPABASE_SECRET_KEY on the API server.");
        }
        AccountMatch account = findActiveAccount(rawIdentifier);
        verifyRow("login:" + account.id(), "LOGIN", rawCode);
        AuthAdmin.Link link = authAdmin.magicLink(account.email());
        return new LoginOtpVerified(account.email(), link.hashedToken(), link.type());
    }

    // ------------------------------------------------------------------ internals

    private record OtpRow(UUID id, String codeHash, int attempts, OffsetDateTime expiresAt) {}

    private void enforceLimits(String targetKey, String clientHash, OffsetDateTime now) {
        Integer recent = jdbc.queryForObject(
            "SELECT COUNT(*) FROM mobile_otps WHERE phone = ? AND created_at > ?",
            Integer.class, targetKey, now.minusHours(1));
        if (recent != null && recent >= MAX_CODES_PER_TARGET_PER_HOUR) {
            throw tooMany("Too many OTP requests. Please try again in an hour.");
        }
        Integer lastMinute = jdbc.queryForObject(
            "SELECT COUNT(*) FROM mobile_otps WHERE phone = ? AND created_at > ?",
            Integer.class, targetKey, now.minus(RESEND_COOLDOWN));
        if (lastMinute != null && lastMinute > 0) {
            throw tooMany("An OTP was just sent. Please wait a minute before requesting another.");
        }
        if (clientHash != null) {
            Integer recentClient = jdbc.queryForObject(
                "SELECT COUNT(*) FROM mobile_otps WHERE client_ip_hash = ? AND created_at > ?",
                Integer.class, clientHash, now.minusHours(1));
            if (recentClient != null && recentClient >= MAX_CODES_PER_CLIENT_PER_HOUR) {
                throw tooMany("Too many verification requests from your network. Please try again later.");
            }
        }
    }

    private void verifyRow(String targetKey, String purpose, String rawCode) {
        String code = rawCode == null ? "" : rawCode.replaceAll("\\s", "");
        if (!code.matches("\\d{6}")) {
            throw ApiException.badRequest("Enter the 6-digit OTP code.");
        }
        OffsetDateTime now = now();
        OtpRow row = jdbc.query("""
            SELECT id, code_hash, attempts, expires_at FROM mobile_otps
            WHERE phone = ? AND purpose = ? AND consumed_at IS NULL
            ORDER BY created_at DESC LIMIT 1
            """,
            (rs, n) -> new OtpRow(rs.getObject("id", UUID.class), rs.getString("code_hash"),
                rs.getInt("attempts"), rs.getObject("expires_at", OffsetDateTime.class)),
            targetKey, purpose).stream().findFirst().orElse(null);

        if (row == null || row.expiresAt().isBefore(now)) {
            throw ApiException.badRequest("This OTP has expired. Please request a new one.");
        }
        if (row.attempts() >= MAX_ATTEMPTS) {
            throw tooMany("Too many incorrect OTP attempts. Please request a new OTP.");
        }
        boolean matches = MessageDigest.isEqual(
            row.codeHash().getBytes(StandardCharsets.US_ASCII),
            hashCode(targetKey, purpose, code).getBytes(StandardCharsets.US_ASCII));
        if (!matches) {
            jdbc.update("UPDATE mobile_otps SET attempts = attempts + 1 WHERE id = ?", row.id());
            int left = MAX_ATTEMPTS - row.attempts() - 1;
            throw ApiException.badRequest(left > 0
                ? "That OTP is incorrect. " + left + (left == 1 ? " attempt" : " attempts") + " left."
                : "That OTP is incorrect. Please request a new OTP.");
        }
        jdbc.update("UPDATE mobile_otps SET consumed_at = ? WHERE id = ?", now, row.id());
    }

    private static String generateCode() {
        return String.format(Locale.ROOT, "%06d", RANDOM.nextInt(1_000_000));
    }

    private String hashCode(String targetKey, String purpose, String code) {
        return HexFormat.of().formatHex(hmac("mobile-otp|" + purpose + "|" + targetKey + "|" + code));
    }

    private String issueToken(String phone10, OffsetDateTime expires) {
        String payload = "m:" + phone10 + "|" + expires.toEpochSecond();
        Base64.Encoder b64 = Base64.getUrlEncoder().withoutPadding();
        return b64.encodeToString(payload.getBytes(StandardCharsets.UTF_8)) + "." + b64.encodeToString(hmac("mobile-token|" + payload));
    }

    private String readToken(String token) {
        if (token == null || token.length() > 500) return null;
        int dot = token.indexOf('.');
        if (dot <= 0) return null;
        try {
            Base64.Decoder b64 = Base64.getUrlDecoder();
            String payload = new String(b64.decode(token.substring(0, dot)), StandardCharsets.UTF_8);
            byte[] signature = b64.decode(token.substring(dot + 1));
            if (!MessageDigest.isEqual(signature, hmac("mobile-token|" + payload))) return null;
            if (!payload.startsWith("m:")) return null;
            int bar = payload.lastIndexOf('|');
            long expiry = Long.parseLong(payload.substring(bar + 1));
            if (now().toEpochSecond() > expiry) return null;
            return payload.substring(2, bar);
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    private byte[] hmac(String value) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret, "HmacSHA256"));
            return mac.doFinal(value.getBytes(StandardCharsets.UTF_8));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("HmacSHA256 unavailable", e);
        }
    }

    private OffsetDateTime now() {
        return OffsetDateTime.now(clock).withOffsetSameInstant(ZoneOffset.UTC);
    }

    private static ApiException tooMany(String message) {
        return new ApiException(HttpStatus.TOO_MANY_REQUESTS, message);
    }
}
