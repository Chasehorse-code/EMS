import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  PackageSearch,
  Zap,
  Send,
  CheckCircle2,
  AlertCircle,
  Truck,
  Undo2,
  Users,
  MessageSquareWarning,
  ShoppingCart,
  MonitorPlay,
  Copy,
  Check,
  Mail,
  MessageCircle,
  Loader2,
  ArrowRight,
  ArrowLeft,
  type LucideIcon,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { MOCK_DASHBOARD_DATA } from '../../data/dashboard';
import { APP_CONFIG } from '../../lib/config';
import { VerifiedEmailField } from '../../components/enquiries/VerifiedEmailField';
import { useEnquiry } from '../../components/enquiries/useEnquiry';
import { ContactSummary, usePrefillContact, useRememberTyped } from '../../components/enquiries/ContactPrefill';
import { EnquiryError } from '../../components/enquiries/EnquiryReceiptCard';
import {
  formatMobile10Input,
  isValidCompanyName,
  isValidMobile10,
  MOBILE_10_ERROR,
  COMPANY_NAME_ERROR,
} from '../../lib/enquiries';
import { vehicleQueryProblem } from '../live-market/trackingRules';
import {
  enquiryService,
  REQUEST_STATUSES,
  type ServiceRequestRecord,
} from '../../services';

type Tab = 'live' | 'track';
type LiveStage = 'services' | 'form';

/** The six headline services shown in the widget. The full 17-service catalogue stays on the main site. */
const LIVE_SERVICES: { id: string; label: string; icon: LucideIcon }[] = [
  { id: 'deploy', label: 'Deploy', icon: Users },
  { id: 'returns', label: 'Return Management', icon: Undo2 },
  { id: 'complaints-cx', label: 'Customer Complaints CX', icon: MessageSquareWarning },
  { id: 'track-vehicle', label: 'Track Your Vehicle', icon: Truck },
  { id: 'procurement', label: 'Procurement', icon: ShoppingCart },
  { id: 'portal-demo', label: 'Portal Demo', icon: MonitorPlay },
];

const EMPTY_FORM = {
  name: '',
  phone: '',
  email: '',
  company: '',
  deployCity: '',
  returnCity: '',
  complaintRef: '',
  trackVehicleRef: '',
  procurementType: 'Logistics procurement (Truck)',
  procurementRoute: '',
  demoModule: 'Full GELP Platform',
  message: '',
};
type FormState = typeof EMPTY_FORM;
type Errors = Partial<Record<keyof FormState | 'service', string>>;

function validate(f: FormState, services: string[], signedIn = false): Errors {
  const e: Errors = {};
  // Signed in: the account supplies name, phone, e-mail and company.
  if (!signedIn) {
    if (f.name.trim().length < 2) e.name = 'Enter your full name.';
    if (!isValidMobile10(f.phone)) e.phone = MOBILE_10_ERROR;
    // E-mail is checked (and verified by code) in <VerifiedEmailField />.
    if (!f.company.trim()) e.company = 'Enter your company name.';
    else if (!isValidCompanyName(f.company)) e.company = COMPANY_NAME_ERROR;
  }
  if (services.length === 0) e.service = 'Choose at least one service.';
  if (services.includes('Deploy') && !f.deployCity.trim()) e.deployCity = 'Enter deployment city / hub.';
  if (services.includes('Track Your Vehicle')) {
    const vp = vehicleQueryProblem(f.trackVehicleRef);
    if (vp) e.trackVehicleRef = vp;
  }
  return e;
}

const formatDate = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Existing demo orders remain trackable by ID so earlier tracking links keep working. */
const ORDERS = MOCK_DASHBOARD_DATA.orders;
function demoOrderAsRecord(query: string): ServiceRequestRecord | null {
  const q = query.trim().toLowerCase();
  const o = ORDERS.find((x) => [x.id, x.trackingNumber].some((v) => v.toLowerCase() === q));
  if (!o) return null;
  const status = o.status === 'Delivered' || o.status === 'Active' ? 'Completed' : 'In Progress';
  const at = new Date(o.date).toISOString();
  return {
    referenceId: `${o.id} · ${o.trackingNumber}`,
    name: '',
    phone: '',
    email: '',
    company: '',
    service: o.category,
    message: o.items,
    createdAt: at,
    updatedAt: at,
    status,
    history: [{ status, at, note: o.status }],
  };
}

