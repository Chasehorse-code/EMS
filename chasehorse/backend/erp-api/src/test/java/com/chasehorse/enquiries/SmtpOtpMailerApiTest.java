package com.chasehorse.enquiries;

import com.chasehorse.mail.HttpEmailApi;
import com.chasehorse.mail.MailSettings;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.boot.autoconfigure.mail.MailProperties;

import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;

/** Verification codes go through the HTTPS e-mail service when one is set up (hosts that block SMTP). */
class SmtpOtpMailerApiTest {

    static class RecordingApi extends HttpEmailApi {
        final List<Mail> sent = new ArrayList<>();
        boolean fail;
        RecordingApi() { super("brevo", "test-key", ""); }
        @Override public void send(Mail mail) throws EmailApiException {
            if (fail) throw new EmailApiException("brevo answered 401: unauthorised");
            sent.add(mail);
        }
    }

    private static SmtpOtpMailer mailer(RecordingApi api) {
        // MAIL_ENABLED=true but no SMTP passwords: exactly the Render free-plan set-up.
        EnquirySettings settings = new EnquirySettings("alerts@chasehorse.com", "x".repeat(48),
            "noreply@chasehorse.com", "Chasehorse", "", false);
        MailSettings mail = new MailSettings(true, "tech.support@chasehorse.com", "Chasehorse Support",
            "ems.admin@chasehorse.com", "https://ems-eta-nine.vercel.app");
        return new SmtpOtpMailer(settings, new MailProperties(), mail, null, api);
    }

    @Test
    @DisplayName("The code is sent through the e-mail API from the noreply address, with no SMTP needed")
    void sendsThroughApi() {
        RecordingApi api = new RecordingApi();
        mailer(api).sendCode("priya@example.com", "482913", 10);

        assertThat(api.sent).hasSize(1);
        HttpEmailApi.Mail mail = api.sent.get(0);
        assertThat(mail.fromAddress()).isEqualTo("noreply@chasehorse.com");
        assertThat(mail.to()).containsExactly("priya@example.com");
        assertThat(mail.subject()).isEqualTo("482913 is your Chasehorse verification code");
        assertThat(mail.text()).contains("482913").contains("10 minutes");
    }

    @Test
    @DisplayName("If the API refuses and no SMTP is set up, the send fails clearly (the form shows 'couldn't send')")
    void apiFailureWithoutSmtp() {
        RecordingApi api = new RecordingApi();
        api.fail = true;
        assertThrows(OtpMailer.OtpDeliveryException.class, () -> mailer(api).sendCode("priya@example.com", "482913", 10));
    }
}
