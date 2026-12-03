package com.chasehorse.accounts;

import com.chasehorse.auth.RoleAuthorization;
import com.chasehorse.common.ApiException;
import com.chasehorse.common.AuditService;
import com.chasehorse.mail.EmailOutbox;
import com.chasehorse.mail.MailSettings;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.jdbc.JdbcTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

/**
 * Admin-created accounts on the real SQL (H2): permissions, roles, active status, team mapping,
 * the invite e-mail with a one-time link, resending, and that nobody else can create accounts.
 * Supabase Auth is replaced by a stand-in that does what the real one does here: create the auth
 * user, whose database trigger creates a PENDING profile with the self-sign-up roles.
 */
@JdbcTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import({ RoleAuthorization.class, AuditService.class, EmailOutbox.class, AccountService.class,
          AccountServiceIntegrationTest.Beans.class })
class AccountServiceIntegrationTest {

    static class FakeAuth implements AuthAdmin {
        final JdbcTemplate jdbc;
        final List<String> calls = new ArrayList<>();
        FakeAuth(JdbcTemplate jdbc) { this.jdbc = jdbc; }

        @Override public Link invite(String email, Map<String, Object> meta) {
            calls.add("invite:" + email);
            UUID id = UUID.randomUUID();
            // what handle_new_auth_user does for a self sign-up
            jdbc.update("INSERT INTO app_profiles (id, display_id, display_name, email, account_status) VALUES (?, ?, ?, ?, 'PENDING')",
                id, "EMP" + (100 + calls.size()), meta.get("full_name"), email);
            jdbc.update("INSERT INTO app_role_assignments (user_id, role) VALUES (?, 'EMPLOYEE')", id);
            jdbc.update("INSERT INTO app_role_assignments (user_id, role) VALUES (?, 'FIELD_WORKER')", id);
            return new Link(id, "hashed-" + calls.size(), "invite");
        }

        @Override public Link passwordLink(String email) {
            calls.add("recovery:" + email);
            UUID id = jdbc.queryForObject("SELECT id FROM app_profiles WHERE email = ?", UUID.class, email);
            return new Link(id, "recovery-" + calls.size(), "recovery");
        }
    }

    @TestConfiguration
    static class Beans {
        @Bean MailSettings mailSettings() {
            return new MailSettings(false, "tech.support@chasehorse.com", "Chasehorse Support",
                "ems.admin@chasehorse.com", "https://ems-eta-nine.vercel.app");
        }
        @Bean FakeAuth fakeAuth(JdbcTemplate jdbc) { return new FakeAuth(jdbc); }
    }

    @Autowired JdbcTemplate jdbc;
    @Autowired AccountService accounts;
    @Autowired FakeAuth auth;

    UUID admin, manager, worker;

    @BeforeEach
    void seed() {
        auth.calls.clear();
        admin = profile("admin@chasehorse.com", "ADMIN");
        manager = profile("tenali.ops@chasehorse.com", "OPERATIONS");
        worker = profile("ravi@example.com", "FIELD_WORKER");
    }

    private AccountService.CreateAccountRequest fieldWorker(String email) {
        return new AccountService.CreateAccountRequest("FIELD_WORKER", "Sita Devi", email, "+91 98765 43210", null,
            "AP", "Tenali", "Guntur", 16.2598, 80.6544);
    }

    @Test
    @DisplayName("Admin creates a field worker: active, field-worker roles, zone saved, invite e-mail with a one-time link")
    void adminCreatesFieldWorker() {
        var view = accounts.create(admin, fieldWorker("Sita@Example.com"));

        assertThat(view.email()).isEqualTo("sita@example.com");
        assertThat(view.status()).isEqualTo("INVITED");
        assertThat(jdbc.queryForObject("SELECT account_status FROM app_profiles WHERE id = ?", String.class, view.userId()))
            .isEqualTo("ACTIVE");
        assertThat(jdbc.queryForList("SELECT role FROM app_role_assignments WHERE user_id = ? ORDER BY role", String.class, view.userId()))
            .containsExactly("EMPLOYEE", "FIELD_WORKER");
        assertThat(jdbc.queryForObject("SELECT zone_place FROM app_profiles WHERE id = ?", String.class, view.userId()))
            .isEqualTo("Tenali");

        Map<String, Object> mail = jdbc.queryForMap("SELECT * FROM email_outbox WHERE template = 'ACCOUNT_INVITE'");
        assertThat(mail.get("TO_ADDRESSES")).isEqualTo("sita@example.com");
        assertThat((String) mail.get("BODY_TEXT"))
            .contains("https://ems-eta-nine.vercel.app/set-password?token_hash=hashed-1&type=invite")
            .contains("On-field staff");
    }

