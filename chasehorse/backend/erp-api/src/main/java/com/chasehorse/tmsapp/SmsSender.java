package com.chasehorse.tmsapp;

import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

/**
 * Sends one-time codes by SMS.
 *
 * <ul>
 *   <li>{@code SMS_PROVIDER=none} (default): SMS is off; handovers that need an OTP are refused
 *       with a clear message.</li>
 *   <li>{@code SMS_PROVIDER=log}: development only; the code is written to the API log.</li>
 *   <li>{@code SMS_PROVIDER=msg91}: MSG91 Flow API with a DLT-approved template that has an
 *       {@code ##otp##} variable ({@code MSG91_AUTH_KEY}, {@code MSG91_OTP_TEMPLATE_ID}).</li>
 * </ul>
 */
@Component
public class SmsSender {
    private static final Logger log = LoggerFactory.getLogger(SmsSender.class);

    private final String provider;
    private final String msg91Key;
    private final String msg91Template;
    private final RestClient http = RestClient.create();

    public SmsSender(@Value("${chasehorse.sms.provider:none}") String provider,
                     @Value("${chasehorse.sms.msg91.auth-key:}") String msg91Key,
                     @Value("${chasehorse.sms.msg91.otp-template-id:}") String msg91Template) {
        this.provider = provider == null ? "none" : provider.trim().toLowerCase();
        this.msg91Key = msg91Key;
        this.msg91Template = msg91Template;
    }

    public boolean enabled() {
        return switch (provider) {
            case "log" -> true;
            case "msg91" -> !msg91Key.isBlank() && !msg91Template.isBlank();
            default -> false;
        };
    }

    /** @param phone 10-digit Indian mobile number */
    public void sendOtp(String phone, String code) {
        switch (provider) {
            case "log" -> log.warn("[SMS dev mode] OTP for {} is {} (never use SMS_PROVIDER=log in production)",
                TmsAccess.mask(phone), code);
            case "msg91" -> {
                if (!enabled()) throw new IllegalStateException("MSG91 is not configured");
                http.post().uri("https://control.msg91.com/api/v5/flow")
                    .header("authkey", msg91Key)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("template_id", msg91Template, "short_url", "0",
                        "recipients", List.of(Map.of("mobiles", "91" + phone, "otp", code))))
                    .retrieve().toBodilessEntity();
            }
            default -> throw new IllegalStateException("SMS is not configured");
        }
    }
}
