import { supabase } from '@/config/supabase';
import { TMS_CFG, tmsAuthHeaders, tmsFn, tmsPath } from './tmsSupabase';

export interface TmsProfile {
  id: string;
  email: string;
  full_name: string | null;
  role: 'admin' | 'ops' | 'client' | 'vendor' | 'field' | 'pending';
  org_id: string | null;
  base_city: string | null;
  status: 'active' | 'hold';
  created_at: string;
}

export interface TmsTrip {
  id: number;
  ref: string;
  trip_type: 'freight' | 'material';
  client_id: string;
  client_name: string;
  vendor_id: string;
  vendor_name: string;
  load_id?: number;
  from_city: string;
  to_city: string;
  from_name: string;
  to_name: string;
  material: string;
  weight_t: number | null;
  vehicle_no: string | null;
  vehicle_type: string | null;
  driver_name: string | null;
  driver_phone: string | null;
  driver_token?: string;
  status: 'awaiting_vehicle' | 'scheduled' | 'in_transit' | 'arrived' | 'delivered' | 'cancelled';
  live_status?: 'on_time' | 'late' | 'no_signal';
  progress_km: number;
  distance_km: number;
  remaining_km: number;
  last_lat: number | null;
  last_lon: number | null;
  last_speed_kmh: number | null;
  last_ping_at: string | null;
  last_source: string | null;
  pickup_at: string;
  planned_arrival: string;
  eta: string;
  started_at: string | null;
  arrived_at: string | null;
  delivered_at: string | null;
  freight_amount: number | null;
  vendor_amount: number | null;
  deploy_needed?: boolean;
}

export interface TmsRequest {
  id: number;
  ref: string;
  req_type: 'freight' | 'material';
  client_id: string;
  from_city: string | null;
  to_city: string;
  material: string;
  quantity?: number;
  unit?: string;
  weight_t: number | null;
  vehicle_type: string | null;
  pickup_at: string;
  status: 'pending' | 'approved' | 'rejected' | 'confirmed';
  deploy_needed: boolean;
  details?: Record<string, any>;
  notes?: string;
  terms_accepted_at?: string;
  terms_version?: string;
  created_at: string;
}

export interface TmsLoad {
  id: number;
  ref: string;
  request_id?: number;
  client_id: string;
  load_type: 'freight' | 'material';
  from_city: string;
  to_city: string;
  material: string;
  weight_t: number | null;
  quantity?: number;
  unit?: string;
  vehicle_type: string | null;
  pickup_at: string;
  details?: Record<string, any>;
  status: 'bidding' | 'awarded' | 'cancelled';
  closes_at: string;
  awarded_vendor_id: string | null;
  created_at: string;
}

export interface TmsBid {
  id: number;
  load_id: number;
  vendor_id: string;
  vendor_name: string;
  amount: number;
  unit_price?: number;
  rate_per_km?: number;
  days?: number;
  dispatch_city?: string;
  on_time_pct?: number;
  notes?: string;
  valid_until?: string;
  terms_accepted_at?: string;
}

export interface TmsQuote {
  id: number;
  load_id: number;
  quote_no: number;
  client_id?: string;
  load_status?: string;
  vendor_id: string;
  vendor_name: string;
  vendor_amount: number;
  fee_pct: number;
  fee_amount: number;
  client_price: number;
  vendor_unit_price?: number;
  client_unit_price?: number;
  dispatch_name?: string;
  days?: number;
  on_time_pct?: number;
  notes?: string;
  valid_until?: string;
  accepted: boolean;
}

export interface TmsEwb {
  id: number;
  trip_id: number;
  trip_ref: string;
  ewb_no: string;
  valid_until: string;
  hours_left: number;
  remaining_km: number;
  needs_extension: boolean;
  trip_status: string;
}

export interface TmsTask {
  id: number;
  ref: string;
  type: string;
  trip_id: number | null;
  site: string | null;
  assignee_id: string | null;
  checklist: Array<{ item: string; done: boolean }>;
  status: 'scheduled' | 'onsite' | 'done';
  completed_at: string | null;
}

