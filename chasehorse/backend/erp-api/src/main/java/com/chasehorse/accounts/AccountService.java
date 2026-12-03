package com.chasehorse.accounts;

import com.chasehorse.area.ZoneOwnershipService;
import com.chasehorse.auth.RoleAuthorization;
import com.chasehorse.common.ApiException;
import com.chasehorse.common.AuditService;
import com.chasehorse.common.IdGeneratorService;
import com.chasehorse.mail.EmailLayout;
import com.chasehorse.mail.EmailMessage;
import com.chasehorse.mail.EmailOutbox;
import com.chasehorse.mail.MailSettings;
import java.math.BigDecimal;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.EnumSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Accounts are created only by Admin, or by an operations manager for the types Admin allowed them.
 * The person gets an e-mail with a one-time "Set your password" link; no password is ever e-mailed.
 */
@Service
public class AccountService {

    private static final Pattern EMAIL = Pattern.compile("^[^@\\s]{1,64}@[^@\\s]+\\.[^@\\s]{2,}$");
    private static final Pattern PHONE = Pattern.compile("^[+0-9 ()-]{6,30}$");

    private final JdbcTemplate jdbc;
    private final RoleAuthorization roles;
    private final AuthAdmin authAdmin;
    private final EmailOutbox outbox;
    private final MailSettings mail;
    private final AuditService audit;
    private final ZoneOwnershipService zones;
    private final IdGeneratorService idGenerator;

    public AccountService(JdbcTemplate jdbc, RoleAuthorization roles, AuthAdmin authAdmin, EmailOutbox outbox,
                          MailSettings mail, AuditService audit) {
        this(jdbc, roles, authAdmin, outbox, mail, audit, null);
    }

    @org.springframework.beans.factory.annotation.Autowired
    public AccountService(JdbcTemplate jdbc, RoleAuthorization roles, AuthAdmin authAdmin, EmailOutbox outbox,
                          MailSettings mail, AuditService audit,
                          @org.springframework.beans.factory.annotation.Autowired(required = false) IdGeneratorService idGenerator) {
        this.jdbc = jdbc;
        this.roles = roles;
        this.authAdmin = authAdmin;
        this.outbox = outbox;
        this.mail = mail;
        this.audit = audit;
        this.zones = new ZoneOwnershipService(jdbc);
        this.idGenerator = idGenerator != null ? idGenerator : new IdGeneratorService(jdbc);
    }

    public record CreateAccountRequest(String accountType, String name, String email, String phone, String company,
                                       String stateCode, String zonePlace, String zoneDistrict, Double zoneLat, Double zoneLng) {}

    public record AccountView(UUID userId, String displayId, String name, String email, String phone, String company,
                              String accountType, String typeLabel, String status, String invitedByName,
                              OffsetDateTime invitedAt, OffsetDateTime lastSentAt, int sendCount) {}

    public record TypeOption(String type, String label) {}

    public record ManagerPermission(UUID managerId, String name, String email, String displayId, List<String> allowedTypes) {}

    // ---------------------------------------------------------------- who may create what

    private boolean isAdmin(UUID actor) {
        return roles.getRoles(actor.toString()).stream().anyMatch(r -> r.equalsIgnoreCase("ADMIN"));
    }

    private boolean isManager(UUID actor) {
        return roles.getRoles(actor.toString()).stream()
            .anyMatch(r -> r.equalsIgnoreCase("MANAGER") || r.equalsIgnoreCase("OPERATIONS"));
    }

    /** Account types this person may create: everything for Admin, what Admin allowed for a manager. */
    public List<TypeOption> allowedTypes(UUID actor) {
        Set<AccountType> types = EnumSet.noneOf(AccountType.class);
        if (isAdmin(actor)) {
            types.addAll(EnumSet.allOf(AccountType.class));
        } else if (isManager(actor)) {
            types.addAll(storedPermission(actor));
        }
        return types.stream().map(t -> new TypeOption(t.name(), t.label())).toList();
    }

