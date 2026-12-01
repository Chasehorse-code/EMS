package com.chasehorse.accounts;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

/** Admin-created accounts (and operations managers, for the types Admin allowed them). */
@RestController
@RequestMapping("/api/v1/accounts")
@PreAuthorize("@roleAuthorization.hasAny(authentication, 'ADMIN', 'MANAGER', 'OPERATIONS')")
public class AccountController {

    private final AccountService accounts;

    public AccountController(AccountService accounts) {
        this.accounts = accounts;
    }

    private static UUID me(Jwt jwt) {
        return UUID.fromString(jwt.getSubject());
    }

    /** Account types the caller may create (empty for a manager Admin has not allowed). */
    @GetMapping("/types")
    public List<AccountService.TypeOption> types(@AuthenticationPrincipal Jwt jwt) {
        return accounts.allowedTypes(me(jwt));
    }

    @GetMapping
    public List<AccountService.AccountView> list(@AuthenticationPrincipal Jwt jwt) {
        return accounts.list(me(jwt));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public AccountService.AccountView create(@AuthenticationPrincipal Jwt jwt, @RequestBody AccountService.CreateAccountRequest request) {
        return accounts.create(me(jwt), request);
    }

    @PostMapping("/{userId}/resend")
    public AccountService.AccountView resend(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID userId) {
        return accounts.resend(me(jwt), userId);
    }

    /** Admin: which account types each operations manager may create. */
    @GetMapping("/permissions")
    @PreAuthorize("@roleAuthorization.hasAny(authentication, 'ADMIN')")
    public List<AccountService.ManagerPermission> permissions(@AuthenticationPrincipal Jwt jwt) {
        return accounts.permissions(me(jwt));
    }

    @PutMapping("/permissions/{managerId}")
    @PreAuthorize("@roleAuthorization.hasAny(authentication, 'ADMIN')")
    public AccountService.ManagerPermission setPermission(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID managerId,
                                                          @RequestBody Map<String, List<String>> body) {
        return accounts.setPermission(me(jwt), managerId, body == null ? List.of() : body.get("allowedTypes"));
    }
}
