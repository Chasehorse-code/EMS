import { useEffect, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { supabase } from '@/config/supabase';
import { http } from '@/api/httpClient';
import { ChaseHorseLogo } from '@/components/ui/ChaseHorseLogo';
import { homePathForRoles } from '@/config/access';
import { useAuth } from '@/context/AuthContext';

/*
 * Password pages that every account uses:
 *  - /set-password?token_hash=…&type=invite|recovery  from the "Set your password" / "Set a new password" e-mails
 *  - /reset-password                                   older Supabase recovery links (session in the URL)
 *  - /forgot-password                                  asks the API to e-mail a one-time link
 */

const ui = {
  page: { minHeight: '100vh', background: '#F7F6F3', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2rem max(16px, env(safe-area-inset-left, 0px))' } as CSSProperties,
  card: { width: '100%', maxWidth: 420, background: '#fff', border: '1px solid #E6E1DA', borderRadius: 14, padding: '2rem', display: 'flex', flexDirection: 'column', gap: '1rem' } as CSSProperties,
  h1: { fontSize: '1.5rem', fontWeight: 700, margin: 0, color: '#1D1C1A' } as CSSProperties,
  sub: { fontSize: '.9rem', color: '#5E5B53', margin: 0, lineHeight: 1.5 } as CSSProperties,
  label: { fontSize: '.72rem', fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: '#5E5B53' } as CSSProperties,
  inputWrap: { position: 'relative', display: 'flex', alignItems: 'center' } as CSSProperties,
  input: { width: '100%', padding: '11px 40px 11px 38px', borderRadius: 8, border: '1px solid #E6E1DA', fontSize: '.9rem', background: '#FBFAF8' } as CSSProperties,
  icon: { position: 'absolute', left: 12, color: '#8E8B82' } as CSSProperties,
  button: { width: '100%', padding: '11px 16px', borderRadius: 8, border: 'none', background: '#D9531E', color: '#fff', fontSize: '.9rem', fontWeight: 700, cursor: 'pointer' } as CSSProperties,
  error: { background: '#FBE7E5', color: '#B3261E', borderRadius: 8, padding: '10px 12px', fontSize: '.85rem', margin: 0 } as CSSProperties,
  ok: { background: '#E5F3EA', color: '#217A4B', borderRadius: 8, padding: '10px 12px', fontSize: '.85rem', margin: 0, display: 'flex', gap: 8 } as CSSProperties,
  back: { display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '.85rem', color: '#5E5B53', textDecoration: 'none' } as CSSProperties,
};

function Shell({ children }: { children: ReactNode }) {
  return (
    <div style={ui.page}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1.25rem', width: '100%', maxWidth: 420 }}>
        <ChaseHorseLogo size="md" theme="light" />
        <div style={ui.card}>{children}</div>
        <Link to="/login" style={ui.back}><ArrowLeft size={14} aria-hidden /> Back to sign in</Link>
      </div>
    </div>
  );
}

/** Rules shown to the person and checked before saving. */
function passwordProblem(pw: string, confirm: string): string | null {
  if (pw.length < 8) return 'Use at least 8 characters.';
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return 'Use letters and at least one number.';
  if (pw !== confirm) return 'The two passwords do not match.';
  return null;
}

export function SetPasswordPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const tokenHash = params.get('token_hash');
  const type = params.get('type') === 'recovery' ? 'recovery' : 'invite';
  // Where to go once the password is saved (e.g. Live Freight Tracking); only paths on this site.
  const rawNext = params.get('next');
  const [next] = useState(() => (rawNext && rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : null));
  const [stage, setStage] = useState<'checking' | 'ready' | 'invalid' | 'done'>('checking');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [redirectIn, setRedirectIn] = useState<number | null>(null);

  useEffect(() => {
    if (redirectIn === null) return;
    if (redirectIn <= 0) {
      navigate(next ?? '/login', { replace: true });
      return;
    }
    const t = window.setTimeout(() => setRedirectIn((c) => (c !== null ? c - 1 : null)), 1000);
    return () => window.clearTimeout(t);
  }, [redirectIn, navigate, next]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (tokenHash) {
          // One-time link from our e-mail: exchanging it signs the person in for this step.
          const { data, error: e } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
          if (e || !data.session) throw e ?? new Error('invalid');
          if (!cancelled) { setEmail(data.user?.email ?? ''); setStage('ready'); }
          // Drop the token from the address bar so it is not kept in history.
          window.history.replaceState(null, '', '/set-password');
          return;
        }
        // Older Supabase recovery links put the session in the URL; supabase-js picks it up.
        const { data } = await supabase.auth.getSession();
        if (!cancelled) {
          if (data.session) { setEmail(data.session.user.email ?? ''); setStage('ready'); }
          else setStage('invalid');
        }
      } catch {
        if (!cancelled) setStage('invalid');
      }
    })();
    return () => { cancelled = true; };
  }, [tokenHash, type]);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const problem = passwordProblem(pw, confirm);
    if (problem) return setError(problem);
    setError('');
    setSaving(true);
    try {
      const { error: err } = await supabase.auth.updateUser({ password: pw });
      if (err) throw err;
      setStage('done');
      setRedirectIn(4);
    } catch (err: any) {
      setError(err?.message || 'Could not save the password. Try again.');
    } finally {
      setSaving(false);
    }
  };

  if (stage === 'checking') {
    return <Shell><p style={ui.sub}>Checking your link…</p></Shell>;
  }

  if (stage === 'invalid') {
    return (
      <Shell>
        <h1 style={ui.h1}>This link has expired</h1>
        <p style={ui.sub}>
          Set-password links work once and expire after a while. Ask the person who created your account to resend the
          invite, or request a new link below if you already had a password.
        </p>
        <Link to="/forgot-password" style={{ ...ui.button, textAlign: 'center', textDecoration: 'none' }}>Get a new link</Link>
      </Shell>
    );
  }

  if (stage === 'done') {
    return (
      <Shell>
        <h1 style={ui.h1}>Password saved</h1>
        <p style={ui.ok}><CheckCircle2 size={18} aria-hidden /> You are signed in as {email}.</p>
        <button type="button" style={ui.button} onClick={() => navigate(next ?? '/login', { replace: true })}>
          {next?.startsWith('/live-market/tracking') ? 'Continue to live tracking' : 'Continue'}
        </button>
        {redirectIn !== null && (
          <p style={{ ...ui.sub, textAlign: 'center', fontSize: '.8rem' }}>
            Redirecting in {redirectIn}s…
          </p>
        )}
      </Shell>
    );
  }

  return (
    <Shell>
      <h1 style={ui.h1}>{type === 'invite' ? 'Set your password' : 'Set a new password'}</h1>
      <p style={ui.sub}>
        {type === 'invite' ? 'Welcome to Chasehorse. ' : ''}Choose a password for <b>{email}</b>. You will use it to sign in on
        the website and in the app.
      </p>
      <form onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: '.9rem' }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={ui.label}>New password</span>
          <span style={ui.inputWrap}>
            <Lock size={16} style={ui.icon} aria-hidden />
            <input id="new-password" type={show ? 'text' : 'password'} autoComplete="new-password" style={ui.input}
              value={pw} onChange={(e) => setPw(e.target.value)} placeholder="At least 8 characters" required />
            <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'}
              style={{ position: 'absolute', right: 10, background: 'none', border: 0, cursor: 'pointer', color: '#8E8B82' }}>
              {show ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </span>
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={ui.label}>Confirm password</span>
          <span style={ui.inputWrap}>
            <Lock size={16} style={ui.icon} aria-hidden />
            <input id="confirm-password" type={show ? 'text' : 'password'} autoComplete="new-password" style={ui.input}
              value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
          </span>
        </label>
        <p style={{ ...ui.sub, fontSize: '.8rem' }}>At least 8 characters, with letters and a number.</p>
        {error && <p style={ui.error} role="alert">{error}</p>}
        <button type="submit" style={{ ...ui.button, opacity: saving ? 0.6 : 1 }} disabled={saving}>
          {saving ? 'Saving…' : 'Save password'}
        </button>
      </form>
    </Shell>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSending(true);
    try {
      await http('/public/password-reset', { method: 'POST', body: JSON.stringify({ email: email.trim() }) });
      setSent(true);
    } catch (err: any) {
      setError(err?.message || 'Could not send the link. Try again in a minute.');
    } finally {
      setSending(false);
    }
  };

  return (
    <Shell>
      <h1 style={ui.h1}>Forgot your password?</h1>
      {sent ? (
        <p style={ui.ok}>
          <CheckCircle2 size={18} aria-hidden />
          If {email.trim()} has a Chasehorse account, an e-mail with a link to set a new password is on its way. Check spam too.
        </p>
      ) : (
        <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: '.9rem' }}>
          <p style={ui.sub}>Enter the e-mail you sign in with. We will send a link to set a new password.</p>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={ui.label}>E-mail address</span>
            <span style={ui.inputWrap}>
              <Mail size={16} style={ui.icon} aria-hidden />
              <input id="forgot-email" type="email" autoComplete="email" style={ui.input} value={email}
                onChange={(e) => setEmail(e.target.value)} placeholder="name@company.com" required />
            </span>
          </label>
          {error && <p style={ui.error} role="alert">{error}</p>}
          <button type="submit" style={{ ...ui.button, opacity: sending ? 0.6 : 1 }} disabled={sending}>
            {sending ? 'Sending…' : 'Send link'}
          </button>
        </form>
      )}
    </Shell>
  );
}

