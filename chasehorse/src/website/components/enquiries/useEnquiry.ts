import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isValidEmail, submitEnquiry, type EnquiryPayload, type EnquiryReceipt } from '../../lib/enquiries';
import { APP_CONFIG } from '../../lib/config';
import { clearContact, loadContact, loadVerification, onContactChange, saveContact, saveVerification, type RememberedContact } from '../../lib/contactMemory';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/config/supabase';

/** 10-digit Indian mobile from whatever the profile stored (+91 98765 43210 → 9876543210). */
const mobile10 = (raw?: string | null) => {
  const d = (raw ?? '').replace(/\D/g, '');
  return d.length >= 10 ? d.slice(-10) : '';
};

interface UseEnquiryOptions {
  /**
   * Run without the backend: no e-mail code, and submitting opens WhatsApp to the
   * enquiry desk with every answer pre-filled instead of calling the API.
   */
  offline?: boolean;
  /** Always verify the e-mail with a code and submit to the backend, even in FORMS_TEST_MODE. */
  verifyEmail?: boolean;
}

/** WhatsApp message listing every answer on the form. */
function offlineMessage(p: Omit<EnquiryPayload, 'verificationToken'>, reference: string) {
  const lines: string[] = [`New ${String(p.details?.Form ?? 'website enquiry')} — ${reference}`, ''];
  const add = (label: string, v: unknown) => {
    if (v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0)) return;
    lines.push(`${label}: ${Array.isArray(v) ? v.join(', ') : String(v)}`);
  };
  add('Name', p.name);
  add('Phone', p.phone);
  add('Email', p.email);
  add('Company', p.company);
  add('City', p.city);
  for (const [k, v] of Object.entries(p.details ?? {})) if (k !== 'Form') add(k, v);
  if (p.message) lines.push('', p.message);
  return lines.join('\n');
}

/**
 * Shared state for a website form that submits to the Enquiry Management System:
 * the verified e-mail + token, submission status, error and the receipt.
 */