    @Test
    @DisplayName("Partner and customer accounts get only their own role and need a company")
    void partnerAndCustomerRoles() {
        ApiException noCompany = assertThrows(ApiException.class, () -> accounts.create(admin,
            new AccountService.CreateAccountRequest("PARTNER", "Raju Transport", "raju@example.com", null, null, null, null, null, null, null)));
        assertEquals(HttpStatus.BAD_REQUEST, noCompany.getStatus());

        var partner = accounts.create(admin, new AccountService.CreateAccountRequest("PARTNER", "Raju", "raju@example.com",
            null, "Raju Transport", null, null, null, null, null));
        assertThat(jdbc.queryForList("SELECT role FROM app_role_assignments WHERE user_id = ?", String.class, partner.userId()))
            .containsExactly("PARTNER");

        var customer = accounts.create(admin, new AccountService.CreateAccountRequest("CUSTOMER", "Apex Ops", "ops@apex.example.com",
            null, "Apex Retail", null, null, null, null, null));
        assertThat(jdbc.queryForList("SELECT role FROM app_role_assignments WHERE user_id = ?", String.class, customer.userId()))
            .containsExactly("CUSTOMER");

        // Each gets its OWN TMS company (never another company's), so quoting and tracking work at once.
        UUID partnerOrg = jdbc.queryForObject("SELECT tms_org_id FROM app_profiles WHERE id = ?", UUID.class, partner.userId());
        UUID customerOrg = jdbc.queryForObject("SELECT tms_org_id FROM app_profiles WHERE id = ?", UUID.class, customer.userId());
        assertThat(partnerOrg).isNotNull().isNotEqualTo(customerOrg);
        assertThat(jdbc.queryForObject("SELECT kind || ':' || name FROM tms_organizations WHERE id = ?", String.class, partnerOrg))
            .isEqualTo("vendor:Raju Transport");
        assertThat(jdbc.queryForObject("SELECT kind || ':' || name FROM tms_organizations WHERE id = ?", String.class, customerOrg))
            .isEqualTo("client:Apex Retail");
    }

    @Test
    @DisplayName("A manager without permission cannot create accounts; a field worker never can")
    void noPermissionNoAccount() {
        ApiException ex = assertThrows(ApiException.class, () -> accounts.create(manager, fieldWorker("x@example.com")));
        assertEquals(HttpStatus.FORBIDDEN, ex.getStatus());
        assertThat(accounts.allowedTypes(manager)).isEmpty();

        ApiException fw = assertThrows(ApiException.class, () -> accounts.create(worker, fieldWorker("y@example.com")));
        assertEquals(HttpStatus.FORBIDDEN, fw.getStatus());
        assertThat(auth.calls).isEmpty();
    }

    @Test
    @DisplayName("Admin allows a manager field workers only: the manager creates them into their own team, nothing else")
    void managerWithPermission() {
        accounts.setPermission(admin, manager, List.of("FIELD_WORKER"));
        assertThat(accounts.allowedTypes(manager)).extracting(AccountService.TypeOption::type).containsExactly("FIELD_WORKER");

        var view = accounts.create(manager, fieldWorker("team@example.com"));
        assertThat(jdbc.queryForObject("SELECT manager_id FROM app_profiles WHERE id = ?", UUID.class, view.userId())).isEqualTo(manager);
        assertThat(accounts.list(manager)).extracting(AccountService.AccountView::userId).containsExactly(view.userId());

        ApiException partner = assertThrows(ApiException.class, () -> accounts.create(manager,
            new AccountService.CreateAccountRequest("PARTNER", "Raju", "raju@example.com", null, "Raju Transport", null, null, null, null, null)));
        assertEquals(HttpStatus.FORBIDDEN, partner.getStatus());
    }

