// ============================================================================
// Road route between two points along India's main national-highway corridors.
// Reuses the TMS highway graph (src/utils/tmsMap.ts): each end joins the graph at
// a nearby highway city, then the shortest highway path links the two.
// Distances are indicative, not a quote.
// ============================================================================
import { NODES, route } from '../../utils/tmsMap';
import { haversineKm } from './geoNetwork';

type LatLng = { lat: number; lng: number };

/** Local roads to and from the highway are a little longer than the straight line. */
const FEEDER_FACTOR = 1.25;
/** How many nearby highway cities to try at each end. */
const CANDIDATES = 3;

const nodeLatLng = (k: string): LatLng => ({ lat: NODES[k][4], lng: NODES[k][5] });

const nearestNodes = (p: LatLng) =>
  Object.keys(NODES)
    .map((k) => ({ k, km: haversineKm(p, nodeLatLng(k)) }))
    .sort((a, b) => a.km - b.km)
    .slice(0, CANDIDATES);

export interface RoadRoute {
  /** Points along the route as [lat, lng], from pickup to delivery. */
  points: [number, number][];
  /** Indicative road distance in km. */
  km: number;
  /** Highway cities the route passes through (not counting the two ends). */
  via: { name: string; lat: number; lng: number }[];
}

/** A highway city this close to the pickup or delivery is the same place, so it is not shown as a stop. */
const SAME_PLACE_KM = 30;

export function roadRoute(from: LatLng, to: LatLng): RoadRoute {
  const direct: RoadRoute = {
    points: [
      [from.lat, from.lng],
      [to.lat, to.lng],
    ],
    km: haversineKm(from, to) * FEEDER_FACTOR,
    via: [],
  };

  let best: RoadRoute | null = null;
  for (const a of nearestNodes(from)) {
    for (const b of nearestNodes(to)) {
      if (a.k === b.k) continue;
      const r = route(a.k, b.k);
      const km = r.km + (a.km + b.km) * FEEDER_FACTOR;
      if (!best || km < best.km) {
        const mid = r.nodes.map((k) => [NODES[k][4], NODES[k][5]] as [number, number]);
        const via = r.nodes
          .map((k) => ({ name: NODES[k][2], ...nodeLatLng(k) }))
          .filter((v) => haversineKm(v, from) > SAME_PLACE_KM && haversineKm(v, to) > SAME_PLACE_KM);
        best = { points: [[from.lat, from.lng], ...mid, [to.lat, to.lng]], km, via };
      }
    }
  }

  // Short or local trips: the highway detour would be longer than just driving across
  if (!best || best.km > direct.km * 1.6) return direct;
  return best;
}