/** Self-registration is closed: every account is created by Chasehorse. */
export function RegistrationClosedPage() {
  return (
    <Shell>
      <h1 style={ui.h1}>Accounts are created by Chasehorse</h1>
      <p style={ui.sub}>
        You cannot sign up here. Your Chasehorse admin or operations manager creates your account and e-mails you a link
        to set your password.
      </p>
      <p style={ui.sub}>
        Want to work with us? Apply on the <Link to="/partners">Partners</Link> or <Link to="/careers">Careers</Link> page,
        or <Link to="/contact">contact us</Link>.
      </p>
      <Link to="/login" style={{ ...ui.button, textAlign: 'center', textDecoration: 'none' }}>I have an account: sign in</Link>
    </Shell>
  );
}

/** A signed-in, active account that has no portal (no recognised role). Never falls back to another portal. */
export function NoPortalPage() {
  const { profile, loading, signOut } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (loading || !profile) return;
    if (profile.accountStatus?.toUpperCase() !== 'ACTIVE') {
      navigate('/pending-approval', { replace: true });
      return;
    }
    const target = homePathForRoles(profile.roles);
    if (target !== '/no-portal') {
      navigate(target, { replace: true });
    }
  }, [loading, profile, navigate]);

  return (
    <Shell>
      <h1 style={ui.h1}>No portal for this account yet</h1>
      <p style={ui.sub}>
        Your account is active but has no account type, so there is no dashboard to open. Ask your Chasehorse admin to set
        your account type in Accounts.
      </p>
      <button
        type="button"
        style={ui.button}
        onClick={async () => { await signOut(); navigate('/login', { replace: true }); }}
      >
        Sign out
      </button>
    </Shell>
  );
}
