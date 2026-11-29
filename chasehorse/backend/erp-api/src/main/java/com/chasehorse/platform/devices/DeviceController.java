package com.chasehorse.platform.devices;

import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import com.chasehorse.platform.devices.DeviceService.DeviceView;

@RestController
@RequestMapping("/api/v1/devices")
public class DeviceController {
    private final DeviceService devices;

    public DeviceController(DeviceService devices) {
        this.devices = devices;
    }

    private static UUID me(Jwt jwt) {
        return UUID.fromString(jwt.getSubject());
    }

    /** The app registers this phone's public key after sign-in. Idempotent for the same key. */
    @PostMapping
    public DeviceView register(@RequestBody DeviceService.RegisterCommand body, @AuthenticationPrincipal Jwt jwt) {
        return devices.register(me(jwt), body);
    }

    @GetMapping("/mine")
    public List<DeviceView> mine(@AuthenticationPrincipal Jwt jwt) {
        return devices.mine(me(jwt));
    }

    /** Signed check the app runs at start-up: proves the key works and returns the phone's status. */
    @PostMapping("/verify")
    public Map<String, Object> verify(HttpServletRequest request, @RequestBody(required = false) byte[] body,
                                      @AuthenticationPrincipal Jwt jwt) {
        var device = devices.verifySigned(me(jwt), request, body);
        return Map.of("deviceId", device.deviceId(), "status", "APPROVED");
    }

    @GetMapping("/pending")
    @PreAuthorize("@roleAuthorization.hasAny(authentication, 'ADMIN', 'MANAGER', 'OPERATIONS', 'VENDOR')")
    public List<DeviceView> pending(@AuthenticationPrincipal Jwt jwt) {
        return devices.pendingFor(me(jwt));
    }

    @GetMapping("/recent")
    @PreAuthorize("@roleAuthorization.hasAny(authentication, 'ADMIN', 'MANAGER', 'OPERATIONS', 'VENDOR')")
    public List<DeviceView> recent(@AuthenticationPrincipal Jwt jwt) {
        return devices.recentFor(me(jwt));
    }

    public record Decision(Boolean approve, String reason) {}

    @PostMapping("/{deviceId}/decision")
    @PreAuthorize("@roleAuthorization.hasAny(authentication, 'ADMIN', 'MANAGER', 'OPERATIONS', 'VENDOR')")
    public DeviceView decide(@PathVariable UUID deviceId, @RequestBody Decision body, @AuthenticationPrincipal Jwt jwt) {
        if (body == null || body.approve() == null) {
            throw com.chasehorse.common.ApiException.badRequest("Say whether to approve the phone");
        }
        return devices.decide(me(jwt), deviceId, body.approve(), body.reason());
    }

    public record RevokeRequest(String reason) {}

    @PostMapping("/{deviceId}/revoke")
    public DeviceView revoke(@PathVariable UUID deviceId, @RequestBody(required = false) RevokeRequest body,
                             @AuthenticationPrincipal Jwt jwt) {
        return devices.revoke(me(jwt), deviceId, body == null ? null : body.reason());
    }
}