    private Set<AccountType> storedPermission(UUID managerId) {
        List<String> rows = jdbc.query("SELECT allowed_types FROM account_creation_permissions WHERE manager_id = ?",
            (rs, n) -> rs.getString(1), managerId);
        Set<AccountType> out = EnumSet.noneOf(AccountType.class);
        if (rows.isEmpty() || rows.get(0) == null) return out;
        for (String raw : rows.get(0).split(",")) {
            if (raw.isBlank()) continue;
            try {
                AccountType t = AccountType.valueOf(raw.trim());
                if (t.delegable()) out.add(t);
            } catch (IllegalArgumentException ignored) { /* a type removed later */ }
        }
        return out;
    }

    private void requireAllowed(UUID actor, AccountType type) {
        if (isAdmin(actor)) return;
        if (!isManager(actor)) throw ApiException.forbidden("Only admins create accounts.");
        if (!storedPermission(actor).contains(type)) {
            throw ApiException.forbidden("You are not allowed to create " + type.label().toLowerCase(Locale.ROOT)
                + " accounts. Ask an admin to allow it in Accounts → Ops manager permissions.");
        }
    }

    // ---------------------------------------------------------------- create

    @Transactional
    public AccountView create(UUID actor, CreateAccountRequest req) {
        if (req == null) throw ApiException.badRequest("Fill in the account details.");
        AccountType type = AccountType.parse(req.accountType());
        requireAllowed(actor, type);

        String name = text(req.name(), "Full name", 2, 160, true);
        String email = req.email() == null ? "" : req.email().trim().toLowerCase(Locale.ROOT);
        if (email.length() > 320 || !EMAIL.matcher(email).matches()) throw ApiException.badRequest("Enter a valid e-mail address.");
        String phone = text(req.phone(), "Phone", 0, 30, false);
        if (phone != null && !PHONE.matcher(phone).matches()) throw ApiException.badRequest("Enter a valid phone number.");
        String company = text(req.company(), "Company", 0, 200, false);
        if ((type == AccountType.PARTNER || type == AccountType.CUSTOMER) && company == null) {
            throw ApiException.badRequest("Enter the company name.");
        }
        String state = text(req.stateCode(), "State", 0, 10, false);
        if (state != null) {
            state = state.toUpperCase(Locale.ROOT);
            if (jdbc.query("SELECT 1 FROM states WHERE code = ?", (rs, n) -> 1, state).isEmpty()) {
                throw ApiException.badRequest("Unknown state code: " + state);
            }
        }
        boolean hasZone = req.zoneLat() != null && req.zoneLng() != null;
        if (hasZone && !(req.zoneLat() >= 6 && req.zoneLat() <= 38 && req.zoneLng() >= 68 && req.zoneLng() <= 98)) {
            throw ApiException.badRequest("The work zone must be a place in India.");
        }
        if (type == AccountType.FIELD_WORKER && (state == null || !hasZone)) {
            throw ApiException.badRequest("Choose the field worker's work zone: it decides which tasks and manager they get.");
        }
        Integer existing = jdbc.queryForObject("SELECT COUNT(*) FROM app_profiles WHERE lower(email) = ?", Integer.class, email);
        if (existing != null && existing > 0) throw ApiException.conflict("An account with this e-mail already exists.");

        // Metadata for the profile trigger (same keys the old sign-up pages sent).
        Map<String, Object> meta = new LinkedHashMap<>();
        meta.put("full_name", name);
        if (phone != null) meta.put("phone", phone);
        if (company != null) meta.put("company_name", company);
        if (state != null) meta.put("state_code", state);
        if (hasZone) {
            if (req.zonePlace() != null) meta.put("zone_place", req.zonePlace().trim());
            if (req.zoneDistrict() != null) meta.put("zone_district", req.zoneDistrict().trim());
            meta.put("zone_lat", String.format(Locale.ROOT, "%.5f", req.zoneLat()));
            meta.put("zone_lng", String.format(Locale.ROOT, "%.5f", req.zoneLng()));
        }
        meta.put("account_type", type.name());
        meta.put("created_by_admin", true);

        AuthAdmin.Link link = authAdmin.invite(email, meta);
        UUID userId = link.userId();
        if (jdbc.query("SELECT 1 FROM app_profiles WHERE id = ?", (rs, n) -> 1, userId).isEmpty()) {
            throw ApiException.conflict("The sign-in account was created but its profile was not. Try again in a minute.");
        }

        // Roles exactly as the type says (the trigger's defaults are for self sign-up).
        jdbc.update("DELETE FROM app_role_assignments WHERE user_id = ?", userId);
        for (String role : type.roles()) {
            jdbc.update("INSERT INTO app_role_assignments (user_id, role, granted_by) VALUES (?, ?, ?)", userId, role, actor);
        }
        String displayId = idGenerator.nextAccountId(type.name());
        // Created by an admin or an allowed manager: active straight away, no approval step.
        UUID manager = type == AccountType.FIELD_WORKER && !isAdmin(actor) ? actor : null;
        jdbc.update("""
            UPDATE app_profiles SET account_status = 'ACTIVE', rejection_reason = NULL, rejected_by = NULL,
                   display_id = ?,
                   display_name = ?, phone = COALESCE(?, phone), company_name = COALESCE(?, company_name),
                   state_code = COALESCE(?, state_code),
                   zone_place = COALESCE(?, zone_place), zone_district = COALESCE(?, zone_district),
                   zone_lat = COALESCE(?, zone_lat), zone_lng = COALESCE(?, zone_lng),
                   manager_id = COALESCE(?, manager_id), updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
            """, displayId, name, phone, company, state,
            hasZone ? req.zonePlace() : null, hasZone ? req.zoneDistrict() : null,
            hasZone ? BigDecimal.valueOf(req.zoneLat()) : null, hasZone ? BigDecimal.valueOf(req.zoneLng()) : null,
            manager, userId);
        if (type == AccountType.FIELD_WORKER && manager == null) zones.mapUnassignedWorkers();
        if (type == AccountType.PARTNER || type == AccountType.CUSTOMER) {
            linkCompany(userId, type == AccountType.PARTNER ? "vendor" : "client", company, name, email, phone);
        }

        jdbc.update("""
            INSERT INTO account_invites (user_id, account_type, invited_by, invited_at, last_sent_at, send_count)
            VALUES (?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, 1)
            """, userId, type.name(), actor);

        sendInvite(userId, email, name, type, actor, link, 1);
        audit.log(actor, "ACCOUNT_CREATED", "PROFILE", userId, Map.of("type", type.name(), "email", email));
        return get(userId);
    }

