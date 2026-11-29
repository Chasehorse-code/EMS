package com.chasehorse.platform.devices;

import java.nio.charset.StandardCharsets;
import java.security.KeyFactory;
import java.security.MessageDigest;
import java.security.PublicKey;
import java.security.Signature;
import java.security.spec.X509EncodedKeySpec;
import java.util.Base64;
import java.util.HexFormat;

/**
 * Ed25519 request signatures from the mobile app.
 *
 * <p>The phone signs {@code METHOD \n PATH \n TIMESTAMP_MS \n SHA256_HEX(body)} with a private key
 * kept in Android Keystore-backed secure storage; the server stores only the raw 32-byte public
 * key (base64). A copied password or token alone cannot produce these signatures.
 */
public final class DeviceSignature {
    /** DER prefix that turns a raw 32-byte Ed25519 key into an X.509 SubjectPublicKeyInfo. */
    private static final byte[] X509_PREFIX = HexFormat.of().parseHex("302a300506032b6570032100");

    private DeviceSignature() {}

    public static PublicKey parsePublicKey(String base64) {
        byte[] raw;
        try {
            raw = Base64.getDecoder().decode(base64.trim());
        } catch (RuntimeException e) {
            throw new IllegalArgumentException("Public key is not valid base64");
        }
        if (raw.length != 32) throw new IllegalArgumentException("Public key must be a 32-byte Ed25519 key");
        byte[] der = new byte[X509_PREFIX.length + raw.length];
        System.arraycopy(X509_PREFIX, 0, der, 0, X509_PREFIX.length);
        System.arraycopy(raw, 0, der, X509_PREFIX.length, raw.length);
        try {
            return KeyFactory.getInstance("Ed25519").generatePublic(new X509EncodedKeySpec(der));
        } catch (Exception e) {
            throw new IllegalArgumentException("Public key is not a valid Ed25519 key");
        }
    }

    public static String canonical(String method, String path, long timestampMs, byte[] body) {
        return method.toUpperCase() + "\n" + path + "\n" + timestampMs + "\n" + sha256Hex(body == null ? new byte[0] : body);
    }

    public static boolean verify(String publicKeyB64, String message, String signatureB64) {
        try {
            Signature sig = Signature.getInstance("Ed25519");
            sig.initVerify(parsePublicKey(publicKeyB64));
            sig.update(message.getBytes(StandardCharsets.UTF_8));
            return sig.verify(Base64.getDecoder().decode(signatureB64.trim()));
        } catch (Exception e) {
            return false;
        }
    }

    public static String sha256Hex(byte[] data) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(data));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
