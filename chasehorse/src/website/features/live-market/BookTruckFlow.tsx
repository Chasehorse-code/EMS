import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Check, Clock, MapPin, Truck } from 'lucide-react';
import confetti from 'canvas-confetti';
import { useSearchParams } from 'react-router-dom';
import {
  FieldGrid,
  scrollToFirstError,
  toPayloadParts,
  useAccountDetails,
  validateFields,
  whatsappUrl,
} from '../../components/forms/ServiceForm';
import type { FieldDef, FormValues } from '../../components/forms/formTypes';
import { VerifiedEmailField } from '../../components/enquiries/VerifiedEmailField';
import { useEnquiry } from '../../components/enquiries/useEnquiry';
import { EnquiryError, EnquiryReceiptCard } from '../../components/enquiries/EnquiryReceiptCard';
import { BOOK_TRUCK_BOOKING_FIELDS, BOOK_TRUCK_CONTACT_FIELDS, BOOK_TRUCK_RATE_FIELDS } from '../../data/serviceForms';

const STEP_ONE_FIELDS: FieldDef[] = [...BOOK_TRUCK_RATE_FIELDS, ...BOOK_TRUCK_CONTACT_FIELDS];
const CONTACT_FIELDS = BOOK_TRUCK_CONTACT_FIELDS.map((f) => (f.key === 'goods' ? { ...f, wide: true } : f));

const STEPS = ['Route & contact', 'Departure & load', 'Confirmed'];

/** Progress across the three stages of a booking. */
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

interface Departure {
  id: string;
  departsAt: Date;
  space: string;
}

/**
 * PLACEHOLDER schedule for the basic website: departures are generated from the current time.
 * Replace with the vehicle-timings feed once the fleet integration is connected.
 */
function sampleDepartures(now: Date): Departure[] {
  const base = new Date(now);
  base.setMinutes(0, 0, 0);
  const at = (hoursAhead: number) => new Date(base.getTime() + hoursAhead * 3_600_000);
  return [
    { id: 'd1', departsAt: at(2), space: 'Full truck available' },
    { id: 'd2', departsAt: at(5), space: 'Part space available' },
    { id: 'd3', departsAt: at(9), space: 'Full truck available' },
    { id: 'd4', departsAt: at(20), space: 'Part space available' },
  ];
}

const fmtTime = (d: Date) =>
  d.toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

const SectionTitle: React.FC<{ n: number; title: string; hint?: string }> = ({ title, hint }) => (
  <div className="flex gap-3">
    <span aria-hidden className="w-1 shrink-0 rounded-full bg-[#C8582F]" />
    <div>
      <h3 className="text-base sm:text-lg font-extrabold text-[#171717]">{title}</h3>
      {hint && <p className="text-xs text-[#625E58]">{hint}</p>}
    </div>
  </div>
);