    /**
     * Every partner and customer account belongs to exactly one TMS company: the one already registered
     * with this e-mail, else a new one with the given company name. Never another company's.
     */
    private void linkCompany(UUID userId, String kind, String company, String contact, String email, String phone) {
        UUID org = jdbc.query("SELECT id FROM tms_organizations WHERE kind = ? AND lower(email) = ?",
            (rs, n) -> rs.getObject(1, UUID.class), kind, email).stream().findFirst().orElse(null);
        if (org == null) {
            org = UUID.randomUUID();
            jdbc.update("INSERT INTO tms_organizations (id, kind, name, contact_name, email, phone) VALUES (?, ?, ?, ?, ?, ?)",
                org, kind, company, contact, email, phone);
        }
        jdbc.update("UPDATE app_profiles SET tms_org_id = ? WHERE id = ?", org, userId);
    }

    // ---------------------------------------------------------------- resend

    @Transactional
    public AccountView resend(UUID actor, UUID userId) {
        AccountView account = get(userId);
        boolean mine = jdbc.queryForObject("SELECT COUNT(*) FROM account_invites WHERE user_id = ? AND invited_by = ?",
            Integer.class, userId, actor) > 0;
        if (!isAdmin(actor) && !(isManager(actor) && mine)) throw ApiException.notFound("Account", userId);
        if (!"INVITED".equals(account.status())) {
            throw ApiException.conflict("This person has already set their password. They can use “Forgot password” on the sign-in page.");
        }
        AccountType type = AccountType.parse(account.accountType());
        AuthAdmin.Link link = authAdmin.passwordLink(account.email());
        int count = account.sendCount() + 1;
        jdbc.update("UPDATE account_invites SET last_sent_at = CURRENT_TIMESTAMP, send_count = ? WHERE user_id = ?", count, userId);
        sendInvite(userId, account.email(), account.name(), type, actor, link, count);
        audit.log(actor, "ACCOUNT_INVITE_RESENT", "PROFILE", userId, Map.of("count", String.valueOf(count)));
        return get(userId);
    }

