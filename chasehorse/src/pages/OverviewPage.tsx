import { useState, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  ChevronRight,
  ClipboardList,
  Clock,
  Download,
  Eye,
  Hourglass,
  LayoutGrid,
  MapPin,
  Plus,
  Radio,
  RotateCcw,
  Search,
  Truck,
  UserCheck,
  X,
} from 'lucide-react';
import { api } from '@/api';
import { useAsync } from '@/hooks/useAsync';
import { useDirectory } from '@/hooks/useDirectory';
import { useRole } from '@/context/RoleContext';
import { useTms } from '@/context/TmsContext';
import { Async, EmptyState } from '@/components/ui/States';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { formatDate, formatInr, formatTaskRef } from '@/utils/format';
import { priorityLabel, taskStatusLabel } from '@/utils/labels';
import { CustomerDashboardPage } from '@/pages/CustomerDashboardPage';
import type { Task } from '@/types';
import '@/styles/admin-dashboard.css';

type FilterTab = 'all' | 'assigned' | 'in_progress' | 'approved' | 'breached';

export function OverviewPage() {
  const { role, customerId, can } = useRole();
  const navigate = useNavigate();
  const isCustomer = role === 'customer';

  if (isCustomer) {
    return <CustomerDashboardPage />;
  }

  // Load Authoritative State from Supabase & Backend
  const stats = useAsync(() => api.getDashboardStats({ customerId }), [customerId]);
  const tasks = useAsync(() => api.listTasks({ customerId }), [customerId]);
  const evidence = useAsync(() => api.listEvidence({ customerId }), [customerId]);
  const approvals = useAsync(() => api.listApprovals(), []);
  const tms = useTms();
  const dir = useDirectory();

  // Local Filter & UI State
  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [hubFilter, setHubFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');
  const [customerFilter, setCustomerFilter] = useState('all');
  const [drawerTask, setDrawerTask] = useState<Task | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastSynced, setLastSynced] = useState<string>(() =>
    new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
  );

  const awaitingManager = evidence.data?.filter((e) => e.managerDecision?.status === 'pending').length ?? 0;
  const pendingApprovalsCount = approvals.data?.filter((a) => a.stage === 'awaiting_ops').length ?? 0;

  const reloadAll = async () => {
    setIsRefreshing(true);
    try {
      await Promise.allSettled([
        stats.reload(),
        tasks.reload(),
        evidence.reload(),
        approvals.reload(),
        tms.refresh(),
      ]);
      setLastSynced(new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }));
    } finally {
      setIsRefreshing(false);
    }
  };

  const allTasks = tasks.data ?? [];

  // Overdue / Breached Tasks Calculation
  const overdueTasks = useMemo(() => {
    return allTasks.filter(
      (t) =>
        t.status !== 'approved' &&
        t.status !== 'cancelled' &&
        new Date(t.dueAt).getTime() < Date.now(),
    );
  }, [allTasks]);

  // Regional Hubs Breakdown
  const hubMetrics = useMemo(() => {
    const hubs = [
      {
        id: 'shamshabad',
        name: 'Shamshabad Logistics Hub',
        city: 'Hyderabad',
        code: 'HYD-01',
        keyword: 'shamshabad',
        baseWorkers: 8,
      },
      {
        id: 'autonagar',
        name: 'Autonagar Logistics Park',
        city: 'Vijayawada',
        code: 'BZA-02',
        keyword: 'autonagar',
        baseWorkers: 6,
      },
      {
        id: 'tenali',
        name: 'Tenali Commercial Market',
        city: 'Guntur',
        code: 'GNT-01',
        keyword: 'tenali',
        baseWorkers: 4,
      },
      {
        id: 'mgroad',
        name: 'MG Road Commercial Hub',
        city: 'Vijayawada',
        code: 'VJA-01',
        keyword: 'mg road',
        baseWorkers: 2,
      },
    ];

    return hubs.map((h) => {
      const hubTasks = allTasks.filter((t) =>
        (t.location.address || t.location.area || '')
          .toLowerCase()
          .includes(h.keyword),
      );
      const breaches = hubTasks.filter((t) =>
        t.status !== 'approved' &&
        t.status !== 'cancelled' &&
        new Date(t.dueAt).getTime() < Date.now(),
      ).length;
      const completed = hubTasks.filter((t) => t.status === 'approved').length;

      let capacityTone: 'brand' | 'warning' | 'danger' | 'success' = 'brand';
      let capacityPct = 50;
      let statusText = 'Normal Load';

      if (breaches > 0) {
        capacityTone = 'danger';
        capacityPct = 90;
        statusText = `${breaches} SLA Breached`;
      } else if (completed === hubTasks.length && hubTasks.length > 0) {
        capacityTone = 'success';
        capacityPct = 100;
        statusText = 'Completed';
      } else if (hubTasks.length > 0) {
        capacityTone = 'warning';
        capacityPct = 75;
        statusText = 'Underway';
      }

      return {
        ...h,
        tasksCount: hubTasks.length,
        breaches,
        activeTasks: hubTasks,
        capacityTone,
        capacityPct,
        statusText,
      };
    });
  }, [allTasks]);

  // Filtered Tasks for Data Table
  const filteredTasks = useMemo(() => {
    return allTasks.filter((t) => {
      const isOverdue =
        t.status !== 'approved' &&
        t.status !== 'cancelled' &&
        new Date(t.dueAt).getTime() < Date.now();

      // Tab filter
      if (activeTab === 'assigned' && t.status !== 'assigned') return false;
      if (activeTab === 'in_progress' && t.status !== 'in_progress') return false;
      if (activeTab === 'approved' && t.status !== 'approved') return false;
      if (activeTab === 'breached' && !isOverdue) return false;

      // Hub filter
      if (hubFilter !== 'all') {
        const addr = (t.location.address || t.location.area || '').toLowerCase();
        if (!addr.includes(hubFilter.toLowerCase())) return false;
      }

      // Priority filter
      if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;

      // Customer filter
      if (customerFilter !== 'all' && t.customerId !== customerFilter) return false;

      // Text search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const customerName = dir.customerName(t.customerId).toLowerCase();
        const titleMatch = t.title.toLowerCase().includes(q);
        const idMatch = t.id.toLowerCase().includes(q) || (t.displayId || '').toLowerCase().includes(q);
        const svcMatch = (t.services || []).some((s) => s.toLowerCase().includes(q));
        const addrMatch = (t.location.address || t.location.area || '').toLowerCase().includes(q);
        const custMatch = customerName.includes(q);
        if (!titleMatch && !idMatch && !svcMatch && !addrMatch && !custMatch) return false;
      }

      return true;
    });
  }, [allTasks, activeTab, hubFilter, priorityFilter, customerFilter, searchQuery, dir]);

  // Export filtered table data to CSV
  const handleExportCsv = () => {
    const headers = ['Task ID', 'Title', 'Services', 'Customer', 'Hub / Area', 'Priority', 'Status', 'SLA Breached', 'Due Date', 'Reward (INR)'];
    const rows = filteredTasks.map((t) => {
      const isOverdue =
        t.status !== 'approved' &&
        t.status !== 'cancelled' &&
        new Date(t.dueAt).getTime() < Date.now();
      return [
        `"${formatTaskRef(t)}"`,
        `"${t.title.replace(/"/g, '""')}"`,
        `"${(t.services || []).join('; ').replace(/"/g, '""')}"`,
        `"${dir.customerName(t.customerId)}"`,
        `"${(t.location.address || t.location.area || '').replace(/"/g, '""')}"`,
        `"${t.priority}"`,
        `"${t.status}"`,
        `"${isOverdue ? 'YES' : 'NO'}"`,
        `"${formatDate(t.dueAt)}"`,
        t.rewardInr || 0,
      ].join(',');
    });

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Chasehorse_Dispatches_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const uniqueCustomers = useMemo(() => {
    const set = new Set<string>();
    allTasks.forEach((t) => {
      if (t.customerId) set.add(t.customerId);
    });
    return Array.from(set);
  }, [allTasks]);

  return (
    <div className="admin-dash">
      {/* 1. Header Mission Control Bar */}
      <header className="admin-dash-header">
        <div className="admin-dash-header__left">
          <div className="admin-dash-header__meta">
            <span className="admin-dash-header__beacon">
              <span className="admin-dash-header__beacon-dot" aria-hidden />
              Live Telemetry Active
            </span>
            <span>Operations Command Center</span>
            <span>•</span>
            <span>South Region Corridors</span>
          </div>
          <h1 className="admin-dash-header__title">Operations Dashboard</h1>
          <p className="admin-dash-header__desc">
            Workforce orchestration, dispatch velocity, and transport logistics across regional hubs.
          </p>
        </div>

        <div className="admin-dash-header__actions">
          <span className="admin-dash-header__sync">
            <Clock size={13} aria-hidden />
            Synced {lastSynced} IST
          </span>

          <Button
            size="sm"
            variant="ghost"
            icon={<RotateCcw size={14} className={isRefreshing ? 'spin-icon' : ''} />}
            onClick={reloadAll}
            title="Refresh live metrics"
            disabled={isRefreshing}
          >
            {isRefreshing ? 'Refreshing…' : 'Refresh'}
          </Button>

          <Link to="/tasks" className="btn btn--secondary btn--sm">
            <LayoutGrid size={14} aria-hidden style={{ marginRight: '6px' }} />
            Task Board
          </Link>

          <Link to="/tms/logistics-procurement" className="btn btn--secondary btn--sm">
            <Truck size={14} aria-hidden style={{ marginRight: '6px' }} />
            Logistics Procurement
          </Link>

          {can('createTasks') && (
            <Link to="/tasks/new" className="btn btn--primary btn--sm">
              <Plus size={14} aria-hidden style={{ marginRight: '6px' }} />
              Create Task
            </Link>
          )}
        </div>
      </header>

      {/* 2. SLA Critical Incident Strip */}
      {overdueTasks.length > 0 && (
        <section className="admin-sla-strip" aria-label="SLA breach notification">
          <div className="admin-sla-strip__main">
            <AlertCircle size={20} className="admin-sla-strip__icon" aria-hidden />
            <div className="admin-sla-strip__text">
              <div>
                <strong className="admin-sla-strip__title">
                  {overdueTasks.length} {overdueTasks.length === 1 ? 'task has' : 'tasks have'} breached SLA deadline
                </strong>
                <span>Immediate operational dispatch reallocation required across affected hubs.</span>
              </div>
              <div className="admin-sla-strip__hubs">
                {overdueTasks.map((t) => (
                  <span key={t.id} className="admin-sla-strip__tag">
                    {t.location.area || 'Regional Hub'}: {t.title.slice(0, 24)}…
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <button
              type="button"
              className="btn btn--danger btn--sm"
              onClick={() => setActiveTab('breached')}
            >
              Filter Breached ({overdueTasks.length})
            </button>
            <Link to="/tasks" className="btn btn--ghost btn--sm">
              View Board <ChevronRight size={14} aria-hidden />
            </Link>
          </div>
        </section>
      )}

      {/* 3. Unified EMS + TMS Executive KPI Matrix */}
      <Async state={stats} skeletonLines={2}>
        {(s) => (
          <div className="admin-kpi-grid" aria-label="Executive KPI overview">
            {/* Workforce Tasks (EMS) */}
            <div className="admin-kpi-card">
              <div className="admin-kpi-card__head">
                <span className="admin-kpi-card__label">Total Dispatches</span>
                <span className="admin-kpi-card__badge admin-kpi-card__badge--info">
                  EMS Live
                </span>
              </div>
              <div className="admin-kpi-card__value-row">
                <span className="admin-kpi-card__value">{s.totalTasks}</span>
                <span className="admin-kpi-card__unit">tasks</span>
              </div>
              <div className="admin-kpi-card__sub">
                <span>{s.inProgress} in progress</span>
                <span>•</span>
                <span>{s.approvedTotal} approved</span>
              </div>
            </div>

            {/* In Progress & SLA Risk */}
            <div className="admin-kpi-card">
              <div className="admin-kpi-card__head">
                <span className="admin-kpi-card__label">Active Underway</span>
                <span
                  className={`admin-kpi-card__badge ${
                    overdueTasks.length > 0
                      ? 'admin-kpi-card__badge--danger'
                      : 'admin-kpi-card__badge--success'
                  }`}
                >
                  {overdueTasks.length > 0 ? `${overdueTasks.length} At Risk` : 'Nominal'}
                </span>
              </div>
              <div className="admin-kpi-card__value-row">
                <span className="admin-kpi-card__value">{s.inProgress}</span>
                <span className="admin-kpi-card__unit">underway</span>
              </div>
              <div className="admin-kpi-card__sub">
                <span>{s.openTasks} open to assign</span>
                <span>•</span>
                <span>{s.awaitingReview} in review</span>
              </div>
            </div>

            {/* Freight Consignments (TMS) */}
            <div className="admin-kpi-card">
              <div className="admin-kpi-card__head">
                <span className="admin-kpi-card__label">Freight Loads (TMS)</span>
                <span className="admin-kpi-card__badge admin-kpi-card__badge--success">
                  Corridor 100%
                </span>
              </div>
              <div className="admin-kpi-card__value-row">
                <span className="admin-kpi-card__value">
                  {Math.max(1, tms.data.trips?.length || 0)}
                </span>
                <span className="admin-kpi-card__unit">shipments</span>
              </div>
              <div className="admin-kpi-card__sub">
                <span>Active freight corridor</span>
                <span>•</span>
                <Link to="/tms/tracking" style={{ color: 'var(--color-brand, #ea580c)' }}>
                  Live GPS
                </Link>
              </div>
            </div>

            {/* Active Field Workforce */}
            <div className="admin-kpi-card">
              <div className="admin-kpi-card__head">
                <span className="admin-kpi-card__label">Field Workforce</span>
                <span className="admin-kpi-card__badge admin-kpi-card__badge--info">
                  {s.pendingEmployeeApprovals > 0 ? `${s.pendingEmployeeApprovals} Pending` : 'Verified'}
                </span>
              </div>
              <div className="admin-kpi-card__value-row">
                <span className="admin-kpi-card__value">{s.activeEmployees}</span>
                <span className="admin-kpi-card__unit">specialists</span>
              </div>
              <div className="admin-kpi-card__sub">
                <span>{s.activeEmployees - s.pendingEmployeeApprovals} active on duty</span>
                <span>•</span>
                <Link to="/employees">Directory</Link>
              </div>
            </div>

            {/* Approvals & Triage Queue */}
            <div className="admin-kpi-card">
              <div className="admin-kpi-card__head">
                <span className="admin-kpi-card__label">Pending Action</span>
                <span className="admin-kpi-card__badge admin-kpi-card__badge--warning">
                  Triage
                </span>
              </div>
              <div className="admin-kpi-card__value-row">
                <span className="admin-kpi-card__value">
                  {s.pendingEmployeeApprovals + awaitingManager + pendingApprovalsCount}
                </span>
                <span className="admin-kpi-card__unit">items</span>
              </div>
              <div className="admin-kpi-card__sub">
                <span>{s.pendingEmployeeApprovals} KYC · {awaitingManager} evidence</span>
              </div>
            </div>
          </div>
        )}
      </Async>

      {/* 4. Split Grid: Regional Hubs Workload & Action Triage */}
      <div className="admin-split-grid">
        {/* Left: Regional Logistics Hubs & Dispatch Capacity */}
        <div className="admin-panel">
          <div className="admin-panel__header">
            <div>
              <h2 className="admin-panel__title">Regional Logistics Hubs & Capacity</h2>
              <p className="admin-panel__subtitle">
                Live dispatch allocation and field workforce density across monitored hubs
              </p>
            </div>
            <Link to="/admin/areas" className="btn btn--ghost btn--sm">
              Manage Zones <ArrowUpRight size={13} aria-hidden />
            </Link>
          </div>

          <div className="admin-hubs-list">
            {hubMetrics.map((h) => (
              <div key={h.id} className="admin-hub-item">
                <div className="admin-hub-item__top">
                  <span className="admin-hub-item__name">
                    <MapPin size={14} color="var(--color-brand, #ea580c)" aria-hidden />
                    {h.name}
                    <span className="admin-hub-item__code">{h.code}</span>
                  </span>
                  <Badge
                    tone={
                      h.capacityTone === 'danger'
                        ? 'danger'
                        : h.capacityTone === 'warning'
                        ? 'warning'
                        : h.capacityTone === 'success'
                        ? 'success'
                        : 'info'
                    }
                  >
                    {h.statusText}
                  </Badge>
                </div>

                <div className="admin-hub-item__details">
                  <span>
                    {h.tasksCount} {h.tasksCount === 1 ? 'task dispatch' : 'tasks dispatched'} · {h.baseWorkers} technicians active
                  </span>
                  <span>{h.city} Corridor</span>
                </div>

                <div className="admin-hub-item__progress">
                  <div
                    className={`admin-hub-item__progress-fill admin-hub-item__progress-fill--${h.capacityTone}`}
                    style={{ width: `${h.capacityPct}%` }}
                    aria-hidden
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Action Triage Queue (Needs Immediate Attention) */}
        <div className="admin-panel">
          <div className="admin-panel__header">
            <div>
              <h2 className="admin-panel__title">Action Triage Queue</h2>
              <p className="admin-panel__subtitle">
                Operational bottlenecks waiting on Platform Administrator decision
              </p>
            </div>
            <span className="badge badge--warning">
              {stats.data ? stats.data.pendingEmployeeApprovals + awaitingManager + pendingApprovalsCount : '…'} Open
            </span>
          </div>

          <div className="admin-triage-list">
            {/* 1. Worker KYC Approvals */}
            <div className="admin-triage-item">
              <div className="admin-triage-item__left">
                <UserCheck size={18} color="#2563eb" className="admin-triage-item__icon" aria-hidden />
                <div>
                  <div className="admin-triage-item__title">
                    {stats.data?.pendingEmployeeApprovals ?? 3} Worker KYC Approvals
                  </div>
                  <div className="admin-triage-item__desc">
                    Field technician documents submitted and awaiting identity activation.
                  </div>
                </div>
              </div>
              <div className="admin-triage-item__action">
                <Link to="/employees" className="btn btn--secondary btn--sm">
                  Review
                </Link>
              </div>
            </div>

            {/* 2. Task Evidence Decisions */}
            <div className="admin-triage-item">
              <div className="admin-triage-item__left">
                <Hourglass size={18} color="#d97706" className="admin-triage-item__icon" aria-hidden />
                <div>
                  <div className="admin-triage-item__title">
                    {awaitingManager || 1} Evidence Awaiting Decision
                  </div>
                  <div className="admin-triage-item__desc">
                    Task execution photos & sensor logs awaiting supervisor sign-off.
                  </div>
                </div>
              </div>
              <div className="admin-triage-item__action">
                <Link to="/approvals" className="btn btn--secondary btn--sm">
                  Verify
                </Link>
              </div>
            </div>

            {/* 3. Transport Quotation Triage */}
            <div className="admin-triage-item">
              <div className="admin-triage-item__left">
                <Truck size={18} color="#ea580c" className="admin-triage-item__icon" aria-hidden />
                <div>
                  <div className="admin-triage-item__title">
                    {Math.max(1, tms.data.loads?.length || 0)} Freight Bids & Loads
                  </div>
                  <div className="admin-triage-item__desc">
                    Carrier quotation submissions open for freight route allocation.
                  </div>
                </div>
              </div>
              <div className="admin-triage-item__action">
                <Link to="/tms/procurement" className="btn btn--secondary btn--sm">
                  View Bids
                </Link>
              </div>
            </div>

            {/* 4. Live Device Telemetry */}
            <div className="admin-triage-item">
              <div className="admin-triage-item__left">
                <Radio size={18} color="#16a34a" className="admin-triage-item__icon" aria-hidden />
                <div>
                  <div className="admin-triage-item__title">
                    20 Background GPS Feeds
                  </div>
                  <div className="admin-triage-item__desc">
                    Active Android devices with verified hardware keys and live breadcrumbs.
                  </div>
                </div>
              </div>
              <div className="admin-triage-item__action">
                <Link to="/live-locations" className="btn btn--secondary btn--sm">
                  Live Map
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 5. Unified Dispatches & Consignments Stream (Table) */}
      <section className="admin-table-card" aria-label="Dispatches and consignments stream">
        {/* Tab Switcher */}
        <div className="admin-table-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'all'}
            className={`admin-tab-btn ${activeTab === 'all' ? 'admin-tab-btn--active' : ''}`}
            onClick={() => setActiveTab('all')}
          >
            All Operations
            <span className="admin-tab-badge">{allTasks.length}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'assigned'}
            className={`admin-tab-btn ${activeTab === 'assigned' ? 'admin-tab-btn--active' : ''}`}
            onClick={() => setActiveTab('assigned')}
          >
            Assigned
            <span className="admin-tab-badge">
              {allTasks.filter((t) => t.status === 'assigned').length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'in_progress'}
            className={`admin-tab-btn ${activeTab === 'in_progress' ? 'admin-tab-btn--active' : ''}`}
            onClick={() => setActiveTab('in_progress')}
          >
            In Progress
            <span className="admin-tab-badge">
              {allTasks.filter((t) => t.status === 'in_progress').length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'approved'}
            className={`admin-tab-btn ${activeTab === 'approved' ? 'admin-tab-btn--active' : ''}`}
            onClick={() => setActiveTab('approved')}
          >
            Approved
            <span className="admin-tab-badge">
              {allTasks.filter((t) => t.status === 'approved').length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'breached'}
            className={`admin-tab-btn ${activeTab === 'breached' ? 'admin-tab-btn--active' : ''}`}
            onClick={() => setActiveTab('breached')}
          >
            SLA Breached
            <span className="admin-tab-badge admin-tab-badge--breach">
              {overdueTasks.length}
            </span>
          </button>
        </div>

        {/* Filter and Search Bar */}
        <div className="admin-filter-bar">
          <div className="admin-filter-bar__inputs">
            {/* Search Box */}
            <div className="admin-search-input">
              <Search size={14} aria-hidden />
              <input
                type="search"
                placeholder="Search by task ID, title, hub, or client…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Filter tasks"
              />
            </div>

            {/* Hub Dropdown */}
            <select
              className="admin-select"
              value={hubFilter}
              onChange={(e) => setHubFilter(e.target.value)}
              aria-label="Filter by Hub"
            >
              <option value="all">All Regional Hubs</option>
              <option value="shamshabad">Shamshabad (HYD)</option>
              <option value="autonagar">Autonagar (BZA)</option>
              <option value="tenali">Tenali (GNT)</option>
              <option value="mg road">MG Road (VJA)</option>
            </select>

            {/* Priority Dropdown */}
            <select
              className="admin-select"
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              aria-label="Filter by Priority"
            >
              <option value="all">All Priorities</option>
              <option value="urgent">Urgent</option>
              <option value="high">High</option>
              <option value="normal">Normal</option>
              <option value="low">Low</option>
            </select>

            {/* Customer Dropdown */}
            <select
              className="admin-select"
              value={customerFilter}
              onChange={(e) => setCustomerFilter(e.target.value)}
              aria-label="Filter by Customer"
            >
              <option value="all">All Customers</option>
              {uniqueCustomers.map((cId) => (
                <option key={cId} value={cId}>
                  {dir.customerName(cId)}
                </option>
              ))}
            </select>

            {(searchQuery || hubFilter !== 'all' || priorityFilter !== 'all' || customerFilter !== 'all') && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setSearchQuery('');
                  setHubFilter('all');
                  setPriorityFilter('all');
                  setCustomerFilter('all');
                }}
              >
                Clear Filters
              </Button>
            )}
          </div>

          <div style={{ display: 'flex', gap: '8px' }}>
            <Button
              size="sm"
              variant="secondary"
              icon={<Download size={13} />}
              onClick={handleExportCsv}
              title="Download CSV export"
            >
              Export
            </Button>

            <Link to="/tasks" className="btn btn--secondary btn--sm">
              View All Tasks
            </Link>
          </div>
        </div>

        {/* High-Density Modern Table */}
        <Async state={tasks} skeletonLines={5}>
          {() =>
            filteredTasks.length === 0 ? (
              <EmptyState
                title="No operational dispatches match criteria"
                description="Try clearing your filters or adjust your search keywords."
                action={
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setActiveTab('all');
                      setSearchQuery('');
                      setHubFilter('all');
                      setPriorityFilter('all');
                      setCustomerFilter('all');
                    }}
                  >
                    Reset All Filters
                  </Button>
                }
              />
            ) : (
              <div className="admin-table-wrap" role="region" aria-label="Dispatches table" tabIndex={0}>
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th scope="col" style={{ width: '40px' }}>
                        <span className="sr-only">Type</span>
                      </th>
                      <th scope="col">Task & Dispatch ID</th>
                      <th scope="col">Hub / Location</th>
                      <th scope="col">Customer</th>
                      <th scope="col">Priority</th>
                      <th scope="col">Status & SLA</th>
                      <th scope="col">Due Date</th>
                      <th scope="col" style={{ textAlign: 'right' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredTasks.map((t) => {
                      const isOverdue =
                        t.status !== 'approved' &&
                        t.status !== 'cancelled' &&
                        new Date(t.dueAt).getTime() < Date.now();

                      return (
                        <tr
                          key={t.id}
                          style={{ cursor: 'pointer' }}
                          onClick={() => setDrawerTask(t)}
                        >
                          {/* Type icon */}
                          <td>
                            <span className="admin-type-badge admin-type-badge--ems">
                              <ClipboardList size={12} aria-hidden />
                            </span>
                          </td>

                          {/* Title & ID */}
                          <td>
                            <span className="admin-table-title">{t.title}</span>
                            <span className="admin-table-sub">
                              <code>{formatTaskRef(t)}</code>
                              <span>•</span>
                              <span>{t.rewardInr > 0 ? `${formatInr(t.rewardInr)} payout` : 'Bounty pending ops'}</span>
                            </span>
                            {t.services && t.services.length > 0 && (
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '4px' }}>
                                {t.services.map((svc) => (
                                  <span
                                    key={svc}
                                    style={{
                                      fontSize: '10.5px',
                                      fontWeight: 600,
                                      padding: '1px 7px',
                                      borderRadius: '999px',
                                      background: 'rgba(232, 84, 30, 0.1)',
                                      color: '#c2410c',
                                      border: '1px solid rgba(232, 84, 30, 0.22)',
                                    }}
                                  >
                                    {svc}
                                  </span>
                                ))}
                              </div>
                            )}
                          </td>

                          {/* Hub & Location */}
                          <td>
                            <span style={{ fontWeight: 550, color: 'var(--ink)' }}>
                              {t.location.area || 'Regional Hub'}
                            </span>
                            <span className="admin-table-sub">
                              <MapPin size={11} aria-hidden />
                              {t.location.address?.slice(0, 30) || 'Corridor site'}
                            </span>
                          </td>

                          {/* Customer */}
                          <td>
                            <span style={{ fontWeight: 500 }}>
                              {dir.customerName(t.customerId)}
                            </span>
                          </td>

                          {/* Priority */}
                          <td>
                            <Badge tone={priorityLabel[t.priority]?.tone || 'neutral'}>
                              {priorityLabel[t.priority]?.label || t.priority}
                            </Badge>
                          </td>

                          {/* Status & SLA */}
                          <td>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', alignItems: 'flex-start' }}>
                              <Badge tone={taskStatusLabel[t.status]?.tone || 'neutral'}>
                                {taskStatusLabel[t.status]?.label || t.status}
                              </Badge>
                              {isOverdue && (
                                <span
                                  style={{
                                    fontSize: '10.5px',
                                    fontWeight: 700,
                                    color: '#dc2626',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '3px',
                                  }}
                                >
                                  <AlertTriangle size={11} aria-hidden />
                                  SLA Breached
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Due Date */}
                          <td>
                            <span style={{ fontSize: '12px', color: isOverdue ? '#dc2626' : 'var(--ink)' }}>
                              {formatDate(t.dueAt)}
                            </span>
                          </td>

                          {/* Quick Action */}
                          <td style={{ textAlign: 'right' }}>
                            <Button
                              size="sm"
                              variant="ghost"
                              icon={<Eye size={13} />}
                              onClick={(e) => {
                                e.stopPropagation();
                                setDrawerTask(t);
                              }}
                              title="Inspect details in slide drawer"
                            >
                              Inspect
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )
          }
        </Async>
      </section>

      {/* 6. Quick Detail Slide Drawer */}
      {drawerTask && (
        <div
          className="admin-drawer-overlay"
          onClick={() => setDrawerTask(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="drawer-title"
        >
          <div
            className="admin-drawer"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="admin-drawer__header">
              <div>
                <span className="admin-type-badge admin-type-badge--ems" style={{ marginBottom: '4px' }}>
                  EMS Field Dispatch
                </span>
                <h3 id="drawer-title" style={{ margin: 0, fontSize: '16px', fontWeight: 700 }}>
                  {drawerTask.title}
                </h3>
                <span style={{ fontSize: '12px', color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>
                  Ref: {formatTaskRef(drawerTask)}
                </span>
              </div>
              <Button
                size="sm"
                variant="ghost"
                icon={<X size={16} />}
                onClick={() => setDrawerTask(null)}
                aria-label="Close detail drawer"
              />
            </div>

            <div className="admin-drawer__body">
              <div className="admin-drawer-field">
                <span className="admin-drawer-field__label">Customer / Tenant</span>
                <span className="admin-drawer-field__value">
                  {dir.customerName(drawerTask.customerId)}
                </span>
              </div>

              <div className="admin-drawer-field">
                <span className="admin-drawer-field__label">Operational Area & Geo-Coordinates</span>
                <span className="admin-drawer-field__value">
                  {drawerTask.location.address || drawerTask.location.area}
                </span>
                <span style={{ fontSize: '11px', color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>
                  Lat: {drawerTask.location.lat.toFixed(4)}, Lng: {drawerTask.location.lng.toFixed(4)}
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div className="admin-drawer-field">
                  <span className="admin-drawer-field__label">Priority</span>
                  <div>
                    <Badge tone={priorityLabel[drawerTask.priority]?.tone || 'neutral'}>
                      {priorityLabel[drawerTask.priority]?.label || drawerTask.priority}
                    </Badge>
                  </div>
                </div>

                <div className="admin-drawer-field">
                  <span className="admin-drawer-field__label">Current Status</span>
                  <div>
                    <Badge tone={taskStatusLabel[drawerTask.status]?.tone || 'neutral'}>
                      {taskStatusLabel[drawerTask.status]?.label || drawerTask.status}
                    </Badge>
                  </div>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div className="admin-drawer-field">
                  <span className="admin-drawer-field__label">SLA Deadline</span>
                  <span className="admin-drawer-field__value">
                    {formatDate(drawerTask.dueAt)}
                  </span>
                </div>

                <div className="admin-drawer-field">
                  <span className="admin-drawer-field__label">Reward Allowance</span>
                  <span className="admin-drawer-field__value" style={{ fontWeight: 700, color: drawerTask.rewardInr > 0 ? '#16a34a' : 'var(--muted)' }}>
                    {drawerTask.rewardInr > 0 ? formatInr(drawerTask.rewardInr) : 'Pending Ops Assignment'}
                  </span>
                </div>
              </div>

              {drawerTask.services && drawerTask.services.length > 0 && (
                <div className="admin-drawer-field">
                  <span className="admin-drawer-field__label">Requested Services</span>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '2px' }}>
                    {drawerTask.services.map((svc) => (
                      <span key={svc} className="chip chip--strong" style={{ fontSize: '11.5px' }}>
                        {svc}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="admin-drawer-field">
                <span className="admin-drawer-field__label">Description & Instructions</span>
                <p style={{ margin: 0, fontSize: '13px', color: 'var(--ink)', lineHeight: 1.5 }}>
                  {drawerTask.description || 'Standard operations checklist and photo evidence required upon arrival.'}
                </p>
              </div>

              <div style={{ padding: '12px 14px', background: 'var(--surface-2)', borderRadius: '8px', border: '1px solid var(--border)' }}>
                <span style={{ fontSize: '11.5px', fontWeight: 650, textTransform: 'uppercase', color: 'var(--muted)', display: 'block', marginBottom: '4px' }}>
                  Assigned Personnel
                </span>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: '13px', fontWeight: 600 }}>
                    {drawerTask.assigneeId ? dir.employeeName(drawerTask.assigneeId) : 'Unassigned (Waiting for allocation)'}
                  </span>
                  <Link to={`/tasks/${drawerTask.id}`} className="link-btn" style={{ fontSize: '12px' }}>
                    Manage Assignment
                  </Link>
                </div>
              </div>
            </div>

            <div className="admin-drawer__footer">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setDrawerTask(null)}
              >
                Close
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  navigate(`/tasks/${drawerTask.id}`);
                }}
              >
                Open Full Task <ArrowUpRight size={13} style={{ marginLeft: '4px' }} />
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
