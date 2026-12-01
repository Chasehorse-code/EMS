/*
 * Pure rules, no React Native imports, so they are unit-tested with plain Node (scripts/*.test.mjs).
 */

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';

/**
 * Assignment token from a shared link (https://chasehorse.com/l/<token>, chasehorse-loc://a/<token>,
 * a WhatsApp message containing either) or a bare token. Null when nothing matches.
 */
export function parseToken(text: string | null | undefined): string | null {
  if (!text) return null;
  const link = new RegExp(`(?:/l/|chasehorse-loc://a/)(${UUID})`, 'i').exec(text);
  if (link) return link[1].toLowerCase();
  const bare = new RegExp(`^\\s*(${UUID})\\s*$`, 'i').exec(text);
  return bare ? bare[1].toLowerCase() : null;
}

export interface Fix { lat: number; lon: number; t: number }

/** GPS is read every 2 minutes; only these points are kept and sent. */
export const SAMPLE_MS = 2 * 60_000;
export const MOVING_MS = 5 * 60_000;      // moving: one point every 5 minutes
export const STATIONARY_MS = 10 * 60_000; // standing still: one point every 10 minutes
export const MOVED_M = 100;               // "moving" means at least this far from the last kept point
export const JUMP_M = 1000;               // a long jump is always kept at once

export function distanceM(a: Fix, b: Fix): number {
  const R = 6_371_000;
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export interface Release { version: string; version_code: number; min_version_code: number; apk_url: string; notes: string | null }
export type UpdateState = 'current' | 'available' | 'required';

/** Compares the installed build number with the latest published release. */
export function updateState(installedCode: number, release: Release | null): UpdateState {
  if (!release || !Number.isFinite(installedCode)) return 'current';
  if (installedCode < release.min_version_code) return 'required';
  if (installedCode < release.version_code) return 'available';
  return 'current';
}

/** Whether a new GPS reading should be kept, given the last kept point. */
export function shouldKeep(last: Fix | null, next: Fix): boolean {
  if (!last) return true;
  const elapsed = next.t - last.t;
  if (elapsed <= 0) return false;
  const moved = distanceM(last, next);
  if (moved >= JUMP_M) return true;
  if (elapsed >= STATIONARY_MS) return true;
  // 10 s of slack so a 5-minute boundary is not missed by sampling jitter.
  return elapsed >= MOVING_MS - 10_000 && moved >= MOVED_M;
}
