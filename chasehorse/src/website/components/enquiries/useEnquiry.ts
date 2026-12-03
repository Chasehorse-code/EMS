import { useCallback, useState } from 'react';
import { isValidEmail, submitEnquiry, type EnquiryPayload, type EnquiryReceipt } from '../../lib/enquiries';
import { APP_CONFIG } from '../../lib/config';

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
  const [email, setEmail] = useState('');
  const [verifiedToken, setToken] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<EnquiryReceipt | null>(null);
  /** Offline mode: the WhatsApp link holding the submitted answers (for a manual re-open). */
  const [offlineUrl, setOfflineUrl] = useState<string | null>(null);

  // Offline and test-mode forms only need a well-formed address.
  const token = offline || testMode ? (isValidEmail(email) ? 'no-verification' : null) : verifiedToken;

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
  }, [email, verifiedToken, offline, testMode]);

  const reset = useCallback(() => {
    setReceipt(null);
    setError(null);
  }, []);

  return {
    email, setEmail, token, setToken, submitting, error, setError, receipt, submit, reset, offline, offlineUrl,
    /** Props to spread onto <VerifiedEmailField />. */
    emailField: { value: email, onChange: setEmail, token, onVerified: setToken, skipVerification: offline || testMode },
  };
}
