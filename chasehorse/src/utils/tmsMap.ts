// India national-highway corridor nodes and Dijkstra routing for TMS
export type NodeDef = [number, number, string, number, number, number]; // [x, y, name, hub(1=hub, 2=city), lat, lon]

export const NODES: Record<string, NodeDef> = {
  del: [171.3, 179.2, 'Delhi', 1, 28.61, 77.21],
  jai: [145.0, 214.9, 'Jaipur', 1, 26.91, 75.79],
  ajm: [123.7, 224.6, 'Ajmer', 2, 26.45, 74.64],
  udr: [106.4, 263.9, 'Udaipur', 2, 24.58, 73.71],
  amd: [85.2, 296.7, 'Ahmedabad', 1, 23.02, 72.57],
  vad: [96.6, 311.7, 'Vadodara', 2, 22.31, 73.18],
  sur: [91.5, 336.1, 'Surat', 2, 21.17, 72.83],
  mum: [94.0, 379.6, 'Mumbai', 1, 19.08, 72.88],
  nsk: [107.9, 360.3, 'Nashik', 2, 20.0, 73.79],
  dhu: [126.1, 341.3, 'Dhule', 2, 20.9, 74.77],
  pune: [109.2, 391.4, 'Pune', 1, 18.52, 73.86],
  klp: [116.2, 429.7, 'Kolhapur', 2, 16.7, 74.24],
  bgm: [121.1, 447.6, 'Belagavi', 2, 15.85, 74.5],
  hub: [132.6, 457.9, 'Hubballi', 2, 15.36, 75.12],
  dvg: [147.4, 476.8, 'Davangere', 2, 14.46, 75.92],
  tmk: [169.3, 500.4, 'Tumakuru', 2, 13.34, 77.1],
  blr: [178.4, 508.1, 'Bengaluru', 1, 12.97, 77.59],
  kgi: [189.9, 517.6, 'Krishnagiri', 2, 12.52, 78.21],
  vel: [207.0, 509.2, 'Vellore', 2, 12.92, 79.13],
  chn: [228.1, 505.8, 'Chennai', 1, 13.08, 80.27],
  slm: [188.8, 535.7, 'Salem', 2, 11.66, 78.15],
  cbe: [166.7, 549.2, 'Coimbatore', 1, 11.02, 76.96],
  agr: [186.2, 209.2, 'Agra', 2, 27.18, 78.01],
  gwl: [189.3, 229.4, 'Gwalior', 2, 26.22, 78.18],
  jhs: [196.6, 245.6, 'Jhansi', 2, 25.45, 78.57],
  sgr: [199.7, 279.5, 'Sagar', 2, 23.84, 78.74],
  ngp: [206.2, 336.1, 'Nagpur', 1, 21.15, 79.09],
  adb: [195.8, 367.4, 'Adilabad', 2, 19.66, 78.53],
  hyd: [195.1, 415.2, 'Hyderabad', 1, 17.39, 78.49],
  knl: [186.8, 448.0, 'Kurnool', 2, 15.83, 78.04],
  atp: [178.6, 472.2, 'Anantapur', 2, 14.68, 77.6],
  ind: [146.3, 303.1, 'Indore', 1, 22.72, 75.86],
  bpl: [175.1, 291.7, 'Bhopal', 2, 23.26, 77.41],
  rpr: [253.4, 334.0, 'Raipur', 2, 21.25, 81.63],
  sol: [147.2, 409.5, 'Solapur', 2, 17.66, 75.91],
  vjw: [235.2, 433.7, 'Vijayawada', 2, 16.51, 80.65],
  rjy: [256.5, 423.4, 'Rajahmundry', 2, 17.0, 81.8],
  viz: [282.9, 408.9, 'Visakhapatnam', 1, 17.69, 83.22],
  bbs: [331.1, 354.0, 'Bhubaneswar', 2, 20.3, 85.82],
  kol: [378.3, 306.2, 'Kolkata', 1, 22.57, 88.36],
  ong: [224.0, 454.9, 'Ongole', 2, 15.5, 80.05],
  nlr: [222.9, 477.2, 'Nellore', 2, 14.44, 79.99],
  knp: [229.2, 224.6, 'Kanpur', 2, 26.45, 80.33],
  vns: [278.2, 248.4, 'Varanasi', 2, 25.32, 82.97],
  dhn: [342.4, 280.3, 'Dhanbad', 2, 23.8, 86.43],
  lko: [240.8, 216.2, 'Lucknow', 2, 26.85, 80.95],
  mdu: [188.2, 572.1, 'Madurai', 2, 9.93, 78.12],
};

