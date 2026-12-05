package com.chasehorse.market;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.concurrent.atomic.AtomicReference;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

/**
 * Background clock for the website's Live Market pages. Every minute (configurable) it pulls city
 * diesel prices from API Mitra (https://api.apimitra.in/fuel) with the server-only key and keeps the
 * latest snapshot in memory. The browser never sees the key: it reads the snapshot from
 * {@code GET /api/v1/public/market/fuel}. If a refresh fails the last good snapshot is kept.
 */
@Service
public class FuelPriceService {
    private static final Logger log = LoggerFactory.getLogger(FuelPriceService.class);

    public record CityPrice(String city, double price, Double changePct) {}

    public record FuelSnapshot(
        boolean live,
        String fuel,
        Double averagePrice,
        Double averageChangePct,
        int cityCount,
        List<CityPrice> cities,
        String sourceUpdatedAt,
        Instant fetchedAt,
        Instant checkedAt,
        String error
    ) {}

    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(8)).build();
    private final ObjectMapper json;
    private final String baseUrl;
    private final String apiKey;
    private final AtomicReference<FuelSnapshot> latest = new AtomicReference<>();

    public FuelPriceService(ObjectMapper json,
                            @Value("${chasehorse.market.fuel.base-url:https://api.apimitra.in}") String baseUrl,
                            @Value("${chasehorse.market.fuel.api-key:}") String apiKey) {
        this.json = json;
        this.baseUrl = baseUrl.replaceAll("/+$", "");
        this.apiKey = apiKey == null ? "" : apiKey.trim();
        latest.set(empty(apiKey == null || apiKey.isBlank() ? "Fuel API key is not configured" : "Not fetched yet"));
    }

    public FuelSnapshot snapshot() {
        return latest.get();
    }

    /** The clock: runs every minute by default (FUEL_REFRESH_INTERVAL, ISO-8601 duration). */
    @Scheduled(initialDelayString = "PT5S", fixedDelayString = "${chasehorse.market.fuel.refresh-interval:PT1M}")
    public void refresh() {
        if (apiKey.isBlank()) return;
        try {
            latest.set(fetch());
        } catch (Exception e) {
            String reason = e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage();
            FuelSnapshot prev = latest.get();
            if (prev != null && prev.live()) {
                // Keep showing the last good prices; just note the failed check.
                latest.set(new FuelSnapshot(true, prev.fuel(), prev.averagePrice(), prev.averageChangePct(),
                    prev.cityCount(), prev.cities(), prev.sourceUpdatedAt(), prev.fetchedAt(), Instant.now(), reason));
            } else {
                latest.set(empty(reason));
            }
            log.warn("Fuel price refresh failed: {}", reason);
        }
    }

    private FuelSnapshot fetch() throws Exception {
        HttpRequest req = HttpRequest.newBuilder(URI.create(baseUrl + "/fuel?fuel=diesel&type=city"))
            .timeout(Duration.ofSeconds(15))
            .header("x-api-key", apiKey)
            .header("Accept", "application/json")
            .GET()
            .build();
        HttpResponse<String> res = http.send(req, HttpResponse.BodyHandlers.ofString());
        JsonNode body = json.readTree(res.body());
        if (res.statusCode() != 200 || !"ok".equalsIgnoreCase(body.path("status").asText("ok"))) {
            String msg = body.path("message").asText(body.path("error").asText("HTTP " + res.statusCode()));
            throw new IllegalStateException(msg);
        }

        JsonNode rows = body.path("data");
        if (!rows.isArray()) rows = body.path("locations");
        if (!rows.isArray()) rows = body.path("results");
        if (!rows.isArray()) throw new IllegalStateException("Unexpected fuel API response");

        List<CityPrice> cities = new ArrayList<>();
        String newest = null;
        for (JsonNode row : rows) {
            JsonNode diesel = row.path("diesel");
            double price = diesel.isObject() ? diesel.path("price").asDouble(Double.NaN) : row.path("price").asDouble(Double.NaN);
            if (Double.isNaN(price) || price <= 0) continue;
            JsonNode change = diesel.path("change_pct");
            String name = row.path("location").asText(row.path("city").asText(row.path("name").asText("")));
            cities.add(new CityPrice(name, round(price), change.isNumber() || change.isTextual() ? safeDouble(change) : null));
            String updated = row.path("updated_at").asText(row.path("updated").asText(null));
            if (updated != null && (newest == null || updated.compareTo(newest) > 0)) newest = updated;
        }
        if (cities.isEmpty()) throw new IllegalStateException("Fuel API returned no diesel prices");

        cities.sort(Comparator.comparing(CityPrice::city, String.CASE_INSENSITIVE_ORDER));
        double avg = cities.stream().mapToDouble(CityPrice::price).average().orElse(0);
        var changes = cities.stream().map(CityPrice::changePct).filter(c -> c != null).mapToDouble(Double::doubleValue);
        double[] ch = changes.toArray();
        Double avgChange = ch.length == 0 ? null : round(java.util.Arrays.stream(ch).average().orElse(0));
        Instant now = Instant.now();
        return new FuelSnapshot(true, "diesel", round(avg), avgChange, cities.size(), List.copyOf(cities), newest, now, now, null);
    }

    private static Double safeDouble(JsonNode n) {
        try {
            return round(n.isNumber() ? n.asDouble() : Double.parseDouble(n.asText()));
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private static double round(double v) {
        return Math.round(v * 100.0) / 100.0;
    }

    private static FuelSnapshot empty(String error) {
        return new FuelSnapshot(false, "diesel", null, null, 0, List.of(), null, null, Instant.now(), error);
    }
}
