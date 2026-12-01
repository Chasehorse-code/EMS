import type { FieldDef, FormDef } from '../components/forms/formTypes';

/**
 * Website service forms, field for field from the "Form Requirements for Website Services" sheet.
 * Every form also asks for a verified e-mail: the Enquiry Management System sends the visitor
 * a copy of what they submitted, so forms whose sheet has no e-mail still collect one.
 */

export const INDUSTRIES = [
  'Automotive',
  'FMCG',
  'Pharma & Healthcare',
  'E-commerce & Retail',
  'Manufacturing',
  'Heavy Machinery & Engineering',
  'Chemicals',
  'Electronics',
  'Textiles & Apparel',
  '3PL / Logistics',
  'Other',
];

export const HUB_LOCATIONS = ['Bengaluru', 'New Delhi / NCR', 'Mumbai / Nhava Sheva', 'Chennai', 'Kolkata', 'Hyderabad'];

export const TRUCK_VEHICLES = ['Mini Truck', 'Pickup', '14 Ft', '17 Ft', '20 Ft', '32 Ft', 'Trailer', 'Container', 'Refrigerated Truck'];

export const TERMINAL_VEHICLES = [
  'Mini Truck',
  'Light Commercial Vehicle',
  'Medium Truck',
  'Heavy Truck',
  'Container Truck',
  'Trailer',
  'Multi-Axle Vehicle',
  'Other',
];

export const ONFIELD_SERVICES = [
  'Warehouse Inspection',
  'Unloading Site',
  'Loading Site',
  'Audits at 3PL WH / Sites / Suppliers',
  'GST Offices',
  'On-field Truck Tracking',
  'Documentation Exchange',
  'POD Compliance',
  'Stock Taking',
  'Quality Testing',
];

// Reusable field shapes
const fullName: FieldDef = { key: 'name', label: 'Full Name', type: 'text', required: true, role: 'name', placeholder: 'e.g. Anand Verma' };
const contactPerson: FieldDef = { key: 'name', label: 'Contact Person', type: 'text', required: true, role: 'name', placeholder: 'e.g. Anand Verma' };
const company: FieldDef = { key: 'company', label: 'Company Name', type: 'text', required: true, role: 'company', placeholder: 'e.g. Tata Autocomp' };
const phone: FieldDef = { key: 'phone', label: 'Phone Number', type: 'tel', required: true, role: 'phone', placeholder: '+91 98765 43210' };
const industry: FieldDef = { key: 'industry', label: 'Industry', type: 'select', required: true, options: INDUSTRIES };
const gstOptional: FieldDef = { key: 'gst', label: 'GST Number', type: 'text', placeholder: 'e.g. 29ABCDE1234F1Z5' };

/** 4. Book Truck Now — step 1a: Check Freight Rates */
export const BOOK_TRUCK_RATE_FIELDS: FieldDef[] = [
  { key: 'pickup', label: 'Pickup Location', type: 'text', required: true, role: 'city', placeholder: 'Address or city' },
  { key: 'delivery', label: 'Delivery Location', type: 'text', required: true, placeholder: 'Address or city' },
  { key: 'serviceType', label: 'Service Type', type: 'choice', required: true, wide: true, options: ['Full Truck Load (FTL)', 'Part Truck Load (PTL)', 'Express Delivery', 'Dedicated Vehicle'] },
  { key: 'vehicle', label: 'Truck Capacity', type: 'choice', required: true, wide: true, options: TRUCK_VEHICLES },
  { key: 'trucks', label: 'Number of Trucks', type: 'count', required: true, wide: true },
];

/** Step 1b: Share details to be connected (laid out in two rows; the e-mail follows the phone). */
export const BOOK_TRUCK_CONTACT_FIELDS: FieldDef[] = [
  fullName,
  company,
  phone,
  { ...gstOptional, masked: true },
  { key: 'goods', label: 'Type of Goods', type: 'text', required: true, placeholder: 'e.g. Auto parts, FMCG cartons' },
];

/** Step 2 (after "Book Now"): load details. */
export const BOOK_TRUCK_BOOKING_FIELDS: FieldDef[] = [
  { key: 'deliveryBy', label: 'Expected Delivery Date', type: 'date', required: true },
  { key: 'weight', label: 'Weight', type: 'text', required: true, placeholder: 'e.g. 8 tonnes' },
  { key: 'fragile', label: 'Fragile Goods', type: 'yesno', required: true },
  { key: 'packages', label: 'Number of Packages', type: 'number', required: true },
  { key: 'dimensions', label: 'Dimensions', type: 'text', required: true, wide: true, placeholder: 'L × W × H per package, e.g. 120 × 80 × 100 cm' },
];

