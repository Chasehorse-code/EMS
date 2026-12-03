package com.chasehorse.accounts;

import com.chasehorse.common.ApiException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

/**
 * Supabase Auth admin API (generate_link) with the project's secret key. The key stays on the
 * server (SUPABASE_SECRET_KEY on Render); without it, account creation answers with a clear 503.
 */
@Service
public class SupabaseAuthAdmin implements AuthAdmin {

    private static final Logger log = LoggerFactory.getLogger(SupabaseAuthAdmin.class);

    private final String baseUrl;
    private final String secretKey;
    private final ObjectMapper json = new ObjectMapper();
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();

    public SupabaseAuthAdmin(
        @Value("${SUPABASE_URL:}") String supabaseUrl,
        @Value("${SUPABASE_JWT_ISSUER:https://phxybimufcrsnxfepiuz.supabase.co/auth/v1}") String issuer,
        @Value("${SUPABASE_SECRET_KEY:${SUPABASE_SERVICE_ROLE_KEY:}}") String secretKey
    ) {
        String base = supabaseUrl != null && !supabaseUrl.isBlank() ? supabaseUrl : issuer.replaceFirst("/auth/v1/?$", "");
        this.baseUrl = base.replaceAll("/+$", "");
        this.secretKey = secretKey == null ? "" : secretKey.trim();
    }

    @Override
    public boolean isConfigured() {
        return !secretKey.isEmpty();
    }

    @Override
    public Link invite(String email, Map<String, Object> metadata) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("type", "invite");
        body.put("email", email);
        body.put("data", metadata);
        return generate(body, "invite");
    }

    @Override
    public Link passwordLink(String email) {
        return generate(Map.of("type", "recovery", "email", email), "recovery");
    }

    @Override
    public Link magicLink(String email) {
        return generate(Map.of("type", "magiclink", "email", email), "magiclink");
    }

    private Link generate(Map<String, Object> body, String type) {
        if (secretKey.isEmpty()) {
            throw new ApiException(org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE, "Account creation is not set up yet: add the Supabase secret key (SUPABASE_SECRET_KEY) to the API server.");
        }
        try {
            HttpRequest request = HttpRequest.newBuilder(URI.create(baseUrl + "/auth/v1/admin/generate_link"))
                .timeout(Duration.ofSeconds(20))
                .header("apikey", secretKey)
                .header("Authorization", "Bearer " + secretKey)
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body)))
                .build();
            HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
            JsonNode node = response.body() == null || response.body().isBlank() ? json.createObjectNode() : json.readTree(response.body());
            if (response.statusCode() >= 400) {
                String code = node.path("error_code").asText(node.path("code").asText(""));
                String message = node.path("msg").asText(node.path("message").asText(node.path("error_description").asText("")));
                if (response.statusCode() == 422 && (code.contains("email_exists") || message.toLowerCase().contains("already been registered"))) {
                    throw ApiException.conflict("An account with this e-mail already exists.");
                }
                log.warn("Supabase generate_link failed: {} {} {}", response.statusCode(), code, message);
                throw new ApiException(org.springframework.http.HttpStatus.BAD_GATEWAY, "Could not create the sign-in account: " + (message.isBlank() ? "auth service error " + response.statusCode() : message));
            }
            // GoTrue returns the user fields and the link properties side by side.
            JsonNode props = node.has("properties") ? node.path("properties") : node;
            String hashed = props.path("hashed_token").asText("");
            String id = node.has("user") ? node.path("user").path("id").asText("") : node.path("id").asText("");
            if (hashed.isBlank() || id.isBlank()) {
                throw new ApiException(org.springframework.http.HttpStatus.BAD_GATEWAY, "The auth service did not return a sign-in link.");
            }
            return new Link(UUID.fromString(id), hashed, props.path("verification_type").asText(type));
        } catch (ApiException e) {
            throw e;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new ApiException(org.springframework.http.HttpStatus.BAD_GATEWAY, "The auth service did not answer.");
        } catch (Exception e) {
            log.warn("Supabase generate_link error: {}", e.toString());
            throw new ApiException(org.springframework.http.HttpStatus.BAD_GATEWAY, "The auth service did not answer.");
        }
    }
}