export const EDGES: [string, string, string][] = [
  ['del', 'jai', 'NH 48'], ['jai', 'ajm', ''], ['ajm', 'udr', ''], ['udr', 'amd', 'NH 48'],
  ['amd', 'vad', ''], ['vad', 'sur', ''], ['sur', 'mum', 'NH 48'], ['mum', 'pune', ''],
  ['pune', 'klp', ''], ['klp', 'bgm', ''], ['bgm', 'hub', ''], ['hub', 'dvg', 'NH 48'],
  ['dvg', 'tmk', ''], ['tmk', 'blr', ''], ['blr', 'kgi', ''], ['kgi', 'vel', 'NH 48'],
  ['vel', 'chn', ''], ['del', 'agr', ''], ['agr', 'gwl', ''], ['gwl', 'jhs', ''],
  ['jhs', 'sgr', 'NH 44'], ['sgr', 'ngp', ''], ['ngp', 'adb', ''], ['adb', 'hyd', 'NH 44'],
  ['hyd', 'knl', ''], ['knl', 'atp', ''], ['atp', 'blr', 'NH 44'], ['kgi', 'slm', ''],
  ['slm', 'cbe', 'NH 544'], ['slm', 'mdu', ''], ['kol', 'bbs', ''], ['bbs', 'viz', 'NH 16'],
  ['viz', 'rjy', ''], ['rjy', 'vjw', ''], ['vjw', 'ong', ''], ['ong', 'nlr', 'NH 16'],
  ['nlr', 'chn', ''], ['agr', 'knp', ''], ['knp', 'vns', 'NH 19'], ['vns', 'dhn', ''],
  ['dhn', 'kol', ''], ['lko', 'knp', ''], ['del', 'lko', ''], ['pune', 'sol', ''],
  ['sol', 'hyd', 'NH 65'], ['hyd', 'vjw', ''], ['amd', 'ind', ''], ['ind', 'bpl', ''],
  ['bpl', 'sgr', ''], ['mum', 'nsk', ''], ['nsk', 'dhu', ''], ['dhu', 'ind', 'NH 52'],
  ['ngp', 'rpr', 'NH 53'], ['rpr', 'bbs', ''], ['jai', 'agr', ''], ['ind', 'jhs', ''],
  ['dhu', 'ngp', '']
];

export const C: Record<string, [number, number, string]> = {};
Object.entries(NODES).forEach(([k, v]) => {
  if (v[3] === 1) C[k] = [v[4], v[5], v[2]];
});

export const cn = (k: string) => C[k]?.[2] || NODES[k]?.[2] || k;
export const cityName = (c: string) => NODES[c]?.[2] || c;

export const hv = (a: string, b: string): number => {
  const r = Math.PI / 180;
  const A = NODES[a];
  const B = NODES[b];
  if (!A || !B) return 100;
  const d = Math.sin((B[4] - A[4]) * r / 2) ** 2 + Math.cos(A[4] * r) * Math.cos(B[4] * r) * Math.sin((B[5] - A[5]) * r / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(d));
};

export const ADJ: Record<string, string[]> = {};
EDGES.forEach(([a, b]) => {
  (ADJ[a] = ADJ[a] || []).push(b);
  (ADJ[b] = ADJ[b] || []).push(a);
});