    private void sendInvite(UUID userId, String email, String name, AccountType type, UUID actor, AuthAdmin.Link link, int count) {
        String inviter = jdbc.query("SELECT display_name FROM app_profiles WHERE id = ?", (rs, n) -> rs.getString(1), actor)
            .stream().findFirst().orElse("Chasehorse");
        String url = mail.appUrl().replaceAll("/+$", "") + "/set-password?token_hash="
            + URLEncoder.encode(link.hashedToken(), StandardCharsets.UTF_8) + "&type=" + link.type();
        Map<String, String> facts = new LinkedHashMap<>();
        facts.put("Account", type.label());
        facts.put("Sign-in e-mail", email);
        facts.put("Created by", inviter);
        EmailLayout.Bodies body = EmailLayout.render(
            "Hello " + name + ",",
            List.of(inviter + " has created a Chasehorse " + type.label().toLowerCase(Locale.ROOT) + " account for you.",
                "Set your password to sign in. The link works once and expires after a while; if it has expired, ask "
                    + inviter + " to send a new one."),
            facts, "Set your password", url,
            "Chasehorse Support · " + mail.fromAddress(),
            "You received this because a Chasehorse administrator created an account for this address. "
                + "If you were not expecting it, you can ignore this e-mail.");
        outbox.enqueue(new EmailMessage("ACCOUNT_INVITE", "account-invite:" + userId + ":" + count,
            List.of(email), List.of(), "Your Chasehorse account is ready: set your password", body.text(), body.html()));
    }

    // ---------------------------------------------------------------- Live Freight Tracking access (public)

    /** India GSTIN: 2-digit state, 10-character PAN, entity number, Z, check character. */
    private static final Pattern GSTIN = Pattern.compile("^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$");

    public record TrackingAccessResult(String outcome, String email, boolean companyLinked, String companyName) {}

