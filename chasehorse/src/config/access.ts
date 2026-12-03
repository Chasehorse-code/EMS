import type { LucideIcon } from 'lucide-react';
import {
  ClipboardList,
  LayoutDashboard,
  ListChecks,
  MapPin,
  ShieldCheck,
  Users,
  UserPlus,
  Wallet,
  Home,
  PlusSquare,
  Compass,
  BarChart3,
  Settings,
  HelpCircle,
  User,
  Truck,
  Inbox,
  Package,
  FileText,
  Receipt,
  Tag,
  CreditCard,
  FileCheck,
  Building2,
  Radio,
  Smartphone,
  Repeat,
  KeyRound,
  Archive,
} from 'lucide-react';
import type { Role } from '@/types';

export const roleMeta: Record<Role, { label: string; blurb: string }> = {
  admin: {
    label: 'Platform Admin',
    blurb: 'Full platform administration across EMS field workforce and TMS freight network',
  },
  operations_manager: {
    label: 'Operations Manager',
    blurb: 'Task review queue, AI verification check, on-field worker approval, freight dispatch supervision',
  },
  employee: {
    label: 'On-Field Worker',
    blurb: 'Location-aware task discovery, checklists, geo-tagged photo evidence, wallet earnings',
  },
  customer: {
    label: 'Customer / Shipper',
    blurb: 'Create field tasks, book trucks, track live shipments, and review verified PODs',
  },
  partner: {
    label: 'Transport Partner',
    blurb: 'Transporter portal: load discovery, quote submission, fleet dispatch, and settlement tracking',
  },
  // Backward compatibility aliases
  manager: {
    label: 'Operations Manager',
    blurb: 'Task review queue, AI verification check, on-field worker approval, reward release',
  },
  operations: {
    label: 'Operations',
    blurb: 'Task review queue, AI verification check, on-field worker approval, reward release',
  },
  field_worker: {
    label: 'On-Field Worker',
    blurb: 'Location-aware task discovery, checklists, geo-tagged photo evidence, wallet earnings',
  },
  enquiry_manager: {
    label: 'Enquiry Desk',
    blurb: 'Website enquiries: verified contact requests, partner applications, bookings and follow-up',
  },
  driver: {
    label: 'Driver',
    blurb: 'Your trips, the Chasehorse driver app and support',
  },
};

export const ROLES: Role[] = [
  'admin',
  'operations_manager',
  'employee',
  'customer',
  'partner',
];

export type Capability =
  | 'createTasks'
  | 'assignTasks'
  | 'manageEmployees'
  | 'editChecklists'
  | 'decideEvidence'
  | 'decideApprovals'
  | 'viewAiResults'
  | 'manageWallets'
  | 'manageShipments'
  | 'manageProcurement'
  | 'manageFinance';

export const roleCapabilities: Record<Role, Capability[]> = {
  admin: [
    'createTasks',
    'assignTasks',
    'manageEmployees',
    'editChecklists',
    'decideEvidence',
    'decideApprovals',
    'viewAiResults',
    'manageWallets',
    'manageShipments',
    'manageProcurement',
    'manageFinance',
  ],
  operations_manager: [
    'createTasks',
    'assignTasks',
    'manageEmployees',
    'editChecklists',
    'decideEvidence',
    'decideApprovals',
    'viewAiResults',
    'manageWallets',
    'manageShipments',
    'manageProcurement',
  ],
  manager: [
    'createTasks',
    'assignTasks',
    'manageEmployees',
    'editChecklists',
    'decideEvidence',
    'decideApprovals',
    'viewAiResults',
    'manageWallets',
    'manageShipments',
    'manageProcurement',
  ],
  operations: [
    'createTasks',
    'assignTasks',
    'manageEmployees',
    'decideApprovals',
    'decideEvidence',
    'viewAiResults',
    'manageWallets',
    'manageShipments',
  ],
  employee: [
    'viewAiResults',
  ],
  field_worker: [
    'viewAiResults',
  ],
  customer: [
    'createTasks',
    'manageShipments',
  ],
  partner: [
    'manageShipments',
  ],
  enquiry_manager: [],
  driver: [],
};

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  roles: Role[];
  end?: boolean;
  section: string;
}

/*
 * Sidebar navigation, one list per portal.
 *
 * Keep it simple: short Title-Case section names, short labels, and every
 * item opens a different page. Old URLs (e.g. /finance/*, /tms/billing)
 * still work through the routes in App.tsx even when they are not listed.
 */
const STAFF: Role[] = ['admin', 'operations_manager', 'manager', 'operations'];
const MANAGERS: Role[] = ['admin', 'operations_manager', 'manager'];

