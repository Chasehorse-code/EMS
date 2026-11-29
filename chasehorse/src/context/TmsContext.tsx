import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  TmsDataState,
  tmsQuery,
  tmsRpc,
  TmsProfile,
} from '@/api/tmsData';
import { addCities } from '@/utils/tmsMap';
import { useAuth } from './AuthContext';
import { useRole } from './RoleContext';

export interface TmsContextType {
  data: TmsDataState;
  loading: boolean;
  error: string | null;
  activeRole: 'admin' | 'ops' | 'client' | 'vendor' | 'field';
  setActiveRole: (r: 'admin' | 'ops' | 'client' | 'vendor' | 'field') => void;
  serverRole: 'admin' | 'ops' | 'client' | 'vendor' | 'field' | 'pending';
  canPreview: boolean;
  refresh: () => Promise<void>;
  createRequirement: (params: any) => Promise<any>;
  placeQuote: (params: any) => Promise<any>;
  assignVehicle: (tripId: number, vehicleNo: string, driverName?: string, driverPhone?: string) => Promise<any>;
  verifyPod: (tripId: number) => Promise<any>;
  postUpdate: (tripId: number, text: string) => Promise<any>;
  saveContract: (params: any) => Promise<any>;
  requestAutomation: (params: any) => Promise<any>;
}

const initialDataState: TmsDataState = {
  trips: [],
  loads: [],
  quotes: [],
  bids: [],
  tasks: [],
  docs: [],
  orgs: [],
  me: null,
  notes: [],
  terms: [],
  cities: [],
  payables: [],
  invoices: [],
  ewb: [],
  requests: [],
  events: [],
  profiles: [],
  contracts: [],
  automations: [],
};

const TmsContext = createContext<TmsContextType | null>(null);

