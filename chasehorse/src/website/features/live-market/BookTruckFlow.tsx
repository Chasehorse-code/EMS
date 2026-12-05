import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, CalendarDays, Check, ChevronLeft, ChevronRight, Clock, Plus, Trash2, Truck } from 'lucide-react';
import confetti from 'canvas-confetti';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  FieldGrid,
  scrollToFirstError,
  toPayloadParts,
  useAccountDetails,
  hiddenContactRoles,
  validateFields,
  whatsappUrl,
} from '../../components/forms/ServiceForm';
import type { FormValues } from '../../components/forms/formTypes';
import { VerifiedEmailField } from '../../components/enquiries/VerifiedEmailField';
import { useEnquiry } from '../../components/enquiries/useEnquiry';
import { useRememberTyped } from '../../components/enquiries/ContactPrefill';
import { EnquiryError } from '../../components/enquiries/EnquiryReceiptCard';
import { BOOK_TRUCK_CONTACT_FIELDS, BOOK_TRUCK_RATE_FIELDS } from '../../data/serviceForms';

const STEPS = ['Truck details', 'Your details', 'Done'];

/** Progress across the stages of a booking. */
const Stepper: React.FC<{ current: number }> = ({ current }) => (
  <ol className="flex items-center gap-2 sm:gap-3">
    {STEPS.map((label, i) => {
      const done = i < current;
      const active = i === current;
      return (
        <li key={label} className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1 last:flex-none">
          <span
            className={`shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-xs font-black transition-colors ${
              done ? 'bg-[#C8582F] text-white' : active ? 'bg-[#171717] text-white ring-4 ring-[#171717]/10' : 'bg-[#F1EEE8] text-[#8C877D]'
            }`}
          >
            {done ? <Check className="w-3.5 h-3.5" /> : i + 1}
          </span>
          <span className={`hidden sm:block text-xs font-bold truncate ${active ? 'text-[#171717]' : 'text-[#8C877D]'}`}>{label}</span>
          {i < STEPS.length - 1 && <span className={`flex-1 h-px min-w-4 ${done ? 'bg-[#C8582F]' : 'bg-[#E2DED5]'}`} />}
        </li>
      );
    })}
  </ol>
);

const SectionTitle: React.FC<{ title: string; hint?: string }> = ({ title, hint }) => (
  <div className="flex gap-3">
    <span aria-hidden className="w-1 shrink-0 rounded-full bg-[#C8582F]" />
    <div>
      <h3 className="text-base sm:text-lg font-extrabold text-[#171717]">{title}</h3>
      {hint && <p className="text-xs text-[#625E58]">{hint}</p>}
    </div>
  </div>
);

// ---------------------------------------------------------------- pickup date & time

/** "14:30" → "2:30 PM" */
const prettyTime = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }).toUpperCase();
};

