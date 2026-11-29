package com.chasehorse.platform.access;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.List;
import java.util.UUID;
import org.springframework.http.MediaType;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.filter.OncePerRequestFilter;

import com.chasehorse.platform.access.ModuleAccessService.Module;

/**
 * Blocks EMS or TMS endpoints for a signed-in user whose module the admin switched off.
 * Shared endpoints (profile, notifications, support, devices, sessions, location) stay open so
 * the user can still see their account and why a module is unavailable.
 *
 * <p>Created by {@code SecurityConfig} (not a component) so it runs exactly once, after the JWT
 * has been authenticated.
 */
public class ModuleAccessFilter extends OncePerRequestFilter {
    private static final List<String> EMS_PREFIXES = List.of(
        "/api/v1/tasks", "/api/v1/evidence", "/api/v1/approvals", "/api/v1/wallets",
        "/api/v1/checklist-templates", "/api/v1/customers", "/api/v1/dashboard", "/api/v1/employees",
        "/api/v1/areas", "/api/v1/admin/managers");
    private static final List<String> TMS_PREFIXES = List.of("/api/v1/tms/");

    private final ModuleAccessService access;

    public ModuleAccessFilter(ModuleAccessService access) {
        this.access = access;
    }

    public static Module moduleFor(String path) {
        if (path == null) return null;
        for (String p : TMS_PREFIXES) if (path.startsWith(p)) return Module.TMS;
        for (String p : EMS_PREFIXES) if (path.equals(p) || path.startsWith(p + "/")) return Module.EMS;
        return null;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
        throws ServletException, IOException {
        Module module = moduleFor(request.getRequestURI());
        var auth = SecurityContextHolder.getContext().getAuthentication();
        if (module != null && auth instanceof JwtAuthenticationToken jwt && jwt.getToken().getSubject() != null) {
            UUID userId;
            try {
                userId = UUID.fromString(jwt.getToken().getSubject());
            } catch (IllegalArgumentException e) {
                userId = null;
            }
            if (userId != null && !access.isEnabled(userId, module)) {
                response.setStatus(HttpServletResponse.SC_FORBIDDEN);
                response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                response.getWriter().write("{\"status\":403,\"error\":\"Forbidden\",\"code\":\"MODULE_DISABLED\","
                    + "\"module\":\"" + module.name() + "\",\"message\":\"Your " + module.name()
                    + " access is switched off. Ask a platform admin if you need it.\"}");
                return;
            }
        }
        chain.doFilter(request, response);
    }
}
