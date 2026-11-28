import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTms } from '@/context/TmsContext';
import { useAuth } from '@/context/AuthContext';
import {
  LayoutDashboard,
  Inbox,
  Tag,
  Truck,
  MapPin,
  FileText,
  Receipt,
  Users,
  Wallet,
  BarChart3,
  Leaf,
  Settings,
  Plus,
  List,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';
import '@/styles/tms.css';

// Subpage components
import { TmsOverview } from '@/pages/tms/TmsOverview';
import { TmsRequests } from '@/pages/tms/TmsRequests';
import { TmsProcurement } from '@/pages/tms/TmsProcurement';
import { TmsTrips } from '@/pages/tms/TmsTrips';
import { TmsLiveTracking } from '@/pages/tms/TmsLiveTracking';
import { TmsPODs } from '@/pages/tms/TmsPODs';
import { TmsEwaybills } from '@/pages/tms/TmsEwaybills';
import { TmsDeploy } from '@/pages/tms/TmsDeploy';
import { TmsBilling } from '@/pages/tms/TmsBilling';
import { TmsContracts } from '@/pages/tms/TmsContracts';
import { TmsAnalytics } from '@/pages/tms/TmsAnalytics';
import { TmsSustainability } from '@/pages/tms/TmsSustainability';
import { TmsAutomations } from '@/pages/tms/TmsAutomations';
import { TmsPartners } from '@/pages/tms/TmsPartners';
import { TmsUsers } from '@/pages/tms/TmsUsers';
import { TmsTerms } from '@/pages/tms/TmsTerms';
import {
  TmsClientDashboard,
  TmsClientNewReq,
  TmsClientReqs,
} from '@/pages/tms/TmsClientViews';
import {
  TmsVendorLoads,
  TmsVendorTrips,
  TmsVendorPayments,
} from '@/pages/tms/TmsVendorViews';
import { TmsFieldTasks } from '@/pages/tms/TmsFieldTasks';

type NavKey =
  | 'overview'
  | 'requests'
  | 'procure'
  | 'trips'
  | 'tracking'
  | 'docs'
  | 'ewb'
  | 'deploy'
  | 'contracts'
  | 'billing'
  | 'analytics'
  | 'sust'
  | 'automations'
  | 'partners'
  | 'users'
  | 'terms'
  | 'c-home'
  | 'c-new'
  | 'c-reqs'
  | 'c-ship'
  | 'c-bills'
  | 'v-loads'
  | 'v-trips'
  | 'v-pay'
  | 'f-tasks';

export const TmsLayout: React.FC = () => {
  const { data, loading, error, activeRole, setActiveRole, refresh, canPreview, serverRole } = useTms();
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const getDefaultViewForRole = (r: string): NavKey => {
    if (r === 'client') return 'c-home';
    if (r === 'vendor') return 'v-loads';
    if (r === 'field') return 'f-tasks';
    return 'overview';
  };

  const [currentView, setCurrentView] = useState<NavKey>(getDefaultViewForRole(activeRole));
  const [selectedTripId, setSelectedTripId] = useState<number | null>(null);

  useEffect(() => {
    const p = location.pathname.replace(/^\/tms\/?/, '').toLowerCase();
    if (p === 'live' || p === 'tracking') {
      setCurrentView('tracking');
    } else if (p === 'procurement' || p === 'procure') {
      setCurrentView('procure');
    } else if (p === 'trips' || p === 'shipments') {
      setCurrentView('trips');
    } else if (p === 'requests') {
      setCurrentView('requests');
    } else if (p === 'pods' || p === 'docs') {
      setCurrentView('docs');
    } else if (p === 'ewaybills' || p === 'ewb') {
      setCurrentView('ewb');
    } else if (p === 'deploy') {
      setCurrentView('deploy');
    } else if (p === 'contracts') {
      setCurrentView('contracts');
    } else if (p === 'billing') {
      setCurrentView('billing');
    } else if (p === 'analytics') {
      setCurrentView('analytics');
    } else if (p === 'sustainability' || p === 'sust') {
      setCurrentView('sust');
    } else if (p === 'automations') {
      setCurrentView('automations');
    } else if (p === 'partners') {
      setCurrentView('partners');
    } else if (p === 'users') {
      setCurrentView('users');
    } else if (p === 'terms') {
      setCurrentView('terms');
    } else if (p === 'client' || p === 'c-home') {
      setActiveRole('client');
      setCurrentView('c-home');
    } else if (p === 'c-new') {
      setActiveRole('client');
      setCurrentView('c-new');
    } else if (p === 'c-reqs') {
      setActiveRole('client');
      setCurrentView('c-reqs');
    } else if (p === 'vendor' || p === 'v-loads') {
      setActiveRole('vendor');
      setCurrentView('v-loads');
    } else if (p === 'field' || p === 'f-tasks') {
      setActiveRole('field');
      setCurrentView('f-tasks');
    } else if (!p || p === 'overview') {
      setCurrentView(getDefaultViewForRole(activeRole));
    }
  }, [location.pathname]);

  useEffect(() => {
    if (!location.pathname.replace(/^\/tms\/?/, '')) {
      setCurrentView(getDefaultViewForRole(activeRole));
    }
  }, [activeRole]);

  const navItemsByRole: Record<
    'admin' | 'ops' | 'client' | 'vendor' | 'field',
    Array<{ key: NavKey; label: string; icon: any; count?: number }>
  > = {
    admin: [
      { key: 'overview', label: 'Overview', icon: LayoutDashboard },
      { key: 'requests', label: 'Requests', icon: Inbox, count: data.requests.filter(r => r.status === 'pending').length },
      { key: 'procure', label: 'Procurement', icon: Tag, count: data.loads.filter(l => l.status === 'bidding').length },
      { key: 'trips', label: 'Shipments', icon: Truck },
      { key: 'tracking', label: 'Live Tracking', icon: MapPin },
      { key: 'docs', label: 'POD Verification', icon: FileText, count: data.trips.filter(t => t.status === 'arrived' && data.docs.some(d => d.trip_id === t.id && d.kind === 'pod')).length },
      { key: 'ewb', label: 'E-Way Bills', icon: Receipt, count: data.ewb.filter(e => e.needs_extension).length },
      { key: 'deploy', label: 'CH Deploy', icon: ShieldCheck },
      { key: 'contracts', label: 'Rate Contracts', icon: FileText },
      { key: 'billing', label: 'Billing Desk', icon: Wallet },
      { key: 'analytics', label: 'Analytics', icon: BarChart3 },
      { key: 'sust', label: 'Sustainability', icon: Leaf },
      { key: 'automations', label: 'Automations', icon: Settings },
      { key: 'partners', label: 'Vendors & Clients', icon: Users },
      { key: 'users', label: 'User Roles', icon: Users },
      { key: 'terms', label: 'Carriage Terms', icon: FileText },
    ],
    ops: [
      { key: 'overview', label: 'Overview', icon: LayoutDashboard },
      { key: 'requests', label: 'Requests', icon: Inbox, count: data.requests.filter(r => r.status === 'pending').length },
      { key: 'procure', label: 'Procurement', icon: Tag, count: data.loads.filter(l => l.status === 'bidding').length },
      { key: 'trips', label: 'Shipments', icon: Truck },
      { key: 'tracking', label: 'Live Tracking', icon: MapPin },
      { key: 'docs', label: 'POD Verification', icon: FileText },
      { key: 'ewb', label: 'E-Way Bills', icon: Receipt },
      { key: 'deploy', label: 'CH Deploy', icon: ShieldCheck },
      { key: 'contracts', label: 'Contracts', icon: FileText },
      { key: 'billing', label: 'Billing', icon: Wallet },
      { key: 'analytics', label: 'Analytics', icon: BarChart3 },
      { key: 'sust', label: 'Sustainability', icon: Leaf },
      { key: 'partners', label: 'Vendors & Clients', icon: Users },
    ],
    client: [
      { key: 'c-home', label: 'Dashboard', icon: LayoutDashboard },
      { key: 'c-new', label: 'New Requirement', icon: Plus },
      { key: 'c-reqs', label: 'My Requirements', icon: List, count: data.requests.filter(r => r.status === 'pending').length },
      { key: 'c-ship', label: 'Track Shipments', icon: Truck },
      { key: 'c-bills', label: 'Invoices & PODs', icon: Receipt },
      { key: 'contracts', label: 'Rate Contracts', icon: FileText },
      { key: 'analytics', label: 'Spend Analytics', icon: BarChart3 },
      { key: 'sust', label: 'Carbon Reports', icon: Leaf },
      { key: 'automations', label: 'Automations', icon: Settings },
      { key: 'terms', label: 'Terms', icon: FileText },
    ],
    vendor: [
      { key: 'v-loads', label: 'Open Enquiries', icon: Tag, count: data.loads.filter(l => l.status === 'bidding').length },
      { key: 'v-trips', label: 'My Shipments', icon: Truck, count: data.trips.filter(t => t.status === 'awaiting_vehicle').length },
      { key: 'v-pay', label: 'Payments & PODs', icon: Wallet },
      { key: 'contracts', label: 'Rate Contracts', icon: FileText },
      { key: 'automations', label: 'Automations', icon: Settings },
      { key: 'terms', label: 'Terms', icon: FileText },
    ],
    field: [
      { key: 'f-tasks', label: 'My Field Tasks', icon: List, count: data.tasks.filter(k => k.status !== 'done').length },
      { key: 'tracking', label: 'Corridor Overview', icon: MapPin },
      { key: 'terms', label: 'Safety Guidelines', icon: FileText },
    ],
  };

  const navItems = navItemsByRole[activeRole] || navItemsByRole.admin;

  const handleOpenTripDetail = (id: number) => {
    setSelectedTripId(id);
    if (activeRole === 'client') {
      setCurrentView('c-ship');
    } else if (activeRole === 'vendor') {
      setCurrentView('v-trips');
    } else {
      setCurrentView('trips');
    }
  };

  return (
    <div className="tms-root">
      <div className="tms-app">
        {/* Left TMS Fixed Sidebar */}
        <aside className="tms-side">
          <div className="tms-brand tms-brandlogo">
            <b>ChaseHorse TMS</b>
            <small>Transport & Logistics</small>
          </div>

          {/* Admin-only: preview another portal's screens */}
          {canPreview && (<div style={{ marginBottom: 12, padding: '0 8px' }}>
            <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--tms-sidemute)', display: 'block', marginBottom: 4 }}>
              PORTAL VIEW
            </label>
            <select
              value={activeRole}
              onChange={e => {
                const nextRole = e.target.value as any;
                setActiveRole(nextRole);
                const defaultView = getDefaultViewForRole(nextRole);
                setCurrentView(defaultView);
                navigate(defaultView === 'overview' ? '/tms' : `/tms/${defaultView}`);
              }}
              style={{
                width: '100%',
                padding: '5px 8px',
                fontSize: 12.5,
                borderRadius: 6,
                border: '1px solid var(--tms-line)',
                background: '#fff',
                fontWeight: 600,
              }}
            >
              <option value="admin">Platform Admin</option>
              <option value="ops">Operations Control Desk</option>
              <option value="client">Client Portal</option>
              <option value="vendor">Transporter / Vendor</option>
              <option value="field">CH Deploy Field Marshal</option>
            </select>
          </div>)}

          <div className="tms-navgrp">Navigation</div>
          <nav className="tms-nav">
            {navItems.map(item => {
              const Icon = item.icon;
              const isSelected = currentView === item.key;
              return (
                <button
                  key={item.key}
                  className={`tms-nav-item ${isSelected ? 'on' : ''}`}
                  onClick={() => {
                    setCurrentView(item.key);
                    setSelectedTripId(null);
                    navigate(item.key === 'overview' ? '/tms' : `/tms/${item.key}`);
                  }}
                >
                  <Icon size={17} className="ni" />
                  <span className="nl">{item.label}</span>
                  {item.count ? <span className="cnt">{item.count}</span> : null}
                </button>
              );
            })}
          </nav>

          <div style={{ marginTop: 'auto', paddingTop: 16, borderTop: '1px solid var(--tms-line)', fontSize: 12 }}>
            <div style={{ fontWeight: 600 }}>{user?.email || 'Logged in user'}</div>
            <div style={{ color: 'var(--tms-mute)' }}>TMS Mode: {activeRole.toUpperCase()}</div>
          </div>
        </aside>

        {/* Main Content Area */}
        <main style={{ minWidth: 0, display: 'flex', flexDirection: 'column' }}>
          {/* Top Sticky Bar */}
          <div className="tms-top">
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <div className="tms-clock">
                <span className="tms-live" />
                <span style={{ fontWeight: 600 }}>TMS Live PostgREST Database</span>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <button
                className="tms-btn s"
                style={{ minHeight: 32, fontSize: 12, padding: '4px 10px' }}
                onClick={() => refresh()}
                title="Refresh TMS Database Data"
              >
                <RefreshCw size={13} /> Sync Data
              </button>
              <span className="tms-pill tms-p-ac">Supabase Connected</span>
            </div>
          </div>

          {/* Mobile Navigation */}
          <nav className="tms-mob-nav">
            {navItems.map(item => (
              <button
                key={`mob-${item.key}`}
                className={currentView === item.key ? 'on' : ''}
                onClick={() => {
                  setCurrentView(item.key);
                  setSelectedTripId(null);
                }}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Body Render */}
          <div className={`tms-wrap ${currentView === 'tracking' ? 'full' : ''}`}>
            {loading && !data.trips.length ? (
              <div style={{ padding: 40, textAlign: 'center', color: 'var(--tms-mute)' }}>
                Loading your shipments…
              </div>
            ) : serverRole === 'pending' ? (
              <div style={{ padding: 24, background: 'var(--tms-warnsoft)', borderRadius: 12, color: 'var(--tms-ink)', lineHeight: 1.6 }}>
                <b>Your account doesn't have transport access yet.</b>
                <br />
                Clients and vendors are linked to their company by a ChaseHorse admin (TMS → Users). Field staff get CH Deploy
                tasks once an admin gives them the field role. Contact your ChaseHorse account manager.
              </div>
            ) : error ? (
              <div style={{ padding: 20, background: 'var(--tms-warnsoft)', borderRadius: 8, color: 'var(--tms-warn)' }}>
                Could not load transport data: {error}
              </div>
            ) : (
              <>
                {currentView === 'overview' && (
                  <TmsOverview
                    onNavigate={v => setCurrentView(v as NavKey)}
                    onOpenTrip={id => handleOpenTripDetail(id)}
                  />
                )}
                {currentView === 'requests' && <TmsRequests />}
                {currentView === 'procure' && <TmsProcurement />}
                {currentView === 'trips' && (
                  <TmsTrips
                    selectedTripId={selectedTripId}
                    onSelectTrip={id => setSelectedTripId(id)}
                  />
                )}
                {currentView === 'tracking' && (
                  <TmsLiveTracking onOpenTripDetail={id => handleOpenTripDetail(id)} />
                )}
                {currentView === 'docs' && <TmsPODs />}
                {currentView === 'ewb' && (
                  <TmsEwaybills onOpenTrip={id => handleOpenTripDetail(id)} />
                )}
                {currentView === 'deploy' && <TmsDeploy />}
                {currentView === 'contracts' && <TmsContracts />}
                {currentView === 'billing' && <TmsBilling />}
                {currentView === 'analytics' && <TmsAnalytics />}
                {currentView === 'sust' && <TmsSustainability />}
                {currentView === 'automations' && <TmsAutomations />}
                {currentView === 'partners' && <TmsPartners />}
                {currentView === 'users' && <TmsUsers />}
                {currentView === 'terms' && <TmsTerms />}

                {/* Client Views */}
                {currentView === 'c-home' && (
                  <TmsClientDashboard
                    onNavigate={v => setCurrentView(v as NavKey)}
                    onOpenTrip={id => handleOpenTripDetail(id)}
                  />
                )}
                {currentView === 'c-new' && (
                  <TmsClientNewReq onSuccess={() => setCurrentView('c-reqs')} />
                )}
                {currentView === 'c-reqs' && <TmsClientReqs />}
                {currentView === 'c-ship' && (
                  <TmsTrips
                    selectedTripId={selectedTripId}
                    onSelectTrip={id => setSelectedTripId(id)}
                  />
                )}
                {currentView === 'c-bills' && <TmsBilling />}

                {/* Vendor Views */}
                {currentView === 'v-loads' && <TmsVendorLoads />}
                {currentView === 'v-trips' && (
                  <TmsVendorTrips onOpenTrip={id => handleOpenTripDetail(id)} />
                )}
                {currentView === 'v-pay' && <TmsVendorPayments />}

                {/* Field Views */}
                {currentView === 'f-tasks' && <TmsFieldTasks />}
              </>
            )}
          </div>
        </main>
      </div>
    </div>
  );
};
