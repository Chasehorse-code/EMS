import React, { useEffect } from 'react';
import { UserCheck } from 'lucide-react';
import { saveContact, type RememberedContact } from '../../lib/contactMemory';

/**
 * Fills empty name / phone / company fields once the known details arrive (the account loads
 * after the page, or details remembered from a form in the last hour). Never overwrites typing.
 */
export function usePrefillContact(defaults: RememberedContact, apply: (d: RememberedContact) => void) {
  const key = `${defaults.name}|${defaults.phone}|${defaults.company}|${defaults.email}`;
  useEffect(() => {
    if (defaults.name || defaults.phone || defaults.company) apply(defaults);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}

/**
 * Visitors: remembers the name / phone / company typed into this form (on this device, for an
 * hour) as soon as they're typed, so every other form is pre-filled even before this one is sent.
 */
export function useRememberTyped(signedIn: boolean, c: { name?: string; phone?: string; company?: string }) {
  const key = `${c.name ?? ''}|${c.phone ?? ''}|${c.company ?? ''}`;
  useEffect(() => {
    if (signedIn) return;
    const name = (c.name ?? '').trim();
    const digits = (c.phone ?? '').replace(/\D/g, '');
    const company = (c.company ?? '').trim();
    const next = {
      name: name.length >= 2 ? name : '',
      phone: digits.length >= 10 ? digits.slice(-10) : '',
      company: company.length >= 2 ? company : '',
    };
    if (!next.name && !next.phone && !next.company) return;
    // Wait for a pause in typing so other open forms don't pick up half-typed values.
    const t = window.setTimeout(() => saveContact(next), 700);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, signedIn]);
}

interface Props {
  signedIn: boolean;
  remembered: boolean;
  name: string;
  email: string;
  phone?: string;
  onForget: () => void;
  tone?: 'light' | 'dark';
}

/**
 * Signed in: one line "Requesting as …" replaces the contact fields.
 * Remembered visitor: a "Not you?" link to clear the details saved on this device.
 */
export const ContactSummary: React.FC<Props> = ({ signedIn, remembered, name, email, phone, onForget, tone = 'light' }) => {
  const dark = tone === 'dark';
  if (signedIn) {
    return (
      <div className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-xs ${dark ? 'border-[#333] bg-[#222] text-white' : 'border-[#E2DED5] bg-[#FAF8F5] text-[#171717]'}`}>
        <UserCheck className="w-4 h-4 mt-0.5 shrink-0 text-[#C8582F]" aria-hidden />
        <div className="min-w-0">
          <p className="font-bold truncate">Requesting as {name || email}</p>
          <p className={`truncate ${dark ? 'text-[#AAA]' : 'text-[#625E58]'}`}>
            {[email, phone].filter(Boolean).join(' · ')} · from your ChaseHorse account
          </p>
        </div>
      </div>
    );
  }
  if (!remembered) return null;
  return (
    <p className={`text-[11px] ${dark ? 'text-[#AAA]' : 'text-[#625E58]'}`}>
      We filled in the details you used in the last hour.{' '}
      <button type="button" onClick={onForget} className="font-bold text-[#C8582F] hover:underline">
        Not you? Clear them
      </button>
    </p>
  );
};