    @Test
    @DisplayName("Staff and admin accounts can never be delegated to a manager")
    void staffTypesNotDelegable() {
        ApiException ex = assertThrows(ApiException.class, () -> accounts.setPermission(admin, manager, List.of("OPERATIONS")));
        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatus());
        ApiException notManager = assertThrows(ApiException.class, () -> accounts.setPermission(admin, worker, List.of("FIELD_WORKER")));
        assertEquals(HttpStatus.BAD_REQUEST, notManager.getStatus());
        ApiException byManager = assertThrows(ApiException.class, () -> accounts.setPermission(manager, manager, List.of("FIELD_WORKER")));
        assertEquals(HttpStatus.FORBIDDEN, byManager.getStatus());
    }

    @Test
    @DisplayName("A duplicate e-mail or a field worker without a work zone is refused before anything is created")
    void validation() {
        ApiException dup = assertThrows(ApiException.class, () -> accounts.create(admin, fieldWorker("ravi@example.com")));
        assertEquals(HttpStatus.CONFLICT, dup.getStatus());
        ApiException noZone = assertThrows(ApiException.class, () -> accounts.create(admin,
            new AccountService.CreateAccountRequest("FIELD_WORKER", "Sita", "s2@example.com", null, null, "AP", null, null, null, null)));
        assertEquals(HttpStatus.BAD_REQUEST, noZone.getStatus());
        assertThat(auth.calls).isEmpty();
    }

    @Test
    @DisplayName("Resending sends a new one-time link; once the password is set it is refused")
    void resend() {
        var view = accounts.create(admin, fieldWorker("sita@example.com"));
        var again = accounts.resend(admin, view.userId());
        assertThat(again.sendCount()).isEqualTo(2);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM email_outbox WHERE template = 'ACCOUNT_INVITE'", Integer.class)).isEqualTo(2);
        assertThat(jdbc.queryForObject("SELECT body_text FROM email_outbox WHERE dedupe_key = ?", String.class,
            "account-invite:" + view.userId() + ":2")).contains("token_hash=recovery-2&type=recovery");

        jdbc.update("UPDATE app_profiles SET email_verified_at = CURRENT_TIMESTAMP WHERE id = ?", view.userId());
        assertThat(accounts.get(view.userId()).status()).isEqualTo("ACTIVE");
        ApiException done = assertThrows(ApiException.class, () -> accounts.resend(admin, view.userId()));
        assertEquals(HttpStatus.CONFLICT, done.getStatus());
    }

    @Test
    @DisplayName("Forgot password: an existing address gets one link per 15 minutes; an unknown one gets nothing, silently")
    void forgotPassword() {
        accounts.requestPasswordReset("Ravi@Example.com");
        accounts.requestPasswordReset("ravi@example.com"); // second click within the window: no second e-mail
        accounts.requestPasswordReset("nobody@example.com");

        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM email_outbox WHERE template = 'ACCOUNT_PASSWORD_RESET'", Integer.class)).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT body_text FROM email_outbox WHERE template = 'ACCOUNT_PASSWORD_RESET'", String.class))
            .contains("/set-password?token_hash=recovery-1&type=recovery");
        assertThat(auth.calls).containsExactly("recovery:ravi@example.com");
    }

    @Test
    @DisplayName("Each account type receives its own display ID prefix (EMP, PRT, CUS, DRV, OPS, ENQ, ADM)")
    void distinctDisplayIdPrefixesPerAccountType() {
        var fw = accounts.create(admin, fieldWorker("fw1@example.com"));
        var partner = accounts.create(admin, new AccountService.CreateAccountRequest("PARTNER", "P1", "p1@example.com", null, "P1 Co", null, null, null, null, null));
        var customer = accounts.create(admin, new AccountService.CreateAccountRequest("CUSTOMER", "C1", "c1@example.com", null, "C1 Co", null, null, null, null, null));
        var driver = accounts.create(admin, new AccountService.CreateAccountRequest("DRIVER", "D1", "d1@example.com", null, null, null, null, null, null, null));
        var ops = accounts.create(admin, new AccountService.CreateAccountRequest("OPERATIONS", "O1", "o1@example.com", null, null, null, null, null, null, null));
        var enq = accounts.create(admin, new AccountService.CreateAccountRequest("ENQUIRY_MANAGER", "E1", "e1@example.com", null, null, null, null, null, null, null));
        var adm = accounts.create(admin, new AccountService.CreateAccountRequest("ADMIN", "A1", "a1@example.com", null, null, null, null, null, null, null));

        assertThat(fw.displayId()).startsWith("EMP");
        assertThat(partner.displayId()).startsWith("PRT");
        assertThat(customer.displayId()).startsWith("CUS");
        assertThat(driver.displayId()).startsWith("DRV");
        assertThat(ops.displayId()).startsWith("OPS");
        assertThat(enq.displayId()).startsWith("ENQ");
        assertThat(adm.displayId()).startsWith("ADM");
    }

    // ------------------------------------------------------------ Live Freight Tracking access

    private UUID clientCompany(String name, String gstin) {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO tms_organizations (id, kind, name, gstin, email) VALUES (?, 'client', ?, ?, 'accounts@apex.example.com')",
            id, name, gstin);
        return id;
    }

    @Test
    @DisplayName("Tracking access with a known GSTIN: Customer login created, linked to that company, set-password e-mail opens tracking")
    void trackingAccessLinksCompany() {
        UUID apex = clientCompany("Apex Retail", "36ABCDE1234F1Z5");

        var res = accounts.requestTrackingAccess("ops@apex.example.com", "Priya Sharma", "Apex Retail",
            "+91 98450 12345", "36abcde 1234 f1z5", "/live-market/tracking?ref=AP032026");

        assertThat(res.outcome()).isEqualTo("CREATED");
        assertThat(res.companyLinked()).isTrue();
        UUID user = jdbc.queryForObject("SELECT id FROM app_profiles WHERE email = 'ops@apex.example.com'", UUID.class);
        assertThat(jdbc.queryForObject("SELECT tms_org_id FROM app_profiles WHERE id = ?", UUID.class, user)).isEqualTo(apex);
        assertThat(jdbc.queryForObject("SELECT account_status FROM app_profiles WHERE id = ?", String.class, user)).isEqualTo("ACTIVE");
        assertThat(jdbc.queryForList("SELECT role FROM app_role_assignments WHERE user_id = ?", String.class, user)).containsExactly("CUSTOMER");
        assertThat(jdbc.queryForObject("SELECT body_text FROM email_outbox WHERE template = 'TRACKING_ACCESS'", String.class))
            .contains("/set-password?token_hash=hashed-1&type=invite&next=%2Flive-market%2Ftracking%3Fref%3DAP032026")
            .contains("linked to Apex Retail");
        assertThat(jdbc.queryForObject("SELECT outcome FROM tracking_access_requests WHERE user_id = ?", String.class, user)).isEqualTo("CREATED");
    }

    @Test
    @DisplayName("Security: a stranger who knows a company's public GSTIN is NOT linked to its shipments; admins review it")
    void trackingAccessGstinAloneDoesNotLink() {
        clientCompany("Apex Retail", "36ABCDE1234F1Z5");

        var res = accounts.requestTrackingAccess("someone@gmail.com", "Not Apex", "Apex Retail",
            "9876543210", "36ABCDE1234F1Z5", null);

        assertThat(res.outcome()).isEqualTo("CREATED");
        assertThat(res.companyLinked()).isFalse();
        assertThat(res.companyName()).isNull();
        assertThat(jdbc.queryForObject("SELECT tms_org_id FROM app_profiles WHERE email = 'someone@gmail.com'", UUID.class)).isNull();
        assertThat(jdbc.queryForObject("SELECT outcome FROM tracking_access_requests WHERE email = 'someone@gmail.com'", String.class))
            .isEqualTo("CREATED_REVIEW");
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM notifications WHERE user_id = ? AND type = 'TRACKING_ACCESS'", Integer.class, admin))
            .isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT body_text FROM email_outbox WHERE template = 'TRACKING_ACCESS'", String.class))
            .doesNotContain("Apex Retail, so");
    }

    @Test
    @DisplayName("Tracking access with an unknown GSTIN: account created but not linked, and admins are told to link it")
    void trackingAccessUnknownGstin() {
        var res = accounts.requestTrackingAccess("new@shipper.example.com", "Ravi Kumar", "New Shipper",
            "9876543210", "29ABCDE1234F1Z5", null);

        assertThat(res.outcome()).isEqualTo("CREATED");
        assertThat(res.companyLinked()).isFalse();
        assertThat(jdbc.queryForObject("SELECT tms_org_id FROM app_profiles WHERE email = 'new@shipper.example.com'", UUID.class)).isNull();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM notifications WHERE user_id = ? AND type = 'TRACKING_ACCESS'", Integer.class, admin))
            .isEqualTo(1);
    }

    @Test
    @DisplayName("An invalid GSTIN or mobile number is refused before any account is created")
    void trackingAccessValidation() {
        ApiException gst = assertThrows(ApiException.class, () -> accounts.requestTrackingAccess("a@example.com", "Ravi", "Co",
            "9876543210", "12345", null));
        assertEquals(HttpStatus.BAD_REQUEST, gst.getStatus());
        assertThat(gst.getMessage()).contains("GST number");
        ApiException phone = assertThrows(ApiException.class, () -> accounts.requestTrackingAccess("a@example.com", "Ravi", "Co",
            "call me", "29ABCDE1234F1Z5", null));
        assertEquals(HttpStatus.BAD_REQUEST, phone.getStatus());
        assertThat(auth.calls).isEmpty();
    }

    @Test
    @DisplayName("An address that already has an account gets no new login; a customer without a company is linked")
    void trackingAccessExistingAccount() {
        UUID apex = clientCompany("Apex Retail", "36ABCDE1234F1Z5");
        UUID customer = profile("buyer@apex.example.com", "CUSTOMER");

        var res = accounts.requestTrackingAccess("buyer@apex.example.com", "Buyer", "Apex Retail", "9876543210", "36ABCDE1234F1Z5", null);

        assertThat(res.outcome()).isEqualTo("EXISTING_ACCOUNT");
        assertThat(res.companyLinked()).isTrue();
        assertThat(jdbc.queryForObject("SELECT tms_org_id FROM app_profiles WHERE id = ?", UUID.class, customer)).isEqualTo(apex);
        assertThat(auth.calls).isEmpty();

        // A field worker who happens to verify the same way is never turned into a customer.
        var worker2 = accounts.requestTrackingAccess("ravi@example.com", "Ravi", "Apex Retail", "9876543210", "36ABCDE1234F1Z5", null);
        assertThat(worker2.outcome()).isEqualTo("EXISTING_ACCOUNT");
        assertThat(jdbc.queryForObject("SELECT tms_org_id FROM app_profiles WHERE id = ?", UUID.class, worker)).isNull();
    }

    private UUID profile(String email, String... roles) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
            INSERT INTO app_profiles (id, display_name, email, state_code, account_status, zone_lat, zone_lng, email_verified_at)
            VALUES (?, ?, ?, 'AP', 'ACTIVE', ?, ?, CURRENT_TIMESTAMP)
            """, id, email.split("@")[0], email, BigDecimal.valueOf(16.26), BigDecimal.valueOf(80.65));
        for (String role : roles) jdbc.update("INSERT INTO app_role_assignments (user_id, role) VALUES (?, ?)", id, role);
        return id;
    }
}
