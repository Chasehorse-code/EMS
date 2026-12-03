import { http } from './httpClient';

/* Platform features from docs/SYSTEM_DESIGN.md phases 1-6: module access, devices,
 * live locations, truck-driver links, driver handovers and retention. */

export type ModuleName = 'EMS' | 'TMS';
export type Freshness = 'FRESH' | 'STALE' | 'OFFLINE' | 'UNKNOWN';

export interface MyAccess {
  userId: string;
  accountStatus: string;
  roles: string[];
  modules: Record<ModuleName, boolean>;
  tmsRole: string;
  zones: string[];
  approvedDevice: { id: string; status: string; label: string | null; createdAt: string } | null;
  pendingDevices: number;
}

export interface UserModules {
  userId: string;
  name: string | null;
  email: string | null;
  displayId: string | null;
  accountStatus: string;
  roles: string[];
  ems: boolean;
  tms: boolean;
  lastReason: string | null;
  lastChangedAt: string | null;
}

export interface DeviceView {
  id: string;
  userId: string;
  userName: string | null;
  userDisplayId: string | null;
  userState: string | null;
  label: string | null;
  platform: string | null;
  model: string | null;
  osVersion: string | null;
  appVersion: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'REVOKED';
  requestReason: string | null;
  decidedReason: string | null;
  decidedAt: string | null;
  lastSeenAt: string | null;
  createdAt: string;
}

export interface LivePosition {
  userId: string;
  name: string | null;
  displayId: string | null;
  stateCode: string | null;
  roles: string[];
  module: ModuleName | null;
  tripId: number | null;
  lat: number | null;
  lon: number | null;
  accuracyM: number | null;
  speedKmh: number | null;
  batteryPct: number | null;
  recordedAt: string | null;
  sessionOpen: boolean;
  sessionStartedAt: string | null;
  freshness: Freshness;
}

export interface LiveResponse {
  generatedAt: string;
  freshMinutes: number;
  offlineMinutes: number;
  positions: LivePosition[];
}

export interface DriverLinkRequest {
  id: string;
  userId: string;
  userName: string | null;
  userEmail: string | null;
  driverId: string;
  driverName: string;
  driverPhoneMasked: string;
  vendorName: string | null;
  status: string;
  reason: string | null;
  createdAt: string;
}

export interface Handover {
  id: string;
  tripId: number;
  tripRef: string;
  vehicleNo: string | null;
  fromDriverName: string | null;
  toDriverName: string;
  toDriverPhoneMasked: string;
  requestedByName: string | null;
  approvedByName: string | null;
  status: 'REQUESTED' | 'APPROVED' | 'COMPLETED' | 'REJECTED' | 'CANCELLED' | 'EXPIRED';
  reason: string;
  decisionReason: string | null;
  otpAttempts: number;
  otpExpiresAt: string | null;
  createdAt: string;
  approvedAt: string | null;
  completedAt: string | null;
}

export interface RetentionPolicy {
  recordType: string;
  retentionDays: number;
  legalHold: boolean;
  autoPurge: boolean;
  policyVersion: number;
  updatedByName: string | null;
  updatedAt: string;
  note: string | null;
  purgeable: boolean;
}

const json = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) });

export const platformApi = {
  myAccess: () => http<MyAccess>('/me/access'),

  listModuleAccess: (search?: string) =>
    http<UserModules[]>('/admin/module-access', { query: { search: search || undefined } }),
  setModule: (userId: string, module: ModuleName, enabled: boolean, reason: string) =>
    http<unknown>(`/admin/users/${userId}/modules/${module}`, { method: 'PUT', body: JSON.stringify({ enabled, reason }) }),

  pendingDevices: () => http<DeviceView[]>('/devices/pending'),
  recentDevices: () => http<DeviceView[]>('/devices/recent'),
  decideDevice: (id: string, approve: boolean, reason?: string) =>
    http<DeviceView>(`/devices/${id}/decision`, json({ approve, reason })),
  revokeDevice: (id: string, reason: string) => http<DeviceView>(`/devices/${id}/revoke`, json({ reason })),

  live: (state?: string, module?: ModuleName) =>
    http<LiveResponse>('/location/live', { query: { state: state || undefined, module: module || undefined } }),

  pendingDriverLinks: () => http<DriverLinkRequest[]>('/tms/driver-links/pending'),
  decideDriverLink: (id: string, approve: boolean, reason?: string) =>
    http<DriverLinkRequest>(`/tms/driver-links/${id}/decision`, json({ approve, reason })),

  handoverConfig: () => http<{ smsEnabled: boolean; otpMinutes: number; maxAttempts: number }>('/tms/handovers/config'),
  pendingHandovers: () => http<Handover[]>('/tms/handovers/pending'),
  recentHandovers: () => http<Handover[]>('/tms/handovers/recent'),
  startHandover: (tripId: number, incomingPhone: string, reason: string) =>
    http<Handover>('/tms/handovers', json({ tripId, incomingPhone, reason })),
  decideHandover: (id: string, approve: boolean, reason?: string) =>
    http<Handover>(`/tms/handovers/${id}/decision`, json({ approve, reason })),
  cancelHandover: (id: string, reason: string) => http<Handover>(`/tms/handovers/${id}/cancel`, json({ reason })),
  resendHandoverCode: (id: string) => http<Handover>(`/tms/handovers/${id}/resend`, { method: 'POST' }),

  retention: () => http<RetentionPolicy[]>('/admin/retention'),
  updateRetention: (recordType: string, body: { retentionDays?: number; legalHold?: boolean; autoPurge?: boolean; reason: string }) =>
    http<RetentionPolicy>(`/admin/retention/${recordType}`, { method: 'PUT', body: JSON.stringify(body) }),
};

/** "5 min ago", "2 h ago", "3 d ago". */
export function timeAgo(iso: string | null | undefined): string {
  if (!iso) return '—';
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const h = Math.round(mins / 60);
  if (h < 48) return `${h} h ago`;
  return `${Math.round(h / 24)} d ago`;
}

export const freshnessTone: Record<Freshness, 'success' | 'warning' | 'neutral' | 'danger'> = {
  FRESH: 'success',
  STALE: 'warning',
  OFFLINE: 'danger',
  UNKNOWN: 'neutral',
};

export const freshnessLabel: Record<Freshness, string> = {
  FRESH: 'Live',
  STALE: 'Stale',
  OFFLINE: 'Offline',
  UNKNOWN: 'Waiting for location',
};

/* ------------------------------------------------------------------ driver self-service */

export interface DriverTrip {
  id: number;
  ref: string;
  status: string;
  fromCity: string | null;
  fromName: string | null;
  toCity: string | null;
  toName: string | null;
  material: string | null;
  vehicleNo: string | null;
  clientName: string | null;
  vendorName: string | null;
  pickupAt: string | null;
  plannedArrival: string | null;
  lastPingAt: string | null;
  podToken: string | null;
  current: boolean;
}

export interface DriverMe {
  driver: { id: string; vendorId: string; name: string; phone: string; userId: string; active: boolean } | null;
  vendorName: string | null;
  pendingRequest: { id: string; vendorName: string | null; status: string; createdAt: string } | null;
}

export const driverApi = {
  me: () => http<DriverMe>('/tms/driver/me'),
  trips: () => http<DriverTrip[]>('/tms/driver/trips'),
};
