import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Loader2, ShieldCheck, Smartphone } from 'lucide-react';
import {
  fetchOtpConfig,
  formatMobile10Input,
  isValidMobile10,
  MOBILE_10_ERROR,
  requestMobileCode,
  verifyMobileCode,
} from '../../lib/enquiries';

export interface VerifiedMobileFieldProps {
  value: string;
  onChange: (phone10: string) => void;
  onVerified: (token: string | null) => void;
  token: string | null;
  label?: string;
  placeholder?: string;
  tone?: 'light' | 'dark';
  id?: string;
  /** Optional override for whether server SMS OTP is required. */
  smsRequired?: boolean;
}

let cachedSmsEnabled: boolean | null = null;

/**
 * 10-digit mobile input with inline SMS OTP verification when SMS_PROVIDER is configured on the server.
 */
export const VerifiedMobileField: React.FC<VerifiedMobileFieldProps> = ({
  value,
  onChange,
  onVerified,
  token,
  label = 'Mobile Number *',
  placeholder = '10-digit mobile number (e.g. 9876543210)',
  tone = 'light',
  id,
  smsRequired,
}) => {
  const [smsEnabled, setSmsEnabled] = useState<boolean>(() => smsRequired ?? cachedSmsEnabled ?? false);
  const [stage, setStage] = useState<'idle' | 'sending' | 'sent' | 'verifying'>('idle');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const codeRef = useRef<HTMLInputElement>(null);
  const fieldId = id ?? 'enquiry-mobile';

  useEffect(() => {
    if (smsRequired !== undefined) {
      setSmsEnabled(smsRequired);
      return;
    }
    if (cachedSmsEnabled !== null) return;
    fetchOtpConfig()
      .then((cfg) => {
        cachedSmsEnabled = cfg.smsEnabled;
        setSmsEnabled(cfg.smsEnabled);
      })
      .catch(() => {
        cachedSmsEnabled = false;
      });
  }, [smsRequired]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => window.clearTimeout(t);
  }, [cooldown]);

  const dark = tone === 'dark';
  const inputCls = dark
    ? 'w-full px-3 py-2.5 bg-[#222] border border-[#333] text-white rounded-xl focus:outline-none focus:border-[#C8582F] placeholder:text-[#777]'
    : 'w-full px-3 py-2.5 bg-[#FAF8F5] border border-[#E2DED5] text-[#171717] rounded-xl focus:outline-none focus:border-[#C8582F]';
  const labelCls = dark ? 'font-bold text-white' : 'font-bold text-[#171717]';
  const hintCls = dark ? 'text-[11px] text-[#AAA]' : 'text-[11px] text-[#625E58]';
  const btnCls =
    'shrink-0 px-3 py-2.5 rounded-xl text-xs font-bold bg-[#171717] text-white hover:bg-[#C8582F] disabled:opacity-50 disabled:cursor-not-allowed transition-colors';

  const sendCode = async () => {
    setError(null);
    if (!isValidMobile10(value)) {
      setError(MOBILE_10_ERROR);
      return;
    }
    setStage('sending');
    try {
      const res = await requestMobileCode(value);
      setStage('sent');
      setCode('');
      setCooldown(res.resendAfterSeconds);
      window.setTimeout(() => codeRef.current?.focus(), 50);
    } catch (e) {
      setStage('idle');
      setError(e instanceof Error ? e.message : 'Could not send mobile OTP.');
    }
  };

  const verify = async (candidate: string) => {
    if (!/^\d{6}$/.test(candidate)) return;
    setError(null);
    setStage('verifying');
    try {
      const res = await verifyMobileCode(value, candidate);
      onVerified(res.token);
      setStage('idle');
    } catch (e) {
      setStage('sent');
      setCode('');
      setError(e instanceof Error ? e.message : 'Could not verify the OTP.');
      codeRef.current?.focus();
    }
  };

  const changePhone = (raw: string) => {
    const clean = formatMobile10Input(raw);
    onChange(clean);
    if (token) onVerified(null);
    if (stage !== 'idle') setStage('idle');
    setError(null);
  };

  if (!smsEnabled) {
    const showError = value.length > 0 && !isValidMobile10(value);
    return (
      <div className="space-y-1">
        <label className={labelCls} htmlFor={fieldId}>{label}</label>
        <input
          id={fieldId}
          type="tel"
          required
          maxLength={10}
          inputMode="numeric"
          autoComplete="tel-national"
          value={value}
          onChange={(e) => changePhone(e.target.value)}
          placeholder={placeholder}
          aria-invalid={showError}
          className={inputCls}
        />
        {showError ? (
          <p role="alert" className="text-[11px] font-semibold text-red-600">{MOBILE_10_ERROR}</p>
        ) : (
          <p className={hintCls}>Enter a 10-digit mobile number.</p>
        )}
      </div>
    );
  }

  if (token) {
    return (
      <div className="space-y-1">
        <label className={labelCls} htmlFor={fieldId}>{label}</label>
        <div className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-900">
          <span className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            <span id={fieldId} className="truncate font-semibold">{value}</span>
          </span>
          <button type="button" onClick={() => changePhone(value)} className="text-[11px] font-bold text-emerald-800 hover:underline shrink-0">
            Change
          </button>
        </div>
        <p className={hintCls}>Mobile number verified via OTP.</p>
      </div>
    );
  }

  return (
    <div className="space-y-1">
      <label className={labelCls} htmlFor={fieldId}>{label}</label>
      <div className="flex gap-2">
        <input
          id={fieldId}
          type="tel"
          required
          maxLength={10}
          inputMode="numeric"
          autoComplete="tel-national"
          value={value}
          onChange={(e) => changePhone(e.target.value)}
          placeholder={placeholder}
          className={inputCls}
          disabled={stage === 'sending' || stage === 'verifying'}
        />
        {stage !== 'sent' && stage !== 'verifying' && (
          <button type="button" onClick={sendCode} disabled={stage === 'sending' || !isValidMobile10(value)} className={btnCls}>
            {stage === 'sending' ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Send OTP'}
          </button>
        )}
      </div>

      {(stage === 'sent' || stage === 'verifying') && (
        <div className={`mt-2 p-3 rounded-xl border ${dark ? 'border-[#333] bg-[#1a1a1a]' : 'border-[#E2DED5] bg-white'} space-y-2`}>
          <p className={`${hintCls} flex items-start gap-1.5`}>
            <Smartphone className="w-3.5 h-3.5 mt-0.5 shrink-0 text-[#C8582F]" />
            <span>We sent a 6-digit SMS OTP to <strong>+91 {value}</strong>.</span>
          </p>
          <div className="flex gap-2">
            <input
              ref={codeRef}
              inputMode="numeric"
              autoComplete="one-time-code"
              aria-label="6-digit mobile OTP"
              maxLength={6}
              value={code}
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
                setCode(digits);
                if (digits.length === 6) void verify(digits);
              }}
              placeholder="••••••"
              className={`${inputCls} tracking-[0.5em] font-mono text-center`}
              disabled={stage === 'verifying'}
            />
            <button type="button" onClick={() => verify(code)} disabled={code.length !== 6 || stage === 'verifying'} className={btnCls}>
              {stage === 'verifying' ? <Loader2 className="w-4 h-4 animate-spin" /> : <span className="flex items-center gap-1"><ShieldCheck className="w-3.5 h-3.5" />Verify</span>}
            </button>
          </div>
          <button type="button" onClick={sendCode} disabled={cooldown > 0} className="text-[11px] font-bold text-[#C8582F] disabled:text-[#8C877D] hover:underline">
            {cooldown > 0 ? `Resend OTP in ${cooldown}s` : 'Resend OTP'}
          </button>
        </div>
      )}

      {error ? (
        <p role="alert" className="text-[11px] font-semibold text-red-600">{error}</p>
      ) : stage === 'idle' && (
        <p className={hintCls}>We'll send an OTP to verify your 10-digit mobile number.</p>
      )}
    </div>
  );
};
