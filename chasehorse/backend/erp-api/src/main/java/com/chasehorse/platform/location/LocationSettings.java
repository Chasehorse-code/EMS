package com.chasehorse.platform.location;

import java.time.Duration;
import java.time.OffsetDateTime;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Freshness thresholds for shared locations (env-configurable). A position is never shown as
 * live once it is older than {@code freshMinutes}.
 */
@Component
public class LocationSettings {
    public enum Freshness { FRESH, STALE, OFFLINE, UNKNOWN }

    private final int freshMinutes;
    private final int offlineMinutes;
    private final int maxAccuracyM;
    private final int maxSpeedKmh;
    private final int sessionTimeoutHours;

    public LocationSettings(
        @Value("${chasehorse.location.fresh-minutes:10}") int freshMinutes,
        @Value("${chasehorse.location.offline-minutes:30}") int offlineMinutes,
        @Value("${chasehorse.location.max-accuracy-m:100}") int maxAccuracyM,
        @Value("${chasehorse.location.max-speed-kmh:200}") int maxSpeedKmh,
        @Value("${chasehorse.location.session-timeout-hours:24}") int sessionTimeoutHours
    ) {
        this.freshMinutes = freshMinutes;
        this.offlineMinutes = Math.max(offlineMinutes, freshMinutes + 1);
        this.maxAccuracyM = maxAccuracyM;
        this.maxSpeedKmh = maxSpeedKmh;
        this.sessionTimeoutHours = sessionTimeoutHours;
    }

    public static LocationSettings defaults() {
        return new LocationSettings(10, 30, 100, 200, 24);
    }

    public int freshMinutes() { return freshMinutes; }
    public int offlineMinutes() { return offlineMinutes; }
    public int maxAccuracyM() { return maxAccuracyM; }
    public int maxSpeedKmh() { return maxSpeedKmh; }
    public int sessionTimeoutHours() { return sessionTimeoutHours; }

    /** UNKNOWN: no point; OFFLINE: session closed or older than the offline threshold. */
    public Freshness freshness(OffsetDateTime recordedAt, boolean sessionOpen, OffsetDateTime now) {
        if (recordedAt == null) return Freshness.UNKNOWN;
        long ageMin = Duration.between(recordedAt, now).toMinutes();
        if (!sessionOpen || ageMin > offlineMinutes) return Freshness.OFFLINE;
        if (ageMin > freshMinutes) return Freshness.STALE;
        return Freshness.FRESH;
    }
}
