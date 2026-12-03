package com.chasehorse.enquiries;

import com.chasehorse.mail.EmailLayout;
import com.chasehorse.mail.HttpEmailApi;
import com.chasehorse.mail.MailSettings;
import jakarta.mail.internet.InternetAddress;
import jakarta.mail.internet.MimeMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.mail.MailProperties;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;
import java.util.Properties;

/**
 * Sends verification codes synchronously through SMTP (Zoho), preferring the dedicated
 * {@code NOREPLY_MAIL_USERNAME}/{@code NOREPLY_MAIL_PASSWORD} mailbox and automatically falling back
 * to the primary {@code spring.mail} mailbox ({@code MAIL_USERNAME}/{@code MAIL_PASSWORD}) when the
 * noreply credentials are missing or fail.
 */
@Component
public class SmtpOtpMailer implements OtpMailer {
    private static final Logger log = LoggerFactory.getLogger(SmtpOtpMailer.class);

    private final EnquirySettings settings;
    private final MailSettings mailSettings;
    private final JavaMailSenderImpl noreplySender;
    private final JavaMailSender primarySender;
    private final boolean noreplyConfigured;
    private final boolean primaryConfigured;
    /** HTTPS e-mail service (ZeptoMail / Brevo / Resend), tried first when set up: SMTP ports are blocked on some hosts. */
    private final HttpEmailApi httpApi;

    public SmtpOtpMailer(EnquirySettings settings, MailProperties mail, MailSettings mailSettings) {
        this(settings, mail, mailSettings, null, null);
    }

    public SmtpOtpMailer(EnquirySettings settings, MailProperties mail, MailSettings mailSettings, JavaMailSender primarySender) {
        this(settings, mail, mailSettings, primarySender, null);
    }

    @Autowired
    public SmtpOtpMailer(
        EnquirySettings settings,
        MailProperties mail,
        MailSettings mailSettings,
        @Autowired(required = false) JavaMailSender primarySender,
        @Autowired(required = false) HttpEmailApi httpApi
    ) {
        this.httpApi = httpApi;
        this.settings = settings;
        this.mailSettings = mailSettings;
        this.primarySender = primarySender;
        this.noreplyConfigured = mailSettings.enabled()
            && settings.noreplyPassword() != null && !settings.noreplyPassword().isBlank();
        this.primaryConfigured = mailSettings.enabled()
            && primarySender != null
            && mail.getPassword() != null && !mail.getPassword().isBlank();

        JavaMailSenderImpl impl = new JavaMailSenderImpl();
        impl.setHost(mail.getHost());
        if (mail.getPort() != null) impl.setPort(mail.getPort());
        impl.setProtocol(mail.getProtocol());
        impl.setUsername(settings.noreplyAddress());
        impl.setPassword(settings.noreplyPassword());
        impl.setDefaultEncoding("UTF-8");
        Properties props = new Properties();
        props.putAll(mail.getProperties());
        if (Integer.valueOf(587).equals(mail.getPort())) {
            props.put("mail.smtp.ssl.enable", "false");
            props.put("mail.smtp.starttls.enable", "true");
            props.put("mail.smtp.starttls.required", "true");
        }
        impl.setJavaMailProperties(props);
        this.noreplySender = impl;

        if (!noreplyConfigured && !primaryConfigured) {
            log.warn("Verification-code e-mail is not configured (MAIL_ENABLED / NOREPLY_MAIL_PASSWORD / MAIL_PASSWORD). "
                + (settings.logCodesForDevelopment()
                    ? "Codes will be written to this log (development mode)."
                    : "Website forms cannot verify e-mail addresses until SMTP is configured."));
        } else if (!noreplyConfigured) {
            log.info("NOREPLY_MAIL_PASSWORD not set; verification codes will send via primary mailbox ({}).",
                mailSettings.fromAddress());
        }
    }

    @Override
    public void sendCode(String email, String code, int validMinutes) {
        boolean apiConfigured = httpApi != null && httpApi.configured();
        Exception apiError = null;
        if (apiConfigured) {
            EmailLayout.Bodies apiBody = EmailLayout.render(
                "Hello,",
                List.of("Use this code to verify your e-mail address on chasehorse.com:"),
                Map.of("Verification code", code, "Valid for", validMinutes + " minutes"),
                null, null,
                "Chasehorse · " + settings.noreplyAddress(),
                "If you didn't request this code, you can ignore this e-mail. Never share it with anyone.");
            try {
                httpApi.send(new HttpEmailApi.Mail(settings.noreplyAddress(), settings.noreplyName(), null,
                    List.of(email), List.of(), code + " is your Chasehorse verification code", apiBody.text(), apiBody.html()));
                return;
            } catch (HttpEmailApi.EmailApiException e) {
                apiError = e;
                log.warn("E-mail API send of a verification code failed ({}); trying SMTP if configured.", e.getMessage());
            }
        }
        if (!noreplyConfigured && !primaryConfigured) {
            if (apiError != null) throw new OtpDeliveryException("Could not send the verification e-mail", apiError);
            if (settings.logCodesForDevelopment()) {
                log.warn("[DEV ONLY] Verification code for {}: {}", email, code);
                return;
            }
            throw new OtpDeliveryException("E-mail verification is not configured on the server", null);
        }

        EmailLayout.Bodies body = EmailLayout.render(
            "Hello,",
            List.of("Use this code to verify your e-mail address on chasehorse.com:"),
            Map.of("Verification code", code, "Valid for", validMinutes + " minutes"),
            null, null,
            "Chasehorse · " + (noreplyConfigured ? settings.noreplyAddress() : mailSettings.fromAddress()),
            "If you didn't request this code, you can ignore this e-mail. Never share it with anyone.");

        Exception lastError = null;
        if (noreplyConfigured) {
            try {
                sendWith(noreplySender, settings.noreplyAddress(), settings.noreplyName(), null, email, code, body);
                return;
            } catch (Exception e) {
                lastError = e;
                log.warn("Noreply SMTP send failed ({}: {}); trying fallback if configured.",
                    e.getClass().getSimpleName(), e.getMessage());
            }
        }

        if (primaryConfigured) {
            try {
                sendWith(primarySender, mailSettings.fromAddress(), mailSettings.fromName(),
                    settings.noreplyAddress(), email, code, body);
                return;
            } catch (Exception e) {
                lastError = e;
                log.error("Primary SMTP fallback failed ({}: {})", e.getClass().getSimpleName(), e.getMessage());
            }
        }

        throw new OtpDeliveryException("Could not send the verification e-mail", lastError);
    }

    private void sendWith(
        JavaMailSender sender,
        String fromAddress,
        String fromName,
        String replyTo,
        String toEmail,
        String code,
        EmailLayout.Bodies body
    ) throws Exception {
        MimeMessage mime = sender.createMimeMessage();
        MimeMessageHelper helper = new MimeMessageHelper(mime, true, "UTF-8");
        helper.setFrom(new InternetAddress(fromAddress, fromName, "UTF-8"));
        if (replyTo != null && !replyTo.isBlank() && !replyTo.equalsIgnoreCase(fromAddress)) {
            helper.setReplyTo(new InternetAddress(replyTo, settings.noreplyName(), "UTF-8"));
        }
        helper.setTo(toEmail);
        helper.setSubject(code + " is your Chasehorse verification code");
        helper.setText(body.text(), body.html());
        sender.send(mime);
    }
}