/** Parts of the day, each with its pickup times every 30 minutes (minutes from midnight). */
const PERIODS = [
  { label: 'Morning', from: 6 * 60, to: 12 * 60 },
  { label: 'Afternoon', from: 12 * 60, to: 17 * 60 },
  { label: 'Evening', from: 17 * 60, to: 21 * 60 },
  { label: 'Night', from: 21 * 60, to: 24 * 60 },
];
const hhmm = (t: number) => `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
const toMinutes = (v: string) => {
  const [h, m] = v.split(':').map(Number);
  return h * 60 + m;
};
const soonestToday = () => {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes() + 30;
};
/** Times in a period; for today, only times at least 30 minutes from now. */
const periodTimes = (p: (typeof PERIODS)[number], isToday: boolean) => {
  const earliest = isToday ? soonestToday() : 0;
  const out: string[] = [];
  for (let t = p.from; t < p.to; t += 30) if (t >= earliest) out.push(hhmm(t));
  return out;
};

/** yyyy-mm-dd in local time (toISOString would shift to UTC). */
const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addDays = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return isoDay(d);
};
const prettyDay = (iso: string) => {
  if (!iso) return '';
  if (iso === addDays(0)) return 'Today';
  if (iso === addDays(1)) return 'Tomorrow';
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
};
const pickupWhen = (v: FormValues) => `${prettyDay(v.pickupDate ?? '')}${v.pickupTime ? `, ${prettyTime(v.pickupTime)}` : ''}`;

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/** Small month calendar: past days disabled, today marked, big tap targets for phones. */
const MonthCalendar: React.FC<{ value: string; onChange: (iso: string) => void }> = ({ value, onChange }) => {
  const todayIso = isoDay(new Date());
  const start = value ? new Date(Number(value.slice(0, 4)), Number(value.slice(5, 7)) - 1, 1) : new Date();
  const [month, setMonth] = useState(() => new Date(start.getFullYear(), start.getMonth(), 1));
  const now = new Date();
  const atCurrentMonth = month.getFullYear() === now.getFullYear() && month.getMonth() === now.getMonth();
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells: (number | null)[] = [...Array(month.getDay()).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
  const shift = (n: number) => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + n, 1));

  return (
    <div className="rounded-2xl border border-[#E2DED5] bg-[#FAF8F5] p-3 sm:p-4 max-w-sm">
      <div className="flex items-center justify-between mb-2">
        <button
          type="button"
          onClick={() => shift(-1)}
          disabled={atCurrentMonth}
          aria-label="Previous month"
          className="w-9 h-9 rounded-lg flex items-center justify-center text-[#171717] hover:bg-white disabled:opacity-25"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <span className="text-sm font-extrabold text-[#171717]">
          {month.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}
        </span>
        <button
          type="button"
          onClick={() => shift(1)}
          aria-label="Next month"
          className="w-9 h-9 rounded-lg flex items-center justify-center text-[#171717] hover:bg-white"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {WEEKDAYS.map((d, i) => (
          <span key={i} className="py-1 text-[11px] font-bold text-[#8C877D]">{d}</span>
        ))}
        {cells.map((day, i) => {
          if (day === null) return <span key={`e${i}`} />;
          const iso = isoDay(new Date(month.getFullYear(), month.getMonth(), day));
          const past = iso < todayIso;
          const on = iso === value;
          const isToday = iso === todayIso;
          return (
            <button
              key={iso}
              type="button"
              disabled={past}
              onClick={() => onChange(iso)}
              aria-pressed={on}
              aria-label={new Date(month.getFullYear(), month.getMonth(), day).toDateString()}
              className={`h-10 rounded-lg text-sm font-bold transition-colors disabled:text-[#C9C3B6] disabled:cursor-not-allowed ${
                on
                  ? 'bg-[#C8582F] text-white'
                  : isToday
                    ? 'bg-white text-[#C8582F] ring-1 ring-[#C8582F]'
                    : 'text-[#171717] hover:bg-white'
              }`}
            >
              {day}
            </button>
          );
        })}
      </div>
    </div>
  );
};

const tile = (on: boolean) =>
  `shrink-0 rounded-xl border text-center transition-colors ${
    on ? 'bg-[#171717] border-[#171717] text-white' : 'bg-[#FAF8F5] border-[#E2DED5] text-[#171717] hover:border-[#171717]'
  }`;

/** Phone-friendly pickup picker: swipe through the next 7 days, then tap a part of the day and a time. */
const PickupWhen: React.FC<{
  values: FormValues;
  errors: Record<string, string>;
  onChange: (key: string, v: string) => void;
}> = ({ values, errors, onChange }) => {
  const date = values.pickupDate ?? '';
  const time = values.pickupTime ?? '';
  const isToday = date === isoDay(new Date());

  // Part of the day shown: the chosen time's, else the first one that still has times left
  const open = PERIODS.filter((p) => periodTimes(p, isToday).length > 0);
  const [period, setPeriod] = useState<string>(
    () => PERIODS.find((p) => time && toMinutes(time) >= p.from && toMinutes(time) < p.to)?.label ?? open[0]?.label ?? 'Morning'
  );
  const activePeriod = open.find((p) => p.label === period) ?? open[0];
  const times = activePeriod ? periodTimes(activePeriod, isToday) : [];

  // Switching to "Today" can make the chosen time already past: clear it
  useEffect(() => {
    if (time && isToday && toMinutes(time) < soonestToday()) onChange('pickupTime', '');
  }, [date]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-5">
      {/* Date */}
      <div className="space-y-2" data-error={errors.pickupDate ? 'true' : undefined}>
        <span className="flex items-center gap-1.5 text-xs font-bold text-[#171717]">
          <CalendarDays className="w-4 h-4 text-[#C8582F]" /> Pickup Date *
        </span>
        <MonthCalendar value={date} onChange={(iso) => onChange('pickupDate', iso)} />
        {date && (
          <p className="text-sm font-semibold text-[#171717]">
            Pickup on <span className="text-[#C8582F]">{prettyDay(date)}</span>
          </p>
        )}
        {errors.pickupDate && <p className="text-xs font-semibold text-red-600">{errors.pickupDate}</p>}
      </div>

      {/* Time */}
      <div className="space-y-2" data-error={errors.pickupTime ? 'true' : undefined}>
        <span className="flex items-center gap-1.5 text-xs font-bold text-[#171717]">
          <Clock className="w-4 h-4 text-[#C8582F]" /> Pickup Time *
        </span>
        {!date ? (
          <p className="text-sm text-[#8C877D]">Choose a date first.</p>
        ) : open.length === 0 ? (
          <p className="text-sm text-[#625E58]">No more pickup times today. Please choose another date.</p>
        ) : (
          <>
            <div role="tablist" className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#F1EEE8]">
              {PERIODS.map((p) => {
                const available = open.includes(p);
                const on = activePeriod?.label === p.label;
                return (
                  <button
                    key={p.label}
                    type="button"
                    role="tab"
                    aria-selected={on}
                    disabled={!available}
                    onClick={() => setPeriod(p.label)}
                    className={`py-2 rounded-lg text-xs sm:text-sm font-bold transition-colors disabled:opacity-35 ${
                      on ? 'bg-white text-[#171717] shadow-sm' : 'text-[#625E58]'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
              {times.map((t) => (
                <button key={t} type="button" onClick={() => onChange('pickupTime', t)} className={`${tile(time === t)} py-3 text-sm font-bold`}>
                  {prettyTime(t)}
                </button>
              ))}
            </div>
          </>
        )}
        {errors.pickupTime && <p className="text-xs font-semibold text-red-600">{errors.pickupTime}</p>}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------- the flow

