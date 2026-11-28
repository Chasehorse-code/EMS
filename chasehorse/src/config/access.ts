import type { LucideIcon } from 'lucide-react';
import {
  ClipboardList,
  LayoutDashboard,
  ListChecks,
  MapPin,
  ShieldCheck,
  Users,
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
};

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  roles: Role[];
  end?: boolean;
  section: string;
}

/**
 * Enterprise Platform Unified Navigation Structure.
 * Organized strictly into:
 * 1. PLATFORM
 * 2. EMS — EMPLOYEE MANAGEMENT
 * 3. TMS — TRANSPORT MANAGEMENT
 * 4. FINANCE
 * 5. ACCOUNT
 */
export const navItems: NavItem[] = [
  /* ------------------- PLATFORM ------------------- */
  {
    to: '/overview',
    section: 'PLATFORM',
    label: 'Operations Overview',
    icon: LayoutDashboard,
    roles: ['admin', 'operations_manager', 'manager', 'operations'],
    end: true,
  },
  {
    to: '/enquiries',
    section: 'PLATFORM',
    label: 'Enquiries Desk',
    icon: Inbox,
    roles: ['admin', 'enquiry_manager'],
  },
  {
    to: '/admin/portal',
    section: 'PLATFORM',
    label: 'Customer & Partner Hub',
    icon: Building2,
    roles: ['admin', 'operations_manager', 'manager', 'operations'],
  },
  {
    to: '/admin/areas',
    section: 'PLATFORM',
    label: 'State Area Coverage',
    icon: MapPin,
    roles: ['admin'],
  },
  {
    to: '/tms/analytics',
    section: 'PLATFORM',
    label: 'Reports & Analytics',
    icon: BarChart3,
    roles: ['admin', 'operations_manager', 'manager'],
  },

  /* ------------------- EMS — EMPLOYEE MANAGEMENT ------------------- */
  {
    to: '/employees',
    section: 'EMS — EMPLOYEE MANAGEMENT',
    label: 'Employees & Staff',
    icon: Users,
    roles: ['admin', 'operations_manager', 'manager'],
  },
  {
    to: '/nearby',
    section: 'EMS — EMPLOYEE MANAGEMENT',
    label: 'Nearby Tasks',
    icon: MapPin,
    roles: ['admin', 'employee', 'field_worker'],
  },
  {
    to: '/tasks',
    section: 'EMS — EMPLOYEE MANAGEMENT',
    label: 'Tasks Management',
    icon: ClipboardList,
    roles: ['admin', 'operations_manager', 'manager', 'operations', 'employee', 'field_worker'],
  },
  {
    to: '/approvals',
    section: 'EMS — EMPLOYEE MANAGEMENT',
    label: 'Review & Approvals',
    icon: ShieldCheck,
    roles: ['admin', 'operations_manager', 'manager', 'operations'],
  },
  {
    to: '/checklists',
    section: 'EMS — EMPLOYEE MANAGEMENT',
    label: 'Checklists Templates',
    icon: ListChecks,
    roles: ['admin'],
  },
  {
    to: '/wallet',
    section: 'EMS — EMPLOYEE MANAGEMENT',
    label: 'Rewards & Wallets',
    icon: Wallet,
    roles: ['admin', 'operations_manager', 'manager', 'operations', 'employee', 'field_worker'],
  },

  /* ------------------- TMS — TRANSPORT MANAGEMENT ------------------- */
  {
    to: '/tms',
    section: 'TMS — TRANSPORT MANAGEMENT',
    label: 'Transport Overview',
    icon: Package,
    roles: ['admin', 'operations_manager', 'manager', 'operations'],
    end: true,
  },
  {
    to: '/tms/requests',
    section: 'TMS — TRANSPORT MANAGEMENT',
    label: 'Transport Requests',
    icon: Inbox,
    roles: ['admin', 'operations_manager', 'manager', 'operations'],
  },
  {
    to: '/tms/book',
    section: 'TMS — TRANSPORT MANAGEMENT',
    label: 'Truck Booking',
    icon: Truck,
    roles: ['admin', 'operations_manager', 'manager', 'operations', 'customer'],
  },
  {
    to: '/tms/procurement',
    section: 'TMS — TRANSPORT MANAGEMENT',
    label: 'Procurement & Bids',
    icon: Tag,
    roles: ['admin', 'operations_manager', 'manager', 'operations'],
  },
  {
    to: '/tms/shipments',
    section: 'TMS — TRANSPORT MANAGEMENT',
    label: 'Shipments & Trips',
    icon: Truck,
    roles: ['admin', 'operations_manager', 'manager', 'operations'],
  },
  {
    to: '/tms/tracking',
    section: 'TMS — TRANSPORT MANAGEMENT',
    label: 'Live Truck Tracking',
    icon: Compass,
    roles: ['admin', 'operations_manager', 'manager', 'operations'],
  },
  {
    to: '/tms/pods',
    section: 'TMS — TRANSPORT MANAGEMENT',
    label: 'POD Verification',
    icon: FileCheck,
    roles: ['admin', 'operations_manager', 'manager', 'operations'],
  },
  {
    to: '/tms/ewaybills',
    section: 'TMS — TRANSPORT MANAGEMENT',
    label: 'E-Way Bills',
    icon: Receipt,
    roles: ['admin', 'operations_manager', 'manager', 'operations'],
  },
  {
    to: '/tms/contracts',
    section: 'TMS — TRANSPORT MANAGEMENT',
    label: 'Rate Contracts',
    icon: FileText,
    roles: ['admin', 'operations_manager', 'manager'],
  },
  {
    to: '/tms/billing',
    section: 'TMS — TRANSPORT MANAGEMENT',
    label: 'Billing & Settlements',
    icon: CreditCard,
    roles: ['admin', 'operations_manager', 'manager'],
  },
  {
    to: '/tms/partners',
    section: 'TMS — TRANSPORT MANAGEMENT',
    label: 'Transport Partners',
    icon: Users,
    roles: ['admin', 'operations_manager', 'manager'],
  },

  /* ------------------- FINANCE ------------------- */
  {
    to: '/finance/expenses',
    section: 'FINANCE',
    label: 'Expenses',
    icon: CreditCard,
    roles: ['admin'],
  },
  {
    to: '/finance/settlements',
    section: 'FINANCE',
    label: 'Settlements',
    icon: Wallet,
    roles: ['admin', 'operations_manager', 'manager'],
  },
  {
    to: '/finance/invoices',
    section: 'FINANCE',
    label: 'Invoices',
    icon: Receipt,
    roles: ['admin', 'operations_manager', 'manager'],
  },

  /* ------------------- ACCOUNT ------------------- */
  {
    to: '/profile',
    section: 'ACCOUNT',
    label: 'Profile & Settings',
    icon: User,
    roles: ['admin', 'operations_manager', 'manager', 'operations'],
  },
  {
    to: '/support',
    section: 'ACCOUNT',
    label: 'Operations Support',
    icon: HelpCircle,
    roles: ['admin', 'operations_manager', 'manager', 'operations'],
  },
];

