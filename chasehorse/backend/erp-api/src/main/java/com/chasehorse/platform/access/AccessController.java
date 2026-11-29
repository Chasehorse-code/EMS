package com.chasehorse.platform.access;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import com.chasehorse.area.AreaScopeService;
import com.chasehorse.auth.RoleAuthorization;
import com.chasehorse.platform.access.ModuleAccessService.Module;

/**
 * What the signed-in user may use (for the UI), and the admin screen that switches EMS / TMS
 * on or off per user with a mandatory, audited reason.
 */
@RestController
@RequestMapping("/api/v1")
public class AccessController {
    private final JdbcTemplate jdbc;
    private final ModuleAccessService access;
    private final RoleAuthorization roles;
    private final AreaScopeService areas;

    public AccessController(JdbcTemplate jdbc, ModuleAccessService access, RoleAuthorization roles, AreaScopeService areas) {
        this.jdbc = jdbc;
        this.access = access;
        this.roles = roles;
        this.areas = areas;
    }

    public record DeviceSummary(UUID id, String status, String label, OffsetDateTime createdAt) {}
    public record MyAccess(UUID userId, String accountStatus, List<String> roles, Map<Module, Boolean> modules,
                           String tmsRole, List<String> zones, DeviceSummary approvedDevice, int pendingDevices) {}

    @GetMapping("/me/access")
    public MyAccess myAccess(@AuthenticationPrincipal Jwt jwt) {
        UUID me = UUID.fromString(jwt.getSubject());
        String status = jdbc.query("SELECT account_status FROM app_profiles WHERE id = ?",
            (rs, n) -> java.util.Optional.ofNullable(rs.getString(1)), me).stream().findFirst().flatMap(o -> o).orElse("PENDING");
        List<String> myRoles = roles.getRoles(me.toString());
        DeviceSummary device = jdbc.query("""
            SELECT id, status, label, created_at FROM devices WHERE user_id = ? AND status = 'APPROVED'
            """, (rs, n) -> new DeviceSummary(rs.getObject("id", UUID.class), rs.getString("status"),
                rs.getString("label"), rs.getObject("created_at", OffsetDateTime.class)), me)
            .stream().findFirst().orElse(null);
        Integer pending = jdbc.queryForObject(
            "SELECT COUNT(*) FROM devices WHERE user_id = ? AND status = 'PENDING'", Integer.class, me);
        return new MyAccess(me, status, myRoles, access.modulesOf(me), access.tmsRole(me),
            areas.getManagerAssignedStates(me), device, pending == null ? 0 : pending);
    }

    public record UserModules(UUID userId, String name, String email, String displayId, String accountStatus,
                              List<String> roles, boolean ems, boolean tms, String lastReason,
                              OffsetDateTime lastChangedAt) {}

    @GetMapping("/admin/module-access")
    @PreAuthorize("@roleAuthorization.hasAny(authentication, 'ADMIN')")
    public List<UserModules> list(@RequestParam(required = false) String search) {
        StringBuilder sql = new StringBuilder("""
            SELECT p.id, p.display_name, p.email, p.display_id, p.account_status,
                   (SELECT m.enabled FROM user_module_access m WHERE m.user_id = p.id AND m.module = 'EMS') AS ems,
                   (SELECT m.enabled FROM user_module_access m WHERE m.user_id = p.id AND m.module = 'TMS') AS tms,
                   (SELECT m.reason FROM user_module_access m WHERE m.user_id = p.id ORDER BY m.updated_at DESC LIMIT 1) AS last_reason,
                   (SELECT MAX(m.updated_at) FROM user_module_access m WHERE m.user_id = p.id) AS last_changed
            FROM app_profiles p WHERE 1 = 1
            """);
        List<Object> params = new ArrayList<>();
        if (search != null && !search.isBlank()) {
            String term = "%" + search.trim().toLowerCase() + "%";
            sql.append(" AND (LOWER(p.display_name) LIKE ? OR LOWER(p.email) LIKE ? OR LOWER(COALESCE(p.display_id, '')) LIKE ?)");
            params.add(term);
            params.add(term);
            params.add(term);
        }
        sql.append(" ORDER BY p.display_name ASC LIMIT 500");
        Map<UUID, List<String>> rolesByUser = new java.util.HashMap<>();
        jdbc.query("SELECT user_id, role FROM app_role_assignments", rs -> {
            rolesByUser.computeIfAbsent(rs.getObject("user_id", UUID.class), k -> new ArrayList<>()).add(rs.getString("role"));
        });
        return jdbc.query(sql.toString(), (rs, n) -> {
            UUID id = rs.getObject("id", UUID.class);
            List<String> userRoles = rolesByUser.getOrDefault(id, List.of());
            boolean admin = userRoles.stream().anyMatch(r -> r.equalsIgnoreCase("ADMIN"));
            Object ems = rs.getObject("ems");
            Object tms = rs.getObject("tms");
            return new UserModules(id, rs.getString("display_name"), rs.getString("email"), rs.getString("display_id"),
                rs.getString("account_status"), userRoles,
                admin || ems == null || Boolean.TRUE.equals(ems), admin || tms == null || Boolean.TRUE.equals(tms),
                rs.getString("last_reason"), rs.getObject("last_changed", OffsetDateTime.class));
        }, params.toArray());
    }

    public record SetModuleRequest(Boolean enabled, String reason) {}

    @PutMapping("/admin/users/{userId}/modules/{module}")
    @PreAuthorize("@roleAuthorization.hasAny(authentication, 'ADMIN')")
    public ModuleAccessService.ChangeResult set(@PathVariable UUID userId, @PathVariable String module,
                                                @RequestBody SetModuleRequest body, @AuthenticationPrincipal Jwt jwt) {
        if (body == null || body.enabled() == null) {
            throw com.chasehorse.common.ApiException.badRequest("Say whether the module is enabled (true/false)");
        }
        return access.setEnabled(UUID.fromString(jwt.getSubject()), userId, ModuleAccessService.parse(module),
            body.enabled(), body.reason());
    }
}