function buildMessage(
  r: { referenceId: string; service: string; name: string; phone: string; email: string; company: string; message?: string },
  extra?: Partial<FormState>,
) {
  const lines = [
    `New service request: ${r.referenceId}`,
    '',
    `Name: ${r.name}`,
    `Mobile: ${r.phone}`,
    `Email: ${r.email}`,
    `Company: ${r.company}`,
    `Services: ${r.service}`,
  ];
  if (extra?.deployCity) lines.push(`Deployment city: ${extra.deployCity}`);
  if (extra?.trackVehicleRef) lines.push(`Vehicle / shipment ref: ${extra.trackVehicleRef}`);
  if (extra?.returnCity) lines.push(`Return pickup city: ${extra.returnCity}`);
  if (extra?.complaintRef) lines.push(`Order / shipment ref: ${extra.complaintRef}`);
  if (extra?.procurementRoute) lines.push(`Procurement (${extra.procurementType}): ${extra.procurementRoute}`);
  if (extra?.demoModule && r.service.includes('Portal Demo')) lines.push(`Demo module: ${extra.demoModule}`);
  if (r.message?.trim()) lines.push('', `Requirement: ${r.message.trim()}`);
  return lines.join('\n');
}

/** Hero right-hand card: select services, raise a live service request, or track an existing one. */
export const HeroTrackEnquiry: React.FC = () => {
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>('live');
  /** Collapsed: only the Live and Track buttons show; clicking one opens its panel. */
  const [open, setOpen] = useState(false);
  const [stage, setStage] = useState<LiveStage>('services');
  const [selectedServices, setSelectedServices] = useState<string[]>([]);
  const [serviceError, setServiceError] = useState<string>('');
  const [redirectInfo, setRedirectInfo] = useState<{ to: string; label: string; seconds: number | null } | null>(null);

  // ---- Live Form ----
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [errors, setErrors] = useState<Errors>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState<ServiceRequestRecord | null>(null);
  const [copied, setCopied] = useState(false);
  const enquiry = useEnquiry();
  usePrefillContact(enquiry.contactDefaults, (d) =>
    setForm((f) => ({ ...f, name: f.name || d.name, phone: f.phone || d.phone, company: f.company || d.company })));
  useRememberTyped(enquiry.signedIn, form);

  useEffect(() => {
    if (!redirectInfo || redirectInfo.seconds === null) return;
    if (redirectInfo.seconds <= 0) {
      navigate(redirectInfo.to);
      return;
    }
    const t = window.setTimeout(() => {
      setRedirectInfo((r) => (r && r.seconds !== null ? { ...r, seconds: r.seconds - 1 } : null));
    }, 1000);
    return () => window.clearTimeout(t);
  }, [redirectInfo, navigate]);

  const set = (key: keyof FormState, value: string) => {
    const nextVal = key === 'phone' ? formatMobile10Input(value) : value;
    setForm((f) => ({ ...f, [key]: nextVal }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const toggleService = (label: string) => {
    setSelectedServices((prev) => {
      const exists = prev.includes(label);
      const next = exists ? prev.filter((s) => s !== label) : [...prev, label];
      return next;
    });
    if (serviceError) setServiceError('');
    if (errors.service) setErrors((e) => ({ ...e, service: undefined }));
  };

  const handleGetItDone = () => {
    if (selectedServices.length === 0) {
      setServiceError('Please select at least one service to continue.');
      return;
    }
    setServiceError('');
    setStage('form');
  };

  const submitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = validate(form, selectedServices, enquiry.signedIn);
    setErrors(errs);
    if (Object.keys(errs).length) {
      const first = Object.keys(errs)[0];
      document.getElementById(`live-${first}`)?.focus();
      return;
    }

    const servicesText = selectedServices.join(', ');
    const serviceDetails: Record<string, string> = {
      Services: servicesText,
      Count: String(selectedServices.length),
      ...(selectedServices.includes('Deploy') && form.deployCity.trim() ? { 'Deployment City': form.deployCity.trim() } : {}),
      ...(selectedServices.includes('Return Management') && form.returnCity.trim() ? { 'Return Pickup City': form.returnCity.trim() } : {}),
      ...(selectedServices.includes('Customer Complaints CX') && form.complaintRef.trim() ? { 'Order / Shipment Ref': form.complaintRef.trim() } : {}),
      ...(selectedServices.includes('Track Your Vehicle') && form.trackVehicleRef.trim() ? { 'Vehicle / Shipment Ref': form.trackVehicleRef.trim().toUpperCase() } : {}),
      ...(selectedServices.includes('Procurement') ? { 'Procurement Type': form.procurementType, ...(form.procurementRoute.trim() ? { 'Procurement Route': form.procurementRoute.trim() } : {}) } : {}),
      ...(selectedServices.includes('Portal Demo') ? { 'Demo Module': form.demoModule } : {}),
    };

    // Stored in the Enquiry Management System (team alerted, visitor e-mailed a copy).
    setSubmitting(true);
    const receipt = await enquiry.submit({
      formType: 'HERO_ENQUIRY',
      name: form.name.trim(),
      phone: form.phone.trim(),
      company: form.company.trim(),
      city: form.deployCity.trim() || form.returnCity.trim() || undefined,
      message: form.message.trim() || undefined,
      details: serviceDetails,
    });
    if (!receipt) {
      setSubmitting(false);
      return;
    }

    // Also kept in this browser under the same reference so "Track" keeps working here.
    const res = await enquiryService.createServiceRequest({
      referenceId: receipt.reference,
      name: form.name.trim(),
      phone: form.phone.trim(),
      email: enquiry.email.trim(),
      company: form.company.trim(),
      service: servicesText,
      message: form.message.trim() || undefined,
    });
    setSubmitting(false);
    if (res.data) {
      setSubmitted(res.data);
      if (selectedServices.includes('Track Your Vehicle') && form.trackVehicleRef.trim()) {
        setRedirectInfo({
          to: `/live-market/tracking?ref=${encodeURIComponent(form.trackVehicleRef.trim().toUpperCase())}`,
          label: 'Live Tracking',
          seconds: 5,
        });
      } else if (selectedServices.includes('Deploy')) {
        setRedirectInfo({ to: '/live-market/on-field-lead', label: 'Deploy On-Field Lead', seconds: 5 });
      } else if (selectedServices.includes('Procurement')) {
        setRedirectInfo({ to: '/live-market/book-truck', label: 'Logistics Procurement', seconds: 5 });
      } else if (selectedServices.includes('Portal Demo')) {
        setRedirectInfo({ to: '/platform', label: 'Platform Overview', seconds: 5 });
      }
    }
  };

  const copyRef = async () => {
    if (!submitted) return;
    try {
      await navigator.clipboard.writeText(submitted.referenceId);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard unavailable */
    }
  };

  // ---- Track ----
  const [trackId, setTrackId] = useState('');
  const [trackPhone, setTrackPhone] = useState('');
  const [tracking, setTracking] = useState(false);
  const [result, setResult] = useState<ServiceRequestRecord | null | undefined>(undefined);

  const submitTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    const demo = demoOrderAsRecord(trackId);
    if (demo) {
      setResult(demo);
      return;
    }
    setTracking(true);
    const res = await enquiryService.trackServiceRequest(trackId, trackPhone);
    setTracking(false);
    setResult(res.data ?? null);
  };

  const inputCls =
    'w-full px-3.5 py-2 rounded-xl border border-[#E2DED5] bg-white text-sm text-[#171717] placeholder:text-[#A8A29A] outline-none focus:border-[#C8582F] focus:ring-2 focus:ring-[#C8582F]/15 transition';
  const errCls = '!border-red-500';
  const trackInputCls =
    'w-full px-2.5 py-1 rounded-lg border border-[#E2DED5] bg-white text-[11px] text-[#171717] placeholder:text-[#A8A29A] outline-none focus:border-[#C8582F] focus:ring-2 focus:ring-[#C8582F]/15 transition';

  const field = (
    key: keyof FormState,
    placeholder: string,
    props: React.InputHTMLAttributes<HTMLInputElement> = {},
    wrapperClass = '',
  ) => (
    <div className={wrapperClass}>
      <input
        id={`live-${key}`}
        value={form[key]}
        onChange={(e) => set(key, e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder.replace(' *', '')}
        aria-invalid={!!errors[key]}
        aria-describedby={errors[key] ? `live-${key}-err` : undefined}
        className={`${inputCls} ${errors[key] ? errCls : ''}`}
        {...props}
      />
      {errors[key] && (
        <p id={`live-${key}-err`} className="mt-1 text-[11px] font-semibold text-red-600">
          {errors[key]}
        </p>
      )}
    </div>
  );

  return (
    <div
      className={`mx-auto bg-white rounded-2xl border border-[#E2DED5] shadow-[0_16px_40px_-20px_rgba(23,23,23,0.18)] overflow-hidden transition-[max-width] duration-300 ${
        open ? (tab === 'track' ? 'max-w-[320px]' : 'max-w-[400px]') : 'max-w-[260px]'
      }`}
    >
      {/* Live / Track: two small buttons. Live scrolls down to the India network map; Track opens its panel (click again to close) */}
      <div role="tablist" aria-label="Live request or track" className={`grid grid-cols-2 gap-1 p-1 ${open ? 'pb-0' : ''}`}>
        {([
          { id: 'live', label: 'Live', icon: Zap },
          { id: 'track', label: 'Track', icon: PackageSearch },
        ] as const).map(({ id, label, icon: Icon }) => {
          const active = open && tab === id;
          return (
            <button
              key={id}
              role="tab"
              aria-selected={active}
              aria-expanded={active}
              type="button"
              onClick={() => {
                if (id === 'live') {
                  setOpen(false);
                  (document.getElementById('network-map-card') ?? document.getElementById('network-map'))?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                } else if (active) {
                  setOpen(false);
                } else {
                  setTab(id);
                  setOpen(true);
                }
              }}
              className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-[13px] font-bold transition-all focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C8582F] ${
                active
                  ? 'bg-[#C8582F] text-white shadow-md shadow-[#C8582F]/25'
                  : 'bg-[#F6F3EE] text-[#171717] hover:bg-[#F7ECE6]'
              }`}
            >
              <Icon className={`w-4 h-4 ${active ? 'text-white' : 'text-[#C8582F]'}`} />
              {label}
              {id === 'live' && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" aria-hidden />}
            </button>
          );
        })}
      </div>

      <AnimatePresence initial={false}>
      {open && (
      <motion.div
        key="panel"
        initial={{ height: 0, opacity: 0 }}
        animate={{ height: 'auto', opacity: 1 }}
        exit={{ height: 0, opacity: 0 }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        className="overflow-hidden"
      >
      <div className={tab === 'track' ? 'px-2.5 pt-2 pb-2.5' : 'px-3 pt-2.5 pb-3'}>
        {tab === 'track' ? (
          /* ======================= TRACK ======================= */
          <div className="space-y-1.5">
            <div>
              <h3 className="font-hero text-[12px] font-extrabold tracking-tight text-[#171717]">Track your request</h3>
              <p className="text-[10px] leading-snug text-[#625E58]">Enter your reference ID and registered mobile number.</p>
            </div>

            {/* Reference ID, mobile number and the Track button on one row */}
            <form onSubmit={submitTrack}>
              <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-1">
                <input
                  value={trackId}
                  onChange={(e) => {
                    setTrackId(e.target.value);
                    setResult(undefined);
                  }}
                  placeholder="Reference ID"
                  aria-label="Reference ID"
                  className={trackInputCls}
                  required
                />
                <input
                  type="tel"
                  maxLength={10}
                  inputMode="numeric"
                  value={trackPhone}
                  onChange={(e) => {
                    setTrackPhone(formatMobile10Input(e.target.value));
                    setResult(undefined);
                  }}
                  placeholder="10-digit mobile"
                  aria-label="Registered mobile number"
                  autoComplete="tel-national"
                  className={trackInputCls}
                  required={!/^(ord-|ch-trk-)/i.test(trackId.trim())}
                />
              <button
                type="submit"
                disabled={tracking}
                className="w-full sm:w-auto px-2.5 py-1 rounded-lg bg-[#171717] hover:bg-[#C8582F] disabled:opacity-70 text-white transition-colors flex items-center justify-center gap-1.5 text-[11px] font-bold"
              >
                {tracking ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                Track
              </button>
              </div>
            </form>

            {result && <TrackResult record={result} />}

            {result === null && (
              <div className="rounded-xl border border-[#C8582F]/25 bg-[#F7ECE6] p-2.5 flex gap-2 text-[11px] leading-snug">
                <AlertCircle className="w-4 h-4 text-[#C8582F] shrink-0" />
                <div className="text-[#625E58]">You entered a wrong ID.</div>
              </div>
            )}

          </div>
        ) : submitted ? (
          /* ======================= SUCCESS ======================= */
          <div className="py-2 text-center space-y-4">
            <div className="w-14 h-14 mx-auto rounded-full bg-[#F7ECE6] flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8 text-[#C8582F]" />
            </div>
            <div className="space-y-1">
              <h3 className="font-hero text-2xl font-extrabold tracking-tight text-[#171717]">Request submitted</h3>
              <p className="text-sm text-[#625E58] max-w-xs mx-auto">
                Thanks, {submitted.name.split(' ')[0]}. Our team will contact you shortly about{' '}
                <strong className="text-[#171717]">{submitted.service}</strong>.
              </p>
            </div>

            <div className="rounded-2xl border border-[#E2DED5] bg-[#FAF8F5] p-4">
              <div className="text-[11px] font-bold uppercase tracking-widest text-[#8C877D]">Reference ID</div>
              <div className="mt-1 flex items-center justify-center gap-2">
                <span className="font-mono text-xl font-extrabold text-[#171717]">{submitted.referenceId}</span>
                <button
                  type="button"
                  onClick={copyRef}
                  aria-label="Copy reference ID"
                  className="p-1.5 rounded-lg text-[#625E58] hover:text-[#C8582F] hover:bg-white transition"
                >
                  {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>
              <p className="mt-1 text-[11px] text-[#8C877D]">Save this ID to track your request.</p>
            </div>

            <p className="text-xs text-[#625E58]">
              We opened WhatsApp with your request details. Tap <strong>Send</strong> to reach our team.
            </p>

            {redirectInfo && (
              <div className="rounded-xl bg-[#FAF8F5] border border-[#E2DED5] p-3 text-xs space-y-2">
                {redirectInfo.seconds !== null && (
                  <p className="text-[#625E58]">
                    Redirecting to <strong>{redirectInfo.label}</strong> in {redirectInfo.seconds}s…{' '}
                    <button
                      type="button"
                      onClick={() => setRedirectInfo((r) => (r ? { ...r, seconds: null } : null))}
                      className="underline font-semibold text-[#171717]"
                    >
                      Stay here
                    </button>
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => navigate(redirectInfo.to)}
                  className="w-full py-2 rounded-lg bg-[#C8582F] text-white font-bold inline-flex items-center justify-center gap-1.5 hover:bg-[#AE4A26]"
                >
                  Continue to {redirectInfo.label} <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <a
                href={`https://wa.me/${APP_CONFIG.ENQUIRY_WHATSAPP_NUMBER}?text=${encodeURIComponent(
                  buildMessage({ ...submitted, message: submitted.message ?? '' }, form)
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="py-2.5 rounded-xl border border-[#E2DED5] hover:border-[#171717] text-xs font-bold text-[#171717] flex items-center justify-center gap-1.5 transition"
              >
                <MessageCircle className="w-4 h-4" /> Open WhatsApp again
              </a>
              <a
                href={`mailto:${APP_CONFIG.SUPPORT_EMAIL}?cc=${encodeURIComponent(submitted.email)}&subject=${encodeURIComponent(
                  `Service request ${submitted.referenceId}`
                )}&body=${encodeURIComponent(buildMessage({ ...submitted, message: submitted.message ?? '' }, form))}`}
                className="py-2.5 rounded-xl border border-[#E2DED5] hover:border-[#171717] text-xs font-bold text-[#171717] flex items-center justify-center gap-1.5 transition"
              >
                <Mail className="w-4 h-4" /> Email a copy
              </a>
            </div>

            <div className="flex items-center justify-center gap-4 text-sm">
              <button
                type="button"
                onClick={() => {
                  setTrackId(submitted.referenceId);
                  setTrackPhone(submitted.phone);
                  setResult(submitted);
                  setTab('track');
                }}
                className="font-bold text-[#171717] hover:text-[#C8582F]"
              >
                Track this request
              </button>
              <span className="text-[#E2DED5]">|</span>
              <button
                type="button"
                onClick={() => {
                  setSubmitted(null);
                  setForm({ ...EMPTY_FORM, name: enquiry.contactDefaults.name, phone: enquiry.contactDefaults.phone, company: enquiry.contactDefaults.company });
                  setSelectedServices([]);
                  setStage('services');
                }}
                className="font-bold text-[#C8582F] hover:underline"
              >
                New request
              </button>
            </div>
          </div>
        ) : stage === 'services' ? (
          /* ======================= STAGE 1: SERVICES SELECTION BLOCK ======================= */
          <AnimatePresence mode="wait">
            <motion.div
              key="services-stage"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.25 }}
              className="space-y-1.5"
            >
              <div className="space-y-0.5">
                <h3 className="font-hero text-[13px] font-extrabold tracking-tight text-[#171717]">
                  Get it done, live with Chasehorse
                </h3>
              </div>

              {/* Three rows of two service tiles */}
              <div className="grid grid-cols-3 gap-1.5">
                {LIVE_SERVICES.map((service) => {
                  const selected = selectedServices.includes(service.label);
                  const Icon = service.icon;
                  return (
                    <button
                      key={service.id}
                      type="button"
                      role="checkbox"
                      aria-checked={selected}
                      onClick={() => toggleService(service.label)}
                      className={`group relative flex items-center gap-2 px-1.5 py-1 min-h-[32px] rounded-lg border text-left transition-all duration-200 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C8582F] ${
                        selected
                          ? 'border-[#C8582F] bg-[#F7ECE6] ring-1 ring-[#C8582F]/40'
                          : 'border-[#E2DED5] bg-white hover:border-[#C8582F]/40 hover:bg-[#FAF8F5]'
                      }`}
                    >
                      <span
                        className={`shrink-0 w-5 h-5 rounded-md flex items-center justify-center transition-colors ${
                          selected ? 'bg-[#C8582F] text-white' : 'bg-[#F6F1EA] text-[#625E58] group-hover:text-[#171717]'
                        }`}
                      >
                        {selected ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : <Icon className="w-3.5 h-3.5" />}
                      </span>
                      <span className="min-w-0 text-[10px] font-bold text-[#171717] leading-tight">{service.label}</span>
                    </button>
                  );
                })}

              </div>

              {/* Status info & validation */}
              {serviceError ? (
                <p className="text-[11px] font-semibold text-red-600 text-center animate-shake">
                  {serviceError}
                </p>
              ) : selectedServices.length > 0 ? (
                <div className="flex items-center justify-center gap-1.5 text-xs text-[#625E58]">
                  <span className="font-bold text-[#C8582F]">{selectedServices.length}</span>
                  <span>{selectedServices.length === 1 ? 'service' : 'services'} selected &bull; click to modify</span>
                </div>
              ) : null}

              {/* Get it done CTA button */}
              <button
                type="button"
                onClick={handleGetItDone}
                className="w-full py-1.5 rounded-lg bg-[#C8582F] hover:bg-[#AE4A26] text-white font-hero font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-[#C8582F]/25 hover:shadow-[#C8582F]/35 active:scale-[0.99] transition-all group"
              >
                <span>Get it done</span>
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
              </button>
            </motion.div>
          </AnimatePresence>
        ) : (
          /* ======================= STAGE 2: LIVE FORM ======================= */
          <AnimatePresence mode="wait">
            <motion.form
              key="form-stage"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.25 }}
              onSubmit={submitRequest}
              noValidate
              className="space-y-3"
            >
              {/* Back to services navigation */}
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setStage('services')}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#625E58] hover:text-[#C8582F] transition-colors group"
                >
                  <ArrowLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-0.5" />
                  <span>Back to services</span>
                </button>
                <span className="text-[11px] font-semibold text-[#8C877D]">
                  Step 2 of 2
                </span>
              </div>

              <div className="space-y-0.5">
                <h3 className="font-hero text-xl xl:text-[22px] font-extrabold tracking-tight text-[#171717]">
                  Get it done, live with Chasehorse
                </h3>
                <p className="text-[13px] text-[#625E58]">Raise a service request, book logistics, or get immediate support.</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {enquiry.signedIn ? (
                  <div className="sm:col-span-2">
                    <ContactSummary signedIn remembered={false} name={form.name} email={enquiry.email} phone={form.phone} onForget={enquiry.forget} />
                  </div>
                ) : (
                  <>
                    {field('name', 'Full name *', { autoComplete: 'name' })}
                    {field('phone', 'Mobile number *', { type: 'tel', autoComplete: 'tel-national', inputMode: 'numeric', maxLength: 10 })}
                    {field('company', 'Company name *', { autoComplete: 'organization' }, 'sm:col-span-2')}
                    <div className="sm:col-span-2 text-xs">
                      <VerifiedEmailField {...enquiry.emailField} id="live-email" label="Email address *" />
                    </div>
                    {enquiry.rememberedVisitor && (
                      <div className="sm:col-span-2">
                        <ContactSummary
                          signedIn={false}
                          remembered
                          name={form.name}
                          email={enquiry.email}
                          onForget={() => { enquiry.forget(); setForm((f) => ({ ...f, name: '', phone: '', company: '' })); }}
                        />
                      </div>
                    )}
                  </>
                )}
                {selectedServices.includes('Deploy') &&
                  field('deployCity', 'Deployment city / hub *', {}, 'sm:col-span-2')}
                {selectedServices.includes('Track Your Vehicle') &&
                  field('trackVehicleRef', 'Vehicle No. or Shipment Ref * (e.g. AP 03 2026)', {}, 'sm:col-span-2')}
                {selectedServices.includes('Return Management') &&
                  field('returnCity', 'Return pickup city', {}, 'sm:col-span-2')}
                {selectedServices.includes('Customer Complaints CX') &&
                  field('complaintRef', 'Order / shipment reference', {}, 'sm:col-span-2')}
                {selectedServices.includes('Procurement') && (
                  <>
                    <select
                      aria-label="Procurement category"
                      value={form.procurementType}
                      onChange={(e) => set('procurementType', e.target.value)}
                      className={inputCls}
                    >
                      <option value="Logistics procurement (Truck)">Logistics procurement (Truck)</option>
                      <option value="Raw material procurement">Raw material procurement</option>
                    </select>
                    {field('procurementRoute', 'Pickup → Delivery city')}
                  </>
                )}
                {selectedServices.includes('Portal Demo') && (
                  <select
                    aria-label="Demo module"
                    value={form.demoModule}
                    onChange={(e) => set('demoModule', e.target.value)}
                    className={`${inputCls} sm:col-span-2`}
                  >
                    <option value="Full GELP Platform">Full GELP Platform</option>
                    <option value="EMS Field Workforce Portal">EMS Field Workforce Portal</option>
                    <option value="TMS Transport Portal">TMS Transport Portal</option>
                  </select>
                )}
              </div>

              {/* Multi-service selection: pre-selected and modifiable */}
              <fieldset>
                <div className="flex items-center justify-between mb-1.5">
                  <legend className="text-xs font-bold text-[#171717]">
                    Selected services <span className="text-[#C8582F]">*</span>
                  </legend>
                  <span className="text-[11px] font-medium text-[#8C877D]">
                    {selectedServices.length > 0 ? `${selectedServices.length} selected` : 'Select at least one'}
                  </span>
                </div>
                <div
                  id="live-service"
                  tabIndex={-1}
                  aria-invalid={!!errors.service}
                  className="flex flex-wrap gap-1.5 outline-none"
                >
                  {LIVE_SERVICES.map(({ id, label, icon: Icon }) => {
                    const active = selectedServices.includes(label);
                    return (
                      <button
                        key={id}
                        type="button"
                        role="checkbox"
                        aria-checked={active}
                        onClick={() => toggleService(label)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border text-[12px] font-semibold leading-none transition-all focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C8582F] ${
                          active
                            ? 'border-[#C8582F] bg-[#F7ECE6] text-[#171717] ring-1 ring-[#C8582F]'
                            : `bg-white text-[#3D3A35] hover:border-[#171717]/40 hover:bg-[#FAF8F5] ${errors.service ? 'border-red-300' : 'border-[#E2DED5]'}`
                        }`}
                      >
                        {active ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#C8582F]" />
                        ) : (
                          <Icon className="w-3.5 h-3.5 text-[#8C877D]" />
                        )}
                        {label}
                      </button>
                    );
                  })}
                </div>
                {errors.service && <p className="mt-1 text-[11px] font-semibold text-red-600">{errors.service}</p>}
              </fieldset>

              <textarea
                value={form.message}
                onChange={(e) => set('message', e.target.value)}
                placeholder="Describe your requirement (optional)"
                aria-label="Requirement description"
                rows={2}
                className={`${inputCls} resize-none`}
              />

              <EnquiryError message={enquiry.error} />
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3.5 rounded-xl bg-[#C8582F] hover:bg-[#AE4A26] disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-bold flex items-center justify-center gap-2 shadow-lg shadow-[#C8582F]/25 transition-colors"
              >
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                {enquiry.token ? 'Book Now to Submit' : 'Verify your e-mail to submit'}
              </button>
            </motion.form>
          </AnimatePresence>
        )}
      </div>
      </motion.div>
      )}
      </AnimatePresence>
    </div>
  );
};

/** Tracking result card with status progress and history. */
const TrackResult: React.FC<{ record: ServiceRequestRecord }> = ({ record }) => {
  const stepIndex = REQUEST_STATUSES.indexOf(record.status);
  const done = record.status === 'Completed';
  return (
    <div className="rounded-xl border border-[#E2DED5] bg-[#FAF8F5] p-3 space-y-2.5 text-[11px]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[11px] font-mono font-bold uppercase tracking-widest text-[#8C877D] break-all">
            {record.referenceId}
          </div>
          <div className="mt-1 font-bold text-sm text-[#171717]">{record.service}</div>
          {record.message && <div className="text-xs text-[#625E58] line-clamp-2">{record.message}</div>}
        </div>
        <span
          className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-bold ${
            done ? 'bg-emerald-50 text-emerald-700' : 'bg-[#F7ECE6] text-[#C8582F]'
          }`}
        >
          {record.status}
        </span>
      </div>

      {/* Progress */}
      <ol className="flex items-center">
        {REQUEST_STATUSES.map((s, i) => {
          const reached = i <= stepIndex;
          return (
            <li key={s} className="flex-1 flex items-center last:flex-none">
              <div className="flex flex-col items-center gap-1">
                <span
                  className={`w-6 h-6 rounded-full flex items-center justify-center ${
                    reached ? 'bg-[#C8582F] text-white' : 'bg-white border border-[#E2DED5] text-[#C9C3B6]'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                </span>
                <span className={`text-[10px] font-bold whitespace-nowrap ${reached ? 'text-[#171717]' : 'text-[#A8A29A]'}`}>{s}</span>
              </div>
              {i < REQUEST_STATUSES.length - 1 && (
                <span className={`flex-1 h-0.5 mx-1.5 mb-4 rounded-full ${i < stepIndex ? 'bg-[#C8582F]' : 'bg-[#E2DED5]'}`} />
              )}
            </li>
          );
        })}
      </ol>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
        <div>
          <dt className="text-[#8C877D]">Request date</dt>
          <dd className="font-semibold text-[#171717]">{formatDate(record.createdAt)}</dd>
        </div>
        <div>
          <dt className="text-[#8C877D]">Last updated</dt>
          <dd className="font-semibold text-[#171717]">{formatDate(record.updatedAt)}</dd>
        </div>
        <div className="col-span-2">
          <dt className="text-[#8C877D]">Assigned team</dt>
          <dd className="font-semibold text-[#171717]">{record.assignedTeam ?? 'Being assigned'}</dd>
        </div>
      </dl>

      {record.history.length > 0 && (
        <div>
          <div className="text-[11px] font-bold uppercase tracking-widest text-[#8C877D] mb-2">Status history</div>
          <ul className="space-y-2 border-l-2 border-[#E2DED5] pl-3">
            {[...record.history].reverse().map((h, i) => (
              <li key={i} className="text-xs">
                <span className="font-bold text-[#171717]">{h.status}</span>
                <span className="text-[#8C877D]"> · {formatDate(h.at)}</span>
                {h.note && <div className="text-[#625E58]">{h.note}</div>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};
