import { lazy, Suspense, type ComponentType } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { websiteRoutes } from '@/website/app/router';
import { AuthProvider } from '@/context/AuthContext';
import { RoleProvider } from '@/context/RoleContext';
import { TmsProvider } from '@/context/TmsContext';
import { ToastProvider } from '@/context/ToastContext';
import { ThemeProvider } from '@/context/ThemeContext';
import { AppShell } from '@/layout/AppShell';
import { PageLoader } from '@/components/ui/PageLoader';
import { retryImport } from '@/utils/staleDeploy';

/*
 * Every page is loaded on demand, so a user only downloads the screens they
 * actually open (a field worker never downloads the admin or TMS code).
 * `page()` adapts the project's named exports to React.lazy.
 */
function page<K extends string>(
  load: () => Promise<Record<K, ComponentType>>,
  name: K,
) {
  return lazy(retryImport(() => load().then((m) => ({ default: m[name] }))));
}

// Public website (its own bundle)
const WebsiteLayout = lazy(retryImport(() => import('@/website/WebsiteLayout')));

// Sign-in, registration & public utility pages
const LoginPage = page(() => import('@/pages/LoginPage'), 'LoginPage');
const PendingApprovalPage = page(() => import('@/pages/PendingApprovalPage'), 'PendingApprovalPage');
const DriverTripPage = page(() => import('@/pages/DriverTripPage'), 'DriverTripPage');
const LocLinkPage = page(() => import('@/pages/LocLinkPage'), 'LocLinkPage');
const SetPasswordPage = page(() => import('@/pages/PasswordPages'), 'SetPasswordPage');
const ForgotPasswordPage = page(() => import('@/pages/PasswordPages'), 'ForgotPasswordPage');
const RegistrationClosedPage = page(() => import('@/pages/PasswordPages'), 'RegistrationClosedPage');
const NoPortalPage = page(() => import('@/pages/PasswordPages'), 'NoPortalPage');
const AccountsPage = page(() => import('@/pages/AccountsPage'), 'AccountsPage');

// Shared portal pages
const NotFound = page(() => import('@/pages/AccessDenied'), 'NotFound');
const TmsPage = page(() => import('@/pages/TmsPage'), 'TmsPage');
const CustomerSupportPage = page(() => import('@/pages/CustomerSupportPage'), 'CustomerSupportPage');
const EmployeeProfilePage = page(() => import('@/pages/EmployeeProfilePage'), 'EmployeeProfilePage');
const CustomerTaskDetailsPage = page(() => import('@/pages/CustomerTaskDetailsPage'), 'CustomerTaskDetailsPage');
const CreateTaskPage = page(() => import('@/pages/CreateTaskPage'), 'CreateTaskPage');

// Admin & Operations Manager
const OverviewPage = page(() => import('@/pages/OverviewPage'), 'OverviewPage');
const EnquiriesPage = page(() => import('@/pages/EnquiriesPage'), 'EnquiriesPage');
const AdminManagerPortalPage = page(() => import('@/pages/AdminManagerPortalPage'), 'AdminManagerPortalPage');
const AdminAreasPage = page(() => import('@/pages/AdminAreasPage'), 'AdminAreasPage');
const TasksPage = page(() => import('@/pages/TasksPage'), 'TasksPage');
const ApprovalsPage = page(() => import('@/pages/ApprovalsPage'), 'ApprovalsPage');
const EmployeesPage = page(() => import('@/pages/EmployeesPage'), 'EmployeesPage');
const ChecklistsPage = page(() => import('@/pages/ChecklistsPage'), 'ChecklistsPage');
const WalletPage = page(() => import('@/pages/WalletPage'), 'WalletPage');