/** 5. Book Truck Terminal Space */
export const TERMINAL_SPACE_FORM: FormDef = {
  id: 'terminal-space',
  formType: 'TERMINAL_SPACE',
  title: 'Book Truck Terminal Space',
  fields: [
    fullName,
    company,
    gstOptional,
    industry,
    phone,
    { key: 'terminal', label: 'Preferred Terminal Location', type: 'select', required: true, role: 'city', options: HUB_LOCATIONS },
    { key: 'space', label: 'Space Required', type: 'text', required: true, placeholder: 'e.g. 4 bays or 2,000 sq ft' },
    { key: 'duration', label: 'Booking Duration', type: 'select', required: true, options: ['Up to 2 Hours', 'Half Day', 'Full Day', 'Overnight', 'Multiple Days'] },
    { key: 'vehicles', label: 'Number of Vehicles', type: 'number', required: true },
    { key: 'vehicleType', label: 'Vehicle Type', type: 'select', required: true, options: TERMINAL_VEHICLES },
  ],
  actions: [{ label: 'Reserve Terminal Space' }, { label: 'Request a Quote' }],
  whatsapp: true,
};

/** 6. Deploy On-field Lead */
export const DEPLOY_LEAD_FORM: FormDef = {
  id: 'deploy-lead',
  formType: 'ONFIELD_LEAD',
  title: 'Deploy On-field Lead',
  emailLabel: 'Email ID *',
  fields: [
    company,
    industry,
    contactPerson,
    phone,
    { key: 'location', label: 'Location', type: 'text', required: true, role: 'city', placeholder: 'Site address or city' },
    { key: 'taskDate', label: 'Task Date', type: 'date', required: true },
  ],
  followUp: {
    buttonLabel: 'Request On-Field Lead',
    fields: [
      { key: 'leads', label: 'Number of CH Leads Required', type: 'number', required: true },
      { key: 'service', label: 'Required Service (choose one or more)', type: 'multiselect', required: true, options: ONFIELD_SERVICES, wide: true },
    ],
  },
  actions: [],
  whatsapp: true,
};

/** 7. Secure Trip Finance */
export const TRIP_FINANCE_FORM: FormDef = {
  id: 'trip-finance',
  formType: 'TRIP_FINANCE',
  title: 'Secure Trip Finance',
  fields: [
    fullName,
    company,
    industry,
    { key: 'gst', label: 'GST Number', type: 'text', required: true, placeholder: 'e.g. 29ABCDE1234F1Z5' },
    phone,
    { key: 'trip', label: 'Trip Details', type: 'textarea', required: true, placeholder: 'Route, dates and load for the trip(s)' },
    { key: 'amount', label: 'Finance Required', type: 'text', required: true, placeholder: 'Amount in ₹' },
    { key: 'trips', label: 'Number of Trips', type: 'number', required: true },
    { key: 'freightValue', label: 'Estimated Freight Value', type: 'text', required: true, placeholder: 'Amount in ₹' },
    { key: 'vehicleType', label: 'Vehicle Type', type: 'select', required: true, options: TRUCK_VEHICLES },
    { key: 'message', label: 'Message', type: 'textarea', role: 'message' },
  ],
  actions: [{ label: 'Apply for Trip Finance' }],
};

/** 8. Request for On-site Store */
export const ONSITE_STORE_FORM: FormDef = {
  id: 'onsite-store',
  formType: 'HSE_ONSITE_STORE',
  title: 'Request for On-site Store',
  fields: [
    company,
    contactPerson,
    phone,
    { key: 'site', label: 'Site Location', type: 'text', required: true, role: 'city', placeholder: 'Plant or warehouse address' },
    { key: 'size', label: 'Company Size', type: 'select', required: true, options: ['1–50 employees', '51–200 employees', '201–1,000 employees', '1,000+ employees'] },
    { key: 'message', label: 'Requirements', type: 'textarea', required: true, role: 'message', placeholder: 'PPE items, headcount to cover, timelines…' },
  ],
  actions: [{ label: 'Request On-site Store' }],
};

