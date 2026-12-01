package com.chasehorse.accounts;

import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

/** "Forgot password" from the sign-in page. Same answer whether or not the address has an account. */
@RestController
@RequestMapping("/api/v1/public/password-reset")
public class PasswordResetController {

    private final AccountService accounts;

    public PasswordResetController(AccountService accounts) {
        this.accounts = accounts;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.ACCEPTED)
    public Map<String, String> request(@RequestBody Map<String, String> body) {
        accounts.requestPasswordReset(body == null ? null : body.get("email"));
        return Map.of("message", "If this e-mail has a Chasehorse account, a link to set a new password is on its way.");
    }
}
