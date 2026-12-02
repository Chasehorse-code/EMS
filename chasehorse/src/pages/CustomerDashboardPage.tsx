import { useState, useMemo } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  ClipboardList,
  Clock,
  Activity,
  Plus,
  MoreHorizontal,
  RefreshCw,
  Truck,
  PackageCheck,
  Compass,
} from 'lucide-react';
import { api } from '@/api';
import { useAsync } from '@/hooks/useAsync';
import { useAuth } from '@/context/AuthContext';
import { useRole } from '@/context/RoleContext';
import { useTms } from '@/context/TmsContext';
import { Card, CardHeader, PageHeader, StatCard } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Skeleton, EmptyState } from '@/components/ui/States';
import { formatDate } from '@/utils/format';
import { priorityLabel, taskStatusLabel } from '@/utils/labels';
import { pct } from '@/api/tmsData';
import type { Task } from '@/types';
import { CreateTaskModal } from '@/components/customer/CreateTaskModal';
import { TaskDetailsModal } from '@/components/customer/TaskDetailsModal';

export function CustomerDashboardPage() {
  const { user, profile, loading: authLoading } = useAuth();
  const { customerId: contextCustomerId } = useRole();
  const { data: tmsData, loading: tmsLoading, refresh: refreshTms } = useTms();
  const location = useLocation();
  const navigate = useNavigate();

  // Modals
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);

  // Derive active customer identity
  const customerId = user?.id || profile?.id || contextCustomerId;
  const customerName = useMemo(() => {
    if (profile?.displayName) return profile.displayName;
    if (user?.email) return user.email.split('@')[0];
    return 'Customer';
  }, [profile, user]);

  // Load real customer tasks from shared API client
  const tasksState = useAsync(
    () => (customerId ? api.listTasks({ customerId }) : Promise.resolve([])),
    [customerId],
  );

  // 1. Unauthenticated gate: Redirect to login if user session is absent once resolved
  if (!authLoading && !user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  // 2. Auth loading state
  if (authLoading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', width: '100%' }}>
        <PageHeader title="Customer Portal" description="Resolving session..." />
        <Card>
          <Skeleton lines={6} />
        </Card>
      </div>
    );
  }

  const tasks = tasksState.data || [];
  const trips = tmsData.trips || [];
  const requests = tmsData.requests || [];

  // Metrics derived from actual Supabase TMS and EMS records
  const movingTrips = trips.filter(
    (t: any) => t.status === 'in_transit' || t.status === 'dispatched' || t.status === 'loaded',
  );
  const deliveredTrips = trips.filter((t: any) => t.status === 'delivered');
  const pendingRequests = requests.filter(
    (r: any) => r.status === 'pending' || r.status === 'bidding',
  );

  const stats = {
    totalBookings: trips.length + requests.length,
    activeShipments: movingTrips.length,
    deliveredShipments: deliveredTrips.length,
    pendingRequests: pendingRequests.length,
    openTasks: tasks.filter((t) => t.status === 'open' || t.status === 'in_progress').length,
    totalTasks: tasks.length,
  };

  const handleRefreshAll = () => {
    tasksState.reload();
    refreshTms();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', width: '100%' }}>
      {/* Page Header */}
      <PageHeader
        title={`Welcome back, ${customerName}!`}
        description="Monitor end-to-end transport consignments, live shipment GPS telemetry, and field task operations."
        actions={
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            <Button
              variant="secondary"
              size="md"
              icon={<RefreshCw size={14} className={tasksState.loading || tmsLoading ? 'spin' : ''} />}
              onClick={handleRefreshAll}
              disabled={tasksState.loading || tmsLoading}
              title="Refresh all data"
            >
              Sync
            </Button>
            <Button
              variant="secondary"
              size="md"
              icon={<Compass size={16} />}
              onClick={() => navigate('/customer/tracking')}
            >
              Live Tracking
            </Button>
            <Button
              variant="primary"
              size="md"
              icon={<Truck size={16} />}
              onClick={() => navigate('/customer/logistics-procurement')}
            >
              Logistics procurement
            </Button>
            <Button
              variant="secondary"
              size="md"
              icon={<Plus size={16} />}
              onClick={() => setCreateModalOpen(true)}
            >
              New Field Task
            </Button>
          </div>
        }
      />

      {/* Primary KPI Grid: Section 6 Requirements */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '1rem' }}>
        <StatCard
          icon={Truck}
          tone="brand"
          label="Total Bookings"
          value={stats.totalBookings}
          hint="All transport dispatches"
        />
        <StatCard
          icon={Activity}
          tone="warning"
          label="Active Shipments"
          value={stats.activeShipments}
          hint="En route & in-transit"
        />
        <StatCard
          icon={PackageCheck}
          tone="success"
          label="Delivered Shipments"
          value={stats.deliveredShipments}
          hint="Completed & verified"
        />
        <StatCard
          icon={Clock}
          tone="neutral"
          label="Pending Requests"
          value={stats.pendingRequests}
          hint="Bidding & quote review"
        />
        <StatCard
          icon={ClipboardList}
          tone="ai"
          label="Field Operations"
          value={stats.totalTasks}
          hint={`${stats.openTasks} active in field`}
        />
      </div>

      {/* Active Consignments & Shipments Table */}
      <Card>
        <CardHeader
          title="Active Consignments & Dispatches"
          subtitle="Real-time freight movement, vehicle allocations, and transit status"
          actions={
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <Link to="/customer/logistics-procurement" className="btn btn--primary btn--sm">
                + Logistics procurement
              </Link>
              <Link to="/customer/material-procurement" className="btn btn--secondary btn--sm">
                + Raw material procurement
              </Link>
              <Link to="/customer/shipments" className="btn btn--secondary btn--sm">
                View All Shipments →
              </Link>
            </div>
          }
        />

        {trips.length > 0 ? (
          <div className="table-wrap" role="region" aria-label="Customer Shipments" tabIndex={0}>
            <table className="table table--stack">
              <thead>
                <tr>
                  <th scope="col">Consignment Ref</th>
                  <th scope="col">Route</th>
                  <th scope="col">Assigned Vehicle</th>
                  <th scope="col">Transit Progress</th>
                  <th scope="col">Status</th>
                  <th scope="col" className="actions">Action</th>
                </tr>
              </thead>
              <tbody>
                {trips.slice(0, 6).map((t) => (
                  <tr
                    key={`tr-${t.id}`}
                    onClick={() => navigate('/customer/shipments')}
                    style={{ cursor: 'pointer' }}
                  >
                    <td data-label="Consignment Ref">
                      <strong>{t.ref}</strong>
                    </td>
                    <td data-label="Route">
                      <span>{t.from_name} → {t.to_name}</span>
                    </td>
                    <td data-label="Assigned Vehicle">
                      <span className="cell-sub">{t.vehicle_no || 'Allocation in progress'}</span>
                    </td>
                    <td data-label="Transit Progress" style={{ minWidth: 120 }}>
                      <div
                        style={{
                          height: 6,
                          width: '100%',
                          backgroundColor: 'rgba(0,0,0,0.06)',
                          borderRadius: 3,
                          overflow: 'hidden',
                          marginBottom: 4,
                        }}
                      >
                        <div
                          style={{
                            height: '100%',
                            width: `${pct(t)}%`,
                            backgroundColor: '#D9531E',
                            borderRadius: 3,
                          }}
                        />
                      </div>
                      <span style={{ fontSize: '0.75rem', color: 'var(--muted, #5E5B53)' }}>
                        {pct(t)}% completed
                      </span>
                    </td>
                    <td data-label="Status">
                      <Badge tone={t.status === 'delivered' ? 'success' : 'info'}>
                        {t.status.replace(/_/g, ' ').toUpperCase()}
                      </Badge>
                    </td>
                    <td data-label="Action" className="actions">
                      <Link
                        to="/customer/tracking"
                        className="btn btn--secondary btn--sm"
                        onClick={(e) => e.stopPropagation()}
                      >
                        Track
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            title="No active freight dispatches"
            description="Book your first truck to dispatch cargo, receive competitive transporter bids, and track trucks in real time."
            action={
              <Link to="/customer/logistics-procurement" className="btn btn--primary btn--md">
                <Truck size={16} /> Logistics procurement
              </Link>
            }
          />
        )}
      </Card>

      {/* Field Operations & Task Campaigns */}
      <Card>
        <CardHeader
          title="Field Operations & Campaigns"
          subtitle="Audit verification, on-ground inspections, and site compliance tasks"
          actions={
            <div style={{ display: 'flex', gap: '8px' }}>
              <Button
                variant="primary"
                size="sm"
                icon={<Plus size={14} />}
                onClick={() => setCreateModalOpen(true)}
              >
                Create Task
              </Button>
              <Link to="/customer/tasks" className="btn btn--secondary btn--sm">
                View All Tasks →
              </Link>
            </div>
          }
        />

        {tasks.length > 0 ? (
          <div className="table-wrap" role="region" aria-label="Customer Recent Tasks" tabIndex={0}>
            <table className="table table--stack">
              <thead>
                <tr>
                  <th scope="col" style={{ width: '44px' }}>#</th>
                  <th scope="col">Task Name</th>
                  <th scope="col">Location Area</th>
                  <th scope="col">Priority</th>
                  <th scope="col">Status</th>
                  <th scope="col">Due Date</th>
                  <th scope="col" className="actions">Action</th>
                </tr>
              </thead>
              <tbody>
                {tasks.slice(0, 6).map((t, idx) => {
                  const priorityInfo = priorityLabel[t.priority] || { label: t.priority, tone: 'neutral' };
                  const statusInfo = taskStatusLabel[t.status] || { label: t.status, tone: 'neutral' };
                  return (
                    <tr
                      key={t.id}
                      onClick={() => setSelectedTask(t)}
                      style={{ cursor: 'pointer' }}
                    >
                      <td data-label="#">{idx + 1}</td>
                      <td data-label="Task Name">
                        <div>
                          <span className="cell-title">{t.title}</span>
                          <span className="cell-sub">
                            {t.id} • {t.category}
                          </span>
                        </div>
                      </td>
                      <td data-label="Location Area">
                        <span className="cell-sub">{t.location?.area || t.location?.address || 'Field Location'}</span>
                      </td>
                      <td data-label="Priority">
                        <Badge tone={priorityInfo.tone}>
                          {priorityInfo.label}
                        </Badge>
                      </td>
                      <td data-label="Status">
                        <Badge tone={statusInfo.tone}>
                          {statusInfo.label}
                        </Badge>
                      </td>
                      <td data-label="Due Date">
                        <span className="cell-sub">{formatDate(t.dueAt)}</span>
                      </td>
                      <td data-label="Action" className="actions">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedTask(t);
                          }}
                          className="icon-btn"
                          title="View Task Details"
                          aria-label={`View details for ${t.title}`}
                        >
                          <MoreHorizontal size={16} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            title="No field tasks published"
            description="You have not created any field operations yet. Launch store audits, warehouse surveys, or equipment checks."
            action={
              <Button
                variant="primary"
                icon={<Plus size={16} />}
                onClick={() => setCreateModalOpen(true)}
              >
                Create Field Task
              </Button>
            }
          />
        )}
      </Card>

      {/* Create Task Modal */}
      <CreateTaskModal
        isOpen={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        onTaskCreated={() => {
          tasksState.reload();
        }}
      />

      {/* Task Details Modal */}
      <TaskDetailsModal
        task={selectedTask}
        onClose={() => setSelectedTask(null)}
      />
    </div>
  );
}