/**
 * Customer Portal Navigation.
 * Tailored exclusively for enterprise customers and shippers.
 */
export const customerNavItems: NavItem[] = [
  {
    to: '/customer/dashboard',
    section: 'CUSTOMER PORTAL',
    label: 'Overview',
    icon: Home,
    roles: ['customer'],
    end: true,
  },
  {
    to: '/customer/book-truck',
    section: 'CUSTOMER PORTAL',
    label: 'Book a Truck',
    icon: PlusSquare,
    roles: ['customer'],
  },
  {
    to: '/customer/transport-requests',
    section: 'CUSTOMER PORTAL',
    label: 'My Transport Requests',
    icon: Inbox,
    roles: ['customer'],
  },
  {
    to: '/customer/shipments',
    section: 'CUSTOMER PORTAL',
    label: 'My Shipments',
    icon: Package,
    roles: ['customer'],
  },
  {
    to: '/customer/tracking',
    section: 'CUSTOMER PORTAL',
    label: 'Live Shipment Tracking',
    icon: Compass,
    roles: ['customer'],
  },
  {
    to: '/customer/documents',
    section: 'CUSTOMER PORTAL',
    label: 'Documents & PODs',
    icon: FileCheck,
    roles: ['customer'],
  },
  {
    to: '/customer/invoices',
    section: 'CUSTOMER PORTAL',
    label: 'Invoices & Payments',
    icon: Receipt,
    roles: ['customer'],
  },
  {
    to: '/customer/tasks',
    section: 'FIELD TASKS',
    label: 'EMS Task Tracking',
    icon: ClipboardList,
    roles: ['customer'],
  },
  {
    to: '/customer/tasks/new',
    section: 'FIELD TASKS',
    label: 'EMS Task Requests',
    icon: PlusSquare,
    roles: ['customer'],
  },
  {
    to: '/customer/reports',
    section: 'FIELD TASKS',
    label: 'Reports & Analytics',
    icon: BarChart3,
    roles: ['customer'],
  },
  {
    to: '/customer/profile',
    section: 'ACCOUNT',
    label: 'Profile & Settings',
    icon: Settings,
    roles: ['customer'],
  },
  {
    to: '/customer/support',
    section: 'ACCOUNT',
    label: 'Transport Support',
    icon: HelpCircle,
    roles: ['customer'],
  },
];