export interface RouteResult {
  nodes: string[];
  pts: [number, number][];
  kms: number[];
  km: number;
}

const RC: Record<string, RouteResult> = {};

export function route(a: string, b: string): RouteResult {
  const key = a + '>' + b;
  if (RC[key]) return RC[key];
  if (!NODES[a] || !NODES[b]) {
    const na = NODES[a] ? [NODES[a][0], NODES[a][1]] as [number, number] : [178, 508] as [number, number];
    const nb = NODES[b] ? [NODES[b][0], NODES[b][1]] as [number, number] : [228, 505] as [number, number];
    return { nodes: [a, b], pts: [na, nb], kms: [0, 300], km: 300 };
  }
  const dist: Record<string, number> = {};
  const prev: Record<string, string> = {};
  const Q = new Set(Object.keys(NODES));
  Q.forEach(k => dist[k] = Infinity);
  dist[a] = 0;

  while (Q.size) {
    let x: string | null = null;
    Q.forEach(k => {
      if (x === null || dist[k] < dist[x]) x = k;
    });
    if (!x) break;
    Q.delete(x);
    if (x === b || dist[x] === Infinity) break;
    (ADJ[x] || []).forEach(v => {
      const d = dist[x!] + hv(x!, v);
      if (d < dist[v]) {
        dist[v] = d;
        prev[v] = x!;
      }
    });
  }

  const nodes = [b];
  while (nodes[0] !== a && prev[nodes[0]]) {
    nodes.unshift(prev[nodes[0]]);
  }
  if (nodes[0] !== a) nodes.unshift(a);

  const pts: [number, number][] = nodes.map(k => [NODES[k][0], NODES[k][1]]);
  const kms: number[] = [0];
  for (let i = 1; i < nodes.length; i++) {
    kms.push(kms[i - 1] + hv(nodes[i - 1], nodes[i]) * 1.12);
  }
  return RC[key] = { nodes, pts, kms, km: Math.round(kms[kms.length - 1]) };
}

export const km = (a: string, b: string) => route(a, b).km;

