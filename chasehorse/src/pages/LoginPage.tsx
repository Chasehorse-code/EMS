import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Mail, Lock, Eye, EyeOff, ArrowRight, AlertCircle, ArrowLeft, Smartphone, ShieldCheck, Loader2 } from 'lucide-react';
import { useAuth, type UserProfile } from '@/context/AuthContext';
import { supabase } from '@/config/supabase';
import { EmailOtpStep } from '@/components/auth/EmailOtpStep';
import { AppDriverButton } from '@/components/auth/AppDriverButton';
import { homePathForRoles, canAccessPath } from '@/config/access';
import { resolveAuthenticatedRole } from '@/context/RoleContext';
import {
  fetchOtpConfig,
  isValidEmail,
  isValidMobile10,
  prefillMobile10,
  requestLoginOtp,
  verifyLoginOtp,
  type OtpConfig,
} from '@/website/lib/enquiries';

/** Where a signed-in user lands. Accounts that aren't ACTIVE go to the status page. */
function homeFor(profile: UserProfile): string {
  const status = profile.accountStatus?.toUpperCase();
  if (status && status !== 'ACTIVE') return '/pending-approval';
  return homePathForRoles(profile.roles);
}

export function LoginPage() {
  const { signIn, refreshProfile, resendSignupOtp, session, profile } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shake, setShake] = useState(false);
  const [formFocused, setFormFocused] = useState(false);
  const [loginSuccess, setLoginSuccess] = useState(false);
  /** Set when the account exists but its e-mail was never verified: show the OTP step. */
  const [verifyEmail, setVerifyEmail] = useState(false);
  /** Password vs Passwordless OTP sign-in (registered mobile or email). */
  const [authMode, setAuthMode] = useState<'password' | 'otp'>('password');
  const [otpIdentifier, setOtpIdentifier] = useState('');
  const [otpStage, setOtpStage] = useState<'enter' | 'sent' | 'verifying'>('enter');
  const [otpCode, setOtpCode] = useState('');
  const [otpChannelMsg, setOtpChannelMsg] = useState<string | null>(null);
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [otpConfig, setOtpConfig] = useState<OtpConfig | null>(null);
  const [otpDeliveryMode, setOtpDeliveryMode] = useState<'backend' | 'supabase-email'>('backend');

  useEffect(() => {
    fetchOtpConfig().then(setOtpConfig).catch(() => {});
  }, []);

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const t = window.setTimeout(() => setOtpCooldown((c) => c - 1), 1000);
    return () => window.clearTimeout(t);
  }, [otpCooldown]);

  const finishNavigation = (verifiedProfile: UserProfile | null) => {
    if (!verifiedProfile) {
      // Wait for AuthContext onAuthStateChange + fetchProfile effect instead of routing with an empty profile.
      setError('Signed in, but could not load your account profile from the API server. Please try again.');
      return;
    }
    setLoginSuccess(true);
    setTimeout(() => {
      const active = verifiedProfile.accountStatus?.toUpperCase() === 'ACTIVE';
      const nextParam = new URLSearchParams(location.search).get('next');
      const next = nextParam && nextParam.startsWith('/') && !nextParam.startsWith('//') ? nextParam : null;
      const from = next ?? (location.state as { from?: { pathname: string } })?.from?.pathname;
      const role = resolveAuthenticatedRole(verifiedProfile.roles);
      if (active && from && from !== '/login' && (!role || canAccessPath(role, from))) {
        navigate(from, { replace: true });
        return;
      }
      navigate(homeFor(verifiedProfile), { replace: true });
    }, 400);
  };

  useEffect(() => {
    if (session && profile && !loginSuccess && !loading) {
      finishNavigation(profile);
    }
  }, [session, profile, loginSuccess, loading]);

  const triggerShake = () => {
    setShake(true);
    setTimeout(() => setShake(false), 400);
  };

  const sendSupabaseEmailOtp = async (normalizedEmail: string, cooldownSeconds = 60, customMessage?: string) => {
    const { error: otpSendErr } = await supabase.auth.signInWithOtp({
      email: normalizedEmail,
      options: {
        shouldCreateUser: false,
        emailRedirectTo: `${window.location.origin}/login`,
      },
    });
    if (otpSendErr) {
      const msg = otpSendErr.message || 'Could not send OTP right now.';
      if (/signups not allowed/i.test(msg)) {
        throw new Error('No active account found for that email address.');
      }
      throw new Error(msg);
    }
    setOtpDeliveryMode('supabase-email');
    setOtpStage('sent');
    setOtpCode('');
    setOtpCooldown(cooldownSeconds);
    setOtpChannelMsg(
      customMessage
      ?? `We sent a sign-in OTP email to ${normalizedEmail}. Enter the 6-digit code from the email (or click its sign-in link).`,
    );
  };

  const handleSendLoginOtp = async (e?: FormEvent) => {
    e?.preventDefault();
    setError(null);
    const id = otpIdentifier.trim();
    if (!id) {
      setError('Enter your registered 10-digit mobile number or email address.');
      triggerShake();
      return;
    }
    const isEmailId = id.includes('@');
    if (isEmailId) {
      if (!isValidEmail(id)) {
        setError('Enter a valid email address.');
        triggerShake();
        return;
      }
    } else if (!isValidMobile10(id.replace(/\D/g, ''))) {
      setError('Mobile number must be exactly 10 digits.');
      triggerShake();
      return;
    }
    setLoading(true);
    try {
      const normalized = isEmailId ? id.toLowerCase() : id.replace(/\D/g, '');
      const cfg = otpConfig ?? (await fetchOtpConfig().catch(() => null));
      if (cfg && !otpConfig) setOtpConfig(cfg);

      // When the API server has no SUPABASE_SECRET_KEY (e.g. local dev), fall back to Supabase native Email OTP.
      if (cfg && cfg.adminMagicLinkEnabled === false) {
        if (!isEmailId) {
          throw new Error('Mobile number OTP login requires SUPABASE_SECRET_KEY on the API server. Enter your registered email address to sign in with OTP locally.');
        }
        await sendSupabaseEmailOtp(normalized, cfg.resendAfterSeconds ?? 60);
        return;
      }

      const res = await requestLoginOtp(normalized, 'auto');
      setOtpDeliveryMode('backend');
      setOtpStage('sent');
      setOtpCode('');
      setOtpCooldown(res.resendAfterSeconds);
      setOtpChannelMsg(
        res.channel === 'sms'
          ? `We sent a 6-digit SMS OTP to your registered mobile (${res.maskedTarget}).`
          : `We sent a 6-digit OTP to your registered email (${res.maskedTarget}).`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send OTP right now.');
      triggerShake();
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyLoginOtp = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!/^\d{6}$/.test(otpCode)) {
      setError('Enter the 6-digit OTP.');
      triggerShake();
      return;
    }
    const isEmailId = otpIdentifier.includes('@');
    const normalized = isEmailId ? otpIdentifier.trim().toLowerCase() : otpIdentifier.replace(/\D/g, '');
    setOtpStage('verifying');
    setLoading(true);
    try {
      if (otpDeliveryMode === 'supabase-email') {
        const { error: verifyErr } = await supabase.auth.verifyOtp({
          email: normalized,
          token: otpCode,
          type: 'email',
        });
        if (verifyErr) throw verifyErr;
        const verifiedProfile = await refreshProfile();
        finishNavigation(verifiedProfile);
        return;
      }

      const res = await verifyLoginOtp(normalized, otpCode);
      const { error: otpErr } = await supabase.auth.verifyOtp({
        token_hash: res.hashedToken,
        type: 'magiclink',
      });
      if (otpErr) throw otpErr;
      const verifiedProfile = await refreshProfile();
      finishNavigation(verifiedProfile);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid or expired OTP. Please try again.';
      // Seamless fallback if an un-restarted local backend reports missing SUPABASE_SECRET_KEY on verify.
      if (isEmailId && /SUPABASE_SECRET_KEY/i.test(msg)) {
        try {
          await sendSupabaseEmailOtp(
            normalized,
            60,
            `Local API server lacks SUPABASE_SECRET_KEY for direct token issuance, so we sent a Supabase login code/link to ${normalized}. Enter the 6-digit code or click the link in that email.`,
          );
          return;
        } catch (fallbackErr) {
          setOtpStage('sent');
          setOtpCode('');
          setError(fallbackErr instanceof Error ? fallbackErr.message : msg);
          triggerShake();
          return;
        }
      }
      setOtpStage('sent');
      setOtpCode('');
      setError(msg);
      triggerShake();
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setShake(false);

    if (!isValidEmail(email)) {
      setError('Please enter a valid email address.');
      triggerShake();
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      triggerShake();
      return;
    }

    setLoading(true);
    try {
      const signedInProfile = await signIn(email, password);
      const verifiedProfile = signedInProfile ?? await refreshProfile();
      finishNavigation(verifiedProfile);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Invalid credentials. Please verify your email and password.';
      if (/email not confirmed/i.test(msg)) {
        // Registered but never entered the OTP: send a fresh code and verify here.
        try { await resendSignupOtp(email); } catch { /* the step's own "send a new code" covers this */ }
        setVerifyEmail(true);
        setError(null);
        return;
      }
      setError(/invalid login credentials/i.test(msg) ? 'Incorrect e-mail or password.' : msg);
      triggerShake();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        background: '#F3F1EB',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '2rem 1.5rem',
        boxSizing: 'border-box',
        position: 'relative',
        overflow: 'hidden',
        fontFamily: 'var(--font-sans)',
      }}
    >
      {/* Top Navigation Anchor: Back to site */}
      <div
        style={{
          position: 'absolute',
          top: '24px',
          left: '24px',
          zIndex: 10,
        }}
      >
        <Link
          to="/"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            fontSize: '0.8125rem',
            fontWeight: 600,
            color: '#5E5B53',
            textDecoration: 'none',
            padding: '6px 10px',
            borderRadius: '6px',
            background: 'rgba(21, 21, 21, 0.04)',
            border: '1px solid #DDD8CC',
            transition: 'color 150ms ease, background 150ms ease',
          }}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLElement).style.color = '#151515';
            (e.currentTarget as HTMLElement).style.background = '#FBFAF7';
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLElement).style.color = '#5E5B53';
            (e.currentTarget as HTMLElement).style.background = 'rgba(21, 21, 21, 0.04)';
          }}
        >
          <ArrowLeft size={14} />
          <span>Back to site</span>
        </Link>
      </div>

      {/* Main Animated Container */}
      <div
        style={{
          maxWidth: '440px',
          width: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          position: 'relative',
          zIndex: 5,
        }}
        onFocus={() => setFormFocused(true)}
        onClick={() => setFormFocused(true)}
      >
        {/* Animated Brand Logo */}
        <div
          style={{
            marginBottom: formFocused ? '1.5rem' : '2.5rem',
            transformOrigin: 'center center',
            transition: 'transform 480ms cubic-bezier(0.22, 1, 0.36, 1), opacity 380ms ease, margin 480ms ease',
            transform: loginSuccess
              ? 'translate(-38vw, -42vh) scale(0.48)'
              : formFocused
                ? 'translateY(0) scale(0.92)'
                : 'translateY(16px) scale(1.05)',
            opacity: loginSuccess ? 0 : 1,
            pointerEvents: 'none',
          }}
        >
          {/* Same Chasehorse Logiworkx logo as the website's opening animation */}
          <img
            src="/chasehorse-logiworkx-dark.png"
            alt="Chasehorse Logiworkx"
            width={1496}
            height={269}
            draggable={false}
            style={{ display: 'block', width: 'min(190px, 52vw)', height: 'auto' }}
          />
        </div>

        {/* Form Paper Card with Gentle Shake and Spring Entrance */}
        <div
          className={`card card-paper-tilt ${shake ? 'auth-card--shake' : ''}`}
          style={{
            width: '100%',
            background: '#ffffff',
            border: '1px solid #DDD8CC',
            borderRadius: '16px',
            padding: '2rem 1.75rem',
            boxShadow: '0 20px 40px -15px rgba(21, 21, 21, 0.08), 0 2px 6px rgba(21, 21, 21, 0.04)',
            boxSizing: 'border-box',
            transition: 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 260ms ease',
            transform: formFocused ? 'translateY(0)' : 'translateY(8px)',
          }}
        >
          <div style={{ marginBottom: '1.25rem' }}>
            <h1
              style={{
                margin: '0 0 0.35rem 0',
                fontSize: '1.5rem',
                fontWeight: 700,
                color: '#151515',
                letterSpacing: '-0.02em',
              }}
            >
              Sign in
            </h1>
            <p
              style={{
                margin: 0,
                fontSize: '0.8125rem',
                color: '#5E5B53',
                lineHeight: 1.45,
              }}
            >
              Enter your verified credentials to access your operations dashboard.
            </p>
          </div>

          {/* Truthful Inline Error Message */}
          {error && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '0.75rem 0.875rem',
                borderRadius: '8px',
                background: '#FDF2F0',
                border: '1px solid #B04A3A',
                color: '#B04A3A',
                fontSize: '0.8125rem',
                marginBottom: '1rem',
              }}
              role="alert"
            >
              <AlertCircle size={16} style={{ flexShrink: 0 }} />
              <span>{error}</span>
            </div>
          )}

          {!verifyEmail && (
            <div
              role="tablist"
              aria-label="Sign-in method"
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '4px',
                padding: '4px',
                borderRadius: '10px',
                background: '#F3F1EB',
                marginBottom: '1.1rem',
              }}
            >
              <button
                type="button"
                role="tab"
                aria-selected={authMode === 'password'}
                onClick={() => { setAuthMode('password'); setError(null); }}
                style={{
                  padding: '8px 10px',
                  borderRadius: '8px',
                  border: 'none',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  background: authMode === 'password' ? '#ffffff' : 'transparent',
                  color: authMode === 'password' ? '#151515' : '#5E5B53',
                  boxShadow: authMode === 'password' ? '0 1px 4px rgba(0,0,0,0.08)' : 'none',
                }}
              >
                Password
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={authMode === 'otp'}
                onClick={() => { setAuthMode('otp'); setError(null); }}
                style={{
                  padding: '8px 10px',
                  borderRadius: '8px',
                  border: 'none',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  background: authMode === 'otp' ? '#ffffff' : 'transparent',
                  color: authMode === 'otp' ? '#D9531E' : '#5E5B53',
                  boxShadow: authMode === 'otp' ? '0 1px 4px rgba(0,0,0,0.08)' : 'none',
                }}
              >
                OTP Verification
              </button>
            </div>
          )}

          {verifyEmail && (
            <EmailOtpStep
              email={email.trim().toLowerCase()}
              onVerified={(p) => finishNavigation(p)}
              onChangeEmail={() => setVerifyEmail(false)}
            />
          )}

          {!verifyEmail && authMode === 'otp' && (
            otpStage === 'enter' ? (
              <form onSubmit={handleSendLoginOtp} noValidate style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
                <div>
                  <label
                    htmlFor="otp-identifier-input"
                    style={{
                      display: 'block',
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      color: '#151515',
                      marginBottom: '0.375rem',
                      textTransform: 'uppercase',
                      letterSpacing: '0.04em',
                      fontFamily: "'JetBrains Mono', 'SF Mono', Consolas, monospace",
                    }}
                  >
                    Registered Mobile (10 digits) or Email
                  </label>
                  <div style={{ position: 'relative' }}>
                    <Smartphone size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#8E8B82' }} />
                    <input
                      id="otp-identifier-input"
                      type="text"
                      value={otpIdentifier}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setOtpIdentifier(raw.includes('@') || /[a-zA-Z]/.test(raw) ? raw : prefillMobile10(raw));
                        setError(null);
                      }}
                      placeholder="9876543210 or name@company.com"
                      style={{
                        width: '100%',
                        padding: '10px 12px 10px 38px',
                        borderRadius: '8px',
                        border: '1px solid #DDD8CC',
                        background: '#FBFAF7',
                        color: '#151515',
                        fontSize: '0.875rem',
                        outline: 'none',
                        boxSizing: 'border-box',
                      }}
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  style={{
                    width: '100%',
                    padding: '11px 16px',
                    borderRadius: '8px',
                    border: 'none',
                    background: '#D9531E',
                    color: '#ffffff',
                    fontSize: '0.875rem',
                    fontWeight: 700,
                    cursor: loading ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                  }}
                >
                  {loading ? <Loader2 size={16} className="animate-spin" /> : <ShieldCheck size={16} />}
                  <span>{loading ? 'Sending OTP...' : 'Send OTP'}</span>
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyLoginOtp} noValidate style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {otpChannelMsg && (
                  <p style={{ margin: 0, fontSize: '0.8rem', color: '#217A4B', background: '#E5F3EA', padding: '10px 12px', borderRadius: '8px' }} role="status">
                    {otpChannelMsg}
                  </p>
                )}
                <div>
                  <label
                    htmlFor="login-otp-code"
                    style={{
                      display: 'block',
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      color: '#151515',
                      marginBottom: '0.375rem',
                      textTransform: 'uppercase',
                      letterSpacing: '0.04em',
                    }}
                  >
                    Enter 6-digit OTP
                  </label>
                  <input
                    id="login-otp-code"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="••••••"
                    style={{
                      width: '100%',
                      padding: '11px 12px',
                      borderRadius: '8px',
                      border: '1px solid #DDD8CC',
                      background: '#FBFAF7',
                      color: '#151515',
                      fontSize: '1.1rem',
                      fontFamily: "'JetBrains Mono', monospace",
                      letterSpacing: '0.45em',
                      textAlign: 'center',
                      boxSizing: 'border-box',
                    }}
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading || otpCode.length !== 6}
                  style={{
                    width: '100%',
                    padding: '11px 16px',
                    borderRadius: '8px',
                    border: 'none',
                    background: '#D9531E',
                    color: '#ffffff',
                    fontSize: '0.875rem',
                    fontWeight: 700,
                    cursor: loading || otpCode.length !== 6 ? 'not-allowed' : 'pointer',
                    opacity: loading || otpCode.length !== 6 ? 0.6 : 1,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                  }}
                >
                  <span>{otpStage === 'verifying' ? 'Verifying OTP...' : 'Verify OTP & Sign in'}</span>
                  <ArrowRight size={16} />
                </button>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.78rem' }}>
                  <button
                    type="button"
                    onClick={() => { setOtpStage('enter'); setOtpCode(''); setError(null); }}
                    style={{ background: 'none', border: 0, color: '#5E5B53', cursor: 'pointer', fontWeight: 600 }}
                  >
                    Change number / email
                  </button>
                  <button
                    type="button"
                    disabled={otpCooldown > 0 || loading}
                    onClick={() => void handleSendLoginOtp()}
                    style={{
                      background: 'none',
                      border: 0,
                      color: otpCooldown > 0 ? '#8E8B82' : '#D9531E',
                      cursor: otpCooldown > 0 ? 'default' : 'pointer',
                      fontWeight: 700,
                    }}
                  >
                    {otpCooldown > 0 ? `Resend OTP in ${otpCooldown}s` : 'Resend OTP'}
                  </button>
                </div>
              </form>
            )
          )}

          {/* Sign In Form */}
          <form onSubmit={handleSubmit} noValidate hidden={verifyEmail || authMode !== 'password'} style={{ display: verifyEmail || authMode !== 'password' ? 'none' : 'flex', flexDirection: 'column', gap: '1.1rem' }}>
            <div>
              <label
                style={{
                  display: 'block',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  color: '#151515',
                  marginBottom: '0.375rem',
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                  fontFamily: "'JetBrains Mono', 'SF Mono', Consolas, monospace",
                }}
              >
                Email address
              </label>
              <div style={{ position: 'relative' }}>
                <Mail
                  size={16}
                  style={{
                    position: 'absolute',
                    left: '12px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: '#8E8B82',
                  }}
                />
                <input
                  id="email-input"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  onFocus={() => setFormFocused(true)}
                  placeholder="name@company.com"
                  autoComplete="email"
                  style={{
                    width: '100%',
                    padding: '10px 12px 10px 38px',
                    borderRadius: '8px',
                    border: '1px solid #DDD8CC',
                    background: '#FBFAF7',
                    color: '#151515',
                    fontSize: '0.875rem',
                    outline: 'none',
                    boxSizing: 'border-box',
                    transition: 'border-color 150ms ease, background 150ms ease',
                  }}
                />
              </div>
            </div>

            <div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: '0.375rem',
                }}
              >
                <label
                  style={{
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    color: '#151515',
                    textTransform: 'uppercase',
                    letterSpacing: '0.04em',
                    fontFamily: "'JetBrains Mono', 'SF Mono', Consolas, monospace",
                  }}
                >
                  Password
                </label>
                <Link
                  to="/forgot-password"
                  style={{
                    fontSize: '0.75rem',
                    color: '#3A5BA0',
                    textDecoration: 'none',
                    fontWeight: 600,
                  }}
                >
                  Forgot password?
                </Link>
              </div>
              <div style={{ position: 'relative' }}>
                <Lock
                  size={16}
                  style={{
                    position: 'absolute',
                    left: '12px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: '#8E8B82',
                  }}
                />
                <input
                  id="password-input"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onFocus={() => setFormFocused(true)}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  style={{
                    width: '100%',
                    padding: '10px 38px 10px 38px',
                    borderRadius: '8px',
                    border: '1px solid #DDD8CC',
                    background: '#FBFAF7',
                    color: '#151515',
                    fontSize: '0.875rem',
                    outline: 'none',
                    boxSizing: 'border-box',
                    transition: 'border-color 150ms ease, background 150ms ease',
                  }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  style={{
                    position: 'absolute',
                    right: '10px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    padding: '4px',
                    cursor: 'pointer',
                    color: '#8E8B82',
                  }}
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {/* Remember Me */}
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontSize: '0.8125rem',
                color: '#5E5B53',
                cursor: 'pointer',
                userSelect: 'none',
              }}
            >
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                style={{
                  width: '15px',
                  height: '15px',
                  borderRadius: '3px',
                  accentColor: '#D9531E',
                  cursor: 'pointer',
                }}
              />
              <span>Remember this device</span>
            </label>

            {/* Submit Button */}
            <button
              id="submit-button"
              type="submit"
              disabled={loading}
              style={{
                width: '100%',
                padding: '11px 16px',
                borderRadius: '8px',
                border: 'none',
                background: '#D9531E',
                color: '#ffffff',
                fontSize: '0.875rem',
                fontWeight: 700,
                cursor: loading ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                boxShadow: '0 4px 12px rgba(217, 83, 30, 0.25)',
                transition: 'background 150ms ease, transform 120ms ease',
                marginTop: '0.25rem',
              }}
              onMouseEnter={(e) => {
                if (!loading) (e.currentTarget as HTMLElement).style.background = '#C44615';
              }}
              onMouseLeave={(e) => {
                if (!loading) (e.currentTarget as HTMLElement).style.background = '#D9531E';
              }}
            >
              <span>{loading ? 'Authenticating...' : 'Sign in to platform'}</span>
              <ArrowRight size={16} />
            </button>
          </form>
          <AppDriverButton />
        </div>

        {/* Security Footer Note */}
        <div
          style={{
            marginTop: '1.5rem',
            textAlign: 'center',
            fontSize: '0.6875rem',
            color: '#8E8B82',
            fontFamily: "'JetBrains Mono', 'SF Mono', Consolas, monospace",
          }}
        >
          Secure sign-in · Your data is protected
        </div>
      </div>
    </div>
  );
}
