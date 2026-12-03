import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Building2, CheckCircle2, Mail, ShieldCheck, User } from 'lucide-react';
import { VerifiedEmailField } from '../../components/enquiries/VerifiedEmailField';
import { VerifiedMobileField } from '../../components/enquiries/VerifiedMobileField';
import { fetchOtpConfig, formatMobile10Input, isValidEmail, isValidMobile10, MOBILE_10_ERROR } from '../../lib/enquiries';
import { gstinProblem, normaliseGstin, requestTrackingAccess, type TrackingAccessResult } from './trackingAccess';

type Step = 'details' | 'verify' | 'gst' | 'done';

const STEPS: { id: Step; label: string }[] = [
  { id: 'details', label: 'Your details' },
  { id: 'verify', label: 'Verify e-mail' },
  { id: 'gst', label: 'GST number' },
  { id: 'done', label: 'Tracking access' },
];

const inputCls =
  'w-full px-4 py-3 rounded-xl border border-[#E2DED5] bg-[#FBFAF8] text-sm text-[#171717] focus:outline-none focus:border-[#D9531E]';
const labelCls = 'text-sm font-bold text-[#171717]';
const primaryBtn =
  'inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#D9531E] text-white text-sm font-bold hover:bg-[#C24514] disabled:opacity-50 disabled:cursor-not-allowed';
const backBtn = 'inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-[#E2DED5] text-sm font-bold text-[#171717] hover:border-[#D9531E]';

/**
 * Live Freight Tracking access for visitors: details → e-mail OTP → GST number → Customer login.
 * The login e-mail's "Set your password" link brings them back to tracking (`next`).
 */
