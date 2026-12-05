/**
 * Remembers a visitor's contact details (and their e-mail verification) in this browser for one
 * hour, so the next website form is pre-filled and does not ask for the e-mail code again.
 * Stored only on this device; cleared after an hour or when the visitor presses "Not you?".
 */

const KEY = 'ch.contact.v1';
/** Fired on this page whenever the remembered details change, so every open form updates at once. */
export const CONTACT_EVENT = 'ch-contact-changed';

function announce() {
  try {
    window.dispatchEvent(new Event(CONTACT_EVENT));
  } catch {
    /* no window (tests) */
  }
}

/** Calls `fn` when the remembered details change on this page or in another tab. Returns an unsubscribe. */
export function onContactChange(fn: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY || e.key === null) fn();
  };
  window.addEventListener(CONTACT_EVENT, fn);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(CONTACT_EVENT, fn);
    window.removeEventListener('storage', onStorage);
  };
}
export const CONTACT_TTL_MS = 60 * 60 * 1000;
/** The server's e-mail token lasts 60 minutes; stop reusing it a little before that. */
const TOKEN_TTL_MS = 55 * 60 * 1000;

export interface RememberedContact {
  name: string;
  email: string;
  phone: string;
  company: string;
}

interface Stored extends RememberedContact {
  savedAt: number;
  token?: string;
  tokenEmail?: string;
  tokenAt?: number;
}

const EMPTY: RememberedContact = { name: '', email: '', phone: '', company: '' };

function read(): Stored | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Stored;
    if (!s || typeof s.savedAt !== 'number' || Date.now() - s.savedAt > CONTACT_TTL_MS) {
      localStorage.removeItem(KEY);
      return null;
    }
    return s;
  } catch {
    return null;
  }
}

function write(s: Stored) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* private mode or storage full: forms simply aren't pre-filled */
  }
  announce();
}

/** The remembered details, or empty strings when nothing (fresh) is stored. */
export function loadContact(): RememberedContact {
  const s = read();
  return s ? { name: s.name ?? '', email: s.email ?? '', phone: s.phone ?? '', company: s.company ?? '' } : { ...EMPTY };
}

/** Saves the non-empty parts of a contact and restarts the one-hour window. */
export function saveContact(c: Partial<RememberedContact>) {
  const prev = read();
  const next: Stored = {
    name: c.name?.trim() || prev?.name || '',
    email: c.email?.trim() || prev?.email || '',
    phone: c.phone?.trim() || prev?.phone || '',
    company: c.company?.trim() || prev?.company || '',
    savedAt: Date.now(),
    token: prev?.token,
    tokenEmail: prev?.tokenEmail,
    tokenAt: prev?.tokenAt,
  };
  // A different e-mail invalidates the remembered verification.
  if (next.tokenEmail && next.email.toLowerCase() !== next.tokenEmail.toLowerCase()) {
    next.token = undefined;
    next.tokenEmail = undefined;
    next.tokenAt = undefined;
  }
  write(next);
}

/** Remembers that this e-mail was verified, so the code is not asked again for ~an hour. */
export function saveVerification(email: string, token: string) {
  const prev = read();
  write({
    ...(prev ?? { ...EMPTY }),
    email: email.trim(),
    savedAt: Date.now(),
    token,
    tokenEmail: email.trim().toLowerCase(),
    tokenAt: Date.now(),
  });
}

/** A still-valid verification token for this e-mail, if one is remembered. */
export function loadVerification(email: string): string | null {
  const s = read();
  if (!s?.token || !s.tokenAt || !email) return null;
  if (s.tokenEmail !== email.trim().toLowerCase()) return null;
  if (Date.now() - s.tokenAt > TOKEN_TTL_MS) return null;
  return s.token;
}

/** "Not you?": forget everything remembered on this device. */
export function clearContact() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
  announce();
}
