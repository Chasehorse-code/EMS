package com.chasehorse.mail;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Sends e-mail through an HTTPS e-mail service instead of an SMTP connection.
 *
 * <p>Hosts such as Render's free instances block outgoing SMTP ports (25/465/587), so SMTP sends
 * time out there. With {@code EMAIL_API_PROVIDER} and {@code EMAIL_API_KEY} set, every e-mail
 * (verification codes and the outbox) goes over HTTPS (port 443) instead:
 * <ul>
 *   <li>{@code zeptomail} — Zoho ZeptoMail; default endpoint is the India data centre
 *       ({@code https://api.zeptomail.in/v1.1/email}); key = the "Send Mail token".</li>
 *   <li>{@code brevo} — Brevo transactional e-mail; key = an API key (v3).</li>
 *   <li>{@code resend} — Resend; key = an API key.</li>
 * </ul>
 * {@code EMAIL_API_URL} overrides the endpoint (e.g. ZeptoMail's .com data centre).
 * The sender address's domain must be verified with the chosen service.
 */
@Component
public class HttpEmailApi {

    private static final Logger log = LoggerFactory.getLogger(HttpEmailApi.class);

    /** Why a send failed (bad key, unverified sender, service down…). */
    public static class EmailApiException extends Exception {
        public EmailApiException(String message) { super(message); }
    }

    public record Mail(String fromAddress, String fromName, String replyTo, List<String> to, List<String> cc,
                       String subject, String text, String html) {}

    enum Provider { ZEPTOMAIL, BREVO, RESEND }

    private final Provider provider;
    private final String apiKey;
    private final String endpoint;
    private final ObjectMapper json = new ObjectMapper();
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(8)).build();

    public HttpEmailApi(
        @Value("${EMAIL_API_PROVIDER:}") String provider,
        @Value("${EMAIL_API_KEY:}") String apiKey,
        @Value("${EMAIL_API_URL:}") String endpoint
    ) {
        Provider p = null;
        if (provider != null && !provider.isBlank()) {
            try {
                p = Provider.valueOf(provider.trim().toUpperCase(Locale.ROOT));
            } catch (IllegalArgumentException e) {
                log.error("EMAIL_API_PROVIDER '{}' is not supported (use zeptomail, brevo or resend); using SMTP.", provider);
            }
        }
        this.apiKey = apiKey == null ? "" : apiKey.trim();
        this.provider = this.apiKey.isEmpty() ? null : p;
        this.endpoint = endpoint != null && !endpoint.isBlank() ? endpoint.trim() : defaultEndpoint(this.provider);
        if (this.provider != null) log.info("E-mail is sent through the {} HTTPS API", this.provider.name().toLowerCase(Locale.ROOT));
    }

    private static String defaultEndpoint(Provider p) {
        if (p == null) return "";
        return switch (p) {
            case ZEPTOMAIL -> "https://api.zeptomail.in/v1.1/email";
            case BREVO -> "https://api.brevo.com/v3/smtp/email";
            case RESEND -> "https://api.resend.com/emails";
        };
    }

    /** True when an e-mail service is set up; then it is used instead of SMTP. */
    public boolean configured() {
        return provider != null;
    }

    public void send(Mail mail) throws EmailApiException {
        if (!configured()) throw new EmailApiException("No e-mail API configured");
        HttpRequest request = buildRequest(mail);
        try {
            HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() / 100 != 2) {
                String body = response.body() == null ? "" : response.body();
                throw new EmailApiException(provider.name().toLowerCase(Locale.ROOT) + " answered " + response.statusCode()
                    + ": " + (body.length() > 300 ? body.substring(0, 300) : body));
            }
        } catch (EmailApiException e) {
            throw e;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new EmailApiException("Interrupted while sending");
        } catch (Exception e) {
            throw new EmailApiException(e.getClass().getSimpleName() + ": " + e.getMessage());
        }
    }

    /** The provider-specific HTTPS request (package-visible for tests). */
    HttpRequest buildRequest(Mail mail) throws EmailApiException {
        try {
            HttpRequest.Builder builder = HttpRequest.newBuilder(URI.create(endpoint))
                .timeout(Duration.ofSeconds(15))
                .header("Content-Type", "application/json")
                .header("Accept", "application/json");
            switch (provider) {
                case ZEPTOMAIL -> builder.header("Authorization",
                    apiKey.toLowerCase(Locale.ROOT).startsWith("zoho-enczapikey") ? apiKey : "Zoho-enczapikey " + apiKey);
                case BREVO -> builder.header("api-key", apiKey);
                case RESEND -> builder.header("Authorization", "Bearer " + apiKey);
            }
            return builder.POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body(mail)))).build();
        } catch (Exception e) {
            throw new EmailApiException("Could not build the e-mail request: " + e.getMessage());
        }
    }

    /** JSON body for the configured provider (package-visible for tests). */
    Map<String, Object> body(Mail mail) {
        Map<String, Object> b = new LinkedHashMap<>();
        List<String> cc = mail.cc() == null ? List.of() : mail.cc().stream().filter(s -> s != null && !s.isBlank()).toList();
        switch (provider) {
            case ZEPTOMAIL -> {
                b.put("from", Map.of("address", mail.fromAddress(), "name", mail.fromName()));
                b.put("to", mail.to().stream().map(a -> Map.of("email_address", Map.of("address", a))).toList());
                if (!cc.isEmpty()) b.put("cc", cc.stream().map(a -> Map.of("email_address", Map.of("address", a))).toList());
                if (mail.replyTo() != null) b.put("reply_to", List.of(Map.of("address", mail.replyTo())));
                b.put("subject", mail.subject());
                if (mail.html() != null) b.put("htmlbody", mail.html());
                if (mail.text() != null) b.put("textbody", mail.text());
            }
            case BREVO -> {
                b.put("sender", Map.of("email", mail.fromAddress(), "name", mail.fromName()));
                b.put("to", mail.to().stream().map(a -> Map.of("email", a)).toList());
                if (!cc.isEmpty()) b.put("cc", cc.stream().map(a -> Map.of("email", a)).toList());
                if (mail.replyTo() != null) b.put("replyTo", Map.of("email", mail.replyTo()));
                b.put("subject", mail.subject());
                if (mail.html() != null) b.put("htmlContent", mail.html());
                if (mail.text() != null) b.put("textContent", mail.text());
            }
            case RESEND -> {
                b.put("from", mail.fromName() + " <" + mail.fromAddress() + ">");
                b.put("to", mail.to());
                if (!cc.isEmpty()) b.put("cc", cc);
                if (mail.replyTo() != null) b.put("reply_to", mail.replyTo());
                b.put("subject", mail.subject());
                if (mail.html() != null) b.put("html", mail.html());
                if (mail.text() != null) b.put("text", mail.text());
            }
        }
        return b;
    }
}
