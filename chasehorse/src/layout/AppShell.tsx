import { Suspense, useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { PageLoader } from '@/components/ui/PageLoader';
import { NavLink, Outlet, useLocation, Link, useNavigate, Navigate } from 'react-router-dom';
import {
  Menu,
  ShieldAlert,
  X,
  LogOut,
  Home,
  Search,
  Bell,
  ChevronDown,
  ChevronRight,
  Headphones,
  User,
  Settings,
  MapPin,
  RefreshCw,
} from 'lucide-react';
import { api } from '@/api';
import { platformApi, type ModuleName } from '@/api/platformApi';
import { AppNotification, ManagerAreaBanner } from '@/types';
import {
  canAccessPath,
  navItems,
  customerNavItems,
  employeeNavItems,
  partnerNavItems,
  driverNavItems,
  roleMeta,
  NavItem,
} from '@/config/access';
import { resolveAuthenticatedRole, useRole } from '@/context/RoleContext';
import { useAuth } from '@/context/AuthContext';
import { useTms } from '@/context/TmsContext';
import { Avatar } from '@/components/ui/Avatar';
import { ChaseHorseLogo } from '@/components/ui/ChaseHorseLogo';
import { AccessDenied } from '@/pages/AccessDenied';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { useInactivityTimer } from '@/hooks/useInactivityTimer';
import { NotificationPopups } from '@/components/notifications/NotificationPopups';
import { useLiveLocationSync } from '@/hooks/useLiveLocationSync';

/** Route guard: only signed-in, ACTIVE accounts reach the portal shell. */
export function AppShell() {
  const { user, profile, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'var(--bg, #F3F1EB)',
          color: 'var(--muted, #5E5B53)',
          fontFamily: 'Inter, system-ui, sans-serif',
          gap: '12px',
        }}
      >
        <RefreshCw size={24} className="animate-spin" style={{ color: '#D9531E' }} />
        <span>Verifying authenticated credentials…</span>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (!profile) {
    // A session without a server-verified profile must never receive a role.
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Pending, rejected, suspended and blocked accounts all see their status (and reason) there.
  if (profile.accountStatus?.toUpperCase() !== 'ACTIVE') {
    return <Navigate to="/pending-approval" replace />;
  }

  // Every account type has its own portal; an account with no recognised role gets none.
  if (!resolveAuthenticatedRole(profile.roles)) {
    return <Navigate to="/no-portal" replace />;
  }

  return <AuthedShell />;
}

/** Hooks live here, after the guards, so their order never changes between renders. */
function AuthedShell() {
  const { role, actorName } = useRole();
  const { user, profile, signOut } = useAuth();

  // EMS / TMS module switches set by the platform admin (the API enforces them too).
  const [modules, setModules] = useState<Record<ModuleName, boolean>>({ EMS: true, TMS: true });
  useEffect(() => {
    if (!user) return;
    let alive = true;
    platformApi.myAccess()
      .then((a) => { if (alive) setModules(a.modules); })
      .catch(() => { /* keep defaults; the API still enforces access */ });
    return () => { alive = false; };
  }, [user]);
  const tms = useTms();
  const location = useLocation();
  const navigate = useNavigate();

  const [navOpen, setNavOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [notifMenuOpen, setNotifMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [areaBanner, setAreaBanner] = useState<ManagerAreaBanner | null>(null);

  // Expandable / Collapsible Navigation Groups state
  // Collapsible sidebar groups — every group starts open.
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({});

  const isSectionOpen = (sec: string) => openSections[sec] ?? true;
  const toggleSection = (sec: string) => {
    setOpenSections((prev) => ({
      ...prev,
      [sec]: !isSectionOpen(sec),
    }));
  };

  const mainRef = useRef<HTMLElement>(null);
  const firstRender = useRef(true);

  // 30-minute enterprise session inactivity timeout with 1-minute countdown warning
  const handleInactivityTimeout = useCallback(async () => {
    await signOut();
    navigate('/login?reason=inactivity');
  }, [signOut, navigate]);

  const { showWarning, secondsRemaining, resetTimer } = useInactivityTimer({
    timeoutMs: 30 * 60 * 1000,
    warningMs: 1 * 60 * 1000,
    onTimeout: handleInactivityTimeout,
    enabled: Boolean(user && profile),
  });

  // Select the appropriate navigation list strictly based on the user's authoritative role
  const items = useMemo(() => {
    let list: NavItem[];
    if (role === 'customer') {
      list = customerNavItems;
    } else if (role === 'partner') {
      list = partnerNavItems;
    } else if (role === 'employee' || role === 'field_worker') {
      list = employeeNavItems;
    } else if (role === 'driver') {
      list = driverNavItems;
    } else {
      // Platform Admin & Operations Manager
      list = navItems.filter((n) => n.roles.includes(role));
    }
    const moduleOf = (n: NavItem): ModuleName | null => {
      if (n.to === '/employee/transport') return 'TMS';
      if (n.section === 'Deploy' || n.section === 'Workforce' || n.section === 'Field Tasks' || n.section === 'My Work') return 'EMS';
      if (n.section === 'Transport' || role === 'partner' || n.to === '/employee/transport') return n.section === 'Account' ? null : 'TMS';
      return null;
    };
    return list.filter((n) => {
      const m = moduleOf(n);
      return m === null || modules[m];
    });
  }, [role, modules]);

  // Group items by their section in the exact order specified
  const groupedSections = useMemo(() => {
    const map = new Map<string, NavItem[]>();
    items.forEach((it) => {
      const list = map.get(it.section) || [];
      list.push(it);
      map.set(it.section, list);
    });
    return Array.from(map.entries());
  }, [items]);

  const allowed = canAccessPath(role, location.pathname);

  // Auto-expand section containing current route
  useEffect(() => {
    const activeItem = items.find((it) =>
      it.end ? location.pathname === it.to : location.pathname.startsWith(it.to)
    );
    if (activeItem && activeItem.section) {
      setOpenSections((prev) => ({ ...prev, [activeItem.section]: true }));
    }
  }, [location.pathname, items]);

  // Close drawers & dropdowns on route changes
  useEffect(() => {
    setNavOpen(false);
    setProfileMenuOpen(false);
    setNotifMenuOpen(false);
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    mainRef.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [location.pathname]);

  // Handle ESC key for popovers
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setNavOpen(false);
        setProfileMenuOpen(false);
        setNotifMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Real-time polling for notifications
  useEffect(() => {
    if (!user) return;
    let active = true;
    const fetchNotifs = async () => {
      try {
        const [itemsList, count] = await Promise.all([
          api.getNotifications(),
          api.getUnreadNotificationCount(),
        ]);
        if (active) {
          setNotifications(itemsList);
          setUnreadCount(count);
        }
      } catch (err) {
        console.warn('Failed to load notifications', err);
      }
    };
    fetchNotifs();
    const timer = setInterval(fetchNotifs, 20000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [user]);

  // Load manager area jurisdiction banner if manager role
  useEffect(() => {
    if (!user) return;
    const isManagerRole =
      role === 'operations_manager' ||
      role === 'manager' ||
      (profile?.roles?.includes('MANAGER') ?? false);
    if (isManagerRole) {
      api
        .getMyArea()
        .then((res) => {
          setAreaBanner(res);
        })
        .catch((err) => {
          console.warn('Failed to load manager area banner', err);
        });
    }
  }, [user, role, profile]);

  const handleMarkAllRead = async () => {
    try {
      await api.markAllNotificationsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
    } catch (err) {
      console.warn('Failed mark all read', err);
    }
  };

  const handleMarkOneRead = async (id: string) => {
    try {
      await api.markNotificationRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, read: true } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch (err) {
      console.warn('Failed mark read', err);
    }
  };

  const profilePath =
    role === 'employee' || role === 'field_worker'
      ? '/employee/profile'
      : role === 'customer'
        ? '/customer/profile'
        : '/profile';
  const settingsPath =
    role === 'employee' || role === 'field_worker'
      ? '/employee/profile?tab=account'
      : role === 'customer'
        ? '/customer/profile?tab=security'
        : '/profile';
  const supportPath = role === 'customer' ? '/customer/support' : '/support';

  // Field workers location synchronization
  useLiveLocationSync(
    (role === 'employee' || role === 'field_worker') && Boolean(profile?.locationConsent)
  );

  /** Where a notification leads, per role. */
  const notificationHref = (n: AppNotification): string | null => {
    if (n.entityType === 'ENQUIRY' && n.entityId) return `/enquiries?open=${encodeURIComponent(n.entityId)}`;
    if (n.entityType === 'TICKET') return supportPath;
    if (n.entityType === 'WALLET') return '/wallet';
    if (n.entityType === 'TMS_BOOKING') return role === 'customer' ? '/customer/shipments' : '/tms/shipments';
    if (n.entityType === 'TASK') {
      if (role === 'customer') return n.entityId ? `/customer/tasks/${n.entityId}` : '/customer/tasks';
      if (role === 'employee' || role === 'field_worker') return '/tasks';
      return n.entityId ? `/tasks/${n.entityId}` : '/tasks';
    }
    return null;
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim().toUpperCase();
    if (q) {
      if (q.startsWith('TCK') || q.includes('TICKET')) {
        navigate(supportPath);
      } else if (q.startsWith('CH') && role === 'customer') {
        navigate('/customer/tracking');
      } else if (q.startsWith('TRIP') || q.startsWith('LOAD')) {
        navigate(role === 'customer' ? '/customer/shipments' : '/tms/shipments');
      } else {
        navigate('/tasks');
      }
    }
  };

  const displayName = profile?.displayName || (user?.email ? user.email.split('@')[0] : actorName);
  const userInitials =
    displayName
      .split(' ')
      .map((w: string) => w[0])
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'CH';

  const getPageTitle = (pathname: string): { title: string; section?: string } => {
    const matches = (it: NavItem) =>
      it.end ? pathname === it.to : pathname === it.to || pathname.startsWith(it.to + '/');
    // Prefer the signed-in portal's own labels (e.g. "My Tasks" for workers).
    const item =
      items.find(matches) ||
      [...navItems, ...customerNavItems, ...employeeNavItems, ...partnerNavItems, ...driverNavItems].find(matches);

    if (item) {
      return { title: item.label, section: item.section };
    }
    if (pathname.includes('/tasks/')) return { title: 'Task Details', section: 'Field Tasks' };
    if (pathname.startsWith('/finance')) return { title: 'Billing & Invoices', section: 'Business' };
    if (pathname.includes('/tms/')) return { title: 'Transport', section: 'Transport' };
    return { title: 'Dashboard' };
  };

  const { title: pageTitle, section: pageSection } = getPageTitle(location.pathname);

  // Count badges for TMS tabs if data is available
  const getBadgeCount = (to: string): number | null => {
    if (to === '/tms/requests' && tms?.data?.requests) {
      const cnt = tms.data.requests.filter((r: any) => r.status === 'pending').length;
      return cnt > 0 ? cnt : null;
    }
    if (to === '/tms/procurement' && tms?.data?.loads) {
      const cnt = tms.data.loads.filter((l: any) => l.status === 'bidding').length;
      return cnt > 0 ? cnt : null;
    }
    if (to === '/tms/pods' && tms?.data?.trips && tms?.data?.docs) {
      const cnt = tms.data.trips.filter(
        (t: any) => t.status === 'arrived' && tms.data.docs.some((d: any) => d.trip_id === t.id && d.kind === 'pod')
      ).length;
      return cnt > 0 ? cnt : null;
    }
    return null;
  };

  return (
    <div className="shell">
      <a href="#main" className="skip-link">
        Skip to main content
      </a>

      {/* Unified Enterprise Sidebar */}
      <aside id="primary-nav" className={`sidebar ${navOpen ? 'sidebar--open' : ''}`} aria-label="Primary">
        {/* Brand */}
        <div className="sidebar__brand" style={{ padding: '1.25rem 1.15rem' }}>
          <Link
            to="/"
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
              textDecoration: 'none',
              color: 'inherit',
            }}
          >
            <ChaseHorseLogo theme="dark" size="sm" withSubtitle={true} />
          </Link>
          <button
            type="button"
            className="icon-btn sidebar__close"
            onClick={() => setNavOpen(false)}
            aria-label="Close navigation"
          >
            <X size={18} aria-hidden />
          </button>
        </div>

        {/* Expandable Navigation Groups */}
        <nav
          className="sidebar__nav"
          aria-label="Main navigation"
          style={{ flex: 1, padding: '0.5rem 0.65rem', overflowY: 'auto' }}
        >
          {groupedSections.map(([sectionTitle, sectionItems]) => {
            const isOpen = isSectionOpen(sectionTitle);
            const hasActiveChild = sectionItems.some((it) =>
              it.end ? location.pathname === it.to : location.pathname.startsWith(it.to)
            );

            return (
              <div key={sectionTitle} style={{ marginBottom: '0.9rem' }}>
                <button
                  type="button"
                  onClick={() => toggleSection(sectionTitle)}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '6px 8px',
                    fontSize: '0.6875rem',
                    fontWeight: 600,
                    color: hasActiveChild ? '#e2e8f0' : '#7c8799',
                    textTransform: 'uppercase',
                    letterSpacing: '0.08em',
                    textAlign: 'left',
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    borderRadius: '6px',
                    transition: 'color 150ms ease',
                  }}
                >
                  <span>{sectionTitle}</span>
                  {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                </button>

                {isOpen && (
                  <ul
                    style={{
                      listStyle: 'none',
                      padding: 0,
                      margin: '2px 0 0 0',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '2px',
                    }}
                  >
                    {sectionItems.map(({ to, label, icon: Icon, end }) => {
                      const isActive = end
                        ? location.pathname === to
                        : location.pathname === to || location.pathname.startsWith(to + '/');
                      const badge = getBadgeCount(to);

                      return (
                        <li key={`${to}-${label}`}>
                          <NavLink
                            to={to}
                            end={end}
                            className={`nav-link ${isActive ? 'nav-link--active' : ''}`}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '10px',
                              padding: '8px 12px',
                              borderRadius: '8px',
                              fontSize: '0.8125rem',
                              fontWeight: isActive ? 700 : 500,
                              textDecoration: 'none',
                              color: isActive ? '#ffffff' : '#cbd5e1',
                              backgroundColor: isActive ? 'var(--accent-orange, #D9531E)' : 'transparent',
                              boxShadow: isActive ? '0 2px 6px rgba(217, 83, 30, 0.35)' : 'none',
                              transition: 'all 150ms ease',
                            }}
                          >
                            <Icon size={16} aria-hidden />
                            <span
                              style={{
                                flex: 1,
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                              }}
                            >
                              {label}
                            </span>
                            {badge !== null && (
                              <span
                                style={{
                                  fontSize: '0.6875rem',
                                  fontWeight: 700,
                                  background: isActive ? '#ffffff' : 'rgba(217, 83, 30, 0.25)',
                                  color: isActive ? '#D9531E' : '#ff8a50',
                                  padding: '1px 6px',
                                  borderRadius: '999px',
                                }}
                              >
                                {badge}
                              </span>
                            )}
                          </NavLink>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            );
          })}
        </nav>

        {/* Customer Quick Help Desk */}
        {role === 'customer' && (
          <div style={{ padding: '0.75rem 0.85rem' }}>
            <div
              style={{
                background: 'linear-gradient(135deg, rgba(30, 41, 59, 0.8) 0%, rgba(15, 23, 42, 0.9) 100%)',
                border: '1px solid rgba(56, 189, 248, 0.2)',
                borderRadius: '12px',
                padding: '0.85rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <div
                  style={{
                    width: '26px',
                    height: '26px',
                    borderRadius: '50%',
                    background: 'rgba(56, 189, 248, 0.15)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#38bdf8',
                  }}
                >
                  <Headphones size={14} />
                </div>
                <div>
                  <p style={{ margin: 0, fontSize: '0.8rem', fontWeight: 700, color: '#f8fafc' }}>
                    Shipper Desk
                  </p>
                  <p style={{ margin: 0, fontSize: '0.7rem', color: '#94a3b8' }}>
                    Direct freight assistance
                  </p>
                </div>
              </div>
              <Link
                to="/customer/support"
                style={{
                  width: '100%',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  padding: '5px 10px',
                  borderRadius: '6px',
                  backgroundColor: '#D9531E',
                  color: '#ffffff',
                  textAlign: 'center',
                  textDecoration: 'none',
                  display: 'block',
                  boxSizing: 'border-box',
                }}
              >
                Contact Support
              </Link>
            </div>
          </div>
        )}

        {/* Sidebar Footer Identity */}
        <div
          className="sidebar__foot"
          style={{ borderTop: '1px solid rgba(255, 255, 255, 0.08)', padding: '12px 16px' }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '0.35rem',
            }}
          >
            <p
              className="sidebar__foot-label"
              style={{
                margin: 0,
                fontSize: '0.6875rem',
                color: '#64748b',
                textTransform: 'uppercase',
                fontWeight: 700,
                letterSpacing: '0.04em',
              }}
            >
              {roleMeta[role]?.label || 'OPERATOR'}
            </p>
            <Link
              to="/"
              className="icon-btn"
              title="Back to Public Site"
              aria-label="Public website"
              style={{ color: '#94a3b8' }}
            >
              <Home size={14} />
            </Link>
          </div>
          <div className="sidebar__who" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Avatar name={displayName} size={32} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <p
                className="sidebar__who-name"
                style={{
                  margin: 0,
                  fontSize: '0.8125rem',
                  fontWeight: 600,
                  color: '#f8fafc',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {displayName}
              </p>
              <p
                className="sidebar__who-sub"
                style={{ margin: 0, fontSize: '0.7rem', color: '#D9531E', fontWeight: 600 }}
              >
                {roleMeta[role]?.label || role}
              </p>
            </div>
            {user && (
              <button
                type="button"
                onClick={async () => { await signOut(); navigate('/login', { replace: true }); }}
                className="icon-btn"
                title="Sign Out"
                aria-label="Sign out"
                style={{ color: '#94a3b8', cursor: 'pointer' }}
              >
                <LogOut size={16} />
              </button>
            )}
          </div>
        </div>
      </aside>

      {navOpen && <div className="scrim" onClick={() => setNavOpen(false)} aria-hidden />}

      {/* Main Shell Content & Topbar */}
      <div className="shell__main">
        {/* Polished Enterprise Topbar */}
        <header
          className="topbar"
          style={{
            position: 'sticky',
            top: 0,
            zIndex: 30,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '16px',
            padding: '10px clamp(16px, 3vw, 32px)',
            background: 'var(--surface, #FFFFFF)',
            borderBottom: '1px solid var(--border, #DDD8CC)',
            backdropFilter: 'blur(12px)',
          }}
        >
          {/* Left: Mobile menu & Breadcrumbs */}
          <div className="topbar__left" style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <button
              type="button"
              className="icon-btn topbar__menu"
              onClick={() => setNavOpen(true)}
              aria-label="Open navigation"
              aria-expanded={navOpen}
              aria-controls="primary-nav"
              style={{ color: 'var(--ink, #151515)' }}
            >
              <Menu size={20} aria-hidden />
            </button>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8125rem' }}>
              <span className="crumb-section" style={{ display: 'inline-flex', gap: '6px' }}>
                <span style={{ color: 'var(--muted, #5E5B53)', fontWeight: 500 }}>Chasehorse</span>
                <span style={{ color: 'var(--line, #DDD8CC)' }}>/</span>
              </span>
              {pageSection && (
                <span className="crumb-section" style={{ display: 'inline-flex', gap: '6px', whiteSpace: 'nowrap' }}>
                  <span style={{ color: 'var(--muted, #5E5B53)', fontWeight: 600 }}>{pageSection}</span>
                  <span style={{ color: 'var(--line, #DDD8CC)' }}>/</span>
                </span>
              )}
              <h2
                className="topbar__title"
                style={{
                  margin: 0,
                  fontSize: '0.875rem',
                  fontWeight: 700,
                  color: 'var(--ink, #151515)',
                }}
              >
                {pageTitle}
              </h2>
            </div>
          </div>

          {/* Search bar */}
          <form className="topbar__search" onSubmit={handleSearchSubmit} style={{ flex: '1', maxWidth: '380px', position: 'relative' }}>
            <Search
              size={15}
              style={{
                position: 'absolute',
                left: '12px',
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--muted, #8E8B82)',
              }}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tasks, shipments, tickets…"
              className="input"
              style={{
                width: '100%',
                paddingLeft: '34px',
                paddingRight: '12px',
                fontSize: '0.8125rem',
                borderRadius: '8px',
                height: '36px',
                boxSizing: 'border-box',
                background: 'var(--surface-elevated, #FBFAF7)',
                border: '1px solid var(--border, #DDD8CC)',
                color: 'var(--ink, #151515)',
              }}
            />
          </form>

          {/* Right Header Actions */}
          <div className="topbar__actions" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            {/* Quick Action button for customer / admin */}
            {role === 'customer' ? (
              <Link
                to="/customer/logistics-procurement"
                className="topbar__quick"
                aria-label="Logistics procurement"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '6px 12px',
                  borderRadius: '6px',
                  background: '#D9531E',
                  color: '#ffffff',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  textDecoration: 'none',
                  boxShadow: '0 2px 4px rgba(217, 83, 30, 0.25)',
                }}
              >
                <span>+</span><span className="topbar__quick-label">Logistics procurement</span>
              </Link>
            ) : (role === 'admin' || role === 'operations_manager') ? (
              <Link
                to="/tms/logistics-procurement"
                className="topbar__quick"
                aria-label="New load"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '6px 12px',
                  borderRadius: '6px',
                  background: '#151515',
                  color: '#ffffff',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  textDecoration: 'none',
                }}
              >
                <span>+</span><span className="topbar__quick-label">New Load</span>
              </Link>
            ) : null}

            {/* Notifications Menu */}
            <div style={{ position: 'relative' }}>
              <button
                type="button"
                onClick={() => setNotifMenuOpen(!notifMenuOpen)}
                className="icon-btn"
                aria-label="Notifications"
                style={{
                  position: 'relative',
                  width: '36px',
                  height: '36px',
                  borderRadius: '8px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--ink, #151515)',
                  background: notifMenuOpen ? 'var(--surface-hover, #E7E3D8)' : 'transparent',
                  border: '1px solid var(--border, #DDD8CC)',
                  cursor: 'pointer',
                }}
              >
                <Bell size={16} />
                {unreadCount > 0 && (
                  <span
                    style={{
                      position: 'absolute',
                      top: '4px',
                      right: '4px',
                      minWidth: '15px',
                      height: '15px',
                      padding: '0 3px',
                      borderRadius: '8px',
                      backgroundColor: '#D9531E',
                      color: '#ffffff',
                      fontSize: '0.625rem',
                      fontWeight: 800,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {/* Notification Popover */}
              {notifMenuOpen && (
                <div
                  style={{
                    position: 'absolute',
                    right: 0,
                    top: '44px',
                    width: '320px',
                    maxHeight: '420px',
                    display: 'flex',
                    flexDirection: 'column',
                    background: 'var(--surface, #FFFFFF)',
                    borderRadius: '12px',
                    border: '1px solid var(--border, #DDD8CC)',
                    boxShadow: '0 15px 30px -5px rgba(0, 0, 0, 0.15)',
                    padding: '1rem',
                    zIndex: 50,
                  }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: '0.75rem',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <h4 style={{ margin: 0, fontSize: '0.875rem', fontWeight: 700, color: 'var(--ink, #151515)' }}>
                        Notifications
                      </h4>
                      {unreadCount > 0 && (
                        <span
                          style={{
                            fontSize: '0.6875rem',
                            padding: '2px 6px',
                            borderRadius: '999px',
                            background: 'rgba(217, 83, 30, 0.1)',
                            color: '#D9531E',
                            fontWeight: 700,
                          }}
                        >
                          {unreadCount} new
                        </span>
                      )}
                    </div>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        style={{
                          background: 'none',
                          border: 'none',
                          fontSize: '0.725rem',
                          color: '#3A5BA0',
                          cursor: 'pointer',
                          fontWeight: 600,
                        }}
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                      overflowY: 'auto',
                      maxHeight: '320px',
                    }}
                  >
                    {notifications.length === 0 ? (
                      <div style={{ padding: '2rem 1rem', textAlign: 'center', color: 'var(--muted, #5E5B53)' }}>
                        <Bell size={20} style={{ opacity: 0.4, margin: '0 auto 8px auto', display: 'block' }} />
                        <p style={{ margin: 0, fontSize: '0.8125rem', fontWeight: 600 }}>No notifications</p>
                        <p style={{ margin: '4px 0 0 0', fontSize: '0.725rem' }}>Real-time updates will appear here</p>
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.id}
                          onClick={() => {
                            if (!n.read) handleMarkOneRead(n.id);
                            const href = notificationHref(n);
                            if (href) {
                              setNotifMenuOpen(false);
                              navigate(href);
                            }
                          }}
                          style={{
                            padding: '10px',
                            borderRadius: '8px',
                            background: n.read ? 'transparent' : 'rgba(217, 83, 30, 0.05)',
                            border: n.read ? '1px solid transparent' : '1px solid rgba(217, 83, 30, 0.2)',
                            fontSize: '0.8rem',
                            cursor: n.read && !notificationHref(n) ? 'default' : 'pointer',
                            transition: 'all 0.15s ease',
                          }}
                        >
                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'flex-start',
                              gap: '8px',
                            }}
                          >
                            <p
                              style={{
                                margin: '0 0 2px 0',
                                fontWeight: 700,
                                color: 'var(--ink, #151515)',
                                fontSize: '0.8125rem',
                              }}
                            >
                              {n.title}
                            </p>
                            {!n.read && (
                              <span
                                style={{
                                  width: '6px',
                                  height: '6px',
                                  borderRadius: '50%',
                                  backgroundColor: '#D9531E',
                                  flexShrink: 0,
                                  marginTop: '4px',
                                }}
                              />
                            )}
                          </div>
                          <p style={{ margin: 0, color: 'var(--muted, #5E5B53)', fontSize: '0.75rem', lineHeight: 1.35 }}>
                            {n.body}
                          </p>
                          <span
                            style={{
                              display: 'block',
                              marginTop: '4px',
                              fontSize: '0.675rem',
                              color: 'var(--muted, #8E8B82)',
                            }}
                          >
                            {new Date(n.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} •{' '}
                            {new Date(n.createdAt).toLocaleDateString()}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* User Profile Menu */}
            <div style={{ position: 'relative' }}>
              <button
                type="button"
                onClick={() => setProfileMenuOpen(!profileMenuOpen)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  padding: '4px 6px',
                  borderRadius: '8px',
                }}
              >
                <div
                  style={{
                    width: '34px',
                    height: '34px',
                    borderRadius: '50%',
                    background: '#151515',
                    color: '#ffffff',
                    fontWeight: 700,
                    fontSize: '0.8125rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    border: '1.5px solid #DDD8CC',
                  }}
                >
                  {userInitials}
                </div>
                <div style={{ textAlign: 'left', display: 'none', minWidth: '70px' }} className="user-text-wrap">
                  <p
                    style={{
                      margin: 0,
                      fontSize: '0.8125rem',
                      fontWeight: 700,
                      color: 'var(--ink, #151515)',
                      lineHeight: 1.2,
                    }}
                  >
                    {displayName}
                  </p>
                  <p style={{ margin: 0, fontSize: '0.6875rem', color: 'var(--muted, #5E5B53)' }}>
                    {roleMeta[role]?.label || 'User'}
                  </p>
                </div>
                <ChevronDown size={14} color="#8E8B82" />
              </button>

              {/* Profile Dropdown */}
              {profileMenuOpen && (
                <div
                  style={{
                    position: 'absolute',
                    right: 0,
                    top: '44px',
                    width: '240px',
                    background: 'var(--surface, #FFFFFF)',
                    borderRadius: '12px',
                    border: '1px solid var(--border, #DDD8CC)',
                    boxShadow: '0 15px 30px -5px rgba(0, 0, 0, 0.15)',
                    padding: '0.75rem',
                    zIndex: 50,
                  }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div
                    style={{
                      padding: '0.5rem 0.75rem',
                      borderBottom: '1px solid var(--border, #DDD8CC)',
                      marginBottom: '0.5rem',
                    }}
                  >
                    <p style={{ margin: 0, fontWeight: 700, fontSize: '0.875rem', color: 'var(--ink, #151515)' }}>
                      {displayName}
                    </p>
                    <p style={{ margin: '2px 0 0 0', fontSize: '0.75rem', color: 'var(--muted, #5E5B53)' }}>
                      {user?.email || ''}
                    </p>
                    <div
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        marginTop: '6px',
                        fontSize: '0.6875rem',
                        color: '#2F7D5B',
                        fontWeight: 600,
                      }}
                    >
                      <span
                        style={{
                          width: '6px',
                          height: '6px',
                          borderRadius: '50%',
                          backgroundColor: '#2F7D5B',
                        }}
                      />
                      Role: {roleMeta[role]?.label || role}
                    </div>
                  </div>

                  <Link
                    to={profilePath}
                    onClick={() => setProfileMenuOpen(false)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '8px 12px',
                      borderRadius: '6px',
                      color: 'var(--ink, #151515)',
                      fontSize: '0.8125rem',
                      textDecoration: 'none',
                    }}
                  >
                    <User size={15} color="#5E5B53" /> Profile & Account
                  </Link>
                  <Link
                    to={settingsPath}
                    onClick={() => setProfileMenuOpen(false)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '8px 12px',
                      borderRadius: '6px',
                      color: 'var(--ink, #151515)',
                      fontSize: '0.8125rem',
                      textDecoration: 'none',
                    }}
                  >
                    <Settings size={15} color="#5E5B53" /> Security Settings
                  </Link>
                  <Link
                    to={supportPath}
                    onClick={() => setProfileMenuOpen(false)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '8px 12px',
                      borderRadius: '6px',
                      color: 'var(--ink, #151515)',
                      fontSize: '0.8125rem',
                      textDecoration: 'none',
                    }}
                  >
                    <Headphones size={15} color="#5E5B53" /> Support
                  </Link>

                  <div
                    style={{
                      borderTop: '1px solid var(--border, #DDD8CC)',
                      marginTop: '0.5rem',
                      paddingTop: '0.5rem',
                    }}
                  >
                    <button
                      type="button"
                      onClick={async () => { await signOut(); navigate('/login', { replace: true }); }}
                      style={{
                        width: '100%',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '8px 12px',
                        borderRadius: '6px',
                        color: '#B04A3A',
                        background: 'none',
                        border: 'none',
                        fontSize: '0.8125rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      <LogOut size={15} /> Sign Out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Manager Operational State Jurisdiction Banner */}
        {(role === 'operations_manager' ||
          role === 'manager' ||
          (profile?.roles?.includes('MANAGER') ?? false)) && (
          <aside
            aria-label="Operational Area Jurisdiction"
            style={{
              background: '#151515',
              borderBottom: '1px solid rgba(217, 83, 30, 0.35)',
              padding: '8px clamp(16px, 3vw, 32px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '3px 8px',
                  borderRadius: '9999px',
                  background: areaBanner?.isAssigned
                    ? 'rgba(217, 83, 30, 0.15)'
                    : 'rgba(245, 158, 11, 0.15)',
                  border: `1px solid ${
                    areaBanner?.isAssigned ? 'rgba(217, 83, 30, 0.45)' : 'rgba(245, 158, 11, 0.45)'
                  }`,
                  color: areaBanner?.isAssigned ? '#ff8a50' : '#fbbf24',
                  fontWeight: 700,
                  fontSize: '0.75rem',
                  letterSpacing: '0.04em',
                }}
              >
                <MapPin size={12} />
                {areaBanner?.isAssigned && areaBanner.stateCode
                  ? `Area: ${areaBanner.stateName} (${areaBanner.stateCode})`
                  : 'Area: Unassigned'}
              </span>
              <span style={{ color: '#94a3b8', fontSize: '0.775rem', fontWeight: 500 }}>
                {areaBanner?.isAssigned
                  ? 'Assigned by admin • Exclusive operational jurisdiction over field workers, tasks, wallets & dispatches'
                  : 'No operational jurisdiction assigned. Contact Platform Admin to allocate your state.'}
              </span>
            </div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '0.725rem',
                color: '#10b981',
                fontWeight: 600,
              }}
            >
              <ShieldAlert size={14} style={{ color: '#10b981' }} />
              <span>Area Scope Enforced</span>
            </div>
          </aside>
        )}

        {/* Page Main Content Area */}
        <main id="main" ref={mainRef} tabIndex={-1} className="content" style={{ minWidth: 0, flex: 1 }}>
          {allowed ? (
            <div key={location.pathname} className="page-enter" style={{ minWidth: 0, width: '100%' }}>
              <ErrorBoundary>
                {/* Pages load on demand; keep the sidebar & top bar visible meanwhile. */}
                <Suspense fallback={<PageLoader />}>
                  <Outlet />
                </Suspense>
              </ErrorBoundary>
            </div>
          ) : (
            <AccessDenied />
          )}
        </main>

        <footer className="footer">
          <ShieldAlert size={14} aria-hidden />
          <span>Chasehorse Enterprise Management • Unified EMS Workforce & TMS Transport Logistics</span>
        </footer>
      </div>

      {/* Inactivity warning modal */}
      {showWarning && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="inactivity-title"
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.75)',
            backdropFilter: 'blur(6px)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
          }}
        >
          <div
            style={{
              backgroundColor: '#1E293B',
              border: '1px solid var(--line, #DDD8CC)',
              borderRadius: '16px',
              padding: '2rem',
              maxWidth: '420px',
              width: '100%',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)',
            }}
          >
            <h3 id="inactivity-title" style={{ margin: '0 0 0.5rem 0', color: '#FFFFFF', fontSize: '1.25rem' }}>
              Session Expiring
            </h3>
            <p style={{ fontSize: '0.875rem', color: 'var(--muted)', marginBottom: '1.5rem', lineHeight: 1.5 }}>
              You have been inactive. For enterprise security, your ChaseHorse session will automatically disconnect in{' '}
              <strong style={{ color: 'var(--accent-orange, #D9531E)', fontSize: '1.1rem' }}>
                {Math.floor(secondsRemaining / 60)}:{(secondsRemaining % 60).toString().padStart(2, '0')}
              </strong>
              .
            </p>
            <button
              type="button"
              onClick={resetTimer}
              style={{
                width: '100%',
                padding: '10px 16px',
                borderRadius: '8px',
                background: '#D9531E',
                color: '#ffffff',
                border: 'none',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Keep Me Signed In
            </button>
          </div>
        </div>
      )}

      {/* Real-time Toast Notifications */}
      <NotificationPopups
        notifications={notifications}
        hrefFor={notificationHref}
        onOpen={(n) => handleMarkOneRead(n.id)}
      />
    </div>
  );
}