    /**
     * The one self-service way to get an account: a visitor of Live Freight Tracking who has verified
     * their e-mail (OTP) and given a valid GSTIN gets a Customer login. The GSTIN links them to the
     * customer company with that GSTIN, so they track only that company's shipments. An address that
     * already has an account is not changed (beyond linking a customer with no company yet).
     */
    @Transactional
    public TrackingAccessResult requestTrackingAccess(String verifiedEmail, String rawName, String rawCompany,
                                                      String rawPhone, String rawGstin, String nextPath) {
        String email = verifiedEmail.trim().toLowerCase(Locale.ROOT);
        String name = text(rawName, "Full name", 2, 160, true);
        String company = text(rawCompany, "Company name", 2, 200, true);
        String phone = text(rawPhone, "Mobile number", 6, 30, true);
        if (!PHONE.matcher(phone).matches()) throw ApiException.badRequest("Enter a valid mobile number.");
        String gstin = rawGstin == null ? "" : rawGstin.replaceAll("[\\s-]", "").toUpperCase(Locale.ROOT);
        if (!GSTIN.matcher(gstin).matches()) {
            throw ApiException.badRequest("Enter a valid 15-character GST number, e.g. 36ABCDE1234F1Z5.");
        }

        record Org(UUID id, String name, String email) {}
        List<Org> orgs = jdbc.query("""
            SELECT id, name, email FROM tms_organizations
            WHERE kind = 'client' AND upper(replace(replace(coalesce(gstin, ''), ' ', ''), '-', '')) = ?
            """, (rs, n) -> new Org(rs.getObject("id", UUID.class), rs.getString("name"), rs.getString("email")), gstin);
        Org matched = orgs.size() == 1 ? orgs.get(0) : null;
        // A GST number is public (it is printed on every invoice), so it alone never proves someone works for
        // the company. Link automatically only when the verified e-mail is on the company's own registered
        // e-mail domain; otherwise staff review the request (tracking_access_requests keeps the matched company).
        Org org = matched != null && sameCompanyDomain(email, matched.email()) ? matched : null;

        record Existing(UUID id, UUID orgId, boolean customer) {}
        List<Existing> existing = jdbc.query("""
            SELECT p.id, p.tms_org_id,
                   EXISTS (SELECT 1 FROM app_role_assignments r WHERE r.user_id = p.id AND r.role = 'CUSTOMER') AS customer
            FROM app_profiles p WHERE lower(p.email) = ?
            """, (rs, n) -> new Existing(rs.getObject("id", UUID.class), rs.getObject("tms_org_id", UUID.class),
                rs.getBoolean("customer")), email);

        UUID requestId = UUID.randomUUID();
        if (!existing.isEmpty()) {
            Existing e = existing.get(0);
            boolean linked = e.orgId() != null;
            if (!linked && e.customer() && org != null) {
                jdbc.update("UPDATE app_profiles SET tms_org_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", org.id(), e.id());
                linked = true;
            }
            recordTrackingRequest(requestId, e.id(), email, name, company, phone, gstin, matched != null ? matched.id() : null,
                linked ? "EXISTING_ACCOUNT" : "EXISTING_ACCOUNT_REVIEW");
            return new TrackingAccessResult("EXISTING_ACCOUNT", email, linked, org != null ? org.name() : null);
        }

        Map<String, Object> meta = new LinkedHashMap<>();
        meta.put("full_name", name);
        meta.put("phone", phone);
        meta.put("company_name", company);
        meta.put("account_type", AccountType.CUSTOMER.name());
        meta.put("source", "live_tracking");
        AuthAdmin.Link link = authAdmin.invite(email, meta);
        UUID userId = link.userId();

        jdbc.update("DELETE FROM app_role_assignments WHERE user_id = ?", userId);
        jdbc.update("INSERT INTO app_role_assignments (user_id, role) VALUES (?, 'CUSTOMER')", userId);
        jdbc.update("""
            UPDATE app_profiles SET account_status = 'ACTIVE', display_id = ?, display_name = ?, phone = ?,
                   company_name = ?, tms_org_id = ?, updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
            """, idGenerator.nextAccountId(AccountType.CUSTOMER.name()), name, phone, company,
            org != null ? org.id() : null, userId);
        jdbc.update("""
            INSERT INTO account_invites (user_id, account_type, invited_by, invited_at, last_sent_at, send_count)
            VALUES (?, 'CUSTOMER', NULL, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, 1)
            """, userId);
        recordTrackingRequest(requestId, userId, email, name, company, phone, gstin, matched != null ? matched.id() : null,
            org != null ? "CREATED" : "CREATED_REVIEW");

        String next = nextPath != null && nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : "/live-market/tracking";
        String url = mail.appUrl().replaceAll("/+$", "") + "/set-password?token_hash="
            + URLEncoder.encode(link.hashedToken(), StandardCharsets.UTF_8) + "&type=" + link.type()
            + "&next=" + URLEncoder.encode(next, StandardCharsets.UTF_8);
        Map<String, String> facts = new LinkedHashMap<>();
        facts.put("Sign-in e-mail", email);
        facts.put("Company", company);
        facts.put("GST number", gstin);
        EmailLayout.Bodies body = EmailLayout.render(
            "Hello " + name + ",",
            List.of("Your Chasehorse tracking access is ready. Set your password to sign in and follow your vehicles live.",
                org != null
                    ? "Your account is linked to " + org.name() + ", so you will see that company's shipments."
                    : "We are linking your account to your company's shipments. You can sign in now; your vehicles appear as soon as the link is made.",
                "The link works once and expires after a while. If it has expired, use “Forgot password” on the sign-in page."),
            facts, "Set your password", url,
            "Chasehorse Support · " + mail.fromAddress(),
            "Sent because this address was verified on the Live Freight Tracking page of chasehorse.com.");
        outbox.enqueue(new EmailMessage("TRACKING_ACCESS", "tracking-access:" + userId,
            List.of(email), List.of(), "Your Chasehorse tracking access: set your password", body.text(), body.html()));
        audit.log(null, "TRACKING_ACCESS_GRANTED", "PROFILE", userId,
            Map.of("gstin", gstin, "company_linked", String.valueOf(org != null)));
        return new TrackingAccessResult("CREATED", email, org != null, org != null ? org.name() : null);
    }

