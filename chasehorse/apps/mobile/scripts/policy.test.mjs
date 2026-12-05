// Run: npm test  (Node 22.6+ strips the TypeScript types of src/policy.ts on import)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseToken, shouldKeep, distanceM, updateState } from '../src/driver/policy.ts';

test('update check: current, available, required', () => {
  const r = { version: '1.2.0', version_code: 3, min_version_code: 2, apk_url: 'x', notes: null };
  assert.equal(updateState(3, r), 'current');
  assert.equal(updateState(4, r), 'current');
  assert.equal(updateState(2, r), 'available');
  assert.equal(updateState(1, r), 'required');
  assert.equal(updateState(1, null), 'current');
});

const T = '3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b';
const MIN = 60_000;
const at = (lat, lon, mins) => ({ lat, lon, t: mins * MIN });

test('parseToken reads web links, app links, WhatsApp text and bare tokens', () => {
  assert.equal(parseToken(`https://chasehorse.com/l/${T}`), T);
  assert.equal(parseToken(`https://www.chasehorse.com/l/${T.toUpperCase()}?x=1`), T);
  assert.equal(parseToken(`chasehorse-loc://a/${T}`), T);
  assert.equal(parseToken(`chasehorse://l/${T}`), T);
  assert.equal(parseToken(`Hi yash, open your trip: https://chasehorse.com/l/${T} thanks`), T);
  assert.equal(parseToken(`  ${T}  `), T);
});

test('parseToken rejects other links and junk', () => {
  assert.equal(parseToken(`https://chasehorse.com/driver/${T}`), null);
  assert.equal(parseToken('hello'), null);
  assert.equal(parseToken(''), null);
  assert.equal(parseToken(null), null);
});

test('first point is always kept', () => {
  assert.equal(shouldKeep(null, at(17.38, 78.48, 0)), true);
});

test('moving: one point per 5 minutes', () => {
  const last = at(17.38, 78.48, 0);
  assert.equal(shouldKeep(last, at(17.385, 78.48, 2)), false);   // ~550 m after 2 min
  assert.equal(shouldKeep(last, at(17.385, 78.48, 4)), false);
  assert.equal(shouldKeep(last, at(17.385, 78.48, 5)), true);
});

test('standing still: one point per 10 minutes', () => {
  const last = at(17.38, 78.48, 0);
  assert.equal(shouldKeep(last, at(17.38001, 78.48, 6)), false);   // ~1 m
  assert.equal(shouldKeep(last, at(17.38001, 78.48, 8)), false);
  assert.equal(shouldKeep(last, at(17.38001, 78.48, 10)), true);
});

test('a jump of 1 km or more is kept at once', () => {
  const last = at(17.38, 78.48, 0);
  assert.equal(shouldKeep(last, at(17.395, 78.48, 2)), true);     // ~1.67 km
});

test('old or duplicate readings are dropped', () => {
  const last = at(17.38, 78.48, 10);
  assert.equal(shouldKeep(last, at(17.5, 78.48, 10)), false);
  assert.equal(shouldKeep(last, at(17.5, 78.48, 9)), false);
});

test('distance is in metres', () => {
  const d = distanceM(at(17.385, 78.4867, 0), at(17.4399, 78.4983, 0)); // Hyderabad centre to Secunderabad
  assert.ok(d > 6000 && d < 6500, `got ${d}`);
});