const NEW_TRUCK: FormValues = { trucks: '1' };
/** Has the visitor started on the extra truck? (Pickup, date and time are carried over, so they don't count.) */
const startedExtra = (v: FormValues) => ['delivery', 'serviceType', 'vehicle', 'goods', 'weight'].some((k) => (v[k] ?? '').trim() !== '');
const truckSummary = (v: FormValues) =>
  [`${v.pickup} → ${v.delivery}`, v.serviceType, `${v.trucks} × ${v.vehicle}`, v.goods, v.weight ? `${v.weight} tonnes` : "", `Pickup: ${pickupWhen(v)}`]
    .filter(Boolean)
    .join(' · ');

/** Book Truck Now: form 1 truck details (one or more trucks) → form 2 personal details → Book Now → "coming soon" confirmation. */
export const BookTruckFlow: React.FC<{
  /** Called whenever the pickup or delivery text changes (drives the route map). */
  onRouteChange?: (pickup: string, delivery: string) => void;
}> = ({ onRouteChange }) => {
  // ?from=&to= (sent from the India Logistics Network map) pre-fill pickup and delivery
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [redirectCountdown, setRedirectCountdown] = useState<number | null>(null);
  const [truck, setTruck] = useState<FormValues>(() => {
    const from = searchParams.get('from');
    const to = searchParams.get('to');
    return { ...NEW_TRUCK, ...(from ? { pickup: from } : {}), ...(to ? { delivery: to } : {}) };
  });
  const [trucks, setTrucks] = useState<FormValues[]>([]);
  const [contact, setContact] = useState<FormValues>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [step, setStep] = useState<'trucks' | 'contact'>('trucks');
  const enquiry = useEnquiry();
  const account = useAccountDetails();
  const hiddenRoles = hiddenContactRoles(enquiry.signedIn, account);
  const contactFields = BOOK_TRUCK_CONTACT_FIELDS.filter((f) => !(f.role && hiddenRoles.includes(f.role)));
  useRememberTyped(enquiry.signedIn, toPayloadParts(BOOK_TRUCK_CONTACT_FIELDS, contact).main);

  const mapTruck = step === 'contact' && trucks[0] ? trucks[0] : truck;
  useEffect(() => {
    onRouteChange?.(mapTruck.pickup ?? '', mapTruck.delivery ?? '');
  }, [mapTruck.pickup, mapTruck.delivery]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fill name / company / phone / e-mail from the signed-in account, without overwriting anything typed.
  const accountKey = account ? JSON.stringify(account) : '';
  useEffect(() => {
    if (!account) return;
    setContact((prev) => {
      const next = { ...prev };
      for (const f of BOOK_TRUCK_CONTACT_FIELDS) {
        const v = f.role && account.byRole[f.role];
        if (v && !(next[f.key] ?? '').trim()) next[f.key] = v;
      }
      return next;
    });
    if (account.email && !enquiry.email) enquiry.setEmail(account.email);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountKey]);

  const clearError = (key: string) => setErrors((p) => { const n = { ...p }; delete n[key]; return n; });
  const setTruckField = (key: string, v: string) => { setTruck((p) => ({ ...p, [key]: v })); clearError(key); };
  const setContactField = (key: string, v: string) => { setContact((p) => ({ ...p, [key]: v })); clearError(key); };

  /** Validates the truck form; returns true when it is complete. */
  const checkTruck = () => {
    const next = validateFields(BOOK_TRUCK_RATE_FIELDS, truck);
    if (!truck.pickupDate) next.pickupDate = 'Please choose a pickup date.';
    if (!truck.pickupTime) next.pickupTime = 'Please choose a pickup time.';
    setErrors(next);
    if (Object.keys(next).length > 0) {
      scrollToFirstError();
      return false;
    }
    return true;
  };

  const addAnotherTruck = () => {
    if (!checkTruck()) return;
    setTrucks((list) => [...list, truck]);
    // Next truck usually leaves from the same place on the same day
    setTruck({ ...NEW_TRUCK, pickup: truck.pickup, pickupDate: truck.pickupDate, pickupTime: truck.pickupTime });
    setErrors({});
  };

  const continueToContact = () => {
    // A half-filled extra truck must be completed (or cleared) before moving on
    if (trucks.length === 0 || startedExtra(truck)) {
      if (!checkTruck()) return;
      setTrucks((list) => [...list, truck]);
      setTruck({ ...NEW_TRUCK });
    }
    setErrors({});
    setStep('contact');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const backToTrucks = () => {
    setErrors({});
    setStep('trucks');
  };

  const bookNow = async () => {
    const next = validateFields(contactFields, contact);
    setErrors(next);
    if (Object.keys(next).length > 0) return scrollToFirstError();
    if (!enquiry.token) {
      enquiry.setError('Please enter and verify your e-mail address.');
      return;
    }
    enquiry.setError(null);
    const { main, details } = toPayloadParts(BOOK_TRUCK_CONTACT_FIELDS, contact);
    const receipt = await enquiry.submit({
      formType: 'BOOK_TRUCK',
      name: main.name ?? '',
      phone: main.phone,
      company: main.company,
      city: trucks[0]?.pickup,
      details: {
        Form: 'Book Truck Now',
        ...details,
        'Truck requests': trucks.length,
        ...Object.fromEntries(trucks.map((t, i) => [`Truck ${i + 1}`, truckSummary(t)])),
      },
    });
    if (!receipt) return;
    setRedirectCountdown(5);
    try {
      confetti({ particleCount: 70, spread: 60, origin: { y: 0.7 } });
    } catch {
      // decorative only
    }
  };

  useEffect(() => {
    if (redirectCountdown === null) return;
    if (redirectCountdown <= 0) {
      navigate('/live-market');
      return;
    }
    const t = window.setTimeout(() => setRedirectCountdown((c) => (c !== null ? c - 1 : null)), 1000);
    return () => window.clearTimeout(t);
  }, [redirectCountdown, navigate]);

  const reset = () => {
    setRedirectCountdown(null);
    setStep('trucks');
    setTrucks([]);
    setTruck({ ...NEW_TRUCK });
    setErrors({});
    enquiry.reset();
  };

  const card = 'bg-white rounded-3xl border border-[#E2DED5] p-6 sm:p-8 shadow-[0_20px_50px_-30px_rgba(23,23,23,0.35)] space-y-6';

  // ------------------------------------------------------------ done
  if (enquiry.receipt) {
    const isTest = enquiry.receipt.reference.startsWith('TEST-');
    const firstName = (contact.name ?? '').trim().split(' ')[0];
    return (
      <div className={card}>
        <Stepper current={2} />
        <div role="status" className="text-center space-y-4 py-4">
          {isTest && (
            <p className="mx-auto inline-block px-3 py-1 rounded-full bg-amber-100 text-amber-900 text-[11px] font-bold">
              Test mode — this form was not sent or saved
            </p>
          )}
          <span className="mx-auto w-16 h-16 rounded-full bg-[#F7ECE6] text-[#C8582F] flex items-center justify-center">
            <Truck className="w-8 h-8" />
          </span>
          <h3 className="text-2xl font-extrabold text-[#171717]">
            Thank you{firstName ? `, ${firstName}` : ''}! Request received.
          </h3>
          <p className="text-sm text-[#625E58] max-w-md mx-auto leading-relaxed">
            <strong className="text-[#171717]">Live booking is coming soon.</strong> Our team will get in touch with you shortly to
            confirm your {trucks.length > 1 ? `${trucks.length} trucks` : 'truck'}, the price and the pickup.
          </p>
          <p className="font-mono text-sm font-bold text-[#171717]">Reference: {enquiry.receipt.reference}</p>
          {redirectCountdown !== null && (
            <p className="text-xs text-[#625E58]">
              Redirecting to Live Market in {redirectCountdown}s…{' '}
              <button type="button" onClick={() => setRedirectCountdown(null)} className="underline font-semibold text-[#171717]">
                Stay here
              </button>
            </p>
          )}
          <div className="flex flex-wrap justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => navigate('/live-market')}
              className="px-5 py-2.5 rounded-xl bg-[#C8582F] hover:bg-[#AE4A26] text-white text-sm font-bold inline-flex items-center gap-1.5 transition-colors"
            >
              Go to Live Market <ArrowRight className="w-4 h-4" />
            </button>
            <a
              href={whatsappUrl(`Hi Chasehorse, following up on my truck booking — reference ${enquiry.receipt.reference}`)}
              target="_blank"
              rel="noopener noreferrer"
              className="px-5 py-2.5 rounded-xl bg-[#25D366] hover:bg-[#1EBE5D] text-white text-sm font-bold"
            >
              Chat on WhatsApp
            </a>
            <button type="button" onClick={reset} className="px-5 py-2.5 rounded-xl bg-[#171717] hover:bg-[#C8582F] text-white text-sm font-bold transition-colors">
              Book another truck
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ------------------------------------------------------------ form 2: personal details
  if (step === 'contact') {
    return (
      <div className={card}>
        <button type="button" onClick={backToTrucks} aria-label="Back" className="inline-flex items-center gap-1.5 text-xs font-bold text-[#625E58] hover:text-[#C8582F] transition-colors">
          <ArrowLeft className="w-4 h-4" /> Back
        </button>
        <Stepper current={1} />

        <div className="space-y-2">
          {trucks.map((t, i) => (
            <div key={i} className="flex items-start gap-3 p-3.5 rounded-2xl bg-[#FAF8F5] border border-[#E2DED5]">
              <span className="shrink-0 w-8 h-8 rounded-lg bg-white border border-[#E2DED5] text-[#C8582F] flex items-center justify-center">
                <Truck className="w-4 h-4" />
              </span>
              <span className="min-w-0 text-sm">
                <span className="block font-bold text-[#171717] truncate">{t.pickup} → {t.delivery}</span>
                <span className="block text-xs text-[#625E58]">{t.trucks} × {t.vehicle} · {t.goods} · {pickupWhen(t)}</span>
              </span>
            </div>
          ))}
          <button type="button" onClick={backToTrucks} className="inline-flex items-center gap-1.5 text-xs font-bold text-[#625E58] hover:text-[#C8582F]">
            <ArrowLeft className="w-3.5 h-3.5" /> Edit truck details
          </button>
        </div>

        <SectionTitle title="Your details" hint="So our team can confirm the booking with you." />
        <FieldGrid
          fields={contactFields}
          values={contact}
          errors={errors}
          idPrefix="book-truck"
          onChange={setContactField}
          emailSlot={<VerifiedEmailField {...enquiry.emailField} id="book-truck-email" label="Email ID *" />}
        />

        <EnquiryError message={enquiry.error} />
        <button
          type="button"
          onClick={() => void bookNow()}
          disabled={enquiry.submitting}
          className="group w-full px-6 py-4 rounded-2xl bg-[#C8582F] hover:bg-[#AE4A26] text-white shadow-[0_12px_30px_-12px_rgba(200,88,47,0.8)] transition-colors disabled:opacity-50 inline-flex items-center justify-center gap-2 text-sm font-bold"
        >
          {enquiry.submitting ? 'Booking…' : 'Book Now'} <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
        </button>
      </div>
    );
  }

  // ------------------------------------------------------------ form 1: truck details
  return (
    <div className={card}>
      <Stepper current={0} />

      {trucks.length > 0 && (
        <div className="space-y-2">
          {trucks.map((t, i) => (
            <div key={i} className="flex items-center gap-3 p-3.5 rounded-2xl bg-[#FAF8F5] border border-[#E2DED5]">
              <span className="shrink-0 w-8 h-8 rounded-lg bg-[#C8582F] text-white text-xs font-black flex items-center justify-center">{i + 1}</span>
              <span className="min-w-0 flex-1 text-sm">
                <span className="block font-bold text-[#171717] truncate">{t.pickup} → {t.delivery}</span>
                <span className="block text-xs text-[#625E58] truncate">{t.trucks} × {t.vehicle} · {t.goods} · {pickupWhen(t)}</span>
              </span>
              <button
                type="button"
                onClick={() => setTrucks((list) => list.filter((_, j) => j !== i))}
                aria-label={`Remove truck ${i + 1}`}
                className="shrink-0 p-2 rounded-lg text-[#8C877D] hover:text-red-600 hover:bg-white"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      <SectionTitle
        title={trucks.length > 0 ? `Truck ${trucks.length + 1}` : 'Book Now'}
        hint={trucks.length > 0 ? 'Fill this in to add another truck, or continue.' : 'Where is the load going? The route appears on the map as you type.'}
      />
      <FieldGrid fields={BOOK_TRUCK_RATE_FIELDS} values={truck} errors={errors} idPrefix="book-truck-rate" onChange={setTruckField} />

      <PickupWhen values={truck} errors={errors} onChange={setTruckField} />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={addAnotherTruck}
          className="w-full px-6 py-3.5 rounded-2xl border-2 border-dashed border-[#E2DED5] hover:border-[#171717] text-[#171717] text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors"
        >
          <Plus className="w-4 h-4" /> Add another truck
        </button>
        <button
          type="button"
          onClick={continueToContact}
          className="group w-full px-6 py-3.5 rounded-2xl bg-[#C8582F] hover:bg-[#AE4A26] text-white shadow-[0_12px_30px_-12px_rgba(200,88,47,0.8)] transition-colors inline-flex items-center justify-center gap-2 text-sm font-bold"
        >
          Continue <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
        </button>
      </div>
    </div>
  );
};