// Platform (module access, devices, live locations, drivers & handovers, retention)
const AdminModuleAccessPage = page(() => import('@/pages/AdminModuleAccessPage'), 'AdminModuleAccessPage');
const AdminRetentionPage = page(() => import('@/pages/AdminRetentionPage'), 'AdminRetentionPage');
const DevicesPage = page(() => import('@/pages/DevicesPage'), 'DevicesPage');
const LiveLocationsPage = page(() => import('@/pages/LiveLocationsPage'), 'LiveLocationsPage');
const DriverHandoversPage = page(() => import('@/pages/DriverHandoversPage'), 'DriverHandoversPage');

// Field worker
const EmployeeDashboardPage = page(() => import('@/pages/EmployeeDashboardPage'), 'EmployeeDashboardPage');
const NearbyPage = page(() => import('@/pages/NearbyPage'), 'NearbyPage');

// Driver
const DriverDashboardPage = page(() => import('@/pages/DriverDashboardPage'), 'DriverDashboardPage');

// Customer
const CustomerDashboardPage = page(() => import('@/pages/CustomerDashboardPage'), 'CustomerDashboardPage');
const CustomerTasksPage = page(() => import('@/pages/CustomerTasksPage'), 'CustomerTasksPage');
const CustomerTrackingPage = page(() => import('@/pages/CustomerTrackingPage'), 'CustomerTrackingPage');
const CustomerReportsPage = page(() => import('@/pages/CustomerReportsPage'), 'CustomerReportsPage');
const CustomerProfilePage = page(() => import('@/pages/CustomerProfilePage'), 'CustomerProfilePage');

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <RoleProvider>
          <TmsProvider>
            <ToastProvider>
              <BrowserRouter>
                <Suspense fallback={<PageLoader fullScreen />}>
                  <Routes>
                    {/* ---------- Public website ---------- */}
                    <Route
                      element={
                        <Suspense fallback={null}>
                          <WebsiteLayout />
                        </Suspense>
                      }
                    >
                      {websiteRoutes}
                    </Route>

                    {/* ---------- Sign-in & registration ---------- */}
                    <Route path="login" element={<LoginPage />} />
                    {/* Self-registration is closed: admins create every account (Accounts page). */}
                    <Route path="register" element={<RegistrationClosedPage />} />
                    <Route path="register/*" element={<RegistrationClosedPage />} />
                    <Route path="set-password" element={<SetPasswordPage />} />
                    <Route path="reset-password" element={<SetPasswordPage />} />
                    <Route path="forgot-password" element={<ForgotPasswordPage />} />
                    <Route path="pending-approval" element={<PendingApprovalPage />} />
                    <Route path="no-portal" element={<NoPortalPage />} />
                    <Route path="partners/register" element={<Navigate to="/partners" replace />} />
                    <Route path="partners/register/:partnerType" element={<RegistrationClosedPage />} />
                    {/* Driver phone page: no login, needs a valid active-trip link */}
                    <Route path="driver/:token" element={<DriverTripPage />} />
                    {/* chasehorse-loc assignment link: opens the app, or offers the APK */}
                    <Route path="l/:token" element={<LocLinkPage />} />

                    {/* ---------- Signed-in portals ---------- */}
                    <Route element={<AppShell />}>
                      {/* Admin & Operations Manager — Overview */}
                      <Route path="overview" element={<OverviewPage />} />
                      <Route path="admin/dashboard" element={<OverviewPage />} />
                      <Route path="notifications" element={<OverviewPage />} />
                      <Route path="enquiries" element={<EnquiriesPage />} />

                      {/* Admin & Operations Manager — Workforce (EMS) */}
                      <Route path="tasks" element={<TasksPage />} />
                      <Route path="tasks/new" element={<CreateTaskPage />} />
                      <Route path="tasks/:taskId" element={<CustomerTaskDetailsPage />} />
                      <Route path="approvals" element={<ApprovalsPage />} />
                      <Route path="employees" element={<EmployeesPage />} />
                      <Route path="accounts" element={<AccountsPage />} />
                      <Route path="checklists" element={<ChecklistsPage />} />
                      <Route path="wallet" element={<WalletPage />} />
                      <Route path="admin/areas" element={<AdminAreasPage />} />
                      <Route path="evidence" element={<Navigate to="/tasks" replace />} />
                      <Route path="admin/access" element={<AdminModuleAccessPage />} />
                      <Route path="admin/retention" element={<AdminRetentionPage />} />
                      <Route path="devices" element={<DevicesPage />} />
                      <Route path="live-locations" element={<LiveLocationsPage />} />
                      <Route path="tms/drivers-app" element={<DriverHandoversPage />} />

                      {/* Admin & Operations Manager — Transport (TMS) & Business */}
                      <Route path="tms/*" element={<TmsPage />} />
                      <Route path="finance/*" element={<TmsPage />} />
                      <Route path="admin/portal" element={<AdminManagerPortalPage />} />
                      <Route path="admin/tracking" element={<AdminManagerPortalPage />} />
                      <Route path="manager/portal" element={<AdminManagerPortalPage />} />
                      <Route path="manager/tracking" element={<AdminManagerPortalPage />} />

                      {/* Field worker */}
                      <Route path="employee/dashboard" element={<EmployeeDashboardPage />} />
                      <Route path="nearby" element={<NearbyPage />} />
                      <Route path="employee/transport" element={<TmsPage />} />
                      <Route path="employee/profile" element={<EmployeeProfilePage />} />

                      {/* Driver (own trips and the driver app only) */}
                      <Route path="driver/dashboard" element={<DriverDashboardPage />} />

                      {/* Customer */}
                      <Route path="customer/dashboard" element={<CustomerDashboardPage />} />
                      <Route path="customer/logistics-procurement" element={<TmsPage />} />
                      <Route path="customer/material-procurement" element={<TmsPage />} />
                      <Route path="customer/book-truck" element={<TmsPage />} />
                      <Route path="customer/transport-requests" element={<TmsPage />} />
                      <Route path="customer/shipments" element={<TmsPage />} />
                      <Route path="customer/documents" element={<TmsPage />} />
                      <Route path="customer/invoices" element={<TmsPage />} />
                      <Route path="customer/tracking" element={<CustomerTrackingPage />} />
                      <Route path="customer/tasks" element={<CustomerTasksPage />} />
                      <Route path="customer/tasks/new" element={<CreateTaskPage />} />
                      <Route path="customer/tasks/:taskId" element={<CustomerTaskDetailsPage />} />
                      <Route path="customer/history" element={<CustomerTasksPage />} />
                      <Route path="customer/evidence" element={<Navigate to="/customer/history" replace />} />
                      <Route path="customer/reports" element={<CustomerReportsPage />} />
                      <Route path="customer/profile" element={<CustomerProfilePage />} />
                      <Route path="customer/support" element={<CustomerSupportPage />} />

                      {/* Transport partner */}
                      <Route path="partner/dashboard" element={<TmsPage />} />
                      <Route path="partner/enquiries" element={<TmsPage />} />
                      <Route path="partner/shipments" element={<TmsPage />} />
                      <Route path="partner/vehicles" element={<TmsPage />} />
                      <Route path="partner/drivers" element={<TmsPage />} />
                      <Route path="partner/drivers-app" element={<DriverHandoversPage />} />
                      <Route path="partner/devices" element={<DevicesPage />} />
                      <Route path="partner/payments" element={<TmsPage />} />
                      <Route path="partner/profile" element={<EmployeeProfilePage />} />

                      {/* Account (all staff roles) */}
                      <Route path="profile" element={<EmployeeProfilePage />} />
                      <Route path="settings" element={<EmployeeProfilePage />} />
                      <Route path="support" element={<CustomerSupportPage />} />

                      <Route path="*" element={<NotFound />} />
                    </Route>
                  </Routes>
                </Suspense>
              </BrowserRouter>
            </ToastProvider>
          </TmsProvider>
        </RoleProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