/** Book Truck Now: check rates + contact details → Book Now → vehicle schedule + load details → submit (breakup e-mailed). */
export const BookTruckFlow: React.FC<{
  /** Called whenever the pickup or delivery text changes (drives the route map). */
  onRouteChange?: (pickup: string, delivery: string) => void;
}> = ({ onRouteChange }) => {
  // ?from=&to= (sent from the India Logistics Network map) pre-fill pickup and delivery
  const [searchParams] = useSearchParams();
  const [values, setValues] = useState<FormValues>(() => {
    const from = searchParams.get('from');
    const to = searchParams.get('to');
    return { trucks: '1', ...(from ? { pickup: from } : {}), ...(to ? { delivery: to } : {}) };
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [step, setStep] = useState<'details' | 'book'>('details');
  const [departureId, setDepartureId] = useState<string | null>(null);
  const enquiry = useEnquiry();
  const account = useAccountDetails();
  const departures = useMemo(() => sampleDepartures(new Date()), []);

  useEffect(() => {
    onRouteChange?.(values.pickup ?? '', values.delivery ?? '');
  }, [values.pickup, values.delivery]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fill name / company / phone / e-mail from the signed-in account, without overwriting anything typed.
  const accountKey = account ? JSON.stringify(account) : '';
  useEffect(() => {
    if (!account) return;
    setValues((prev) => {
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

  const set = (key: string, v: string) => {
    setValues((p) => ({ ...p, [key]: v }));
    setErrors((p) => { const n = { ...p }; delete n[key]; return n; });
  };

  /** Checks step 1; e-mail must be filled (and verified when the backend requires it). */
  const checkStepOne = () => {
    const next = validateFields(STEP_ONE_FIELDS, values);
    setErrors(next);
    if (Object.keys(next).length > 0) {
      scrollToFirstError();
      return false;
    }
    if (!enquiry.token) {
      enquiry.setError('Please enter and verify your e-mail address.');
      return false;
    }
    enquiry.setError(null);
    return true;
  };

  const submit = async (extraFields: FieldDef[]) => {
    const all = [...STEP_ONE_FIELDS, ...extraFields];
    const { main, details } = toPayloadParts(all, values);
    const departure = departures.find((d) => d.id === departureId);
    const receipt = await enquiry.submit({
      formType: 'BOOK_TRUCK',
      name: main.name ?? '',
      phone: main.phone,
      company: main.company,
      city: main.city,
      details: {
        Form: 'Book Truck Now',
        'Requested action': 'Book Now (detailed breakup to be e-mailed)',
        ...details,
        'Preferred departure': departure ? `${fmtTime(departure.departsAt)} (sample schedule)` : 'Any available vehicle',
      },
    });
    if (!receipt) return;
    try {
      confetti({ particleCount: 70, spread: 60, origin: { y: 0.7 } });
    } catch {
      // decorative only
    }
  };

  const bookNow = () => {
    if (!checkStepOne()) return;
    setStep('book');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const submitBooking = () => {
    const next = validateFields(BOOK_TRUCK_BOOKING_FIELDS, values);
    setErrors(next);
    if (Object.keys(next).length > 0) return scrollToFirstError();
    void submit(BOOK_TRUCK_BOOKING_FIELDS);
  };

  const reset = () => {
    setStep('details');
    setDepartureId(null);
    setErrors({});
    setValues((p) => ({ trucks: '1', ...Object.fromEntries(BOOK_TRUCK_CONTACT_FIELDS.filter((f) => f.role).map((f) => [f.key, p[f.key] ?? ''])) }));
    enquiry.reset();
  };

  const card = 'bg-white rounded-3xl border border-[#E2DED5] p-6 sm:p-8 shadow-[0_20px_50px_-30px_rgba(23,23,23,0.35)] space-y-6';

  if (enquiry.receipt) {
    return (
      <div className={card}>
        <Stepper current={2} />
        <EnquiryReceiptCard
          receipt={enquiry.receipt}
          email={enquiry.email}
          whatsappUrl={whatsappUrl(`Hi Chasehorse, following up on my truck booking — reference ${enquiry.receipt.reference}`)}
          onDone={reset}
          doneLabel="Book another truck"
        />
      </div>
    );
  }

  if (step === 'book') {
    return (
      <div className="space-y-6">
        <div className={card}>
          <Stepper current={1} />
          <div className="flex items-center justify-between gap-3 p-4 rounded-2xl bg-[#FAF8F5] border border-[#E2DED5]">
            <div className="min-w-0">
              <span className="block text-[11px] font-mono font-bold uppercase tracking-wider text-[#C8582F]">Book Now</span>
              <span className="block text-sm font-bold text-[#171717] truncate">
                {values.pickup} → {values.delivery} · {values.trucks} × {values.vehicle} · {values.serviceType}
              </span>
            </div>
            <button type="button" onClick={() => setStep('details')} className="shrink-0 text-xs font-bold text-[#625E58] hover:text-[#C8582F]">
              Edit details
            </button>
          </div>

          <SectionTitle n={1} title={`Vehicles leaving ${values.pickup}`} hint="Pick a departure, or leave it and we'll assign the next available vehicle." />
          <div className="space-y-2.5" role="radiogroup" aria-label="Departures">
            {departures.map((d) => {
              const on = departureId === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setDepartureId(on ? null : d.id)}
                  className={`w-full text-left grid grid-cols-[auto_1fr_auto] items-center gap-4 p-4 rounded-2xl border transition-colors ${
                    on ? 'border-[#C8582F] bg-[#F7ECE6]' : 'border-[#E2DED5] bg-[#FAF8F5] hover:border-[#C8582F]/60'
                  }`}
                >
                  <span className={`w-10 h-10 rounded-xl flex items-center justify-center ${on ? 'bg-[#C8582F] text-white' : 'bg-white text-[#625E58] border border-[#E2DED5]'}`}>
                    <Truck className="w-5 h-5" />
                  </span>
                  <span className="min-w-0">
                    <span className="flex items-center gap-1.5 text-sm font-bold text-[#171717]">
                      <Clock className="w-3.5 h-3.5 text-[#C8582F]" /> {fmtTime(d.departsAt)}
                    </span>
                    <span className="flex items-center gap-1.5 mt-0.5 text-xs text-[#625E58] truncate">
                      <MapPin className="w-3.5 h-3.5 shrink-0" /> {values.pickup} → {values.delivery}
                    </span>
                  </span>
                  <span className="text-right">
                    <span className="block text-xs font-bold text-[#171717]">{values.vehicle}</span>
                    <span className="block text-[11px] text-[#8C877D]">{d.space}</span>
                  </span>
                </button>
              );
            })}
            <p className="text-[11px] text-[#8C877D]">
              Sample timings. Live vehicle departures will show here once our fleet integration is connected.
            </p>
          </div>

          <SectionTitle n={2} title="Load details" />
          <FieldGrid fields={BOOK_TRUCK_BOOKING_FIELDS} values={values} errors={errors} idPrefix="book-truck-load" onChange={set} />

          <EnquiryError message={enquiry.error} />
          <button
            type="button"
            onClick={submitBooking}
            disabled={enquiry.submitting}
            className="w-full px-6 py-3.5 rounded-xl bg-[#C8582F] hover:bg-[#AE4A26] text-white shadow-md transition-colors disabled:opacity-50 inline-flex flex-col items-center"
          >
            <span className="inline-flex items-center gap-2 text-sm font-bold">
              {enquiry.submitting ? 'Submitting…' : 'Submit Booking'} <ArrowRight className="w-4 h-4" />
            </span>
            <span className="text-[11px] font-medium text-white/80">Detailed price breakup will be emailed to you</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className={card}>
        <Stepper current={0} />

        <SectionTitle n={1} title="Check Freight Rates" hint="Where is the load going? The route appears on the map as you type." />
        <FieldGrid fields={BOOK_TRUCK_RATE_FIELDS} values={values} errors={errors} idPrefix="book-truck-rate" onChange={set} />

        <div className="border-t border-[#E2DED5]" />

        <SectionTitle n={2} title="Share details to be connected" />
        <FieldGrid
          fields={CONTACT_FIELDS}
          values={values}
          errors={errors}
          idPrefix="book-truck"
          onChange={set}
          emailAfter="goods"
          emailSlot={<VerifiedEmailField {...enquiry.emailField} id="book-truck-email" label="Email ID *" />}
        />

        <EnquiryError message={enquiry.error} />

        <div className="flex flex-col sm:flex-row gap-3">
          <button
            type="button"
            onClick={bookNow}
            className="group w-full px-6 py-4 rounded-2xl bg-[#C8582F] hover:bg-[#AE4A26] text-white shadow-[0_12px_30px_-12px_rgba(200,88,47,0.8)] transition-colors inline-flex flex-col items-center"
          >
            <span className="inline-flex items-center gap-2 text-sm font-bold">
              Book Now <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
            </span>
            <span className="text-[11px] font-medium text-white/80">Confirmation in 30 min</span>
          </button>
        </div>
      </div>
    </div>
  );
};
