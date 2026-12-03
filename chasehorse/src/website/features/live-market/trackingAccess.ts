import { http } from '@/api/httpClient';

/** Live Freight Tracking: the access request. Vehicle / GSTIN rules live in trackingRules.ts. */
export { normaliseVehicle, vehicleQueryProblem, sameVehicleOrRef, normaliseGstin, gstinProblem } from './trackingRules';

export interface TrackingAccessResult {
  outcome: 'CREATED' | 'EXISTING_ACCOUNT';
  email: string;
  companyLinked: boolean;
  companyName: string | null;
}

export function requestTrackingAccess(input: {
  name: string;
  company: string;
  email: string;
  phone: string;
  gstin: string;
  verificationToken: string;
  mobileVerificationToken?: string | null;
  next: string;
}) {
  return http<TrackingAccessResult>('/public/tracking-access', { method: 'POST', body: JSON.stringify(input) });
}
