package com.chasehorse.accounts;

import com.chasehorse.enquiries.EmailVerificationService;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

/**
 * Live Freight Tracking: details + verified e-mail (OTP token from the website's e-mail code step)
 * + GSTIN. Creates the Customer login and e-mails the set-password link.
 */
@RestController
@RequestMapping("/api/v1/public/tracking-access")
public class TrackingAccessController {

    public record TrackingAccessRequest(String name, String company, String email, String phone, String gstin,
                                        String verificationToken, String next) {}

    private final AccountService accounts;
    private final EmailVerificationService verification;

    public TrackingAccessController(AccountService accounts, EmailVerificationService verification) {
        this.accounts = accounts;
        this.verification = verification;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public AccountService.TrackingAccessResult request(@RequestBody TrackingAccessRequest body) {
        if (body == null) throw com.chasehorse.common.ApiException.badRequest("Fill in your details.");
        String email = verification.requireVerifiedEmail(body.verificationToken(), body.email());
        return accounts.requestTrackingAccess(email, body.name(), body.company(), body.phone(), body.gstin(), body.next());
    }
}
