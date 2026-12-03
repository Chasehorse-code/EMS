package com.chasehorse.enquiries;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.web.bind.annotation.*;

/**
 * Public OTP endpoints for mobile verification (SMS when configured) and account OTP sign-in.
 */
@RestController
@RequestMapping("/api/v1/public")
public class PublicOtpController {
    private final MobileVerificationService mobile;
    private final EmailVerificationService emailVerification;

    public PublicOtpController(MobileVerificationService mobile, EmailVerificationService emailVerification) {
        this.mobile = mobile;
        this.emailVerification = emailVerification;
    }

    public record OtpConfig(boolean smsEnabled, boolean emailEnabled, int validMinutes, int resendAfterSeconds, boolean adminMagicLinkEnabled) {}
    public record MobileSendRequest(@NotBlank @Size(max = 30) String phone) {}
    public record MobileVerifyRequest(@NotBlank @Size(max = 30) String phone, @NotBlank @Size(max = 12) String code) {}
    public record LoginOtpSendRequest(@NotBlank @Size(max = 320) String identifier, @Size(max = 16) String channel) {}
    public record LoginOtpVerifyRequest(@NotBlank @Size(max = 320) String identifier, @NotBlank @Size(max = 12) String code) {}

    @GetMapping("/otp/config")
    public OtpConfig config() {
        return new OtpConfig(
            mobile.isSmsEnabled(),
            true,
            MobileVerificationService.CODE_VALID_MINUTES,
            (int) MobileVerificationService.RESEND_COOLDOWN.toSeconds(),
            mobile.isOtpSignInReady()
        );
    }

    @PostMapping("/otp/mobile/send")
    public MobileVerificationService.CodeSent sendMobile(@Valid @RequestBody MobileSendRequest body, HttpServletRequest request) {
        String ipHash = emailVerification.clientHash(PublicEnquiryController.clientAddress(request));
        return mobile.requestMobileCode(body.phone(), ipHash);
    }

    @PostMapping("/otp/mobile/verify")
    public MobileVerificationService.Verified verifyMobile(@Valid @RequestBody MobileVerifyRequest body) {
        return mobile.verifyMobileCode(body.phone(), body.code());
    }

    @PostMapping("/auth/otp/send")
    public MobileVerificationService.LoginOtpSent sendLoginOtp(@Valid @RequestBody LoginOtpSendRequest body, HttpServletRequest request) {
        String ipHash = emailVerification.clientHash(PublicEnquiryController.clientAddress(request));
        return mobile.requestLoginOtp(body.identifier(), body.channel(), ipHash);
    }

    @PostMapping("/auth/otp/verify")
    public MobileVerificationService.LoginOtpVerified verifyLoginOtp(@Valid @RequestBody LoginOtpVerifyRequest body) {
        return mobile.verifyLoginOtp(body.identifier(), body.code());
    }
}