export const TrackingAccessFlow: React.FC<{ vehicle: string; nextPath: string }> = ({ vehicle, nextPath }) => {
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>('details');
  const [name, setName] = useState('');
  const [company, setCompany] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [token, setToken] = useState<string | null>(null);
  const [mobileToken, setMobileToken] = useState<string | null>(null);
  const [smsRequired, setSmsRequired] = useState(false);
  const [gstin, setGstin] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<TrackingAccessResult | null>(null);
  const [redirectCountdown, setRedirectCountdown] = useState<number | null>(null);

  useEffect(() => {
    fetchOtpConfig()
      .then((c) => setSmsRequired(c.smsEnabled))
      .catch(() => setSmsRequired(false));
  }, []);

  useEffect(() => {
    if (redirectCountdown === null) return;
    if (redirectCountdown <= 0) {
      navigate(`/login?next=${encodeURIComponent(nextPath)}`);
      return;
    }
    const t = window.setTimeout(() => setRedirectCountdown((c) => (c !== null ? c - 1 : null)), 1000);
    return () => window.clearTimeout(t);
  }, [redirectCountdown, navigate, nextPath]);

  const stepIndex = STEPS.findIndex((s) => s.id === step);

  const continueDetails = (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) return setError('Enter your full name.');
    if (company.trim().length < 2) return setError('Enter your company name.');
    if (!isValidEmail(email)) return setError('Enter a valid e-mail address, e.g. name@gmail.com.');
    if (!isValidMobile10(phone)) return setError(MOBILE_10_ERROR);
    setError('');
    setStep('verify');
  };

  const submitGst = async (e: React.FormEvent) => {
    e.preventDefault();
    const problem = gstinProblem(gstin);
    if (problem) return setError(problem);
    if (!token) {
      setStep('verify');
      return setError('Verify your e-mail OTP first.');
    }
    if (smsRequired && !mobileToken) {
      setStep('verify');
      return setError('Verify your 10-digit mobile OTP first.');
    }
    setError('');
    setSending(true);
    try {
      setResult(await requestTrackingAccess({
        name: name.trim(), company: company.trim(), email: email.trim(), phone: phone.trim(),
        gstin: normaliseGstin(gstin), verificationToken: token, mobileVerificationToken: mobileToken, next: nextPath,
      }));
      setStep('done');
      setRedirectCountdown(5);
    } catch (err: any) {
      setError(err?.message || 'Could not set up your tracking access. Try again in a minute.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="bg-white rounded-3xl border border-[#E2DED5] shadow-sm p-5 sm:p-8 space-y-6">
      <div className="space-y-2">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#F7ECE6] text-[#D9531E] text-xs font-bold uppercase tracking-wide">
          <ShieldCheck className="w-3.5 h-3.5" /> Verified access
        </div>
        <h2 className="text-xl sm:text-2xl font-extrabold text-[#171717]">Get live tracking for {vehicle}</h2>
        <p className="text-sm text-[#625E58] max-w-2xl">
          Live vehicle locations are shown only to the customer whose shipment it is. Verify your details once; you then sign
          in to the customer portal to track your company's vehicles.
        </p>
      </div>

      {/* Steps */}
      <ol className="flex flex-wrap items-center gap-x-4 gap-y-2" aria-label="Steps">
        {STEPS.map((s, i) => (
          <li key={s.id} className="flex items-center gap-2 text-sm">
            <span
              className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${
                i < stepIndex ? 'bg-[#D9531E] text-white' : i === stepIndex ? 'bg-[#171717] text-white' : 'bg-[#F4F1EA] text-[#8C887B]'
              }`}
            >
              {i < stepIndex ? <CheckCircle2 className="w-4 h-4" /> : i + 1}
            </span>
            <span className={i === stepIndex ? 'font-bold text-[#171717]' : 'text-[#625E58]'}>{s.label}</span>
          </li>
        ))}
      </ol>

      {step === 'details' && (
        <form onSubmit={continueDetails} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="space-y-1.5">
            <span className={labelCls}>Full name *</span>
            <div className="relative">
              <User className="absolute left-3.5 top-3.5 w-4 h-4 text-[#8C887B]" />
              <input id="ta-name" className={`${inputCls} pl-10`} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Priya Sharma" />
            </div>
          </label>
          <label className="space-y-1.5">
            <span className={labelCls}>Company name *</span>
            <div className="relative">
              <Building2 className="absolute left-3.5 top-3.5 w-4 h-4 text-[#8C887B]" />
              <input id="ta-company" className={`${inputCls} pl-10`} value={company} onChange={(e) => setCompany(e.target.value)} placeholder="e.g. Apex Retail Pvt Ltd" />
            </div>
          </label>
          <label className="space-y-1.5">
            <span className={labelCls}>Work e-mail *</span>
            <div className="relative">
              <Mail className="absolute left-3.5 top-3.5 w-4 h-4 text-[#8C887B]" />
              <input id="ta-email" type="email" className={`${inputCls} pl-10`} value={email}
                onChange={(e) => { setEmail(e.target.value); setToken(null); }} placeholder="name@company.com" />
            </div>
          </label>
          <label className="space-y-1.5">
            <span className={labelCls}>Mobile number (10 digits) *</span>
            <input
              id="ta-phone"
              type="tel"
              maxLength={10}
              inputMode="numeric"
              className={inputCls}
              value={phone}
              onChange={(e) => { setPhone(formatMobile10Input(e.target.value)); setMobileToken(null); }}
              placeholder="9876543210"
            />
          </label>
          {error && <p className="sm:col-span-2 text-sm text-[#B3261E]" role="alert">{error}</p>}
          <div className="sm:col-span-2">
            <button type="submit" className={primaryBtn}>Continue <ArrowRight className="w-4 h-4" /></button>
          </div>
        </form>
      )}

      {step === 'verify' && (
        <div className="space-y-4 max-w-2xl">
          <p className="text-sm text-[#625E58]">
            {smsRequired
              ? 'Verify both your e-mail and 10-digit mobile number via OTP to unlock tracking registration.'
              : 'We send a 6-digit code to your e-mail. Enter it to confirm the address is yours.'}
          </p>
          <VerifiedEmailField
            id="ta-verify-email"
            value={email}
            onChange={(v) => { setEmail(v); setToken(null); }}
            token={token}
            onVerified={setToken}
            label="E-mail to verify *"
          />
          {smsRequired && (
            <VerifiedMobileField
              id="ta-verify-mobile"
              value={phone}
              onChange={(v) => { setPhone(v); setMobileToken(null); }}
              token={mobileToken}
              onVerified={setMobileToken}
              smsRequired={smsRequired}
              label="Mobile number to verify *"
            />
          )}
          {error && <p className="text-sm text-[#B3261E]" role="alert">{error}</p>}
          <div className="flex flex-wrap gap-3">
            <button type="button" className={backBtn} onClick={() => { setError(''); setStep('details'); }}>
              <ArrowLeft className="w-4 h-4" /> Back
            </button>
            <button
              type="button"
              className={primaryBtn}
              disabled={!token || (smsRequired && !mobileToken)}
              onClick={() => { setError(''); setStep('gst'); }}
            >
              Continue <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {step === 'gst' && (
        <form onSubmit={submitGst} className="space-y-4 max-w-xl">
          <p className="text-sm text-[#625E58]">
            Your GST number links you to your company's shipments, so you see only your own vehicles.
          </p>
          <label className="space-y-1.5 block">
            <span className={labelCls}>Company GST number (GSTIN) *</span>
            <input id="ta-gstin" className={`${inputCls} uppercase tracking-wider`} value={gstin} maxLength={18}
              onChange={(e) => setGstin(e.target.value)} placeholder="36ABCDE1234F1Z5" autoComplete="off" />
          </label>
          {error && <p className="text-sm text-[#B3261E]" role="alert">{error}</p>}
          <div className="flex flex-wrap gap-3">
            <button type="button" className={backBtn} onClick={() => { setError(''); setStep('verify'); }}>
              <ArrowLeft className="w-4 h-4" /> Back
            </button>
            <button type="submit" className={primaryBtn} disabled={sending}>
              {sending ? 'Setting up access…' : 'Get tracking access'} <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </form>
      )}

      {step === 'done' && result && (
        <div className="space-y-4 max-w-2xl">
          {result.outcome === 'CREATED' ? (
            <>
              <p className="flex items-start gap-2 text-sm text-[#217A4B] bg-[#E5F3EA] rounded-xl p-4">
                <CheckCircle2 className="w-5 h-5 shrink-0" />
                <span>
                  Your tracking access is ready. We e-mailed <b>{result.email}</b> a link to set your password; it brings you
                  straight back to tracking {vehicle}.
                </span>
              </p>
              <p className="text-sm text-[#625E58]">
                {result.companyLinked
                  ? `Your account is linked to ${result.companyName}. You will see that company's shipments.`
                  : 'We could not match your GST number to a customer company yet. Our team has been told and will link it; your vehicles appear once that is done.'}
              </p>
            </>
          ) : (
            <p className="flex items-start gap-2 text-sm text-[#2F5A8A] bg-[#E7EEF7] rounded-xl p-4">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span>
                <b>{result.email}</b> already has a Chasehorse account. Sign in to track your vehicles. Forgot your password? Use
                “Forgot password” on the sign-in page.
              </span>
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <Link to={`/login?next=${encodeURIComponent(nextPath)}`} className={primaryBtn}>
              Sign in to view live tracking <ArrowRight className="w-4 h-4" />
            </Link>
            {redirectCountdown !== null && (
              <span className="text-xs text-[#625E58]">
                Redirecting to sign in in {redirectCountdown}s…{' '}
                <button type="button" onClick={() => setRedirectCountdown(null)} className="underline font-semibold text-[#171717]">
                  Stay here
                </button>
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
