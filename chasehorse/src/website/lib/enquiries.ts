/**
 * Website → Enquiry Management System.
 * Every form verifies the visitor's e-mail with a one-time code (sent from noreply@chasehorse.com)
 * and then submits to the API, which stores it, alerts the team and e-mails the visitor a copy.
 */

const BASE = `${import.meta.env.VITE_API_BASE_URL ?? '/api/v1'}/public/enquiries`;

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

export class EnquiryError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

/** Shown when the server can't be reached or fails: the form offers WhatsApp instead. */
export const SERVER_DOWN_MESSAGE = "We couldn't send this right now. Please try again in a minute, or message us on WhatsApp.";
export const WHATSAPP_NUMBER = '917337369111';
export const whatsappLink = (text = 'Hi Chasehorse, I would like to connect with your team.') =>
  `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;

async function post<T>(path: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new EnquiryError(SERVER_DOWN_MESSAGE, 0);
  }
  const data = await res.json().catch(() => ({}));
  // Server errors (5xx, or the dev proxy with no backend) never show raw text to visitors.
  if (res.status >= 500) throw new EnquiryError(SERVER_DOWN_MESSAGE, res.status);
  if (!res.ok) {
    throw new EnquiryError(typeof data?.message === 'string' ? data.message : 'Something went wrong. Please try again.', res.status);
  }
  return data as T;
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

/** name@domain.tld, e.g. name@gmail.com: letters, digits and . _ % + - before the @, a dotted domain after it. */
export const isValidEmail = (email: string) =>
  /^[A-Za-z0-9](?:[A-Za-z0-9._%+-]*[A-Za-z0-9])?@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)*\.[A-Za-z]{2,}$/.test(email.trim()) &&
  !email.includes('..');

/** Mobile numbers: exactly 10 digits, starting with 6, 7, 8 or 9 (Indian mobile). */
export const MOBILE_ERROR = 'Enter a valid 10-digit mobile number.';
export const isValidMobile = (phone: string) => /^[6-9]\d{9}$/.test(phone.trim());
/** Keeps digits only, at most 10: use in a mobile input's onChange. */
export const cleanMobile = (raw: string) => raw.replace(/\D/g, '').slice(0, 10);
/** Props for a mobile <input>: numeric keypad, 10 digits max, native pattern check. */
export const MOBILE_INPUT_PROPS = {
  type: 'tel',
  inputMode: 'numeric',
  maxLength: 10,
  pattern: '[6-9][0-9]{9}',
  title: MOBILE_ERROR,
  autoComplete: 'tel-national',
  placeholder: '10-digit mobile number',
} as const;

/** A company name must contain letters: "3M" or "24Seven Logistics" pass, "12345" does not. */
export const isValidCompanyName = (name: string) => /\p{L}/u.test(name) && name.trim().length >= 2;
/** Same rule for native `pattern` validation (the attribute is matched against the whole value). */
export const COMPANY_NAME_PATTERN = '.*\\p{L}.*';
export const COMPANY_NAME_ERROR = 'Enter a valid company name (letters, not just numbers).';
