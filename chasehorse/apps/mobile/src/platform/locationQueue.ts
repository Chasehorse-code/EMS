import * as SQLite from 'expo-sqlite';
import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import { bytesToHex } from '@noble/hashes/utils';
import type { BatchPoint } from './platformClient';

/*
 * Offline queue for GPS points. Stored in an SQLCipher-encrypted database whose key lives in
 * secure storage. Points stay until the server confirms them, so nothing is lost when the
 * network drops. Capped at 5,000 points / 7 days; anything dropped is counted, never silent.
 */

const DB_KEY = 'chasehorse.queue.key';
const MAX_POINTS = 5000;
const MAX_AGE_MS = 7 * 24 * 3600 * 1000;

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function db(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      let key = await SecureStore.getItemAsync(DB_KEY);
      if (!key) {
        key = bytesToHex(Crypto.getRandomBytes(32));
        await SecureStore.setItemAsync(DB_KEY, key, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
      }
      const handle = await SQLite.openDatabaseAsync('chasehorse-location.db');
      await handle.execAsync(`PRAGMA key = "x'${key}'";`);
      await handle.execAsync(`
        CREATE TABLE IF NOT EXISTS points (
          seq INTEGER PRIMARY KEY AUTOINCREMENT,
          session_id TEXT NOT NULL,
          lat REAL NOT NULL, lon REAL NOT NULL,
          accuracy_m REAL, speed_kmh REAL, battery_pct INTEGER,
          recorded_at INTEGER NOT NULL, mock INTEGER NOT NULL DEFAULT 0
        );
        CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);
      `);
      return handle;
    })();
  }
  return dbPromise;
}

export interface QueuedPoint extends Omit<BatchPoint, 'seq'> {
  sessionId: string;
}

export async function enqueue(points: QueuedPoint[]): Promise<void> {
  if (points.length === 0) return;
  const d = await db();
  await d.withTransactionAsync(async () => {
    for (const p of points) {
      await d.runAsync(
        'INSERT INTO points (session_id, lat, lon, accuracy_m, speed_kmh, battery_pct, recorded_at, mock) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        p.sessionId, p.lat, p.lon, p.accuracyM, p.speedKmh, p.batteryPct, p.recordedAtMs, p.mock ? 1 : 0,
      );
    }
  });
  await trim(d);
}

async function trim(d: SQLite.SQLiteDatabase): Promise<void> {
  const cutoff = Date.now() - MAX_AGE_MS;
  const old = await d.runAsync('DELETE FROM points WHERE recorded_at < ?', cutoff);
  const count = (await d.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM points'))?.n ?? 0;
  let dropped = old.changes;
  if (count > MAX_POINTS) {
    const extra = await d.runAsync(
      'DELETE FROM points WHERE seq IN (SELECT seq FROM points ORDER BY seq ASC LIMIT ?)', count - MAX_POINTS);
    dropped += extra.changes;
  }
  if (dropped > 0) {
    const prev = Number((await d.getFirstAsync<{ v: string }>("SELECT v FROM meta WHERE k = 'dropped'"))?.v ?? 0);
    await d.runAsync("INSERT OR REPLACE INTO meta (k, v) VALUES ('dropped', ?)", String(prev + dropped));
  }
}

/** Oldest queued points for one session, ready to upload. */
export async function peek(sessionId: string, limit = 500): Promise<BatchPoint[]> {
  const d = await db();
  const rows = await d.getAllAsync<{
    seq: number; lat: number; lon: number; accuracy_m: number | null; speed_kmh: number | null;
    battery_pct: number | null; recorded_at: number; mock: number;
  }>('SELECT * FROM points WHERE session_id = ? ORDER BY seq ASC LIMIT ?', sessionId, limit);
  return rows.map((r) => ({
    seq: r.seq, lat: r.lat, lon: r.lon, accuracyM: r.accuracy_m, speedKmh: r.speed_kmh,
    batteryPct: r.battery_pct, recordedAtMs: r.recorded_at, mock: r.mock === 1,
  }));
}

/** Server confirmed everything up to and including this seq. */
export async function acknowledge(sessionId: string, upToSeq: number): Promise<void> {
  const d = await db();
  await d.runAsync('DELETE FROM points WHERE session_id = ? AND seq <= ?', sessionId, upToSeq);
}

/** Points of a session that ended can no longer be uploaded; drop them (counted). */
export async function discardOtherSessions(currentSessionId: string | null): Promise<void> {
  const d = await db();
  const res = currentSessionId
    ? await d.runAsync('DELETE FROM points WHERE session_id <> ? AND recorded_at < ?', currentSessionId, Date.now() - 3600 * 1000)
    : await d.runAsync('DELETE FROM points WHERE recorded_at < ?', Date.now() - 3600 * 1000);
  if (res.changes > 0) {
    const prev = Number((await d.getFirstAsync<{ v: string }>("SELECT v FROM meta WHERE k = 'dropped'"))?.v ?? 0);
    await d.runAsync("INSERT OR REPLACE INTO meta (k, v) VALUES ('dropped', ?)", String(prev + res.changes));
  }
}

export async function pendingCount(): Promise<number> {
  const d = await db();
  return (await d.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM points'))?.n ?? 0;
}

export async function setMeta(k: string, v: string | null): Promise<void> {
  const d = await db();
  if (v === null) await d.runAsync('DELETE FROM meta WHERE k = ?', k);
  else await d.runAsync('INSERT OR REPLACE INTO meta (k, v) VALUES (?, ?)', k, v);
}

export async function getMeta(k: string): Promise<string | null> {
  const d = await db();
  return (await d.getFirstAsync<{ v: string }>('SELECT v FROM meta WHERE k = ?', k))?.v ?? null;
}