export interface TmsDocument {
  id: number;
  trip_id: number;
  kind: 'pod' | 'lr' | 'invoice' | 'photo' | 'other';
  storage_path: string;
  verified: boolean;
  created_at: string;
  uploaded_by?: string | null;
  /** Where and when the driver took the POD photo (ChaseHorse app, Driver mode). */
  photo_lat?: number | null;
  photo_lon?: number | null;
  photo_acc_m?: number | null;
  photo_taken_at?: string | null;
  photo_place?: string | null;
}

export interface TmsInvoice {
  id: number;
  ref: string;
  trip_id: number;
  client_id: string;
  amount: number;
  status: 'sent' | 'paid';
  created_at: string;
}

export interface TmsPayable {
  id: number;
  ref: string;
  trip_id: number;
  vendor_id: string;
  amount: number;
  status: 'pending' | 'approved' | 'paid';
  created_at: string;
}

export interface TmsOrg {
  id: string;
  kind: 'vendor' | 'client';
  name: string;
  contact_name: string | null;
  phone: string | null;
  email: string | null;
  gstin: string | null;
  address: string | null;
  city: string | null;
  lanes: string[] | null;
  vehicle_types: string[] | null;
  services: string[] | null;
  materials: string[] | null;
  rating?: number;
  on_time_pct?: number;
  active: boolean;
}

export interface TmsContract {
  id: number;
  ref: string;
  org_id: string;
  org_name: string;
  party_kind: 'vendor' | 'client';
  title: string;
  scope: 'freight' | 'material' | 'both' | 'services';
  coverage?: string;
  rate_basis?: string;
  rate?: number;
  valid_from: string;
  valid_to: string;
  payment_terms?: string;
  file_path?: string;
  notes?: string;
  state: 'active' | 'expiring' | 'expired' | 'upcoming' | 'draft' | 'terminated';
  days_left?: number;
}

export interface TmsAutomation {
  id: number;
  ref: string;
  org_id: string;
  title: string;
  process: string;
  frequency: string;
  tools?: string;
  outcome?: string;
  priority: 'normal' | 'urgent' | 'low';
  status: 'new' | 'reviewing' | 'in_progress' | 'delivered' | 'closed';
  staff_note?: string;
  created_at: string;
}

export interface TmsEvent {
  id: number;
  trip_id: number;
  text: string;
  created_at: string;
}

export interface TmsNotification {
  id: number;
  title: string;
  channels?: string;
  link?: string;
  read_at?: string;
  created_at: string;
}

export interface TmsLocation {
  lat: number;
  lon: number;
  recorded_at: string;
  speed_kmh?: number;
}

export interface TmsDataState {
  me: TmsProfile | null;
  trips: TmsTrip[];
  requests: TmsRequest[];
  loads: TmsLoad[];
  bids: TmsBid[];
  quotes: TmsQuote[];
  ewb: TmsEwb[];
  tasks: TmsTask[];
  docs: TmsDocument[];
  invoices: TmsInvoice[];
  payables: TmsPayable[];
  orgs: TmsOrg[];
  profiles: TmsProfile[];
  notes: TmsNotification[];
  events: TmsEvent[];
  cities: Array<{ code: string; name: string; lat: number; lon: number; state?: string }>;
  terms: Array<{ id: number; kind: string; version: string; title: string; body: string }>;
  contracts: TmsContract[];
  automations: TmsAutomation[];
}

// Low-level calls to the TMS objects in the Chasehorse database, as the signed-in user.
export async function tmsQuery<T = any>(path: string): Promise<T> {
  const r = await fetch(`${TMS_CFG.url}/rest/v1/${tmsPath(path)}`, { headers: await tmsAuthHeaders() });
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new Error((j && j.message) || `Could not load ${path.split('?')[0]}`);
  return j;
}

export async function tmsRpc<T = any>(fn: string, args: Record<string, any> = {}): Promise<T> {
  const r = await fetch(`${TMS_CFG.url}/rest/v1/rpc/${tmsFn(fn)}`, {
    method: 'POST',
    headers: await tmsAuthHeaders(),
    body: JSON.stringify(args),
  });
  const t = await r.text();
  let j: any = null;
  try {
    j = t ? JSON.parse(t) : null;
  } catch {
    j = t;
  }
  if (!r.ok) throw new Error((j && j.message) || 'Action failed');
  return j;
}