export const IND_PATH = "M137 1 L111 10 L100 19 L99 25 L101 28 L101 30 L103 32 L111 32 L123 44 L126 45 L126 48 L118 53 L115 56 L113 61 L113 86 L114 88 L119 93 L128 96 L140 104 L145 105 L146 108 L140 111 L138 111 L132 115 L131 117 L131 130 L123 142 L120 150 L117 152 L112 153 L108 157 L104 169 L97 176 L91 179 L84 190 L78 196 L74 198 L62 199 L60 193 L58 191 L55 191 L47 195 L32 211 L31 214 L32 220 L36 224 L40 225 L44 228 L44 231 L42 234 L42 240 L46 245 L52 247 L53 254 L58 262 L57 271 L55 273 L52 273 L49 271 L44 271 L41 274 L37 274 L34 272 L26 272 L23 273 L16 270 L14 271 L12 277 L9 276 L3 277 L1 280 L1 284 L3 288 L21 305 L26 307 L35 304 L39 304 L40 305 L39 308 L29 312 L26 311 L17 311 L14 314 L14 318 L16 322 L24 328 L29 336 L42 349 L45 351 L53 353 L64 349 L74 347 L78 345 L82 339 L84 339 L86 341 L90 355 L85 365 L85 380 L86 381 L88 396 L92 408 L95 425 L96 426 L96 438 L97 439 L98 446 L104 459 L117 479 L118 486 L119 487 L119 493 L120 494 L120 497 L121 498 L126 519 L129 525 L141 538 L144 549 L150 560 L152 567 L153 577 L161 597 L164 601 L180 611 L186 611 L192 608 L198 602 L200 592 L208 588 L215 588 L220 586 L220 583 L218 581 L218 576 L221 573 L223 566 L234 566 L238 564 L238 561 L236 558 L235 531 L239 525 L243 515 L247 510 L247 507 L248 506 L245 497 L245 494 L242 487 L242 464 L244 459 L247 456 L250 455 L257 455 L261 451 L263 445 L266 443 L277 443 L283 440 L287 434 L287 429 L288 427 L295 422 L300 420 L304 416 L307 408 L311 404 L317 402 L327 392 L333 382 L342 372 L352 370 L361 365 L366 360 L371 350 L370 339 L373 336 L387 330 L392 326 L395 325 L401 325 L403 326 L407 323 L407 314 L405 309 L405 300 L402 291 L398 286 L398 283 L400 279 L400 275 L397 271 L391 269 L387 266 L387 264 L391 261 L395 256 L399 256 L403 251 L396 243 L391 241 L387 237 L387 233 L388 232 L392 232 L393 233 L401 232 L402 234 L404 235 L411 235 L414 238 L413 241 L414 251 L418 253 L436 253 L437 252 L443 252 L450 250 L457 250 L459 252 L458 261 L454 264 L453 267 L451 267 L448 270 L442 272 L439 281 L444 292 L451 298 L455 298 L457 296 L456 287 L459 283 L461 283 L465 292 L467 304 L468 305 L469 315 L472 320 L474 321 L479 321 L482 315 L481 296 L486 290 L486 279 L485 276 L486 275 L493 275 L499 271 L505 251 L505 240 L510 233 L510 228 L511 227 L510 218 L511 215 L518 210 L522 203 L527 198 L535 199 L536 200 L542 200 L544 198 L544 193 L542 191 L542 187 L546 181 L546 174 L544 172 L539 170 L532 170 L531 169 L531 165 L532 164 L531 159 L526 152 L521 149 L515 151 L507 158 L503 158 L498 155 L492 154 L490 155 L486 160 L485 166 L483 168 L480 168 L479 169 L476 168 L472 169 L470 172 L470 176 L468 178 L463 180 L457 189 L446 189 L443 187 L441 187 L441 190 L440 191 L441 197 L444 200 L451 202 L451 210 L450 211 L441 212 L440 213 L421 213 L416 216 L410 216 L409 215 L401 214 L398 211 L398 204 L396 200 L396 194 L395 192 L390 189 L386 189 L380 191 L378 193 L380 200 L377 207 L377 211 L381 216 L382 221 L381 224 L378 227 L370 227 L362 224 L352 225 L343 221 L335 221 L326 217 L320 209 L312 206 L304 206 L299 209 L292 209 L289 206 L280 201 L275 201 L267 198 L258 189 L246 183 L240 182 L238 180 L238 178 L241 175 L242 164 L253 156 L254 150 L244 144 L239 139 L228 134 L222 127 L216 125 L215 124 L213 114 L211 111 L212 108 L217 108 L225 103 L228 97 L224 91 L225 86 L223 84 L217 82 L216 79 L218 73 L225 71 L229 63 L238 54 L238 50 L242 43 L242 39 L240 35 L231 28 L223 26 L218 29 L208 29 L194 37 L191 37 L189 35 L189 31 L187 30 L180 30 L178 24 L174 20 L170 19 L165 16 L162 11 L155 4 L148 1Z";

export function partial(r: RouteResult, u: number): [number, number][] {
  const L = Math.max(0, Math.min(1, u)) * r.km;
  const out: [number, number][] = [r.pts[0]];
  for (let i = 1; i < r.pts.length; i++) {
    if (r.kms[i] <= L) {
      out.push(r.pts[i]);
    } else {
      const f = (L - r.kms[i - 1]) / ((r.kms[i] - r.kms[i - 1]) || 1);
      const a = r.pts[i - 1];
      const b = r.pts[i];
      out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
      break;
    }
  }
  return out;
}

