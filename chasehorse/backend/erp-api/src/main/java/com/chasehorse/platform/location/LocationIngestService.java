package com.chasehorse.platform.location;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.chasehorse.common.ApiException;

/**
 * Stores a batch of positions from an approved phone.
 *
 * <p>Safe to resend: (device, seq) is the dedupe key, so an offline queue can upload the same
 * points twice without duplicates. Suspicious points (mock provider, poor accuracy, impossible
 * jumps) are stored with flags for audit but never become the "latest" position.
 */
@Service
public class LocationIngestService {
    private static final Logger log = LoggerFactory.getLogger(LocationIngestService.class);
    public static final int MAX_POINTS = 500;

    private final JdbcTemplate jdbc;
    private final WorkSessionService sessions;
    private final LocationSettings settings;

    public LocationIngestService(JdbcTemplate jdbc, WorkSessionService sessions, LocationSettings settings) {
        this.jdbc = jdbc;
        this.sessions = sessions;
        this.settings = settings;
    }

    public record Point(Long seq, Double lat, Double lon, Double accuracyM, Double speedKmh, Integer batteryPct,
                        Long recordedAtMs, Boolean mock) {}

    public record Batch(UUID sessionId, List<Point> points) {}

    /** acceptedUpTo: the app may delete its queued points with seq <= this value. */
    public record Result(long acceptedUpTo, int stored, int duplicates, int flagged, int rejected,
                         String freshness, String tripUpdate) {}

    @Transactional
    public Result ingest(UUID userId, UUID deviceId, Batch batch) {
        if (batch == null || batch.sessionId() == null) throw ApiException.badRequest("sessionId is required");
        List<Point> points = batch.points() == null ? List.of() : batch.points();
        if (points.size() > MAX_POINTS) throw ApiException.badRequest("Send at most " + MAX_POINTS + " points per batch");

        WorkSessionService.Session session = sessions.get(batch.sessionId());
        if (!session.userId().equals(userId) || !session.deviceId().equals(deviceId)) {
            throw ApiException.notFound("Session", batch.sessionId());
        }
        OffsetDateTime now = OffsetDateTime.now(ZoneOffset.UTC);
        OffsetDateTime earliest = session.startedAt().minusMinutes(5);
        OffsetDateTime latestAllowed = session.endedAt() != null ? session.endedAt().plusMinutes(2) : now.plusMinutes(2);

        List<Point> ordered = new ArrayList<>(points);
        ordered.removeIf(p -> p == null || p.seq() == null || p.recordedAtMs() == null);
        ordered.sort(Comparator.comparing(Point::recordedAtMs).thenComparing(Point::seq));

        Prev prev = latestGood(userId);
        long acceptedUpTo = -1;
        int stored = 0, duplicates = 0, flagged = 0, rejected = points.size() - ordered.size();
        Point newestGood = null;
        OffsetDateTime newestGoodAt = null;
        List<Object[]> tmsPoints = new ArrayList<>();

        for (Point p : ordered) {
            acceptedUpTo = Math.max(acceptedUpTo, p.seq());
            OffsetDateTime at = OffsetDateTime.ofInstant(Instant.ofEpochMilli(p.recordedAtMs()), ZoneOffset.UTC);
            if (p.seq() < 0 || p.lat() == null || p.lon() == null || Math.abs(p.lat()) > 90 || Math.abs(p.lon()) > 180
                || at.isBefore(earliest) || at.isAfter(latestAllowed)) {
                rejected++;
                continue;
            }
            List<String> flags = new ArrayList<>();
            if (Boolean.TRUE.equals(p.mock())) flags.add("MOCK");
            if (p.accuracyM() == null || p.accuracyM() > settings.maxAccuracyM()) flags.add("LOW_ACCURACY");
            if (prev != null && at.isAfter(prev.at())) {
                double km = haversineKm(prev.lat(), prev.lon(), p.lat(), p.lon());
                double hours = (at.toInstant().toEpochMilli() - prev.at().toInstant().toEpochMilli()) / 3_600_000.0;
                if (km > 1.0 && hours > 0 && km / hours > settings.maxSpeedKmh()) flags.add("JUMP");
            }
            String flagText = flags.isEmpty() ? null : String.join(",", flags);

            int inserted = jdbc.update("""
                INSERT INTO location_points (device_id, seq, session_id, user_id, lat, lon, accuracy_m, speed_kmh,
                                             battery_pct, flags, recorded_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT DO NOTHING
                """, deviceId, p.seq(), session.id(), userId, p.lat(), p.lon(), toFloat(p.accuracyM()),
                toFloat(p.speedKmh()), p.batteryPct() == null ? null : p.batteryPct().shortValue(), flagText, at);
            if (inserted == 0) {
                duplicates++;
                continue;
            }
            stored++;
            if (flagText != null) {
                flagged++;
                continue;
            }
            prev = new Prev(p.lat(), p.lon(), at);
            if (newestGoodAt == null || at.isAfter(newestGoodAt)) {
                newestGood = p;
                newestGoodAt = at;
            }
            if ("TMS".equals(session.module()) && session.tripId() != null) {
                tmsPoints.add(new Object[] { p, at });
            }
        }

        String tripUpdate = null;
        if (newestGood != null) {
            upsertLatest(userId, session, deviceId, newestGood, newestGoodAt);
            if ("EMS".equals(session.module())) {
                // Feeds the existing 100 km task discovery, which reads the profile's fresh location.
                jdbc.update("""
                    UPDATE app_profiles SET current_lat = ?, current_lng = ?, location_updated_at = ?
                    WHERE id = ? AND (location_updated_at IS NULL OR location_updated_at < ?)
                    """, BigDecimal.valueOf(newestGood.lat()), BigDecimal.valueOf(newestGood.lon()), newestGoodAt,
                    userId, newestGoodAt);
            }
            if (session.interruptedAt() != null) {
                jdbc.update("UPDATE work_sessions SET interrupted_at = NULL WHERE id = ?", session.id());
            }
        }
        for (Object[] tp : tmsPoints) {
            Point p = (Point) tp[0];
            tripUpdate = jdbc.queryForObject("SELECT tms_apply_ping(?, ?, ?, ?, ?, ?, 'app')", String.class,
                session.tripId(), p.lat(), p.lon(), toDecimal(p.speedKmh()), toDecimal(p.accuracyM()), tp[1]);
        }

        LocationSettings.Freshness freshness = settings.freshness(
            newestGoodAt != null ? newestGoodAt : latestRecordedAt(userId), session.open(), now);
        if (stored > 0 || rejected > 0) {
            log.debug("Location batch user={} stored={} dup={} flagged={} rejected={}", userId, stored, duplicates, flagged, rejected);
        }
        return new Result(acceptedUpTo, stored, duplicates, flagged, rejected, freshness.name(), tripUpdate);
    }

