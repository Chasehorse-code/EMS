/**
 * Website → Enquiry Management System.
 * Every form verifies the visitor's e-mail with a one-time code (sent from noreply@chasehorse.com)
 * and then submits to the API, which stores it, alerts the team and e-mails the visitor a copy.
 */

const PUBLIC_BASE = `${import.meta.env.VITE_API_BASE_URL ?? '/api/v1'}/public`;

export type EnquiryFormType =
  | 'CONTACT' | 'ENQUIRY_POPUP' | 'HERO_ENQUIRY' | 'NETWORK_ENQUIRY' | 'BLUEPRINT'
  | 'PARTNER_ONFIELD' | 'PARTNER_TRANSPORT' | 'PARTNER_TERMINAL' | 'CAREERS'
  | 'BOOK_TRUCK' | 'ONFIELD_LEAD' | 'TERMINAL_SPACE' | 'TRIP_FINANCE'
  | 'HSE_CALLBACK' | 'HSE_ONSITE_STORE';

export interface EnquiryPayload {
  formType: EnquiryFormType;
  name: string;
  email: string;
  phone?: string;
  company?: string;
  city?: string;
  message?: string;
  /** Every other field on the form, labelled as the visitor saw it, e.g. { 'Nearest hub': 'Hyderabad' }. */
  details?: Record<string, string | number | boolean | string[] | null | undefined>;
  verificationToken: string;
}

export interface EnquiryReceipt {
  reference: string;
  formLabel: string;
  receivedAt: string;
}

export interface OtpConfig {
  smsEnabled: boolean;
  emailEnabled: boolean;
  validMinutes: number;
  resendAfterSeconds: number;
  adminMagicLinkEnabled?: boolean;
}

export class EnquiryError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function requestPublic<T>(path: string, init: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${PUBLIC_BASE}${path}`, init);
  } catch {
    throw new EnquiryError('Could not reach Chasehorse. Check your connection and try again.', 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new EnquiryError(typeof data?.message === 'string' ? data.message : 'Something went wrong. Please try again.', res.status);
  }
  return data as T;
}

function post<T>(path: string, body: unknown): Promise<T> {
  return requestPublic<T>(`/enquiries${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

export function fetchOtpConfig(): Promise<OtpConfig> {
  return requestPublic<OtpConfig>('/otp/config', { method: 'GET' });
}

export function requestMobileCode(phone: string) {
  return requestPublic<{ phone: string; maskedPhone: string; validMinutes: number; resendAfterSeconds: number }>(
    '/otp/mobile/send',
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ phone }) },
  );
}

export function verifyMobileCode(phone: string, code: string) {
  return requestPublic<{ phone: string; token: string; expiresAt: string }>(
    '/otp/mobile/verify',
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ phone, code }) },
  );
}

export function requestLoginOtp(identifier: string, channel: 'auto' | 'sms' | 'email' = 'auto') {
  return requestPublic<{ channel: 'sms' | 'email'; maskedTarget: string; smsEnabled: boolean; validMinutes: number; resendAfterSeconds: number }>(
    '/auth/otp/send',
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ identifier, channel }) },
  );
}

export function verifyLoginOtp(identifier: string, code: string) {
  return requestPublic<{ email: string; hashedToken: string; verificationType: string }>(
    '/auth/otp/verify',
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ identifier, code }) },
  );
}

export function requestEmailCode(email: string) {
  return post<{ email: string; validMinutes: number; resendAfterSeconds: number }>('/email-code', { email });
}

export function verifyEmailCode(email: string, code: string) {
  return post<{ email: string; token: string; expiresAt: string }>('/email-code/verify', { email, code });
}

export function submitEnquiry(payload: EnquiryPayload): Promise<EnquiryReceipt> {
  // Drop empty optional details so the stored record and e-mails stay clean.
  const details = Object.fromEntries(
    Object.entries(payload.details ?? {}).filter(([, v]) =>
      v !== null && v !== undefined && v !== '' && !(Array.isArray(v) && v.length === 0)),
  );
  return post<EnquiryReceipt>('', {
    ...payload,
    details,
    sourcePage: typeof window !== 'undefined' ? window.location.pathname : undefined,
  });
}

export const isValidEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());

/** Strips non-digits and clamps to 10 digits for mobile inputs. */
export const formatMobile10Input = (raw: string) => raw.replace(/\D/g, '').slice(0, 10);

/** Normalises a stored mobile string (e.g. "+91 98765 43210") down to 10 digits when pre-filling forms. */
export const prefillMobile10 = (raw: string) => {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits.slice(0, 10);
};

/** Mobile numbers must have strictly 10 numeric digits. */
export const isValidMobile10 = (raw: string) => /^\d{10}$/.test(raw.trim());
export const MOBILE_10_ERROR = 'Enter a valid 10-digit mobile number.';

/** A company name must contain letters: "3M" or "24Seven Logistics" pass, "12345" does not. */
export const isValidCompanyName = (name: string) => /\p{L}/u.test(name) && name.trim().length >= 2;
/** Same rule for native `pattern` validation (the attribute is matched against the whole value). */
export const COMPANY_NAME_PATTERN = '.*\\p{L}.*';
export const COMPANY_NAME_ERROR = 'Enter a valid company name (letters, not just numbers).';
