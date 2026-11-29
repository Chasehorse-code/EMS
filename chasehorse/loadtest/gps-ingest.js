// k6: phones uploading GPS batches (signed like the app), then a reconnect burst. Staging only.
import http from 'k6/http';
import crypto from 'k6/crypto';
import { check, sleep } from 'k6';
import { SharedArray } from 'k6/data';
import exec from 'k6/execution';

const BASE = __ENV.BASE_URL;
const PATH_PREFIX = BASE.replace(/^https?:\/\/[^/]+/, '');
const users = new SharedArray('users', () => JSON.parse(open('./users.json')));

export const options = {
  scenarios: {
    // 10,000 phones, one batch every 5 minutes ≈ 33 batches/s.
    steady: { executor: 'constant-arrival-rate', rate: 33, timeUnit: '1s', duration: '20m', preAllocatedVUs: 200, maxVUs: 1000 },
    // 2,000 phones come back online at once, each with an hour of points.
    reconnect: { executor: 'shared-iterations', vus: 500, iterations: 2000, startTime: '10m', exec: 'burst' },
  },
  thresholds: {
    'http_req_duration{kind:batch}': ['p(95)<500'],
    'checks{kind:batch}': ['rate>0.999'],
  },
};

// k6 has no Ed25519; signing is delegated to a small sidecar on staging (SIGNER_URL) that holds
// the test keys, or replaced by pre-signed requests. Without SIGNER_URL the script only checks
// that unsigned uploads are refused (403), which still exercises the auth path under load.
const SIGNER = __ENV.SIGNER_URL;

function points(n) {
  const now = Date.now();
  const seqBase = exec.scenario.iterationInTest * 1000;
  return Array.from({ length: n }, (_, i) => ({
    seq: seqBase + i, lat: 16.3 + Math.random() * 0.01, lon: 80.4 + Math.random() * 0.01,
    accuracyM: 10, speedKmh: 40, batteryPct: 80, recordedAtMs: now - (n - i) * 300000 / Math.max(1, n), mock: false,
  }));
}

function upload(n) {
  const u = users[exec.vu.idInTest % users.length];
  const body = JSON.stringify({ sessionId: u.sessionId, points: points(n) });
  const headers = { Authorization: `Bearer ${u.token}`, 'Content-Type': 'application/json' };
  if (SIGNER) {
    const ts = Date.now();
    const msg = `POST\n${PATH_PREFIX}/location/batch\n${ts}\n${crypto.sha256(body, 'hex')}`;
    const sig = http.post(SIGNER, JSON.stringify({ deviceId: u.deviceId, message: msg })).json('signature');
    Object.assign(headers, { 'X-Device-Id': u.deviceId, 'X-Device-Timestamp': String(ts), 'X-Device-Signature': sig });
  }
  const res = http.post(`${BASE}/location/batch`, body, { headers, tags: { kind: 'batch' } });
  check(res, SIGNER ? { 'accepted': (r) => r.status === 200 } : { 'unsigned refused': (r) => r.status === 403 }, { kind: 'batch' });
}

export default function () {
  upload(1);
}

export function burst() {
  upload(12);
  sleep(1);
}
