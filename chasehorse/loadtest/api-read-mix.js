// k6: signed-in users browsing the portals. Staging only.
import http from 'k6/http';
import { check, sleep } from 'k6';
import { SharedArray } from 'k6/data';

const BASE = __ENV.BASE_URL;
const users = new SharedArray('users', () => JSON.parse(open('./users.json')));

export const options = {
  scenarios: {
    browse: {
      executor: 'ramping-vus',
      stages: [
        { duration: '5m', target: 2000 },
        { duration: '10m', target: 10000 },
        { duration: '15m', target: 10000 },
        { duration: '5m', target: 0 },
      ],
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.001'],
    http_req_duration: ['p(95)<300', 'p(99)<1000'],
  },
};

const PATHS = ['/me/access', '/dashboard/stats', '/tasks', '/notifications', '/sessions/current', '/location/me'];

export default function () {
  const u = users[__VU % users.length];
  const path = PATHS[Math.floor(Math.random() * PATHS.length)];
  const res = http.get(`${BASE}${path}`, { headers: { Authorization: `Bearer ${u.token}` }, tags: { path } });
  check(res, { 'not 5xx': (r) => r.status < 500 });
  sleep(5 + Math.random() * 10); // a person reads for a while between clicks
}
