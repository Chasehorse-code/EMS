import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTms } from '@/context/TmsContext';
import { RefreshCw, Radio } from 'lucide-react';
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
  const { data, loading, error, activeRole, refresh } = useTms();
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

  // Sync route URL to active subpage view
  useEffect(() => {
    const fullPath = location.pathname.toLowerCase();
    const p = fullPath.replace(/^\/tms\/?/, '');

    if (fullPath.includes('/book-truck') || fullPath.includes('/tms/book') || p === 'book' || p === 'c-new') {
      setCurrentView('c-new');
    } else if (fullPath.includes('/transport-requests') || (p === 'requests' && activeRole === 'client') || p === 'c-reqs') {
      setCurrentView('c-reqs');
    } else if (fullPath.includes('/customer/shipments') || p === 'c-ship') {
      setCurrentView('c-ship');
    } else if (fullPath.includes('/customer/documents') || fullPath.includes('/tms/pods') || p === 'pods' || p === 'docs') {
      setCurrentView('docs');
    } else if (fullPath.includes('/customer/invoices') || p === 'c-bills') {
      setCurrentView('c-bills');
    } else if (fullPath.includes('/partner/dashboard') || fullPath.includes('/partner/enquiries') || p === 'v-loads') {
      setCurrentView('v-loads');
    } else if (fullPath.includes('/partner/shipments') || fullPath.includes('/partner/vehicles') || fullPath.includes('/partner/drivers') || p === 'v-trips') {
      setCurrentView('v-trips');
    } else if (fullPath.includes('/partner/payments') || p === 'v-pay') {
      setCurrentView('v-pay');
    } else if (fullPath.includes('/employee/transport')) {
      setCurrentView('f-tasks');
    } else if (fullPath.includes('/finance') || p === 'billing') {
      setCurrentView('billing');
    } else if (p === 'live' || p === 'tracking') {
      setCurrentView('tracking');
    } else if (p === 'procurement' || p === 'procure') {
      setCurrentView('procure');
    } else if (p === 'trips' || p === 'shipments') {
      setCurrentView('trips');
    } else if (p === 'requests') {
      setCurrentView('requests');
    } else if (p === 'ewaybills' || p === 'ewb') {
      setCurrentView('ewb');
    } else if (p === 'deploy') {
      setCurrentView('deploy');
    } else if (p === 'contracts') {
      setCurrentView('contracts');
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
      setCurrentView('c-home');
    } else if (p === 'vendor') {
      setCurrentView('v-loads');
    } else if (p === 'field') {
      setCurrentView('f-tasks');
    } else if (!p || p === 'overview') {
      setCurrentView(getDefaultViewForRole(activeRole));
    }
  }, [location.pathname, activeRole]);

  const handleOpenTripDetail = (id: number) => {
    setSelectedTripId(id);
    if (activeRole === 'client') {
      navigate('/customer/shipments');
    } else if (activeRole === 'vendor') {
      setCurrentView('v-trips');
    } else {
      navigate('/tms/shipments');
    }
  };

  return (
    <div className="tms-unified-container" style={{ width: '100%', minHeight: '100%', display: 'flex', flexDirection: 'column' }}>
      {/* Contextual TMS Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0.85rem 1.5rem',
          background: 'var(--surface, #FFFFFF)',
          borderBottom: '1px solid var(--border, #DDD8CC)',
          marginBottom: '1.25rem',
          borderRadius: '12px',
          boxShadow: '0 1px 3px rgba(0, 0, 0, 0.04)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '0.8125rem',
              fontWeight: 700,
              color: '#D9531E',
              backgroundColor: 'rgba(217, 83, 30, 0.08)',
              padding: '4px 10px',
              borderRadius: '6px',
              letterSpacing: '0.02em',
            }}
          >
            <Radio size={13} className="animate-pulse" />
            LIVE TRANSPORT DESK
          </span>
          <span style={{ fontSize: '0.8125rem', color: 'var(--muted, #5E5B53)' }}>
            Supabase PostgREST Connected
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button
            type="button"
            onClick={() => refresh()}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '0.75rem',
              fontWeight: 600,
              padding: '6px 12px',
              borderRadius: '6px',
              border: '1px solid var(--border, #DDD8CC)',
              background: 'var(--surface-elevated, #FBFAF7)',
              color: 'var(--ink, #151515)',
              cursor: 'pointer',
              transition: 'all 150ms ease',
            }}
            title="Sync latest live records"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            <span>Sync Data</span>
          </button>
        </div>
      </div>

      {/* Main View Area */}
      <div className={`tms-wrap ${currentView === 'tracking' ? 'full' : ''}`} style={{ flex: 1, minWidth: 0 }}>
        {loading && !data.trips.length ? (
          <div style={{ padding: 60, textAlign: 'center', color: 'var(--muted, #5E5B53)' }}>
            <RefreshCw size={24} className="animate-spin" style={{ margin: '0 auto 12px auto', display: 'block', color: '#D9531E' }} />
            Synchronizing transport intelligence…
          </div>
        ) : error ? (
          <div style={{ padding: 20, background: '#FDF2F0', borderRadius: 8, color: '#B04A3A', border: '1px solid #B04A3A' }}>
            Could not load transport data: {error}
          </div>
        ) : (
          <>
            {currentView === 'overview' && (
              <TmsOverview
                onNavigate={v => navigate(`/tms/${v}`)}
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

            {/* Client / Customer Views */}
            {currentView === 'c-home' && (
              <TmsClientDashboard
                onNavigate={v => navigate(v === 'c-new' ? '/tms/book' : `/tms/${v}`)}
                onOpenTrip={id => handleOpenTripDetail(id)}
              />
            )}
            {currentView === 'c-new' && (
              <TmsClientNewReq onSuccess={() => navigate('/tms/requests')} />
            )}
            {currentView === 'c-reqs' && <TmsClientReqs />}
            {currentView === 'c-ship' && (
              <TmsTrips
                selectedTripId={selectedTripId}
                onSelectTrip={id => setSelectedTripId(id)}
              />
            )}
            {currentView === 'c-bills' && <TmsBilling />}

            {/* Vendor / Transporter Views */}
            {currentView === 'v-loads' && <TmsVendorLoads />}
            {currentView === 'v-trips' && (
              <TmsVendorTrips onOpenTrip={id => handleOpenTripDetail(id)} />
            )}
            {currentView === 'v-pay' && <TmsVendorPayments />}

            {/* Field Supervision Views */}
            {currentView === 'f-tasks' && <TmsFieldTasks />}
          </>
        )}
      </div>
    </div>
  );
};
