import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, MessageCircle } from 'lucide-react';
import { SERVER_DOWN_MESSAGE, whatsappLink, type EnquiryReceipt } from '../../lib/enquiries';

interface Props {
  receipt: EnquiryReceipt;
  email: string;
  /** Optional WhatsApp follow-up link (kept as a secondary channel). */
  whatsappUrl?: string;
  onDone?: () => void;
  doneLabel?: string;
  tone?: 'light' | 'dark';
  /** Sent through WhatsApp rather than stored by the backend. */
  offline?: boolean;
  /** Optional page to redirect to after confirmation. */
  redirectTo?: string;
  redirectLabel?: string;
}

/** Confirmation shown after a website form is stored in the Enquiry Management System. */
export const EnquiryReceiptCard: React.FC<Props> = ({
  receipt,
  email,
  whatsappUrl,
  onDone,
  doneLabel = 'Submit another',
  tone = 'light',
  offline = false,
  redirectTo,
  redirectLabel = 'Continue',
}) => {
  const navigate = useNavigate();
  const [countdown, setCountdown] = useState<number | null>(() => (redirectTo ? 5 : null));

  useEffect(() => {
    if (!redirectTo || countdown === null) return;
    if (countdown <= 0) {
      navigate(redirectTo);
      return;
    }
    const t = window.setTimeout(() => setCountdown((c) => (c !== null ? c - 1 : null)), 1000);
    return () => window.clearTimeout(t);
  }, [redirectTo, countdown, navigate]);

  const dark = tone === 'dark';
  const isTest = receipt.reference.startsWith('TEST-');
  return (
    <div role="status" className={`p-6 rounded-2xl border text-center space-y-3 ${dark ? 'bg-[#1a1a1a] border-[#333] text-white' : 'bg-white border-[#E2DED5] text-[#171717]'}`}>
      {isTest && (
        <p className="mx-auto inline-block px-3 py-1 rounded-full bg-amber-100 text-amber-900 text-[11px] font-bold">
          Test mode — this form was not sent or saved
        </p>
      )}
      <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
      <h3 className="text-lg font-extrabold">{offline ? 'Almost done — send it on WhatsApp' : "Thank you — we've received your request"}</h3>
      <p className={`text-xs ${dark ? 'text-[#BBB]' : 'text-[#625E58]'}`}>
        {isTest ? (
          <>The form works. When the backend is connected, this is where the visitor's request is saved and a copy is e-mailed to <strong>{email}</strong>.</>
        ) : offline ? (
          <>WhatsApp has opened with your details filled in. Press <strong>Send</strong> there and our team will reach you shortly. If it didn't open, use the button below.</>
        ) : (
          <>Our team will reach you shortly. A copy of your details has been sent to <strong>{email}</strong>.</>
        )}
      </p>
      <div className={`inline-block px-4 py-2 rounded-xl font-mono text-sm font-bold ${dark ? 'bg-[#222]' : 'bg-[#FAF8F5] border border-[#E2DED5]'}`}>
        Reference: {receipt.reference}
      </div>
      {redirectTo && countdown !== null && (
        <p className={`text-xs ${dark ? 'text-[#AAA]' : 'text-[#625E58]'}`}>
          Redirecting to {redirectLabel} in {countdown}s…{' '}
          <button type="button" onClick={() => setCountdown(null)} className="underline font-semibold">
            Stay here
          </button>
        </p>
      )}
      <div className="flex flex-wrap justify-center gap-2 pt-1">
        {redirectTo && (
          <button
            type="button"
            onClick={() => navigate(redirectTo)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-[#C8582F] text-white hover:bg-[#AE4A26]"
          >
            Go to {redirectLabel} <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
        {whatsappUrl && (
          <a href={whatsappUrl} target="_blank" rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-[#25D366] text-white hover:opacity-90">
            <MessageCircle className="w-4 h-4" /> {offline ? 'Open WhatsApp' : 'Also chat on WhatsApp'}
          </a>
        )}
        {onDone && (
          <button type="button" onClick={() => { setCountdown(null); onDone(); }}
            className={`px-4 py-2 rounded-xl text-xs font-bold border ${dark ? 'border-[#444] hover:bg-[#222]' : 'border-[#E2DED5] hover:bg-[#FAF8F5]'}`}>
            {doneLabel}
          </button>
        )}
      </div>
    </div>
  );
};

/** Inline error under a submit button. */
export const EnquiryError: React.FC<{ message: string | null; whatsappText?: string }> = ({ message, whatsappText }) => {
  if (!message) return null;
  return (
    <div role="alert" className="space-y-2">
      <p className="text-xs font-semibold text-red-600">{message}</p>
      {message === SERVER_DOWN_MESSAGE && (
        <a
          href={whatsappLink(whatsappText)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-[#25D366] text-white hover:bg-[#1EBE5D] transition-colors"
        >
          <MessageCircle className="w-4 h-4" /> Send on WhatsApp
        </a>
      )}
    </div>
  );
};