/** Admin + Operations Manager portal. */
export const navItems: NavItem[] = [
  /* ------------------- Overview ------------------- */
  { to: '/overview', section: 'Overview', label: 'Dashboard', icon: LayoutDashboard, roles: STAFF, end: true },
  { to: '/tms/analytics', section: 'Overview', label: 'Reports', icon: BarChart3, roles: MANAGERS },
  { to: '/enquiries', section: 'Overview', label: 'Enquiries', icon: Inbox, roles: ['admin', 'enquiry_manager'] },

  /* ------------------- Deploy (EMS) ------------------- */
  { to: '/tasks', section: 'Deploy', label: 'Tasks', icon: ClipboardList, roles: STAFF },
  { to: '/approvals', section: 'Deploy', label: 'Approvals', icon: ShieldCheck, roles: STAFF },
  { to: '/employees', section: 'Administration', label: 'Employees', icon: Users, roles: MANAGERS },
  { to: '/accounts', section: 'Administration', label: 'Accounts', icon: UserPlus, roles: MANAGERS },
  { to: '/checklists', section: 'Deploy', label: 'Checklist Templates', icon: ListChecks, roles: ['admin'] },
  { to: '/wallet', section: 'Deploy', label: 'Rewards & Wallets', icon: Wallet, roles: STAFF },
  { to: '/admin/areas', section: 'Administration', label: 'Zone Manager', icon: MapPin, roles: ['admin'] },
  { to: '/live-locations', section: 'Deploy', label: 'Live Locations', icon: Radio, roles: STAFF },
  { to: '/devices', section: 'Deploy', label: 'Devices', icon: Smartphone, roles: STAFF },

  /* ------------------- Transport (TMS) ------------------- */
  { to: '/tms', section: 'Transport', label: 'Transport Dashboard', icon: Package, roles: STAFF, end: true },
  { to: '/tms/requests', section: 'Transport', label: 'Requests', icon: Inbox, roles: STAFF },
  { to: '/tms/logistics-procurement', section: 'Transport', label: 'Logistics procurement', icon: Truck, roles: [...STAFF, 'customer'] },
  { to: '/tms/material-procurement', section: 'Transport', label: 'Raw material procurement', icon: Package, roles: [...STAFF, 'customer'] },
  { to: '/tms/procurement', section: 'Transport', label: 'Loads & Bids', icon: Tag, roles: STAFF },
  { to: '/tms/shipments', section: 'Transport', label: 'Shipments', icon: Truck, roles: STAFF },
  { to: '/tms/tracking', section: 'Transport', label: 'Live Tracking', icon: Compass, roles: STAFF },
  { to: '/tms/pods', section: 'Transport', label: 'Proof of Delivery', icon: FileCheck, roles: STAFF },
  { to: '/tms/ewaybills', section: 'Transport', label: 'E-Way Bills', icon: Receipt, roles: STAFF },
  { to: '/tms/drivers-app', section: 'Transport', label: 'Drivers & Handovers', icon: Repeat, roles: STAFF },

  /* ------------------- Business ------------------- */
  { to: '/admin/portal', section: 'Business', label: 'Customers & Partners', icon: Building2, roles: STAFF },
  { to: '/tms/partners', section: 'Business', label: 'Transport Partners', icon: Truck, roles: MANAGERS },
  { to: '/tms/contracts', section: 'Business', label: 'Rate Contracts', icon: FileText, roles: MANAGERS },
  { to: '/tms/billing', section: 'Business', label: 'Billing & Invoices', icon: CreditCard, roles: MANAGERS },

  /* ------------------- Administration ------------------- */
  { to: '/admin/access', section: 'Administration', label: 'Module Access', icon: KeyRound, roles: ['admin'] },
  { to: '/admin/retention', section: 'Administration', label: 'Data Retention', icon: Archive, roles: ['admin'] },

  /* ------------------- Account ------------------- */
  { to: '/profile', section: 'Account', label: 'Profile', icon: User, roles: STAFF },
  { to: '/support', section: 'Account', label: 'Support', icon: HelpCircle, roles: [...STAFF, 'enquiry_manager'] },
];