/** Uploads to the private TMS bucket; the path must start with u/<your user id>/. */
export async function tmsUpload(path: string, file: File): Promise<string> {
  if (file.size > 10 * 1048576) throw new Error('File is larger than 10 MB');
  const { error } = await supabase.storage.from(TMS_CFG.bucket).upload(path, file, {
    contentType: file.type || 'application/octet-stream',
    upsert: false,
  });
  if (error) throw new Error('Upload failed: ' + error.message);
  return path;
}

/** A short-lived link to a private TMS document (POD, contract, invoice copy). */
export async function tmsFileUrl(path: string): Promise<string> {
  const { data, error } = await supabase.storage.from(TMS_CFG.bucket).createSignedUrl(path, 300);
  if (error || !data?.signedUrl) throw new Error('Could not open the file');
  return data.signedUrl;
}

/** Safe file name for uploads: user folder + timestamp + cleaned name. */
export async function tmsUploadForMe(file: File): Promise<string> {
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new Error('Sign in again to upload');
  const clean = file.name.replace(/[^A-Za-z0-9._-]+/g, '_').slice(-80) || 'file';
  return tmsUpload(`u/${data.user.id}/${Date.now()}-${clean}`, file);
}

// Helpers
export const inr = (n: number | null | undefined): string =>
  n == null ? '—' : '₹' + Math.round(n).toLocaleString('en-IN');

export const inrShort = (n: number | null | undefined): string => {
  const val = Number(n) || 0;
  if (val >= 1e7) return '₹' + (val / 1e7).toFixed(2) + ' Cr';
  if (val >= 1e5) return '₹' + (val / 1e5).toFixed(2) + ' L';
  return '₹' + Math.round(val).toLocaleString('en-IN');
};

export const tm = (t: string | Date): string =>
  new Date(t).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false });

export const sameDay = (t: string | Date): boolean =>
  new Date(t).toDateString() === new Date().toDateString();

export const fmtT = (t: string | Date | null | undefined): string => {
  if (!t) return '—';
  const d = new Date(t);
  return sameDay(d)
    ? tm(d)
    : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) + ' ' + tm(d);
};

export const ago = (t: string | Date | null | undefined): string => {
  if (!t) return 'never';
  const m = Math.round((Date.now() - new Date(t).getTime()) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  if (m < 1440) return `${Math.floor(m / 60)} h ${m % 60} m ago`;
  return `${Math.floor(m / 1440)} d ago`;
};

export const localInput = (d: Date): string => {
  const x = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return x.toISOString().slice(0, 16);
};

export function tstatus(t: TmsTrip): [string, string] {
  switch (t.status) {
    case 'awaiting_vehicle':
      return ['Awaiting truck', 'tms-p-ac'];
    case 'scheduled':
      return t.last_ping_at && Date.now() - new Date(t.last_ping_at).getTime() < 30 * 60000
        ? ['GPS live, loading pending', 'tms-p-ac']
        : ['Scheduled', ''];
    case 'in_transit':
      return t.live_status === 'late'
        ? ['Running late', 'tms-p-warn']
        : t.live_status === 'no_signal'
        ? ['No signal', 'tms-p-bad']
        : ['On time', 'tms-p-ok'];
    case 'arrived':
      return ['Reached, POD pending', 'tms-p-ac'];
    case 'delivered':
      return ['Delivered', ''];
    default:
      return ['Cancelled', 'tms-p-bad'];
  }
}

export const pct = (t: TmsTrip): number =>
  Math.round(Math.min(1, (+t.progress_km || 0) / (+t.distance_km || 1)) * 100);

export async function fetchTmsLocations(tripId: number): Promise<TmsLocation[]> {
  try {
    return await tmsQuery<TmsLocation[]>(
      `locations?select=lat,lon,recorded_at,speed_kmh&trip_id=eq.${tripId}&order=recorded_at.asc&limit=500`
    );
  } catch {
    return [];
  }
}