export const TmsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, profile: emsProfile } = useAuth();
  const { role: emsRole } = useRole();

  const [data, setData] = useState<TmsDataState>(initialDataState);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Authoritative role mapping from EMS database to TMS role
  const getDefaultTmsRole = useCallback((): 'admin' | 'ops' | 'client' | 'vendor' | 'field' => {
    if (emsRole === 'admin') return 'admin';
    if (emsRole === 'operations_manager' || emsRole === 'manager' || emsRole === 'operations') return 'ops';
    if (emsRole === 'customer') return 'client';
    if (emsRole === 'employee' || emsRole === 'field_worker') return 'field';
    if (emsRole === 'partner') return 'vendor';
    return 'admin';
  }, [emsRole]);

  const [activeRole, setActiveRoleState] = useState<'admin' | 'ops' | 'client' | 'vendor' | 'field'>(getDefaultTmsRole());
  const [serverRole, setServerRole] = useState<TmsContextType['serverRole']>(getDefaultTmsRole());
  const canPreview = serverRole === 'admin';

  // Only Platform Admins can switch view for previewing; other roles are strictly bound to their actual permission
  const setActiveRole = useCallback((r: 'admin' | 'ops' | 'client' | 'vendor' | 'field') => {
    if (serverRole === 'admin') setActiveRoleState(r);
  }, [serverRole]);

  useEffect(() => {
    if (emsRole) {
      const derived = getDefaultTmsRole();
      setActiveRoleState(derived);
      setServerRole(derived);
    }
  }, [emsRole, getDefaultTmsRole]);

  const loadAll = useCallback(async () => {
    // Signed out: nothing to load (TMS data is readable only by signed-in users).
    if (!user) {
      setData(initialDataState);
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      setError(null);

      // Check if user has an assigned TMS profile row
      const meRows = await tmsQuery<TmsProfile[]>('me?select=*').catch(() => []);
      const serverMe = Array.isArray(meRows) && meRows.length ? meRows[0] : null;

      // Authoritative role is rooted in verified EMS backend identity:
      const derivedRole = getDefaultTmsRole();
      const sr: TmsContextType['serverRole'] = serverMe?.role && serverMe.role !== 'pending'
        ? serverMe.role
        : derivedRole;

      setServerRole(sr);
      const effectiveRole = sr === 'admin' ? activeRole : sr;
      if (sr !== 'admin') {
        setActiveRoleState(sr);
      }

      const jobs: Record<string, Promise<any>> = {
        trips: tmsQuery('v_trips_live?select=*&order=created_at.desc'),
        tasks: tmsQuery('tasks?select=*&order=created_at.desc'),
        docs: tmsQuery('documents?select=*&order=created_at.desc'),
        notes: tmsQuery('notifications?select=*&order=created_at.desc&limit=60'),
        orgs: tmsQuery(
          'organizations?select=id,kind,name,contact_name,phone,email,gstin,address,lanes,vehicle_types,fleet_size,rating,on_time_pct,active,services,materials,city&order=name'
        ),
        terms: tmsQuery('terms_docs?select=*'),
        cities: tmsQuery('cities?select=*&order=name'),
        contracts: tmsQuery('v_contracts?select=*&order=valid_to'),
        events: tmsQuery('trip_events?select=*&order=created_at.desc&limit=400'),
        ewb: tmsQuery('v_ewaybills?select=*'),
        requests: tmsQuery('requests?select=*&order=created_at.desc'),
        invoices: tmsQuery('invoices?select=*&order=created_at.desc'),
        loads: tmsQuery(
          'loads?select=id,ref,request_id,client_id,load_type,from_city,to_city,material,weight_t,vehicle_type,pickup_at,quantity,unit,details,status,closes_at,awarded_vendor_id,created_at&order=created_at.desc'
        ),
        quotes: tmsQuery('v_quotes?select=*&order=load_id,quote_no'),
        bids: tmsQuery('bids?select=*&order=amount'),
        payables: tmsQuery('payables?select=*&order=created_at.desc'),
        automations: tmsQuery('automation_requests?select=*&order=created_at.desc'),
        profiles: tmsQuery('profiles?select=*&order=created_at'),
      };

      const keys = Object.keys(jobs);
      const settled = await Promise.allSettled(Object.values(jobs));
      const nextData: any = { ...initialDataState };

      settled.forEach((res, i) => {
        if (res.status === 'fulfilled') {
          nextData[keys[i]] = res.value || [];
        } else {
          console.warn(`[TMS] Failed loading ${keys[i]}:`, res.reason);
        }
      });

      if (nextData.cities && nextData.cities.length) {
        addCities(nextData.cities);
      }

      /* ------------------------------------------------------------- */
      /*  Tenant Isolation: Filter data strictly by actor identity    */
      /* ------------------------------------------------------------- */
      const myId = user?.id || emsProfile?.id;
      const myEmail = user?.email?.toLowerCase() || '';
      const myName = emsProfile?.displayName?.toLowerCase() || '';

      if (effectiveRole === 'client') {
        // Customers only access their own requests, shipments, documents, and invoices
        if (nextData.requests) {
          nextData.requests = nextData.requests.filter(
            (r: any) =>
              r.client_id === myId ||
              (r.contact_email && r.contact_email.toLowerCase() === myEmail) ||
              (r.client_name && myName && r.client_name.toLowerCase().includes(myName))
          );
        }

        if (nextData.trips) {
          const reqIds = new Set((nextData.requests || []).map((r: any) => r.id));
          nextData.trips = nextData.trips.filter(
            (t: any) =>
              t.client_id === myId ||
              (t.request_id && reqIds.has(t.request_id)) ||
              (t.client_name && myName && t.client_name.toLowerCase().includes(myName))
          );
        }

        if (nextData.docs) {
          const tripIds = new Set((nextData.trips || []).map((t: any) => t.id));
          nextData.docs = nextData.docs.filter((d: any) => tripIds.has(d.trip_id));
        }

        if (nextData.invoices) {
          nextData.invoices = nextData.invoices.filter(
            (i: any) =>
              i.client_id === myId ||
              (i.client_email && i.client_email.toLowerCase() === myEmail)
          );
        }

        // Never leak confidential bids, transporter payables, or platform contracts to customers
        nextData.quotes = [];
        nextData.bids = [];
        nextData.payables = [];
        nextData.contracts = [];
        nextData.automations = [];
      } else if (effectiveRole === 'vendor') {
        // Transporters / partners only see assigned trips, available open loads, and their own payables
        if (nextData.trips) {
          nextData.trips = nextData.trips.filter(
            (t: any) => t.awarded_vendor_id === myId || (t.vendor_name && myName && t.vendor_name.toLowerCase().includes(myName))
          );
        }
        if (nextData.payables) {
          nextData.payables = nextData.payables.filter((p: any) => p.vendor_id === myId);
        }
        // Partners cannot see customer invoices or administrative automations
        nextData.invoices = [];
        nextData.automations = [];
      } else if (effectiveRole === 'field') {
        // Field workers see assigned supervision tasks and active corridor status
        if (nextData.tasks) {
          nextData.tasks = nextData.tasks.filter(
            (k: any) => !k.assigned_to || k.assigned_to === myId
          );
        }
      }

      // Authoritative profile object
      const me: TmsProfile | null = serverMe
        ? { ...serverMe, role: effectiveRole as TmsProfile['role'] }
        : user
          ? {
              id: user.id,
              email: user.email || '',
              full_name: emsProfile?.displayName || user.email?.split('@')[0] || 'Chasehorse user',
              role: effectiveRole as TmsProfile['role'],
              org_id: null,
              base_city: null,
              status: 'active',
              created_at: new Date().toISOString(),
            }
          : null;

      nextData.me = me;
      setData(nextData);
    } catch (err: any) {
      console.error('[TMS] Error loading data:', err);
      setError(err?.message || 'Failed to connect to TMS database');
    } finally {
      setLoading(false);
    }
  }, [user, emsProfile, activeRole, getDefaultTmsRole]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Actions
  const createRequirement = async (params: any) => {
    const res = await tmsRpc('create_requirement', params);
    await loadAll();
    return res;
  };

  const placeQuote = async (params: any) => {
    const res = await tmsRpc('place_quote', params);
    await loadAll();
    return res;
  };

  const assignVehicle = async (tripId: number, vehicleNo: string, driverName?: string, driverPhone?: string) => {
    const res = await tmsRpc('assign_vehicle', {
      p_trip: tripId,
      p_vehicle_no: vehicleNo,
      p_driver_name: driverName || '',
      p_driver_phone: driverPhone || '',
    });
    await loadAll();
    return res;
  };

  const verifyPod = async (tripId: number) => {
    const res = await tmsRpc('verify_pod', { p_trip: tripId });
    await loadAll();
    return res;
  };

  const postUpdate = async (tripId: number, text: string) => {
    const res = await tmsRpc('post_update', { p_trip: tripId, p_text: text });
    await loadAll();
    return res;
  };

  const saveContract = async (params: any) => {
    const res = await tmsRpc('save_contract', params);
    await loadAll();
    return res;
  };

  const requestAutomation = async (params: any) => {
    const res = await tmsRpc('request_automation', params);
    await loadAll();
    return res;
  };

  return (
    <TmsContext.Provider
      value={{
        data,
        loading,
        error,
        activeRole,
        setActiveRole,
        serverRole,
        canPreview,
        refresh: loadAll,
        createRequirement,
        placeQuote,
        assignVehicle,
        verifyPod,
        postUpdate,
        saveContract,
        requestAutomation,
      }}
    >
      {children}
    </TmsContext.Provider>
  );
};

export const useTms = (): TmsContextType => {
  const ctx = useContext(TmsContext);
  if (!ctx) {
    throw new Error('useTms must be used within a TmsProvider');
  }
  return ctx;
};
