package com.chasehorse.tmsapp;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import com.chasehorse.common.ApiException;
import com.chasehorse.platform.devices.DeviceService;

/**
 * Driver-facing and approver-facing TMS endpoints that need the server (SMS, device signatures).
 * Everything else in TMS stays in the database functions the website calls directly.
 */
@RestController
@RequestMapping("/api/v1/tms")
public class TmsAppController {
    private final DriverService drivers;
    private final HandoverService handovers;
    private final DeviceService devices;
    private final SmsSender sms;
    private final TmsAccess tms;
    private final ObjectMapper json = new ObjectMapper().configure(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false);

    public TmsAppController(DriverService drivers, HandoverService handovers, DeviceService devices, SmsSender sms, TmsAccess tms) {
        this.drivers = drivers;
        this.handovers = handovers;
        this.devices = devices;
        this.sms = sms;
        this.tms = tms;
    }

    private static UUID me(Jwt jwt) {
        return UUID.fromString(jwt.getSubject());
    }

    private <T> T parse(byte[] body, Class<T> type) {
        try {
            return json.readValue(body == null || body.length == 0 ? "{}".getBytes() : body, type);
        } catch (Exception e) {
            throw ApiException.badRequest("The request body is missing or malformed");
        }
    }

    private void requireApproverRole(UUID userId) {
        tms.requireActive(userId);
        String r = tms.role(userId);
        if (!List.of("admin", "ops", "vendor").contains(r)) throw ApiException.forbidden("Only transporters and ops can do this");
    }

    // ------------------------------------------------------------------ driver self-service

    @GetMapping("/driver/me")
    public DriverService.DriverStatus driverMe(@AuthenticationPrincipal Jwt jwt) {
        return drivers.status(me(jwt));
    }

    public record LinkBody(String phone) {}

    /** Any signed-in user (including a pending driver account) may ask to be linked. */
    @PostMapping("/driver/link")
    public DriverService.LinkRequest link(@RequestBody LinkBody body, @AuthenticationPrincipal Jwt jwt) {
        return drivers.requestLink(me(jwt), body == null ? null : body.phone());
    }

    @GetMapping("/driver/trips")
    public List<DriverService.DriverTrip> trips(@AuthenticationPrincipal Jwt jwt) {
        tms.requireActive(me(jwt));
        return drivers.trips(me(jwt));
    }

    // ------------------------------------------------------------------ driver link approvals

    @GetMapping("/driver-links/pending")
    public List<DriverService.LinkRequest> pendingLinks(@AuthenticationPrincipal Jwt jwt) {
        requireApproverRole(me(jwt));
        return drivers.pendingFor(me(jwt));
    }

    public record Decision(Boolean approve, String reason) {}

    @PostMapping("/driver-links/{id}/decision")
    public DriverService.LinkRequest decideLink(@PathVariable UUID id, @RequestBody Decision body, @AuthenticationPrincipal Jwt jwt) {
        requireApproverRole(me(jwt));
        if (body == null || body.approve() == null) throw ApiException.badRequest("Say whether to approve");
        return drivers.decide(me(jwt), id, body.approve(), body.reason());
    }

    // ------------------------------------------------------------------ handovers

    @GetMapping("/handovers/config")
    public Map<String, Object> handoverConfig() {
        return Map.of("smsEnabled", sms.enabled(), "otpMinutes", HandoverService.OTP_TTL_MINUTES,
            "maxAttempts", HandoverService.MAX_ATTEMPTS);
    }

    /** Current driver from the app (signed) — or an approver from the website (unsigned). */
    @PostMapping("/handovers")
    public HandoverService.Handover start(HttpServletRequest request, @RequestBody(required = false) byte[] body,
                                          @AuthenticationPrincipal Jwt jwt) {
        tms.requireActive(me(jwt));
        UUID deviceId = request.getHeader(DeviceService.H_SIGNATURE) != null
            ? devices.verifySigned(me(jwt), request, body).deviceId() : null;
        return handovers.start(me(jwt), deviceId, parse(body, HandoverService.StartCommand.class));
    }

    @GetMapping("/handovers")
    public List<HandoverService.Handover> forTrip(@RequestParam long tripId, @AuthenticationPrincipal Jwt jwt) {
        return handovers.forTrip(me(jwt), tripId);
    }

    @GetMapping("/handovers/pending")
    public List<HandoverService.Handover> pending(@AuthenticationPrincipal Jwt jwt) {
        return handovers.pendingFor(me(jwt));
    }

    @GetMapping("/handovers/recent")
    public List<HandoverService.Handover> recent(@AuthenticationPrincipal Jwt jwt) {
        requireApproverRole(me(jwt));
        return handovers.recentFor(me(jwt));
    }

    @GetMapping("/handovers/mine")
    public List<HandoverService.Handover> mine(@AuthenticationPrincipal Jwt jwt) {
        return handovers.mine(me(jwt));
    }

    @PostMapping("/handovers/{id}/decision")
    public HandoverService.Handover decide(@PathVariable UUID id, @RequestBody Decision body, @AuthenticationPrincipal Jwt jwt) {
        tms.requireActive(me(jwt));
        if (body == null || body.approve() == null) throw ApiException.badRequest("Say whether to approve");
        return handovers.decide(me(jwt), id, body.approve(), body.reason());
    }

    public record CancelBody(String reason) {}

    @PostMapping("/handovers/{id}/cancel")
    public HandoverService.Handover cancel(@PathVariable UUID id, @RequestBody(required = false) CancelBody body,
                                           @AuthenticationPrincipal Jwt jwt) {
        return handovers.cancel(me(jwt), id, body == null ? null : body.reason());
    }

    @PostMapping("/handovers/{id}/resend")
    public HandoverService.Handover resend(@PathVariable UUID id, @AuthenticationPrincipal Jwt jwt) {
        return handovers.resend(me(jwt), id);
    }

    public record VerifyBody(String otp) {}

    /** Incoming driver enters the SMS code on their approved phone (signed). */
    @PostMapping("/handovers/{id}/verify")
    public HandoverService.Handover verify(@PathVariable UUID id, HttpServletRequest request,
                                           @RequestBody(required = false) byte[] body, @AuthenticationPrincipal Jwt jwt) {
        tms.requireActive(me(jwt));
        var device = devices.verifySigned(me(jwt), request, body);
        return handovers.verify(me(jwt), device.deviceId(), id, parse(body, VerifyBody.class).otp());
    }
}
