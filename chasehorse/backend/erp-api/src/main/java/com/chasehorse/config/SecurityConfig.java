package com.chasehorse.config;

import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtDecoders;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

@Configuration
public class SecurityConfig {
    @Bean
    SecurityFilterChain apiSecurity(
        HttpSecurity http,
        org.springframework.beans.factory.ObjectProvider<com.chasehorse.platform.access.ModuleAccessService> moduleAccess
    ) throws Exception {
        var access = moduleAccess.getIfAvailable();
        if (access != null) {
            // EMS / TMS module switches, checked after the JWT is authenticated.
            http.addFilterAfter(new com.chasehorse.platform.access.ModuleAccessFilter(access),
                org.springframework.security.oauth2.server.resource.web.authentication.BearerTokenAuthenticationFilter.class);
        }
        return http
            .cors(Customizer.withDefaults())
            .csrf(csrf -> csrf.disable())
            .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(auth -> auth
                .requestMatchers(
                    "/api/v1/health",
                    "/actuator/health",
                    "/actuator/health/**",
                    "/error",
                    "/api/v1/partners/register",
                    "/api/v1/partners/status/**"
                ).permitAll()
                // Website forms: e-mail code, verification and submission (no login; rate-limited and
                // protected by e-mail ownership verification). POST only.
                .requestMatchers(org.springframework.http.HttpMethod.POST, "/api/v1/public/enquiries", "/api/v1/public/enquiries/**")
                .permitAll()
                // Public OTP config and verification / passwordless login OTP endpoints.
                .requestMatchers(org.springframework.http.HttpMethod.GET, "/api/v1/public/otp/config")
                .permitAll()
                // Live Market data for the website (read-only snapshot; the upstream API key stays server-side).
                .requestMatchers(org.springframework.http.HttpMethod.GET, "/api/v1/public/market/**")
                .permitAll()
                .requestMatchers(org.springframework.http.HttpMethod.POST, "/api/v1/public/otp/**", "/api/v1/public/auth/otp/**")
                .permitAll()
                // "Forgot password": always answers the same, whether or not the address has an account.
                .requestMatchers(org.springframework.http.HttpMethod.POST, "/api/v1/public/password-reset")
                .permitAll()
                // Live Freight Tracking access: requires a verified-e-mail token from the OTP step.
                .requestMatchers(org.springframework.http.HttpMethod.POST, "/api/v1/public/tracking-access")
                .permitAll()
                .anyRequest().authenticated())
            .oauth2ResourceServer(oauth -> oauth.jwt(Customizer.withDefaults()))
            .build();
    }

    @Bean
    CorsConfigurationSource corsConfigurationSource(
        @Value("${CORS_ALLOWED_ORIGINS:http://localhost:5173,http://localhost:3000,http://localhost:8081,http://localhost:8082,http://localhost:8083,http://localhost:8084,http://localhost:8085,http://localhost:19000,http://localhost:19006,http://127.0.0.1:5173}") String allowedOriginsStr,
        // Production web addresses live here (not only in CORS_ALLOWED_ORIGINS, which Render overrides),
        // so the live site keeps working whatever that variable is set to.
        @Value("${CORS_ALLOWED_ORIGIN_PATTERNS:https://chasehorse*.vercel.app,https://ems-eta-nine.vercel.app,https://chasehorse.com,https://www.chasehorse.com}") String allowedOriginPatternsStr
    ) {
        CorsConfiguration config = new CorsConfiguration();
        java.util.List<String> origins = java.util.Arrays.stream(allowedOriginsStr.split(","))
            .map(String::trim)
            .filter(s -> !s.isBlank())
            .toList();

        // Enforce safe origin allowlist: Never allow wildcard '*' with credentials
        boolean hasWildcard = origins.stream().anyMatch(o -> o.equals("*"));
        if (hasWildcard) {
            config.setAllowedOriginPatterns(List.of("*"));
            config.setAllowCredentials(false);
        } else {
            config.setAllowedOrigins(origins);
            // Also allow Vercel preview deployment URL patterns
            java.util.List<String> patterns = java.util.Arrays.stream(allowedOriginPatternsStr.split(","))
                .map(String::trim)
                .filter(s -> !s.isBlank())
                .toList();
            if (!patterns.isEmpty()) {
                config.setAllowedOriginPatterns(patterns);
            }
            config.setAllowCredentials(true);
        }

        config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        config.setAllowedHeaders(List.of("Authorization", "Content-Type", "Accept", "X-Requested-With", "Origin", "Access-Control-Request-Method", "Access-Control-Request-Headers"));
        config.setExposedHeaders(List.of("Authorization", "Content-Disposition"));
        config.setMaxAge(3600L);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", config);
        return source;
    }

    @Bean
    JwtDecoder jwtDecoder(@Value("${SUPABASE_JWT_ISSUER:https://phxybimufcrsnxfepiuz.supabase.co/auth/v1}") String issuer) {
        return JwtDecoders.fromIssuerLocation(issuer);
    }
}