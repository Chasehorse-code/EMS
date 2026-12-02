/**
 * Live Freight Tracking rules (pure, no browser APIs): vehicle-number / GSTIN checks.
 * Vehicle numbers are compared without spaces or dashes, so "AP 03 2026", "ap-03-2026" and
 * "AP032026" are the same vehicle, while "AP 03 2026" and "AP 03 2525" are not.
 */

export const normaliseVehicle = (raw: string) => raw.toUpperCase().replace(/[\s.\-_/]/g, '');

/** Indian registration (AP 03 2026, AP 01 CH 2026, DL 1C AB 1234), BH series (22 BH 1234 AA) or a trip ref (TRP-1058). */
export function vehicleQueryProblem(raw: string): string | null {
  const v = normaliseVehicle(raw);
  if (!v) return 'Enter a vehicle number or shipment reference.';
  if (/^TRP\d{1,9}$/.test(v)) return null;
  if (/^[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{1,4}$/.test(v)) return null;
  if (/^\d{2}BH\d{4}[A-Z]{1,2}$/.test(v)) return null;
  return 'That is not a valid vehicle number. Use the format on the number plate, e.g. AP 03 2026 or TS 09 EA 1234.';
}

/** Same vehicle number or shipment reference, ignoring spaces, dashes and case. Never a partial match. */
export function sameVehicleOrRef(query: string, trip: { ref: string; vehicle_no: string | null }): boolean {
  const q = normaliseVehicle(query);
  return (!!trip.vehicle_no && normaliseVehicle(trip.vehicle_no) === q) || normaliseVehicle(trip.ref) === q;
}

export const normaliseGstin = (raw: string) => raw.toUpperCase().replace(/[\s-]/g, '');

export function gstinProblem(raw: string): string | null {
  const g = normaliseGstin(raw);
  if (!g) return 'Enter your company GST number.';
  if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(g)) {
    return 'Enter a valid 15-character GST number, e.g. 36ABCDE1234F1Z5.';
  }
  return null;
}