export function posAt(r: RouteResult, u: number): [number, number, number] {
  const L = Math.max(0, Math.min(1, u)) * r.km;
  let i = 1;
  while (i < r.kms.length - 1 && r.kms[i] < L) i++;
  const a = r.pts[i - 1];
  const b = r.pts[i];
  const f = Math.min(1, Math.max(0, (L - r.kms[i - 1]) / ((r.kms[i] - r.kms[i - 1]) || 1)));
  return [
    a[0] + (b[0] - a[0]) * f,
    a[1] + (b[1] - a[1]) * f,
    Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI
  ];
}

export const pl = (p: [number, number][]) => p.map(q => q[0].toFixed(1) + ',' + q[1].toFixed(1)).join(' ');

// Linear regression projection from lat/lon to SVG coordinate space
const PJ = (() => {
  const v = Object.values(NODES);
  const fit = (xi: number, yi: number) => {
    const n = v.length;
    const mx = v.reduce((s, p) => s + Number(p[xi]), 0) / n;
    const my = v.reduce((s, p) => s + Number(p[yi]), 0) / n;
    let sxy = 0, sxx = 0;
    v.forEach(p => {
      sxy += (Number(p[xi]) - mx) * (Number(p[yi]) - my);
      sxx += (Number(p[xi]) - mx) ** 2;
    });
    const a = sxy / sxx;
    return [a, my - a * mx];
  };
  return { x: fit(5, 0), y: fit(4, 1) };
})();

export const proj = (lat: number, lon: number): [number, number] => [
  PJ.x[0] * lon + PJ.x[1],
  PJ.y[0] * lat + PJ.y[1]
];

export const CITIES = ['del', 'jai', 'amd', 'sur', 'mum', 'pune', 'ind', 'ngp', 'hyd', 'blr', 'chn', 'cbe', 'viz', 'kol', 'lko', 'bpl'];
export const VEHICLES = ['32 ft MXL', '32 ft SXL', '22 ft', '20 ft', '17 ft', '14 ft', 'Trailer 40 ft', 'Tanker'];

export function addCities(customCities: Array<{ code: string; name: string; lat: number; lon: number; state?: string }>) {
  if (!customCities || !customCities.length) return;
  const BASE_NODES = Object.keys(NODES);
  customCities.forEach(c => {
    if (NODES[c.code]) {
      NODES[c.code][2] = NODES[c.code][2] || c.name;
      return;
    }
    const [x, y] = proj(c.lat, c.lon);
    NODES[c.code] = [x, y, c.name, 0, c.lat, c.lon];
    const near = BASE_NODES.map(k => [k, hv(c.code, k)] as [string, number]).sort((p, q) => p[1] - q[1]).slice(0, 2);
    ADJ[c.code] = near.map(n => n[0]);
    near.forEach(([k]) => (ADJ[k] = ADJ[k] || []).push(c.code));
  });
  Object.keys(RC).forEach(k => delete RC[k]);
}

export function hvLL(a: number, b: number, c: number, d: number): number {
  const r = Math.PI / 180;
  const x = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(x));
}

export function nearestCity(lat: number, lon: number, citiesList?: Array<{ name: string; lat: number; lon: number }>) {
  let best: { name: string; lat: number; lon: number } | null = null;
  let bd = 1e9;
  (citiesList || Object.values(NODES).map(n => ({ name: n[2], lat: n[4], lon: n[5] }))).forEach(c => {
    const d = hvLL(lat, lon, c.lat, c.lon);
    if (d < bd) {
      bd = d;
      best = c;
    }
  });
  return best ? { name: (best as any).name, km: Math.round(bd) } : null;
}

export function tenMin<T extends { recorded_at: string }>(points: T[]): T[] {
  const out: T[] = [];
  let lastSlot: number | null = null;
  points.forEach(p => {
    const t = new Date(p.recorded_at);
    const slot = Math.floor(t.getTime() / 600000);
    if (slot !== lastSlot) {
      out.push(p);
      lastSlot = slot;
    } else {
      out[out.length - 1] = p;
    }
  });
  return out;
}