    private record Prev(double lat, double lon, OffsetDateTime at) {}

    private Prev latestGood(UUID userId) {
        return jdbc.query("SELECT lat, lon, recorded_at FROM location_latest WHERE user_id = ?",
            (rs, n) -> new Prev(rs.getDouble("lat"), rs.getDouble("lon"), rs.getObject("recorded_at", OffsetDateTime.class)),
            userId).stream().findFirst().orElse(null);
    }

    private OffsetDateTime latestRecordedAt(UUID userId) {
        Prev p = latestGood(userId);
        return p == null ? null : p.at();
    }

    private void upsertLatest(UUID userId, WorkSessionService.Session s, UUID deviceId, Point p, OffsetDateTime at) {
        Object[] args = { s.id(), deviceId, s.tripId(), s.module(), p.lat(), p.lon(), toFloat(p.accuracyM()),
            toFloat(p.speedKmh()), p.batteryPct() == null ? null : p.batteryPct().shortValue(), at };
        int updated = jdbc.update("""
            UPDATE location_latest SET session_id = ?, device_id = ?, trip_id = ?, module = ?, lat = ?, lon = ?,
                   accuracy_m = ?, speed_kmh = ?, battery_pct = ?, recorded_at = ?, received_at = now()
            WHERE user_id = ? AND recorded_at < ?
            """, concat(args, userId, at));
        if (updated > 0) return;
        Integer exists = jdbc.queryForObject("SELECT COUNT(*) FROM location_latest WHERE user_id = ?", Integer.class, userId);
        if (exists != null && exists > 0) return; // stored position is newer
        try {
            jdbc.update("""
                INSERT INTO location_latest (session_id, device_id, trip_id, module, lat, lon, accuracy_m, speed_kmh,
                                             battery_pct, recorded_at, user_id)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, concat(args, userId));
        } catch (DuplicateKeyException race) {
            jdbc.update("""
                UPDATE location_latest SET session_id = ?, device_id = ?, trip_id = ?, module = ?, lat = ?, lon = ?,
                       accuracy_m = ?, speed_kmh = ?, battery_pct = ?, recorded_at = ?, received_at = now()
                WHERE user_id = ? AND recorded_at < ?
                """, concat(args, userId, at));
        }
    }

    private static Object[] concat(Object[] a, Object... b) {
        Object[] out = new Object[a.length + b.length];
        System.arraycopy(a, 0, out, 0, a.length);
        System.arraycopy(b, 0, out, a.length, b.length);
        return out;
    }

    static double haversineKm(double lat1, double lon1, double lat2, double lon2) {
        double dLat = Math.toRadians(lat2 - lat1);
        double dLon = Math.toRadians(lon2 - lon1);
        double a = Math.pow(Math.sin(dLat / 2), 2)
            + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2)) * Math.pow(Math.sin(dLon / 2), 2);
        return 2 * 6371.0 * Math.asin(Math.min(1.0, Math.sqrt(a)));
    }

    private static Float toFloat(Double d) {
        return d == null ? null : d.floatValue();
    }

    private static BigDecimal toDecimal(Double d) {
        return d == null ? null : BigDecimal.valueOf(d);
    }
}
