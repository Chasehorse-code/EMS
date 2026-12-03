package com.chasehorse.accounts;

import java.util.Map;
import java.util.UUID;

/**
 * Creates sign-in accounts in Supabase Auth and issues one-time "set your password" links.
 * The link itself is sent by our own e-mail (branded, from the support address), not by Supabase.
 */
public interface AuthAdmin {

    /** A created or existing auth user and the one-time token for the set-password link. */
    record Link(UUID userId, String hashedToken, String type) {}

    /** Whether the Supabase Admin secret key is configured on this server for magic-link / invite APIs. */
    default boolean isConfigured() {
        return true;
    }

    /** Creates the auth user (the database trigger then creates the profile) and returns an invite token. */
    Link invite(String email, Map<String, Object> metadata);

    /** A fresh set-password token for an existing user (re-sending the invite). */
    Link passwordLink(String email);

    /** A one-time sign-in token (magiclink) issued after OTP verification. */
    default Link magicLink(String email) {
        return passwordLink(email);
    }
}
