import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '@/config/supabase';
import { isNativeApp, postToApp } from '@/utils/nativeApp';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

export interface UserProfile {
  id: string;
  displayName: string | null;
  email: string | null;
  phone: string | null;
  avatarUrl: string | null;
  region: string | null;
  accountStatus: string;
  /** Reason given when the account was rejected, suspended or blocked. */
  statusReason?: string | null;
  roles: string[];
  skills?: string[];
  locationConsent?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SignUpMetadata {
  displayName?: string;
  phone?: string;
  region?: string;
  skills?: string[];
  accountType?: 'EMPLOYEE' | 'CUSTOMER';
  subRole?: 'manager' | 'field_worker';
  /** Customers: business / company name. */
  companyName?: string;
  /** Field workers: primary operational zone (state code is what managers are scoped by). */
  stateCode?: string;
  zonePlace?: string;
  zoneDistrict?: string;
  zoneLat?: number;
  zoneLng?: number;
}

export interface AuthContextValue {
  /** Supabase session (null = not authenticated). */
  session: Session | null;
  /** Supabase user (null = not authenticated). */
  user: User | null;
  /** Server-verified profile with roles (null = loading or not provisioned). */
  profile: UserProfile | null;
  /** True while the initial auth state is being resolved. */
  loading: boolean;
  /** True while the profile is being fetched from the backend. */
  profileLoading: boolean;
  /** Auth or profile error message. */
  error: string | null;
  /** Sign in with email/password; returns the verified server profile. */
  signIn: (email: string, password: string) => Promise<UserProfile | null>;
  /** Sign up with email/password and rich metadata. */
  signUp: (email: string, password: string, metadata?: SignUpMetadata | string) => Promise<{ needsConfirmation: boolean }>;
  /** Confirm a new account with the 6-digit code e-mailed at sign-up. Signs the user in. */
  verifyEmailOtp: (email: string, code: string) => Promise<UserProfile | null>;
  /** Send a fresh sign-up verification code. */
  resendSignupOtp: (email: string) => Promise<void>;
  /** Send a password-reset email. */
  resetPassword: (email: string) => Promise<void>;
  /** Update password (when user has a valid session from a reset link). */
  updatePassword: (newPassword: string) => Promise<void>;
  /** Sign out and clear session. */
  signOut: () => Promise<void>;
  /** Refresh the profile from the backend. */
  refreshProfile: () => Promise<UserProfile | null>;
  /** Convenience: does the user have at least one of these roles? */
  hasRole: (...roles: string[]) => boolean;
  /** 1-click demo persona sign-in for evaluation & local testing without credentials. */
  signInAsDemo: (demoRole: DemoRole) => Promise<void>;
  /** Currently active demo persona key, if any. */
  activeDemoRole: DemoRole | null;
}

/* ------------------------------------------------------------------ */
/*  Demo Profiles for Local Testing & Evaluation                     */
/* ------------------------------------------------------------------ */

export type DemoRole = 'operations' | 'customer' | 'employee';

export interface DemoProfileConfig {
  user: User;
  profile: UserProfile;
  targetPath: string;
}

export const DEMO_PROFILES: Record<DemoRole, DemoProfileConfig> = {
  operations: {
    user: {
      id: 'demo-ops-chaitanya',
      app_metadata: { provider: 'email', providers: ['email'] },
      user_metadata: { full_name: 'Chaitanya (Operations Lead)', role: 'operations_manager' },
      aud: 'authenticated',
      created_at: '2026-01-15T08:00:00.000Z',
      email: 'chaitanya.ops@chasehorse.internal',
      role: 'authenticated',
    } as unknown as User,
    profile: {
      id: 'demo-ops-chaitanya',
      displayName: 'Chaitanya (Operations Lead)',
      email: 'chaitanya.ops@chasehorse.internal',
      phone: '+91 98765 43210',
      avatarUrl: null,
      region: 'Bangalore Hub (BLR-NORTH)',
      accountStatus: 'APPROVED',
      roles: ['OPERATIONS_MANAGER', 'ADMIN'],
      createdAt: '2026-01-15T08:00:00.000Z',
      updatedAt: '2026-10-24T08:00:00.000Z',
    },
    targetPath: '/overview',
  },
  customer: {
    user: {
      id: 'cust-apex-liyana',
      app_metadata: { provider: 'email', providers: ['email'] },
      user_metadata: { full_name: 'Liyana (Apex Retail Logistics)', role: 'customer' },
      aud: 'authenticated',
      created_at: '2026-02-01T09:30:00.000Z',
      email: 'liyana.customer@apexretail.in',
      role: 'authenticated',
    } as unknown as User,
    profile: {
      id: 'cust-apex-liyana',
      displayName: 'Liyana (Apex Logistics)',
      email: 'liyana.customer@apexretail.in',
      phone: '+91 94440 12345',
      avatarUrl: null,
      region: 'Bangalore South (BLR-SOUTH)',
      accountStatus: 'APPROVED',
      roles: ['CUSTOMER'],
      createdAt: '2026-02-01T09:30:00.000Z',
      updatedAt: '2026-10-24T08:00:00.000Z',
    },
    targetPath: '/customer/dashboard',
  },
  employee: {
    user: {
      id: 'demo-worker-manu',
      app_metadata: { provider: 'email', providers: ['email'] },
      user_metadata: { full_name: 'Manu (Field Operations)', role: 'employee' },
      aud: 'authenticated',
      created_at: '2026-02-10T11:00:00.000Z',
      email: 'manu.field@chasehorse.internal',
      role: 'authenticated',
    } as unknown as User,
    profile: {
      id: 'demo-worker-manu',
      displayName: 'Manu (Field Specialist)',
      email: 'manu.field@chasehorse.internal',
      phone: '+91 98888 77777',
      avatarUrl: null,
      region: 'Whitefield Cluster (BLR-EAST)',
      accountStatus: 'APPROVED',
      roles: ['EMPLOYEE'],
      createdAt: '2026-02-10T11:00:00.000Z',
      updatedAt: '2026-10-24T08:00:00.000Z',
    },
    targetPath: '/employee/dashboard',
  },
};

/* ------------------------------------------------------------------ */
/*  Context                                                            */
/* ------------------------------------------------------------------ */

const AuthContext = createContext<AuthContextValue | null>(null);

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api/v1';

/* ------------------------------------------------------------------ */
/*  Provider                                                           */
/* ------------------------------------------------------------------ */

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(() => {
    try {
      const cached = localStorage.getItem('chasehorse.cachedProfile');
      if (cached) return JSON.parse(cached);
    } catch {}
    return null;
  });
  // Kept only for backwards-compatible consumers. Production access is always
  // backed by a real Supabase session and a server-provided profile.
  const [activeDemoRole, setActiveDemoRole] = useState<DemoRole | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileLoading, setProfileLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /* --- Fetch server profile (/me) --------------------------------- */
  const fetchProfile = useCallback(async (accessToken: string, retries = 2): Promise<UserProfile | null> => {
    setProfileLoading(true);
    try {
      let res: Response | null = null;
      let lastErr: any = null;
      for (let attempt = 0; attempt <= retries; attempt++) {
        try {
          res = await fetch(`${API_BASE}/me`, {
            headers: { Authorization: `Bearer ${accessToken}` },
          });
          if (res.ok) break;
        } catch (e) {
          lastErr = e;
          if (attempt < retries) {
            await new Promise((r) => setTimeout(r, 600));
          }
        }
      }

      if (!res || !res.ok) {
        console.warn('[Auth] Backend /me returned status', res?.status, lastErr);
        // If we already have a cached profile, preserve it rather than kicking the user out!
        const existing = localStorage.getItem('chasehorse.cachedProfile');
        if (existing) {
          try {
            const parsed = JSON.parse(existing);
            setProfile(parsed);
            return parsed;
          } catch {}
        }
        setProfile(null);
        setError(`Failed to retrieve profile: Server returned HTTP ${res?.status || 500}`);
        return null;
      }

      const data = await res.json();
      const p: UserProfile = {
        id: data.id,
        displayName: data.displayName,
        email: data.email,
        phone: data.phone,
        avatarUrl: data.avatarUrl,
        region: data.region,
        accountStatus: data.accountStatus,
        statusReason: data.statusReason ?? null,
        roles: data.roles ?? [],
        createdAt: data.createdAt,
        updatedAt: data.updatedAt,
      };
      setProfile(p);
      try {
        localStorage.setItem('chasehorse.cachedProfile', JSON.stringify(p));
      } catch {}
      setError(null);
      return p;
    } catch (err) {
      console.warn('[Auth] Failed to fetch server profile:', err);
      const existing = localStorage.getItem('chasehorse.cachedProfile');
      if (existing) {
        try {
          const parsed = JSON.parse(existing);
          setProfile(parsed);
          return parsed;
        } catch {}
      }
      setProfile(null);
      setError('Unable to load user profile from server. Please check your connection.');
      return null;
    } finally {
      setProfileLoading(false);
    }
  }, []);