/** Customer / shipper portal. */
export const customerNavItems: NavItem[] = [
  { to: '/customer/dashboard', section: 'Overview', label: 'Dashboard', icon: Home, roles: ['customer'], end: true },

  { to: '/customer/logistics-procurement', section: 'Transport', label: 'Logistics procurement', icon: Truck, roles: ['customer'] },
  { to: '/customer/material-procurement', section: 'Transport', label: 'Raw material procurement', icon: Package, roles: ['customer'] },
  { to: '/customer/transport-requests', section: 'Transport', label: 'My Requests', icon: Inbox, roles: ['customer'] },
  { to: '/customer/shipments', section: 'Transport', label: 'My Shipments', icon: Package, roles: ['customer'] },
  { to: '/customer/tracking', section: 'Transport', label: 'Live Tracking', icon: Compass, roles: ['customer'] },
  { to: '/customer/documents', section: 'Transport', label: 'Documents & PODs', icon: FileCheck, roles: ['customer'] },
  { to: '/customer/invoices', section: 'Transport', label: 'Invoices', icon: Receipt, roles: ['customer'] },

  { to: '/customer/tasks', section: 'Field Tasks', label: 'My Field Tasks', icon: ClipboardList, roles: ['customer'], end: true },
  { to: '/customer/tasks/new', section: 'Field Tasks', label: 'New Field Task', icon: PlusSquare, roles: ['customer'] },
  { to: '/customer/reports', section: 'Field Tasks', label: 'Reports', icon: BarChart3, roles: ['customer'] },

  { to: '/customer/profile', section: 'Account', label: 'Profile', icon: Settings, roles: ['customer'] },
  { to: '/customer/support', section: 'Account', label: 'Support', icon: HelpCircle, roles: ['customer'] },
];

/** On-field worker portal. */
export const employeeNavItems: NavItem[] = [
  { to: '/employee/dashboard', section: 'My Work', label: 'Dashboard', icon: Home, roles: ['employee', 'field_worker'], end: true },
  { to: '/nearby', section: 'My Work', label: 'Nearby Tasks', icon: MapPin, roles: ['employee', 'field_worker'] },
  { to: '/tasks', section: 'My Work', label: 'My Tasks', icon: ClipboardList, roles: ['employee', 'field_worker'] },
  { to: '/checklists', section: 'My Work', label: 'Checklists', icon: ListChecks, roles: ['employee', 'field_worker'] },
  { to: '/employee/transport', section: 'My Work', label: 'Transport Jobs', icon: Truck, roles: ['employee', 'field_worker'] },

  { to: '/wallet', section: 'Account', label: 'Wallet', icon: Wallet, roles: ['employee', 'field_worker'] },
  { to: '/employee/profile', section: 'Account', label: 'Profile', icon: User, roles: ['employee', 'field_worker'] },
  { to: '/support', section: 'Account', label: 'Support', icon: HelpCircle, roles: ['employee', 'field_worker'] },
];

/** Transport partner (transporter) portal.
 *  Old links (/tms/v-loads, /partner/enquiries, /partner/vehicles) still open
 *  the same pages; they are just not listed twice. */
export const partnerNavItems: NavItem[] = [
  { to: '/partner/dashboard', section: 'Work', label: 'Open Loads & Quotes', icon: Tag, roles: ['partner'], end: true },
  { to: '/partner/shipments', section: 'Work', label: 'My Shipments', icon: Truck, roles: ['partner'] },
  { to: '/tms/pods', section: 'Work', label: 'Submit POD', icon: FileCheck, roles: ['partner'] },
  { to: '/partner/payments', section: 'Work', label: 'Payments', icon: Wallet, roles: ['partner'] },
  { to: '/partner/drivers-app', section: 'Work', label: 'Drivers & Handovers', icon: Repeat, roles: ['partner'] },
  { to: '/partner/devices', section: 'Work', label: 'Driver Phones', icon: Smartphone, roles: ['partner'] },

  { to: '/partner/profile', section: 'Account', label: 'Profile & Documents', icon: User, roles: ['partner'] },
  { to: '/support', section: 'Account', label: 'Support', icon: HelpCircle, roles: ['partner'] },
];

/** Driver portal: their own trips and the driver app. Nothing else. */
export const driverNavItems: NavItem[] = [
  { to: '/driver/dashboard', section: 'My Trips', label: 'Dashboard', icon: Truck, roles: ['driver'], end: true },
  { to: '/support', section: 'Account', label: 'Support', icon: HelpCircle, roles: ['driver'] },
];

/**
 * The signed-in home for an account, from its server roles. Each account type has exactly one
 * portal; the order matches resolveAuthenticatedRole in RoleContext.
 */
