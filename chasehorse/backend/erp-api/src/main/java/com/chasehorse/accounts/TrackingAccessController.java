package com.chasehorse.accounts;

import com.chasehorse.enquiries.EmailVerificationService;
import com.chasehorse.enquiries.MobileVerificationService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

/**
 * Live Freight Tracking: details + verified e-mail (and verified mobile when SMS is enabled)
 * + GSTIN. Creates the Customer login and e-mails the set-password link.
 */
@RestController
@RequestMapping("/api/v1/public/tracking-access")
public class TrackingAccessController {

    public record TrackingAccessRequest(String name, String company, String email, String phone, String gstin,
                                        String verificationToken, String mobileVerificationToken, String next) {}

    private final AccountService accounts;
    private final EmailVerificationService verification;
    private final MobileVerificationService mobileVerification;

    public TrackingAccessController(AccountService accounts, EmailVerificationService verification) {
        this(accounts, verification, null);
    }

    @Autowired
    public TrackingAccessController(AccountService accounts, EmailVerificationService verification,
                                    MobileVerificationService mobileVerification) {
        this.accounts = accounts;
        this.verification = verification;
        this.mobileVerification = mobileVerification;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public AccountService.TrackingAccessResult request(@RequestBody TrackingAccessRequest body) {
        if (body == null) throw com.chasehorse.common.ApiException.badRequest("Fill in your details.");
        String email = verification.requireVerifiedEmail(body.verificationToken(), body.email());
        if (mobileVerification != null && mobileVerification.isSmsEnabled()) {
            mobileVerification.requireVerifiedPhone(body.mobileVerificationToken(), body.phone());
        }
        return accounts.requestTrackingAccess(email, body.name(), body.company(), body.phone(), body.gstin(), body.next());
    }
}
