import * as SQLite from 'expo-sqlite';
import type { PingPoint } from './api';

/*
 * Points waiting to be sent. They stay on the phone until the server confirms them, so a dead
 * network loses nothing; the server ignores duplicates, so resending after a crash is safe.
 * Capped at 7 days / 5,000 points per assignment (about 17 days at one point every 5 minutes).
 */

const MAX_POINTS = 5000;
const MAX_AGE_MS = 7 * 24 * 3600_000;

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

function db(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const handle = await SQLite.openDatabaseAsync('chasehorse-tracking.db');
      await handle.execAsync(`
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS points (
          seq INTEGER PRIMARY KEY AUTOINCREMENT,
          token TEXT NOT NULL,
          lat REAL NOT NULL, lon REAL NOT NULL,
          acc REAL, speed_kmh REAL, battery INTEGER,
          t INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS ix_points_token ON points(token, seq);
      `);
      return handle;
    })().catch((e) => { dbPromise = null; throw e; });
  }
  return dbPromise;
}

export async function enqueue(token: string, points: PingPoint[]): Promise<void> {
  if (points.length === 0) return;
  const d = await db();
  await d.withTransactionAsync(async () => {
    for (const p of points) {
      await d.runAsync('INSERT INTO points (token, lat, lon, acc, speed_kmh, battery, t) VALUES (?, ?, ?, ?, ?, ?, ?)',
        token, p.lat, p.lon, p.acc, p.speed_kmh, p.battery, p.t);
    }
    await d.runAsync('DELETE FROM points WHERE t < ?', Date.now() - MAX_AGE_MS);
    await d.runAsync(
      `DELETE FROM points WHERE token = ? AND seq NOT IN (SELECT seq FROM points WHERE token = ? ORDER BY seq DESC LIMIT ${MAX_POINTS})`,
      token, token);
  });
}

export async function peek(token: string, limit = 500): Promise<Array<PingPoint & { seq: number }>> {
  const d = await db();
  return d.getAllAsync<PingPoint & { seq: number }>(
    'SELECT seq, lat, lon, acc, speed_kmh, battery, t FROM points WHERE token = ? ORDER BY seq ASC LIMIT ?', token, limit);
}

export async function acknowledge(token: string, upToSeq: number): Promise<void> {
  const d = await db();
  await d.runAsync('DELETE FROM points WHERE token = ? AND seq <= ?', token, upToSeq);
}

export async function pendingCount(token: string): Promise<number> {
  const d = await db();
  return (await d.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM points WHERE token = ?', token))?.n ?? 0;
}

export async function clear(token: string): Promise<void> {
  const d = await db();
  await d.runAsync('DELETE FROM points WHERE token = ?', token);
}
