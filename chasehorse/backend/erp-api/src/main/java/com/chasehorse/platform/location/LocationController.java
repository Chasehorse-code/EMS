package com.chasehorse.platform.location;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import com.chasehorse.area.AreaScope;
import com.chasehorse.area.AreaScopeService;
import com.chasehorse.common.ApiException;
import com.chasehorse.platform.devices.DeviceService;

/**
 * Work sessions (go available / start trip tracking) and GPS upload from the mobile app, plus
 * the zone-scoped live view for managers. Starting a session and uploading points require a
 * signed request from the user's approved phone.
 */
@RestController
@RequestMapping("/api/v1")
public class LocationController {
    private static final int MAX_BATCHES_PER_MINUTE = 30;

    private final DeviceService devices;
    private final WorkSessionService sessions;
    private final LocationIngestService ingest;
    private final LocationSettings settings;
    private final AreaScopeService areas;
    private final JdbcTemplate jdbc;
    private final ObjectMapper json = new ObjectMapper()
        .configure(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false);
    private final Map<UUID, long[]> batchWindows = new ConcurrentHashMap<>();

    public LocationController(DeviceService devices, WorkSessionService sessions, LocationIngestService ingest,
                              LocationSettings settings, AreaScopeService areas, JdbcTemplate jdbc) {
        this.devices = devices;
        this.sessions = sessions;
        this.ingest = ingest;
        this.settings = settings;
        this.areas = areas;
        this.jdbc = jdbc;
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

    // ------------------------------------------------------------------ sessions

    public record StartSession(String module, Long tripId) {}

    @PostMapping("/sessions")
    public WorkSessionService.Session start(HttpServletRequest request, @RequestBody(required = false) byte[] body,
                                            @AuthenticationPrincipal Jwt jwt) {
        var device = devices.verifySigned(me(jwt), request, body);
        StartSession cmd = parse(body, StartSession.class);
        return sessions.start(me(jwt), device.deviceId(), cmd.module(), cmd.tripId());
    }

    public record StopSession(String reason) {}

    /** Stopping is always allowed (also from the website), so nobody is stuck sharing location. */
    @PostMapping("/sessions/stop")
    public Map<String, Object> stop(@RequestBody(required = false) StopSession body, @AuthenticationPrincipal Jwt jwt) {
        var ended = sessions.stop(me(jwt), body == null ? null : body.reason());
        return Map.of("stopped", ended.isPresent());
    }

    @GetMapping("/sessions/current")
    public Map<String, Object> current(@AuthenticationPrincipal Jwt jwt) {
        var s = sessions.current(me(jwt));
        return s.<Map<String, Object>>map(session -> Map.of("session", session)).orElse(Map.of());
    }

    // ------------------------------------------------------------------ upload

    @PostMapping("/location/batch")
    public LocationIngestService.Result batch(HttpServletRequest request, @RequestBody(required = false) byte[] body,
                                              @AuthenticationPrincipal Jwt jwt) {
        var device = devices.verifySigned(me(jwt), request, body);
        rateLimit(device.deviceId());
        return ingest.ingest(me(jwt), device.deviceId(), parse(body, LocationIngestService.Batch.class));
    }

    private void rateLimit(UUID deviceId) {
        long minute = System.currentTimeMillis() / 60_000;
        long[] w = batchWindows.compute(deviceId, (k, v) -> v == null || v[0] != minute ? new long[] { minute, 1 } : new long[] { minute, v[1] + 1 });
        if (w[1] > MAX_BATCHES_PER_MINUTE) {
            throw new ApiException(org.springframework.http.HttpStatus.TOO_MANY_REQUESTS,
                "Too many uploads from this phone; it will retry automatically");
        }
        if (batchWindows.size() > 50_000) batchWindows.clear();
    }

    // ------------------------------------------------------------------ views

    public record LivePosition(UUID userId, String name, String displayId, String stateCode, List<String> roles,
                               String module, Long tripId, Double lat, Double lon, Float accuracyM, Float speedKmh,
                               Short batteryPct, OffsetDateTime recordedAt, boolean sessionOpen,
                               OffsetDateTime sessionStartedAt, String freshness) {}

    private static final String LIVE_SQL = """
        SELECT p.id, p.display_name, p.display_id, p.state_code,
               l.module AS l_module, l.trip_id AS l_trip, l.lat, l.lon, l.accuracy_m, l.speed_kmh, l.battery_pct, l.recorded_at,
               s.id AS session_id, s.module AS s_module, s.trip_id AS s_trip, s.started_at
        FROM app_profiles p
        LEFT JOIN location_latest l ON l.user_id = p.id
        LEFT JOIN work_sessions s ON s.user_id = p.id AND s.ended_at IS NULL
        """;

    private LivePosition row(java.sql.ResultSet rs, Map<UUID, List<String>> roleMap, OffsetDateTime now) throws java.sql.SQLException {
        UUID id = rs.getObject("id", UUID.class);
        boolean open = rs.getObject("session_id") != null;
        OffsetDateTime at = rs.getObject("recorded_at", OffsetDateTime.class);
        String module = open ? rs.getString("s_module") : rs.getString("l_module");
        Long trip = open ? (Long) rs.getObject("s_trip", Long.class) : (Long) rs.getObject("l_trip", Long.class);
        Double lat = rs.getObject("lat") == null ? null : rs.getDouble("lat");
        Double lon = rs.getObject("lon") == null ? null : rs.getDouble("lon");
        Float acc = rs.getObject("accuracy_m") == null ? null : rs.getFloat("accuracy_m");
        Float spd = rs.getObject("speed_kmh") == null ? null : rs.getFloat("speed_kmh");
        Short bat = rs.getObject("battery_pct") == null ? null : rs.getShort("battery_pct");
        return new LivePosition(id, rs.getString("display_name"), rs.getString("display_id"), rs.getString("state_code"),
            roleMap.getOrDefault(id, List.of()), module, trip, lat, lon, acc, spd, bat, at, open,
            rs.getObject("started_at", OffsetDateTime.class), settings.freshness(at, open, now).name());
    }

    /** The caller's own sharing status (the app shows it on the home screen). */
    @GetMapping("/location/me")
    public LivePosition mine(@AuthenticationPrincipal Jwt jwt) {
        OffsetDateTime now = OffsetDateTime.now(ZoneOffset.UTC);
        return jdbc.query(LIVE_SQL + " WHERE p.id = ?", (rs, n) -> row(rs, Map.of(), now), me(jwt))
            .stream().findFirst().orElseThrow(() -> ApiException.notFound("Profile", me(jwt)));
    }

    /**
     * Everyone who is sharing or recently shared a location. Field workers are limited to the
     * manager's zones (admins see all). Truck drivers are visible to all ops staff, matching the
     * TMS rule that ops see every trip.
     */
    @GetMapping("/location/live")
    @PreAuthorize("@roleAuthorization.hasAny(authentication, 'ADMIN', 'MANAGER', 'OPERATIONS')")
    public Map<String, Object> live(@RequestParam(required = false) String state,
                                    @RequestParam(required = false) String module,
                                    Authentication authentication) {
        AreaScope scope = areas.resolveScope(authentication, state);
        OffsetDateTime now = OffsetDateTime.now(ZoneOffset.UTC);
        Map<UUID, List<String>> roleMap = new java.util.HashMap<>();
        jdbc.query("SELECT user_id, role FROM app_role_assignments WHERE role IN ('FIELD_WORKER','EMPLOYEE','DRIVER')",
            rs -> { roleMap.computeIfAbsent(rs.getObject("user_id", UUID.class), k -> new ArrayList<>()).add(rs.getString("role")); });

        List<LivePosition> rows = jdbc.query(LIVE_SQL + """
             WHERE (l.user_id IS NOT NULL OR s.id IS NOT NULL)
               AND (l.recorded_at IS NULL OR l.recorded_at > ? OR s.id IS NOT NULL)
             ORDER BY p.display_name
            """, (rs, n) -> row(rs, roleMap, now), now.minusDays(1));

        // Managers see their own team only (workers mapped to them by location), plus drivers.
        java.util.Set<UUID> team = scope.isAdmin() ? java.util.Set.of() : new java.util.HashSet<>(jdbc.query(
            "SELECT id FROM app_profiles WHERE manager_id = ?", (rs, n) -> rs.getObject(1, UUID.class), scope.actorId()));

        List<LivePosition> visible = new ArrayList<>();
        for (LivePosition p : rows) {
            boolean driver = p.roles().contains("DRIVER");
            if (module != null && !module.isBlank() && !module.equalsIgnoreCase(p.module())) continue;
            if (!scope.isAdmin() && !driver && !team.contains(p.userId())) continue;
            if (scope.isAdmin() && scope.stateCode() != null && !driver && !scope.stateCode().equalsIgnoreCase(p.stateCode())) continue;
            visible.add(p);
        }
        return Map.of("generatedAt", now, "freshMinutes", settings.freshMinutes(),
            "offlineMinutes", settings.offlineMinutes(), "positions", visible);
    }
}
