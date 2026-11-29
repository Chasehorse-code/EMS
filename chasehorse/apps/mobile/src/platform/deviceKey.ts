import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import * as ed from '@noble/ed25519';
import { sha512 } from '@noble/hashes/sha512';
import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils';

/*
 * This phone's signing key. The private key is generated on the phone and kept in
 * expo-secure-store (Android Keystore-backed encryption); only the public key is sent to the
 * server. Location, evidence and handover requests are signed with it, so a stolen password
 * alone cannot impersonate the phone.
 */

ed.etc.sha512Sync = (...m: Uint8Array[]) => sha512(ed.etc.concatBytes(...m));

const PRIVATE_KEY = 'chasehorse.device.ed25519.private';
const DEVICE_ID = 'chasehorse.device.id';
const LAST_TS = 'chasehorse.device.lastTs';

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function toBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i], b = bytes[i + 1], c = bytes[i + 2];
    out += B64[a >> 2] + B64[((a & 3) << 4) | ((b ?? 0) >> 4)]
      + (b === undefined ? '=' : B64[((b & 15) << 2) | ((c ?? 0) >> 6)])
      + (c === undefined ? '=' : B64[c & 63]);
  }
  return out;
}

function fromHex(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
  return out;
}

let cachedPrivate: Uint8Array | null = null;

async function privateKey(): Promise<Uint8Array> {
  if (cachedPrivate) return cachedPrivate;
  const stored = await SecureStore.getItemAsync(PRIVATE_KEY);
  if (stored) {
    cachedPrivate = fromHex(stored);
    return cachedPrivate;
  }
  const fresh = Crypto.getRandomBytes(32);
  await SecureStore.setItemAsync(PRIVATE_KEY, bytesToHex(fresh), {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
  cachedPrivate = fresh;
  return fresh;
}

export async function publicKeyBase64(): Promise<string> {
  return toBase64(ed.getPublicKey(await privateKey()));
}

export async function getDeviceId(): Promise<string | null> {
  return SecureStore.getItemAsync(DEVICE_ID);
}

export async function setDeviceId(id: string): Promise<void> {
  await SecureStore.setItemAsync(DEVICE_ID, id);
}

/** Wipes the key (sign-out on a shared phone). The next sign-in registers a new phone. */
export async function forgetDevice(): Promise<void> {
  cachedPrivate = null;
  await SecureStore.deleteItemAsync(PRIVATE_KEY);
  await SecureStore.deleteItemAsync(DEVICE_ID);
  await SecureStore.deleteItemAsync(LAST_TS);
}

let lastTs = 0;

/** Strictly increasing millisecond timestamp (the server rejects reused ones). */
async function nextTimestamp(): Promise<number> {
  if (!lastTs) lastTs = Number((await SecureStore.getItemAsync(LAST_TS)) ?? 0);
  const ts = Math.max(Date.now(), lastTs + 1);
  lastTs = ts;
  await SecureStore.setItemAsync(LAST_TS, String(ts));
  return ts;
}

/** Headers proving the request comes from this approved phone. Path must include /api/v1. */
export async function signRequest(method: string, path: string, body: string): Promise<Record<string, string>> {
  const deviceId = await getDeviceId();
  if (!deviceId) throw new Error('This phone is not registered yet');
  const ts = await nextTimestamp();
  const message = `${method.toUpperCase()}\n${path}\n${ts}\n${bytesToHex(sha256(utf8ToBytes(body)))}`;
  const signature = ed.sign(utf8ToBytes(message), await privateKey());
  return {
    'X-Device-Id': deviceId,
    'X-Device-Timestamp': String(ts),
    'X-Device-Signature': toBase64(signature),
  };
}