  /* --- Disabled legacy demo sign-in -------------------------------- */
  const signInAsDemo = useCallback(async (demoKey: DemoRole) => {
    void demoKey;
    const message = 'Demo sign-in is disabled. Please sign in with an approved account.';
    setError(message);
    throw new Error(message);
  }, []);

  /* --- Listen for auth state changes ------------------------------ */
  useEffect(() => {
    // Clear any legacy local demo marker before resolving the real session.
    try { window.sessionStorage.removeItem('chasehorse.demoUser'); } catch {}

    // Query Supabase for a real session.
    supabase.auth.getSession().then(async ({ data: { session: s } }) => {
      if (s) {
        setSession(s);
        setUser(s.user ?? null);
        if (s.access_token) {
          await fetchProfile(s.access_token);
        }
        setLoading(false);
      } else {
        setSession(null);
        setUser(null);
        setProfile(null);
        try { localStorage.removeItem('chasehorse.cachedProfile'); } catch {}
        setActiveDemoRole(null);
        setLoading(false);
      }
    }).catch((err) => {
      console.warn('[Auth] Failed to get session:', err);
      setSession(null);
      setUser(null);
      setProfile(null);
      try { localStorage.removeItem('chasehorse.cachedProfile'); } catch {}
      setActiveDemoRole(null);
      setLoading(false);
    });

    // Subscribe to changes (login, logout, token refresh)
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (_event, s) => {
        if (s) {
          setActiveDemoRole(null);
          try {
            window.sessionStorage.removeItem('chasehorse.demoUser');
          } catch {}
          setSession(s);
          setUser(s.user ?? null);
          if (s.access_token) {
            await fetchProfile(s.access_token);
          } else {
            setProfile(null);
          }
        }
      },
    );

    return () => subscription.unsubscribe();
  }, [fetchProfile]);

  /* --- Auth actions ----------------------------------------------- */

  const signIn = useCallback(async (email: string, password: string): Promise<UserProfile | null> => {
    setError(null);
    const { data, error: e } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    if (e) {
      setError(e.message);
      throw e;
    }
    if (data.session) {
      setSession(data.session);
      setUser(data.user);
      if (data.session.access_token) {
        return await fetchProfile(data.session.access_token);
      }
    }
    return null;
  }, [fetchProfile]);

  const signUp = useCallback(async (
    email: string,
    password: string,
    meta?: SignUpMetadata | string,
  ) => {
    setError(null);

    const userMetadata: Record<string, any> = {};
    if (typeof meta === 'string') {
      userMetadata.full_name = meta;
    } else if (meta && typeof meta === 'object') {
      if (meta.displayName) userMetadata.full_name = meta.displayName;
      if (meta.phone) userMetadata.phone = meta.phone;
      if (meta.region) userMetadata.region = meta.region;
      if (meta.skills) userMetadata.skills = meta.skills;
      if (meta.accountType) userMetadata.account_type = meta.accountType;
      if (meta.subRole) userMetadata.sub_role = meta.subRole;
      if (meta.companyName) userMetadata.company_name = meta.companyName;
      if (meta.stateCode) userMetadata.state_code = meta.stateCode;
      if (meta.zonePlace) userMetadata.zone_place = meta.zonePlace;
      if (meta.zoneDistrict) userMetadata.zone_district = meta.zoneDistrict;
      // Sent as strings: the database trigger validates the format and India bounds.
      if (typeof meta.zoneLat === 'number') userMetadata.zone_lat = meta.zoneLat.toFixed(5);
      if (typeof meta.zoneLng === 'number') userMetadata.zone_lng = meta.zoneLng.toFixed(5);
    }

    const { data, error: e } = await supabase.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: Object.keys(userMetadata).length > 0 ? { data: userMetadata } : undefined,
    });

    if (e) {
      setError(e.message);
      throw e;
    }

    // With e-mail confirmation on, Supabase answers a sign-up for an address that already has an
    // account with "success" but sends no e-mail (so the form can't be used to discover accounts).
    // It marks that case with an empty identities list — tell the user instead of waiting for a code.
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      const message = 'An account with this e-mail already exists. Sign in instead, or use a different e-mail.';
      setError(message);
      throw new Error(message);
    }

    const needsConfirmation = !data.session;
    if (data.session?.access_token) {
      setSession(data.session);
      setUser(data.user);
      await fetchProfile(data.session.access_token);
    }
    return { needsConfirmation };
  }, [fetchProfile]);

  const verifyEmailOtp = useCallback(async (email: string, code: string) => {
    setError(null);
    const { data, error: e } = await supabase.auth.verifyOtp({
      email: email.trim().toLowerCase(),
      token: code.trim(),
      type: 'email',
    });
    if (e) {
      setError(e.message);
      throw e;
    }
    if (data.session?.access_token) {
      setSession(data.session);
      setUser(data.user);
      return await fetchProfile(data.session.access_token);
    }
    return null;
  }, [fetchProfile]);

  const resendSignupOtp = useCallback(async (email: string) => {
    setError(null);
    const { error: e } = await supabase.auth.resend({ type: 'signup', email: email.trim().toLowerCase() });
    if (e) {
      setError(e.message);
      throw e;
    }
  }, []);

  const resetPassword = useCallback(async (email: string) => {
    setError(null);
    const { error: e } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (e) {
      setError(e.message);
      throw e;
    }
  }, []);

  const updatePassword = useCallback(async (newPassword: string) => {
    setError(null);
    const { error: e } = await supabase.auth.updateUser({ password: newPassword });
    if (e) {
      setError(e.message);
      throw e;
    }
  }, []);

  const signOut = useCallback(async () => {
    setError(null);
    try {
      window.sessionStorage.removeItem('chasehorse.demoUser');
      localStorage.removeItem('chasehorse.cachedProfile');
    } catch {}
    try {
      await supabase.auth.signOut();
    } catch {
      // ignore
    }
    setActiveDemoRole(null);
    setSession(null);
    setUser(null);
    setProfile(null);
  }, []);

  const refreshProfile = useCallback(async (): Promise<UserProfile | null> => {
    const token = session?.access_token
      ?? (await supabase.auth.getSession()).data.session?.access_token;
    if (token) {
      return await fetchProfile(token);
    }
    return null;
  }, [session, fetchProfile]);

  const hasRole = useCallback(
    (...roles: string[]) => {
      if (!profile) return false;
      const upper = roles.map((r) => r.toUpperCase());
      return profile.roles.some((r) => upper.includes(r.toUpperCase()));
    },
    [profile],
  );

  /* --- ChaseHorse app bridge --------------------------------------- */
  // Inside the mobile app, hand the session to the app so it can find the person's task and keep
  // sharing location in the background. No-op in a normal browser.
  useEffect(() => {
    if (!isNativeApp() || loading) return;
    if (session?.access_token && session.user) {
      postToApp({
        type: 'session',
        accessToken: session.access_token,
        userId: session.user.id,
        role: profile?.roles?.[0] ?? null,
        name: profile?.displayName ?? null,
      });
    } else {
      postToApp({ type: 'signed-out' });
    }
  }, [session?.access_token, session?.user, profile?.roles, profile?.displayName, loading]);

  /* --- Value ------------------------------------------------------- */

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user,
      profile,
      loading,
      profileLoading,
      error,
      signIn,
      signUp,
      verifyEmailOtp,
      resendSignupOtp,
      resetPassword,
      updatePassword,
      signOut,
      refreshProfile,
      hasRole,
      signInAsDemo,
      activeDemoRole,
    }),
    [session, user, profile, loading, profileLoading, error,
     signIn, signUp, verifyEmailOtp, resendSignupOtp, resetPassword, updatePassword,
     signOut, refreshProfile, hasRole, signInAsDemo, activeDemoRole],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/* ------------------------------------------------------------------ */
/*  Hook                                                               */
/* ------------------------------------------------------------------ */

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
