package com.chasehorse.platform.access;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.chasehorse.common.ApiException;
import com.chasehorse.common.AuditService;

/**
 * EMS / TMS module switches per user. A row in {@code user_module_access} is an explicit
 * override; no row means the module is enabled, so existing users keep today's access.
 * Admins always keep both modules (an admin cannot lock the platform out of itself).
 *
 * <p>Checked on every request by {@link ModuleAccessFilter} with one primary-key lookup, so a
 * revocation applies to the very next request.
 */
@Service
public class ModuleAccessService {
    public enum Module { EMS, TMS }

    private final JdbcTemplate jdbc;
    private final AuditService audit;

    public ModuleAccessService(JdbcTemplate jdbc, AuditService audit) {
        this.jdbc = jdbc;
        this.audit = audit;
    }

    public static Module parse(String module) {
        try {
            return Module.valueOf(module.trim().toUpperCase(Locale.ROOT));
        } catch (RuntimeException e) {
            throw ApiException.badRequest("Module must be EMS or TMS");
        }
    }

    public boolean isEnabled(UUID userId, Module module) {
        if (userId == null) return false;
        List<Boolean> rows = jdbc.query(
            "SELECT enabled FROM user_module_access WHERE user_id = ? AND module = ?",
            (rs, n) -> rs.getBoolean("enabled"), userId, module.name());
        if (rows.isEmpty() || rows.get(0)) return true;
        return isAdmin(userId);
    }

    public Map<Module, Boolean> modulesOf(UUID userId) {
        Map<Module, Boolean> out = new LinkedHashMap<>();
        boolean admin = isAdmin(userId);
        for (Module m : Module.values()) out.put(m, true);
        jdbc.query("SELECT module, enabled FROM user_module_access WHERE user_id = ?",
            rs -> {
                Module m = Module.valueOf(rs.getString("module"));
                out.put(m, admin || rs.getBoolean("enabled"));
            }, userId);
        return out;
    }

    /** TMS role the database functions will see (mirrors public.tms_role, kept DB-portable for tests). */
    public String tmsRole(UUID userId) {
        var rows = jdbc.query("SELECT account_status, tms_org_id FROM app_profiles WHERE id = ?",
            (rs, n) -> new Object[] { rs.getString("account_status"), rs.getObject("tms_org_id") }, userId);
        if (rows.isEmpty() || !"ACTIVE".equalsIgnoreCase((String) rows.get(0)[0])) return "pending";
        boolean hasOrg = rows.get(0)[1] != null;
        Set<String> roles = Set.copyOf(jdbc.query(
            "SELECT UPPER(role) AS role FROM app_role_assignments WHERE user_id = ?",
            (rs, n) -> rs.getString("role"), userId));
        if (roles.contains("ADMIN")) return "admin";
        if (!isEnabled(userId, Module.TMS)) return "pending";
        if (roles.contains("OPERATIONS") || roles.contains("MANAGER")) return "ops";
        if (roles.contains("VENDOR") || roles.contains("PARTNER")) return "vendor";
        if (roles.contains("CUSTOMER") || roles.contains("CLIENT")) return "client";
        if (roles.contains("DRIVER")) return "driver";
        if (roles.contains("FIELD_WORKER") || roles.contains("EMPLOYEE")) return "field";
        return "pending";
    }

    public record ChangeResult(UUID userId, String module, boolean enabled, boolean previous) {}

    @Transactional
    public ChangeResult setEnabled(UUID actorId, UUID userId, Module module, boolean enabled, String reason) {
        String why = reason == null ? "" : reason.trim();
        if (why.length() < 5) {
            throw ApiException.badRequest("Give a reason of at least 5 characters; it is kept in the audit log");
        }
        if (actorId.equals(userId)) {
            throw ApiException.badRequest("You cannot change your own module access");
        }
        Integer exists = jdbc.queryForObject("SELECT COUNT(*) FROM app_profiles WHERE id = ?", Integer.class, userId);
        if (exists == null || exists == 0) throw ApiException.notFound("User", userId);
        if (!enabled && isAdmin(userId)) {
            throw ApiException.badRequest("Platform admins always keep EMS and TMS access");
        }

        boolean previous = isEnabled(userId, module);
        int updated = jdbc.update("""
            UPDATE user_module_access SET enabled = ?, reason = ?, updated_by = ?, updated_at = now()
            WHERE user_id = ? AND module = ?
            """, enabled, why, actorId, userId, module.name());
        if (updated == 0) {
            jdbc.update("""
                INSERT INTO user_module_access (user_id, module, enabled, reason, updated_by)
                VALUES (?, ?, ?, ?, ?)
                """, userId, module.name(), enabled, why, actorId);
        }
        audit.log(actorId, enabled ? "MODULE_ACCESS_GRANTED" : "MODULE_ACCESS_REVOKED", "USER", userId,
            Map.of("module", module.name(), "before", previous, "after", enabled, "reason", why));
        return new ChangeResult(userId, module.name(), enabled, previous);
    }

    private boolean isAdmin(UUID userId) {
        Integer n = jdbc.queryForObject(
            "SELECT COUNT(*) FROM app_role_assignments WHERE user_id = ? AND UPPER(role) = 'ADMIN'",
            Integer.class, userId);
        return n != null && n > 0;
    }
}
