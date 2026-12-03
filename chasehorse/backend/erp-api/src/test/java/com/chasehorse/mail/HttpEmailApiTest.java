package com.chasehorse.mail;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.net.http.HttpRequest;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;

/** The HTTPS e-mail services get the request shape each one documents. No network calls. */
class HttpEmailApiTest {

    private static final HttpEmailApi.Mail MAIL = new HttpEmailApi.Mail(
        "noreply@chasehorse.com", "Chasehorse", "tech.support@chasehorse.com",
        List.of("priya@example.com"), List.of("ems.admin@chasehorse.com"),
        "123456 is your Chasehorse verification code", "Code: 123456", "<p>Code: <b>123456</b></p>");

    @Test
    @DisplayName("Not configured without a provider and key: SMTP stays in use")
    void notConfigured() {
        assertThat(new HttpEmailApi("", "", "").configured()).isFalse();
        assertThat(new HttpEmailApi("zeptomail", "", "").configured()).isFalse();
        assertThat(new HttpEmailApi("mailgun", "key", "").configured()).isFalse();
        assertThrows(HttpEmailApi.EmailApiException.class, () -> new HttpEmailApi("", "", "").send(MAIL));
    }

    @Test
    @DisplayName("ZeptoMail: India endpoint, Zoho-enczapikey header, ZeptoMail JSON")
    @SuppressWarnings("unchecked")
    void zeptomail() throws Exception {
        HttpEmailApi api = new HttpEmailApi("ZeptoMail", "abc123", "");
        HttpRequest req = api.buildRequest(MAIL);
        assertThat(req.uri().toString()).isEqualTo("https://api.zeptomail.in/v1.1/email");
        assertThat(req.headers().firstValue("Authorization")).contains("Zoho-enczapikey abc123");
        // A token pasted with its prefix is not doubled
        assertThat(new HttpEmailApi("zeptomail", "Zoho-enczapikey abc123", "").buildRequest(MAIL)
            .headers().firstValue("Authorization")).contains("Zoho-enczapikey abc123");

        Map<String, Object> body = api.body(MAIL);
        assertThat(body.get("from")).isEqualTo(Map.of("address", "noreply@chasehorse.com", "name", "Chasehorse"));
        assertThat((List<Object>) body.get("to")).containsExactly(Map.of("email_address", Map.of("address", "priya@example.com")));
        assertThat((List<Object>) body.get("cc")).containsExactly(Map.of("email_address", Map.of("address", "ems.admin@chasehorse.com")));
        assertThat(body).containsEntry("htmlbody", "<p>Code: <b>123456</b></p>").containsEntry("textbody", "Code: 123456");
    }

    @Test
    @DisplayName("Brevo: api-key header and Brevo JSON")
    @SuppressWarnings("unchecked")
    void brevo() throws Exception {
        HttpEmailApi api = new HttpEmailApi("brevo", "xkeysib-1", "");
        HttpRequest req = api.buildRequest(MAIL);
        assertThat(req.uri().toString()).isEqualTo("https://api.brevo.com/v3/smtp/email");
        assertThat(req.headers().firstValue("api-key")).contains("xkeysib-1");
        Map<String, Object> body = api.body(MAIL);
        assertThat(body.get("sender")).isEqualTo(Map.of("email", "noreply@chasehorse.com", "name", "Chasehorse"));
        assertThat((List<Object>) body.get("to")).containsExactly(Map.of("email", "priya@example.com"));
        assertThat(body).containsEntry("replyTo", Map.of("email", "tech.support@chasehorse.com"))
            .containsEntry("htmlContent", "<p>Code: <b>123456</b></p>");
    }

    @Test
    @DisplayName("Resend: bearer token and Resend JSON; a custom endpoint overrides the default")
    void resend() throws Exception {
        HttpEmailApi api = new HttpEmailApi("resend", "re_1", "https://api.example.test/send");
        HttpRequest req = api.buildRequest(MAIL);
        assertThat(req.uri().toString()).isEqualTo("https://api.example.test/send");
        assertThat(req.headers().firstValue("Authorization")).contains("Bearer re_1");
        Map<String, Object> body = api.body(MAIL);
        assertThat(body).containsEntry("from", "Chasehorse <noreply@chasehorse.com>")
            .containsEntry("to", List.of("priya@example.com"))
            .containsEntry("reply_to", "tech.support@chasehorse.com")
            .containsEntry("text", "Code: 123456");
    }
}