/** 15. Connect Now */
export const CONNECT_FORM: FormDef = {
  id: 'connect',
  formType: 'CONTACT',
  title: 'Connect Now',
  fields: [
    fullName,
    phone,
    { key: 'message', label: 'Message / Requirement', type: 'textarea', required: true, role: 'message' },
  ],
  actions: [{ label: 'Connect Now' }],
};

/* ---------- Partners: combined "Logistics Market Partners" form (sheet items 10–14) ---------- */

/** Step 1 — asked once, whatever the role. */
export const PARTNER_COMMON_FIELDS: FieldDef[] = [
  { ...fullName, label: 'Full Name / Contact Person' },
  phone,
];

const partnerGst: FieldDef = { key: 'gst', label: 'GST Number', type: 'text', placeholder: 'e.g. 29ABCDE1234F1Z5', masked: true };
const currentLocation: FieldDef = { key: 'location', label: 'Current Location', type: 'text', required: true, role: 'city', placeholder: 'City' };

export interface PartnerRole {
  id: string;
  label: string;
  hint: string;
  /** Step 3 — only this role's own questions. */
  fields: FieldDef[];
  /** Roles whose sheet asks for a company name get a required Company Name as their first question. */
  needsCompany?: boolean;
  formType: 'PARTNER_TRANSPORT' | 'PARTNER_TERMINAL';
}

export const PARTNER_ROLES: PartnerRole[] = [
  {
    id: 'transport-professional',
    label: 'Transportation Professional',
    hint: 'Run vehicles on your own or with a small team',
    formType: 'PARTNER_TRANSPORT',
    fields: [
      partnerGst,
      currentLocation,
      { key: 'vehicles', label: 'Number of Vehicles', type: 'number', required: true },
    ],
  },
  {
    id: 'fleet-owner',
    label: 'Transporter / Fleet Owner',
    hint: 'Own and operate a fleet of trucks',
    formType: 'PARTNER_TRANSPORT',
    needsCompany: true,
    fields: [partnerGst, { key: 'fleet', label: 'Fleet Size', type: 'number', required: true }],
  },
  {
    id: 'driver',
    label: 'Driver',
    hint: 'Professional commercial vehicle driver',
    formType: 'PARTNER_TRANSPORT',
    fields: [
      { key: 'license', label: 'Driving License Number', type: 'text', required: true, placeholder: 'e.g. KA01 20190012345' },
      { key: 'experience', label: 'Experience', type: 'select', required: true, options: ['Less than 1 year', '1–3 years', '3–5 years', '5–10 years', '10+ years'] },
    ],
  },
  {
    id: 'freight-trader',
    label: 'Freight Trader',
    hint: 'Broker or trade freight loads',
    formType: 'PARTNER_TRANSPORT',
    needsCompany: true,
    fields: [
      { key: 'routes', label: 'Which Routes', type: 'text', required: true, placeholder: 'e.g. Pune – Chennai, Delhi – Mumbai' },
      currentLocation,
      { key: 'business', label: 'Business Type', type: 'text', required: true, placeholder: 'e.g. Load broker, freight forwarder' },
    ],
  },
  {
    id: 'freight-financials',
    label: 'Freight Financials',
    hint: 'Finance, insurance or payment services for freight',
    formType: 'PARTNER_TRANSPORT',
    needsCompany: true,
    fields: [
      { key: 'servicesOffered', label: 'Services Offered', type: 'text', required: true, placeholder: 'e.g. Trip finance, freight insurance, fuel cards' },
      currentLocation,
      { key: 'service', label: 'Service Details', type: 'textarea', required: true, role: 'message', placeholder: 'What you offer and to whom' },
    ],
  },
  {
    id: 'terminal-owner',
    label: 'Truck Terminal Space Owner',
    hint: 'List your yard, warehouse bay or truck parking',
    formType: 'PARTNER_TERMINAL',
    needsCompany: true,
    fields: [
      { key: 'location', label: 'Terminal Location', type: 'text', required: true, role: 'city', placeholder: 'Address or city' },
      { key: 'space', label: 'Space Available', type: 'text', required: true, placeholder: 'e.g. 40 bays or 5,000 sq ft' },
      { key: 'bays', label: 'Number of Bays', type: 'number', required: true },
    ],
  },
];
