package com.chasehorse.accounts;

import com.chasehorse.common.ApiException;
import java.util.List;
import java.util.Locale;

/**
 * Kinds of account Admin can create, the roles each one gets, and whether Admin may let an
 * operations manager create it. Staff and admin accounts are always Admin-only.
 */
public enum AccountType {
    FIELD_WORKER("On-field staff", List.of("EMPLOYEE", "FIELD_WORKER"), true),
    PARTNER("Partner", List.of("PARTNER"), true),
    CUSTOMER("Customer", List.of("CUSTOMER"), true),
    DRIVER("Driver", List.of("DRIVER"), true),
    OPERATIONS("Operations manager", List.of("OPERATIONS"), false),
    ENQUIRY_MANAGER("Enquiry manager", List.of("ENQUIRY_MANAGER"), false),
    ADMIN("Admin", List.of("ADMIN"), false);

    private final String label;
    private final List<String> roles;
    private final boolean delegable;

    AccountType(String label, List<String> roles, boolean delegable) {
        this.label = label;
        this.roles = roles;
        this.delegable = delegable;
    }

    public String label() { return label; }
    public List<String> roles() { return roles; }
    /** True when Admin may allow operations managers to create this type. */
    public boolean delegable() { return delegable; }

    public static AccountType parse(String raw) {
        if (raw == null || raw.isBlank()) throw ApiException.badRequest("Choose the type of account");
        try {
            return valueOf(raw.trim().toUpperCase(Locale.ROOT).replace('-', '_').replace(' ', '_'));
        } catch (IllegalArgumentException e) {
            throw ApiException.badRequest("Unknown account type: " + raw);
        }
    }
}