export function useEnquiry(options: UseEnquiryOptions = {}) {
  const testMode = APP_CONFIG.FORMS_TEST_MODE && !options.verifyEmail;
  const offline = !testMode && !!options.offline;
  const { user, profile } = useAuth();
  // Signed in with an active account: requests go out as that account, no details or code asked.
  const accountEmail = profile?.email || user?.email || '';
  const [accountUnusable, setAccountUnusable] = useState(false);
  const signedIn = !!user && profile?.accountStatus?.toUpperCase() === 'ACTIVE' && !!accountEmail && !accountUnusable && !offline && !testMode;

  // What we already know: the account, or what this visitor typed in the last hour.
  const [remembered, setRemembered] = useState<RememberedContact>(() => loadContact());
  const contactDefaults = useMemo<RememberedContact>(() => {
    if (!signedIn) return remembered;
    // Customer accounts store the display name as "Company (Contact person)" and the company in sign-up metadata.
    const meta = (user?.user_metadata ?? {}) as Record<string, string | undefined>;
    const display = profile?.displayName ?? meta.full_name ?? '';
    const m = display.match(/^(.+?)\s*\((.+)\)$/);
    return {
      name: (m ? m[2] : display).trim(),
      email: accountEmail,
      phone: mobile10(profile?.phone ?? meta.phone),
      company: (meta.company_name ?? (m ? m[1] : '')).trim(),
    };
  }, [signedIn, profile, user, accountEmail, remembered]);

  const [email, setEmailState] = useState(() => remembered.email);
  const [verifiedToken, setToken] = useState<string | null>(() => loadVerification(remembered.email));
  // Another form on this page (or another tab) verified or saved details: pick them up at once,
  // unless this form is already using a different e-mail.
  const emailRef = useRef(email);
  emailRef.current = email;
  useEffect(() => onContactChange(() => {
    const fresh = loadContact();
    setRemembered(fresh);
    const cur = emailRef.current.trim();
    const use = !cur || cur.toLowerCase() === fresh.email.toLowerCase() ? fresh.email || cur : cur;
    setEmailState(use);
    setToken(loadVerification(use));
  }), []);

  const setEmail = useCallback((next: string) => {
    setEmailState(next);
    // A remembered verification still counts if they type the same address again.
    setToken(loadVerification(next));
  }, []);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<EnquiryReceipt | null>(null);
  /** Offline mode: the WhatsApp link holding the submitted answers (for a manual re-open). */
  const [offlineUrl, setOfflineUrl] = useState<string | null>(null);

  // Offline and test-mode forms only need a well-formed address; signed-in users need nothing.
  const effectiveEmail = signedIn ? accountEmail : email;
  const token = signedIn ? 'signed-in' : offline || testMode ? (isValidEmail(email) ? 'no-verification' : null) : verifiedToken;

  const submit = useCallback(async (payload: Omit<EnquiryPayload, 'email' | 'verificationToken'>) => {
    setError(null);
    if (testMode) {
      if (!isValidEmail(email)) {
        setError('Enter a valid e-mail address, e.g. name@gmail.com.');
        return null;
      }
      const res: EnquiryReceipt = {
        reference: `TEST-${Date.now().toString(36).toUpperCase().slice(-6)}`,
        formLabel: String(payload.details?.Form ?? payload.formType),
        receivedAt: new Date().toISOString(),
      };
      // eslint-disable-next-line no-console
      console.info('[Forms test mode] Not sent — this is what the form would submit:', { ...payload, email: email.trim(), reference: res.reference });
      setReceipt(res);
      return res;
    }
    if (offline) {
      if (!isValidEmail(email)) {
        setError('Enter a valid e-mail address, e.g. name@gmail.com.');
        return null;
      }
      const reference = `CH-${Date.now().toString(36).toUpperCase().slice(-6)}`;
      const text = offlineMessage({ ...payload, email: email.trim() }, reference);
      // Opened straight from the submit click, before any await, so pop-up blockers allow it.
      const url = `https://wa.me/${APP_CONFIG.ENQUIRY_WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;
      window.open(url, '_blank', 'noopener');
      setOfflineUrl(url);
      const res: EnquiryReceipt = { reference, formLabel: String(payload.details?.Form ?? payload.formType), receivedAt: new Date().toISOString() };
      setReceipt(res);
      return res;
    }
    if (signedIn) {
      setSubmitting(true);
      try {
        const { data } = await supabase.auth.getSession();
        const res = await submitEnquiry({ ...payload, email: accountEmail }, data.session?.access_token);
        setReceipt(res);
        return res;
      } catch (e) {
        const message = e instanceof Error ? e.message : 'Could not submit. Please try again.';
        // The account's e-mail isn't verified yet: fall back to the normal e-mail code.
        if (/verify your e-mail/i.test(message)) {
          setAccountUnusable(true);
          setError('Please verify your e-mail with the code below, then send again.');
        } else {
          setError(message);
        }
        return null;
      } finally {
        setSubmitting(false);
      }
    }
    if (!verifiedToken) {
      setError(
        !email.trim() ? 'Enter your e-mail address and verify it with the code we send you.'
          : !isValidEmail(email) ? 'Enter a valid e-mail address, e.g. name@gmail.com.'
          : 'Press "Send code" and enter the code we e-mail you to verify your address.',
      );
      return null;
    }
    setSubmitting(true);
    try {
      const res = await submitEnquiry({ ...payload, email: email.trim(), verificationToken: verifiedToken });
      setReceipt(res);
      // Remember the details on this device for an hour so the next form is pre-filled.
      saveContact({ name: payload.name, email: email.trim(), phone: payload.phone ?? '', company: payload.company ?? '' });
      return res;
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Could not submit. Please try again.';
      // An expired verification needs a fresh code.
      if (/verify your e-mail/i.test(message)) setToken(null);
      setError(message);
      return null;
    } finally {
      setSubmitting(false);
    }
  }, [email, verifiedToken, offline, testMode, signedIn, accountEmail]);

  const onVerified = useCallback((t: string | null) => {
    setToken(t);
    if (t) saveVerification(email, t);
  }, [email]);

  /** "Not you?": forget the remembered details and verification on this device. */
  const forget = useCallback(() => {
    clearContact();
    setRemembered({ name: '', email: '', phone: '', company: '' });
    setEmailState('');
    setToken(null);
  }, []);

  const reset = useCallback(() => {
    setReceipt(null);
    setError(null);
  }, []);

  return {
    email: effectiveEmail, setEmail, token, setToken, submitting, error, setError, receipt, submit, reset, offline, offlineUrl,
    /** Signed in: forms hide name / phone / e-mail and send as the account. */
    signedIn,
    /** Pre-fill for name, phone, company (from the account, or remembered for an hour). */
    contactDefaults,
    /** True when this visitor's details came from the one-hour memory (offer "Not you?"). */
    rememberedVisitor: !signedIn && !!(remembered.name || remembered.email),
    forget,
    /** Props to spread onto <VerifiedEmailField />. */
    emailField: { value: effectiveEmail, onChange: setEmail, token, onVerified, skipVerification: offline || testMode, signedIn },
  };
}