export function homePathForRoles(roles: string[] | undefined): string {
  const upper = new Set((roles ?? []).map((r) => r.toUpperCase()));
  if (upper.has('ADMIN') || upper.has('MANAGER') || upper.has('OPERATIONS') || upper.has('OPERATIONS_MANAGER')) return '/overview';
  if (upper.has('ENQUIRY_MANAGER')) return '/enquiries';
  if (upper.has('PARTNER') || upper.has('VENDOR')) return '/partner/dashboard';
  if (upper.has('CUSTOMER')) return '/customer/dashboard';
  if (upper.has('FIELD_WORKER') || upper.has('EMPLOYEE')) return '/employee/dashboard';
  if (upper.has('DRIVER')) return '/driver/dashboard';
  return '/no-portal';
}

/**
 * Access Control Gateway: Verifies whether a role can access a given path.
 * Enforces strict tenant boundaries and role authorization.
 */
export function canAccessPath(role: Role, pathname: string): boolean {
  if (pathname === '/pending-approval') return true;

  // Platform Admin and Operations Managers have authorized access across the suite
  if (role === 'admin' || role === 'operations_manager' || role === 'manager' || role === 'operations') {
    return true;
  }

  // Staff-only platform pages (the API enforces the same rule).
  if ([
    '/live-locations', '/devices', '/tms/drivers-app', '/overview', '/admin', '/manager', '/accounts', '/employees',
    '/approvals', '/notifications',
  ].some((p) => pathname === p || pathname.startsWith(p + '/'))) {
    return false;
  }

  // Each portal's own pages belong to that account type only.
  const portalOwners: Array<[string, Role[]]> = [
    ['/customer', ['customer']],
    ['/partner', ['partner']],
    ['/employee', ['employee', 'field_worker']],
    ['/nearby', ['employee', 'field_worker']],
    ['/driver/dashboard', ['driver']],
    ['/enquiries', ['enquiry_manager']],
  ];
  for (const [prefix, owners] of portalOwners) {
    if ((pathname === prefix || pathname.startsWith(prefix + '/')) && !owners.includes(role)) return false;
  }

  // Driver: own portal and support only.
  if (role === 'driver') {
    return pathname === '/driver/dashboard' || pathname === '/support';
  }

  // Enquiry manager is strictly restricted to enquiries and support
  if (role === 'enquiry_manager') {
    return pathname === '/enquiries' || pathname.startsWith('/enquiries/') || pathname === '/support';
  }

  // Customer Portal boundaries
  if (role === 'customer') {
    if (
      pathname.startsWith('/customer/') ||
      pathname === '/tms/book' ||
      pathname === '/tms/logistics-procurement' ||
      pathname === '/tms/material-procurement'
    ) {
      return true;
    }
    // Disallow employee or internal admin routes
    if (
      pathname.startsWith('/admin') ||
      pathname === '/employees' ||
      pathname === '/nearby' ||
      pathname === '/wallet' ||
      pathname === '/checklists' ||
      pathname === '/approvals' ||
      pathname === '/tms/procurement' ||
      pathname === '/tms/users' ||
      pathname === '/tms/automations' ||
      pathname === '/finance' ||
      pathname.startsWith('/finance/')
    ) {
      return false;
    }
    // Allow customer shipment and request routes
    if (pathname === '/tms' || pathname === '/tms/shipments' || pathname === '/tms/requests' || pathname === '/tms/tracking') {
      return true;
    }
  }

  // Employee Portal boundaries
  if (role === 'employee' || role === 'field_worker') {
    if (
      pathname.startsWith('/admin') ||
      pathname.startsWith('/customer/') ||
      pathname === '/tms/procurement' ||
      pathname === '/tms/billing' ||
      pathname === '/tms/contracts' ||
      pathname === '/tms/users' ||
      pathname.startsWith('/finance')
    ) {
      return false;
    }
    return true;
  }

  // Partner / Transporter Portal boundaries
  if (role === 'partner') {
    if (pathname.startsWith('/partner')) return true;
    if (
      pathname.startsWith('/admin') ||
      pathname.startsWith('/customer/') ||
      pathname === '/employees' ||
      pathname === '/nearby' ||
      pathname === '/checklists' ||
      pathname === '/approvals' ||
      pathname === '/tms/procurement' ||
      pathname === '/tms/users' ||
      pathname.startsWith('/finance')
    ) {
      return false;
    }
    return true;
  }

  const allItems = [...navItems, ...customerNavItems, ...employeeNavItems, ...partnerNavItems, ...driverNavItems];
  const matches = allItems
    .filter((n) => (n.end ? pathname === n.to : pathname === n.to || pathname.startsWith(n.to + '/')))
    .sort((a, b) => b.to.length - a.to.length);
  if (matches.length === 0) return true;
  const longest = matches[0].to.length;
  return matches.filter((m) => m.to.length === longest).some((m) => m.roles.includes(role));
}