/**
 * Employee Portal Navigation.
 * Location-aware task execution and transport assignments.
 */
export const employeeNavItems: NavItem[] = [
  {
    to: '/employee/dashboard',
    section: 'FIELD OPERATIONS',
    label: 'Dashboard',
    icon: Home,
    roles: ['employee', 'field_worker'],
    end: true,
  },
  {
    to: '/nearby',
    section: 'FIELD OPERATIONS',
    label: 'Nearby Tasks',
    icon: MapPin,
    roles: ['employee', 'field_worker'],
  },
  {
    to: '/tasks',
    section: 'FIELD OPERATIONS',
    label: 'My Tasks',
    icon: ClipboardList,
    roles: ['employee', 'field_worker'],
  },
  {
    to: '/checklists',
    section: 'FIELD OPERATIONS',
    label: 'Checklists',
    icon: ListChecks,
    roles: ['employee', 'field_worker'],
  },
  {
    to: '/employee/transport',
    section: 'TRANSPORT OPERATIONS',
    label: 'Transport Assignments',
    icon: Truck,
    roles: ['employee', 'field_worker'],
  },
  {
    to: '/wallet',
    section: 'ACCOUNT',
    label: 'Wallet & Rewards',
    icon: Wallet,
    roles: ['employee', 'field_worker'],
  },
  {
    to: '/employee/profile',
    section: 'ACCOUNT',
    label: 'Profile',
    icon: User,
    roles: ['employee', 'field_worker'],
  },
  {
    to: '/support',
    section: 'ACCOUNT',
    label: 'Support',
    icon: HelpCircle,
    roles: ['employee', 'field_worker'],
  },
];

/**
 * Transporter & Partner Portal Navigation.
 */
export const partnerNavItems: NavItem[] = [
  {
    to: '/partner/dashboard',
    section: 'TRANSPORTER DESK',
    label: 'Partner Dashboard',
    icon: LayoutDashboard,
    roles: ['partner'],
    end: true,
  },
  {
    to: '/partner/enquiries',
    section: 'LOADS & QUOTES',
    label: 'Transport Enquiries',
    icon: Inbox,
    roles: ['partner'],
  },
  {
    to: '/tms/v-loads',
    section: 'LOADS & QUOTES',
    label: 'Available Loads & Quotes',
    icon: Tag,
    roles: ['partner'],
  },
  {
    to: '/partner/shipments',
    section: 'OPERATIONS & FLEET',
    label: 'Assigned Shipments',
    icon: Truck,
    roles: ['partner'],
  },
  {
    to: '/partner/vehicles',
    section: 'OPERATIONS & FLEET',
    label: 'Vehicle & Driver Management',
    icon: Users,
    roles: ['partner'],
  },
  {
    to: '/tms/pods',
    section: 'OPERATIONS & FLEET',
    label: 'POD Submission',
    icon: FileCheck,
    roles: ['partner'],
  },
  {
    to: '/partner/payments',
    section: 'PAYMENTS & SETTLEMENTS',
    label: 'Payment Status & Settlements',
    icon: Wallet,
    roles: ['partner'],
  },
  {
    to: '/partner/profile',
    section: 'ACCOUNT',
    label: 'Profile and Documents',
    icon: User,
    roles: ['partner'],
  },
  {
    to: '/support',
    section: 'ACCOUNT',
    label: 'Support Desk',
    icon: HelpCircle,
    roles: ['partner'],
  },
];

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

  // Enquiry manager is strictly restricted to enquiries and support
  if (role === 'enquiry_manager') {
    return pathname === '/enquiries' || pathname.startsWith('/enquiries/') || pathname === '/support';
  }

  // Customer Portal boundaries
  if (role === 'customer') {
    if (pathname.startsWith('/customer/') || pathname === '/tms/book') return true;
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

  const allItems = [...navItems, ...customerNavItems, ...employeeNavItems, ...partnerNavItems];
  const matches = allItems
    .filter((n) => (n.end ? pathname === n.to : pathname === n.to || pathname.startsWith(n.to + '/')))
    .sort((a, b) => b.to.length - a.to.length);
  if (matches.length === 0) return true;
  const longest = matches[0].to.length;
  return matches.filter((m) => m.to.length === longest).some((m) => m.roles.includes(role));
}