    private void recordTrackingRequest(UUID id, UUID userId, String email, String name, String company, String phone,
                                       String gstin, UUID orgId, String outcome) {
        jdbc.update("""
            INSERT INTO tracking_access_requests (id, user_id, email, name, company, phone, gstin, matched_org_id, outcome)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, id, userId, email, name, company, phone, gstin, orgId, outcome);
        boolean review = outcome.endsWith("_REVIEW");
        if (orgId == null || review) {
            // Not linked yet: tell the admins so they can check the person and link the account to its company.
            List<UUID> admins = jdbc.query("""
                SELECT p.id FROM app_profiles p WHERE p.account_status = 'ACTIVE'
                  AND EXISTS (SELECT 1 FROM app_role_assignments r WHERE r.user_id = p.id AND r.role = 'ADMIN')
                """, (rs, n) -> rs.getObject(1, UUID.class));
            for (UUID admin : admins) {
                jdbc.update("""
                    INSERT INTO notifications (id, user_id, title, body, type, entity_type, entity_id)
                    VALUES (?, ?, ?, ?, 'TRACKING_ACCESS', 'PROFILE', ?)
                    """, UUID.randomUUID(), admin, "Tracking access: link " + company + " to its company",
                    orgId == null
                        ? name + " (" + email + ", GST " + gstin + ") verified for Live Freight Tracking, but no customer company has this GST number. "
                            + "Add the GST number to the company in Transport so they can see their shipments."
                        : name + " (" + email + ", GST " + gstin + ") asked for Live Freight Tracking with a GST number that matches a customer company, "
                            + "but the e-mail is not on that company's registered e-mail domain. Confirm the person works there before linking the account.",
                    userId);
            }
        }
    }

    // ---------------------------------------------------------------- forgot password (public)

    /**
     * Sends a one-time "set a new password" link to an existing account. Silent for unknown
     * addresses (so the form cannot be used to find accounts) and at most one e-mail per address
     * per 15 minutes.
     */
    @Transactional
    public void requestPasswordReset(String rawEmail) {
        String email = rawEmail == null ? "" : rawEmail.trim().toLowerCase(Locale.ROOT);
        if (email.length() > 320 || !EMAIL.matcher(email).matches()) throw ApiException.badRequest("Enter a valid e-mail address.");
        record Found(UUID id, String name) {}
        List<Found> rows = jdbc.query("SELECT id, display_name FROM app_profiles WHERE lower(email) = ?",
            (rs, n) -> new Found(rs.getObject("id", UUID.class), rs.getString("display_name")), email);
        if (rows.isEmpty()) return;
        UUID userId = rows.get(0).id();
        String name = rows.get(0).name() == null ? "there" : rows.get(0).name();
        String window = String.valueOf(System.currentTimeMillis() / (15 * 60_000L));
        Integer recent = jdbc.queryForObject("SELECT COUNT(*) FROM email_outbox WHERE dedupe_key = ?", Integer.class,
            "password-reset:" + userId + ":" + window);
        if (recent != null && recent > 0) return;

        AuthAdmin.Link link = authAdmin.passwordLink(email);
        String url = mail.appUrl().replaceAll("/+$", "") + "/set-password?token_hash="
            + URLEncoder.encode(link.hashedToken(), StandardCharsets.UTF_8) + "&type=" + link.type();
        EmailLayout.Bodies body = EmailLayout.render(
            "Hello " + name + ",",
            List.of("We received a request to set a new password for your Chasehorse account.",
                "The link works once and expires after a while. If you did not ask for this, ignore this e-mail: your password stays the same."),
            Map.of("Sign-in e-mail", email), "Set a new password", url,
            "Chasehorse Support · " + mail.fromAddress(),
            "Sent because someone asked to reset the password for this address on the Chasehorse sign-in page.");
        outbox.enqueue(new EmailMessage("ACCOUNT_PASSWORD_RESET", "password-reset:" + userId + ":" + window,
            List.of(email), List.of(), "Set a new password for your Chasehorse account", body.text(), body.html()));
        audit.log(null, "PASSWORD_RESET_REQUESTED", "PROFILE", userId, Map.of());
    }

    // ---------------------------------------------------------------- read

    private static final String VIEW_SQL = """
        SELECT p.id, p.display_id, p.display_name, p.email, p.phone, p.company_name, p.account_status, p.email_verified_at,
               i.account_type, i.invited_at, i.last_sent_at, i.send_count, b.display_name AS invited_by_name
        FROM account_invites i
        JOIN app_profiles p ON p.id = i.user_id
        LEFT JOIN app_profiles b ON b.id = i.invited_by
        """;

    private AccountView row(java.sql.ResultSet rs) throws java.sql.SQLException {
        String type = rs.getString("account_type");
        String label;
        try { label = AccountType.valueOf(type).label(); } catch (Exception e) { label = type; }
        String status = rs.getObject("email_verified_at") == null ? "INVITED" : rs.getString("account_status");
        return new AccountView(rs.getObject("id", UUID.class), rs.getString("display_id"), rs.getString("display_name"),
            rs.getString("email"), rs.getString("phone"), rs.getString("company_name"), type, label, status,
            rs.getString("invited_by_name"), rs.getObject("invited_at", OffsetDateTime.class),
            rs.getObject("last_sent_at", OffsetDateTime.class), rs.getInt("send_count"));
    }

    public AccountView get(UUID userId) {
        return jdbc.query(VIEW_SQL + " WHERE p.id = ?", (rs, n) -> row(rs), userId).stream().findFirst()
            .orElseThrow(() -> ApiException.notFound("Account", userId));
    }

    /** Admin: every created account. Manager: the accounts they created. */
    public List<AccountView> list(UUID actor) {
        if (isAdmin(actor)) return jdbc.query(VIEW_SQL + " ORDER BY i.invited_at DESC LIMIT 1000", (rs, n) -> row(rs));
        if (isManager(actor)) {
            return jdbc.query(VIEW_SQL + " WHERE i.invited_by = ? ORDER BY i.invited_at DESC LIMIT 1000", (rs, n) -> row(rs), actor);
        }
        return List.of();
    }

    // ---------------------------------------------------------------- ops manager permissions (Admin)

    public List<ManagerPermission> permissions(UUID actor) {
        if (!isAdmin(actor)) throw ApiException.forbidden("Only admins manage account permissions.");
        return jdbc.query("""
            SELECT p.id, p.display_name, p.email, p.display_id, c.allowed_types
            FROM app_profiles p
            LEFT JOIN account_creation_permissions c ON c.manager_id = p.id
            WHERE EXISTS (SELECT 1 FROM app_role_assignments r WHERE r.user_id = p.id AND r.role IN ('MANAGER', 'OPERATIONS'))
              AND NOT EXISTS (SELECT 1 FROM app_role_assignments r WHERE r.user_id = p.id AND r.role = 'ADMIN')
            ORDER BY p.display_name
            """, (rs, n) -> new ManagerPermission(rs.getObject("id", UUID.class), rs.getString("display_name"),
                rs.getString("email"), rs.getString("display_id"), parseTypes(rs.getString("allowed_types"))));
    }

    @Transactional
    public ManagerPermission setPermission(UUID actor, UUID managerId, List<String> types) {
        if (!isAdmin(actor)) throw ApiException.forbidden("Only admins manage account permissions.");
        if (!isManager(managerId) || isAdmin(managerId)) throw ApiException.badRequest("Only operations managers can be given this permission.");
        Set<AccountType> chosen = EnumSet.noneOf(AccountType.class);
        for (String raw : types == null ? List.<String>of() : types) {
            AccountType t = AccountType.parse(raw);
            if (!t.delegable()) throw ApiException.badRequest(t.label() + " accounts can only be created by admins.");
            chosen.add(t);
        }
        String csv = chosen.stream().map(Enum::name).collect(Collectors.joining(","));
        int updated = jdbc.update("UPDATE account_creation_permissions SET allowed_types = ?, updated_by = ?, updated_at = CURRENT_TIMESTAMP WHERE manager_id = ?",
            csv, actor, managerId);
        if (updated == 0) {
            jdbc.update("INSERT INTO account_creation_permissions (manager_id, allowed_types, updated_by) VALUES (?, ?, ?)",
                managerId, csv, actor);
        }
        audit.log(actor, "ACCOUNT_PERMISSION_SET", "PROFILE", managerId, Map.of("types", csv));
        return permissions(actor).stream().filter(p -> p.managerId().equals(managerId)).findFirst().orElseThrow();
    }

    private static List<String> parseTypes(String csv) {
        if (csv == null || csv.isBlank()) return List.of();
        return new ArrayList<>(Arrays.stream(csv.split(",")).map(String::trim).filter(s -> !s.isEmpty()).toList());
    }

    private static String text(String value, String field, int min, int max, boolean required) {
        String v = value == null ? null : value.trim();
        if (v == null || v.isEmpty()) {
            if (required) throw ApiException.badRequest(field + " is required.");
            return null;
        }
        if (v.length() < min) throw ApiException.badRequest(field + " is too short.");
        if (v.length() > max) throw ApiException.badRequest(field + " is too long.");
        return v;
    }

    /** Free mail providers: an address there says nothing about which company someone works for. */
    private static final java.util.Set<String> PUBLIC_MAIL_DOMAINS = java.util.Set.of(
        "gmail.com", "googlemail.com", "yahoo.com", "yahoo.co.in", "yahoo.in", "outlook.com", "hotmail.com",
        "live.com", "msn.com", "icloud.com", "me.com", "aol.com", "proton.me", "protonmail.com", "rediffmail.com",
        "zoho.com", "zohomail.in", "gmx.com", "mail.com", "yandex.com");

    /** True when both addresses are on the same company domain (not a free mail provider). */
    static boolean sameCompanyDomain(String email, String companyEmail) {
        String a = domainOf(email);
        String b = domainOf(companyEmail);
        return !a.isEmpty() && a.equals(b) && !PUBLIC_MAIL_DOMAINS.contains(a);
    }

    private static String domainOf(String address) {
        if (address == null) return "";
        int at = address.trim().lastIndexOf('@');
        return at < 0 ? "" : address.trim().substring(at + 1).toLowerCase(Locale.ROOT);
    }

}
