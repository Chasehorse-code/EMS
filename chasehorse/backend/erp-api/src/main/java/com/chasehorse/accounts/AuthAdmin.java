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

    /** Creates the auth user (the database trigger then creates the profile) and returns an invite token. */
    Link invite(String email, Map<String, Object> metadata);

    /** A fresh set-password token for an existing user (re-sending the invite). */
    Link passwordLink(String email);
}
