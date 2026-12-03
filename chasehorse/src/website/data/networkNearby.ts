// ============================================================================
// Nearby counts for the CH India Network map: on-field leads, trucks and
// terminals within a radius of a city, plus how many mapped locations lie in it.
//
// PLACEHOLDERS: leads and trucks per hub city are split from NETWORK_LIVE_STATS
// so the totals match. Replace with real numbers (or the live API) before publishing.
// ============================================================================
import { LOGISTICS_LOCATIONS, LogisticsLocation } from './logisticsLocations';
import { TERMINAL_HUBS } from './liveMarket';
import { haversineKm } from '../lib/geoNetwork';

const byName = (name: string) => {
  const l = LOGISTICS_LOCATIONS.find((x) => x.name === name);
  if (!l) throw new Error(`networkNearby: no mapped location named ${name}`);
  return l;
};

/** Where each supply point sits: the hub city it operates from. */
interface SupplyPoint {
  at: LogisticsLocation;
  leads: number;
  trucks: number;
}

// Leads add up to NETWORK_LIVE_STATS.onFieldLeads (150), trucks to trucksAvailable (240).
const SUPPLY: SupplyPoint[] = [
  { at: byName('Delhi'), leads: 32, trucks: 55 },
  { at: byName('Mumbai'), leads: 30, trucks: 50 },
  { at: byName('Bengaluru'), leads: 26, trucks: 40 },
  { at: byName('Chennai'), leads: 22, trucks: 35 },
  { at: byName('Hyderabad'), leads: 21, trucks: 32 },
  { at: byName('Kolkata'), leads: 19, trucks: 28 },
];

/** Hub city of each parking terminal in TERMINAL_HUBS. */
const TERMINAL_CITY: Record<string, string> = {
  'hub-delhi': 'Delhi',
  'hub-mumbai': 'Mumbai',
  'hub-blr': 'Bengaluru',
  'hub-chn': 'Chennai',
  'hub-kol': 'Kolkata',
  'hub-hyd': 'Hyderabad',
};
const TERMINALS = TERMINAL_HUBS.map((t) => byName(TERMINAL_CITY[t.id]));

export interface NearbyCounts {
  leads: number;
  trucks: number;
  terminals: number;
  /** Mapped locations within the radius, the city itself included. */
  locations: number;
}

/** Counts within `radiusKm` of one city. */
export const nearbyCounts = (city: LogisticsLocation, radiusKm: number): NearbyCounts => {
  const near = (p: { lat: number; lng: number }) => haversineKm(city, p) <= radiusKm;
  const supply = SUPPLY.filter((s) => near(s.at));
  return {
    leads: supply.reduce((n, s) => n + s.leads, 0),
    trucks: supply.reduce((n, s) => n + s.trucks, 0),
    terminals: TERMINALS.filter(near).length,
    locations: LOGISTICS_LOCATIONS.filter(near).length,
  };
};

/** Counts for several cities added together (e.g. route origin + destination). */
export const nearbyCountsFor = (cities: LogisticsLocation[], radiusKm: number): NearbyCounts =>
  cities.map((c) => nearbyCounts(c, radiusKm)).reduce(
    (sum, c) => ({
      leads: sum.leads + c.leads,
      trucks: sum.trucks + c.trucks,
      terminals: sum.terminals + c.terminals,
      locations: sum.locations + c.locations,
    }),
    { leads: 0, trucks: 0, terminals: 0, locations: 0 }
  );
