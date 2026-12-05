import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ArrowRight, MessageCircle, X } from 'lucide-react';
import confetti from 'canvas-confetti';
import { VerifiedEmailField } from '../enquiries/VerifiedEmailField';
import { VehiclePicker } from './VehiclePicker';
import { useEnquiry } from '../enquiries/useEnquiry';
import { EnquiryError, EnquiryReceiptCard } from '../enquiries/EnquiryReceiptCard';
import { APP_CONFIG } from '../../lib/config';
import {
  isValidCompanyName,
  COMPANY_NAME_ERROR,
  formatMobile10Input,
  isValidEmail,
  isValidMobile10,
  MOBILE_10_ERROR,
  prefillMobile10,
  MOBILE_INPUT_PROPS,
  cleanMobile,
} from '../../lib/enquiries';
import { gstinProblem } from '../../features/live-market/trackingRules';
import { useAuth } from '@/context/AuthContext';
import { ContactSummary, useRememberTyped } from '../enquiries/ContactPrefill';
import { loadContact } from '../../lib/contactMemory';
import { MULTI_SEP, type FieldDef, type FieldRole, type FormDef, type FormValues } from './formTypes';

const inputCls =
  'w-full px-3 py-2.5 text-sm bg-[#FAF8F5] border border-[#E2DED5] text-[#171717] rounded-xl placeholder:text-[#A8A29A] focus:outline-none focus:border-[#C8582F] focus:ring-2 focus:ring-[#C8582F]/15 transition';
const labelCls = 'block text-xs font-bold text-[#171717] mb-1.5';

/** Checks required fields and formats; returns one message per invalid field key. */
export function validateFields(fields: FieldDef[], values: FormValues): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const f of fields) {
    const v = (values[f.key] ?? '').trim();
    if (!v) {
      if (f.required) errors[f.key] = f.type === 'select' || f.type === 'choice' || f.type === 'yesno' || f.type === 'multiselect' || f.type === 'vehicle' ? 'Please choose an option.' : 'This field is required.';
      continue;
    }
    if (f.role === 'name' && v.length < 2) errors[f.key] = 'Enter a valid full name.';
    if (f.role === 'company' && !isValidCompanyName(v)) errors[f.key] = COMPANY_NAME_ERROR;
    if (f.type === 'tel' && !isValidMobile10(v)) errors[f.key] = MOBILE_10_ERROR;
    if (f.key === 'gst') {
      const gstErr = gstinProblem(v);
      if (gstErr) errors[f.key] = gstErr;
    }
    if ((f.type === 'number' || f.type === 'count') && !(Number(v) > 0)) errors[f.key] = 'Enter a number greater than 0.';
  }
  return errors;
}

/** Splits form values into the enquiry payload's main fields and its labelled `details`. */
export function toPayloadParts(fields: FieldDef[], values: FormValues) {
  const main: Partial<Record<'name' | 'phone' | 'company' | 'city' | 'message', string>> = {};
  const details: Record<string, string> = {};
  for (const f of fields) {
    const v = (values[f.key] ?? '').trim();
    if (!v) continue;
    if (f.role) main[f.role] = v;
    else details[f.label] = f.type === 'datetime' ? v.replace('T', ' ') : v;
  }
  return { main, details };
}

/** Keeps the first 2 and last 3 characters, e.g. 29ABCDE1234F1Z5 → 29••••••••••1Z5. */
const maskValue = (v: string) => (v.length <= 5 ? '•'.repeat(v.length) : v.slice(0, 2) + '•'.repeat(v.length - 5) + v.slice(-3));

const FieldInput: React.FC<{
  field: FieldDef;
  value: string;
  error?: string;
  idPrefix: string;
  onChange: (value: string) => void;
}> = ({ field, value, error, idPrefix, onChange }) => {
  const id = `${idPrefix}-${field.key}`;
  const [editing, setEditing] = useState(false);
  const label = (
    <label htmlFor={id} id={`${id}-label`} className={labelCls}>
      {field.label}
      {field.required ? <span className="text-[#C8582F]"> *</span> : <span className="font-normal text-[#8C877D]"> (optional)</span>}
    </label>
  );
  const common = { id, 'aria-invalid': !!error, className: `${inputCls} ${error ? 'border-red-400' : ''}` };

  let control: React.ReactNode;
  switch (field.type) {
    case 'select':
      control = (
        <select {...common} value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">Select…</option>
          {field.options?.map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
      );
      break;
    case 'vehicle':
      control = <VehiclePicker id={id} value={value} error={error} onChange={onChange} />;
      break;
    case 'choice': {
      const count = field.options?.length ?? 0;
      // Even grid: up to 4 options sit in one row, more fall into rows of 3
      const cols = count <= 4 ? (count <= 2 ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4') : 'grid-cols-2 sm:grid-cols-3';
      control = (
        <div role="radiogroup" aria-labelledby={`${id}-label`} className={`grid ${cols} gap-2`}>
          {field.options?.map((o) => {
            const on = value === o;
            return (
              <button
                key={o}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => onChange(on ? '' : o)}
                className={`min-h-[44px] px-3 py-2 rounded-xl border text-[13px] leading-tight text-center transition-colors ${
                  on
                    ? 'border-[#C8582F] bg-[#C8582F]/[0.08] text-[#171717] font-bold ring-1 ring-[#C8582F]'
                    : `bg-white text-[#3A3833] font-semibold hover:border-[#171717]/40 ${error ? 'border-red-300' : 'border-[#E2DED5]'}`
                }`}
              >
                {o}
              </button>
            );
          })}
        </div>
      );
      break;
    }
    case 'count': {
      const n = Math.max(0, parseInt(value, 10) || 0);
      const step = (d: number) => onChange(String(Math.max(1, n + d)));
      const btn =
        'w-9 h-9 shrink-0 rounded-lg bg-white border border-[#E2DED5] text-base font-bold text-[#171717] hover:border-[#171717]/40 disabled:opacity-40 transition-colors';
      return (
        <div className={field.wide ? 'sm:col-span-2' : ''} data-error={error ? 'true' : undefined}>
          <div className={`flex items-center justify-between gap-4 px-4 py-2.5 rounded-xl border bg-[#FAF8F5] ${error ? 'border-red-400' : 'border-[#E2DED5]'}`}>
            <label htmlFor={id} id={`${id}-label`} className="text-sm font-bold text-[#171717]">
              {field.label}
              {field.required && <span className="text-[#C8582F]"> *</span>}
            </label>
            <div className="flex items-center gap-1.5">
              <button type="button" aria-label={`Fewer ${field.label.toLowerCase()}`} onClick={() => step(-1)} disabled={n <= 1} className={btn}>
                −
              </button>
              <input
                id={id}
                aria-invalid={!!error}
                type="number"
                min={1}
                inputMode="numeric"
                value={value}
                onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))}
                className="w-12 bg-transparent text-center text-base font-black text-[#171717] outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
              />
              <button type="button" aria-label={`More ${field.label.toLowerCase()}`} onClick={() => step(1)} className={btn}>
                +
              </button>
            </div>
          </div>
          {error && <span className="mt-1 block text-xs font-semibold text-red-600">{error}</span>}
        </div>
      );
    }
    case 'multiselect': {
      const chosen = value ? value.split(MULTI_SEP) : [];
      const toggle = (o: string) =>
        onChange((chosen.includes(o) ? chosen.filter((c) => c !== o) : [...chosen, o]).join(MULTI_SEP));
      control = (
        <div role="group" aria-labelledby={`${id}-label`} className="flex flex-wrap gap-2">
          {field.options?.map((o) => {
            const on = chosen.includes(o);
            return (
              <button
                key={o}
                type="button"
                aria-pressed={on}
                onClick={() => toggle(o)}
                className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold border transition-colors ${
                  on ? 'bg-[#171717] text-white border-[#171717]' : 'bg-[#FAF8F5] text-[#171717] border-[#E2DED5] hover:border-[#171717]/40'
                }`}
              >
                {o}
              </button>
            );
          })}
        </div>
      );
      break;
    }
    case 'textarea':
      control = <textarea {...common} rows={3} value={value} placeholder={field.placeholder} onChange={(e) => onChange(e.target.value)} />;
      break;
    case 'yesno':
      control = (
        <div role="radiogroup" aria-labelledby={id} className="flex gap-2">
          {['Yes', 'No'].map((o) => (
            <button
              key={o}
              type="button"
              role="radio"
              aria-checked={value === o}
              onClick={() => onChange(o)}
              className={`flex-1 py-2.5 rounded-xl text-sm font-bold border transition-colors ${
                value === o ? 'bg-[#171717] text-white border-[#171717]' : 'bg-[#FAF8F5] text-[#171717] border-[#E2DED5] hover:border-[#171717]/40'
              }`}
            >
              {o}
            </button>
          ))}
        </div>
      );
      break;
    default: {
      const type = field.type === 'datetime' ? 'datetime-local' : field.type;
      if (field.masked && value && !editing) {
        control = (
          <input
            {...common}
            type="text"
            readOnly
            value={maskValue(value)}
            onFocus={() => setEditing(true)}
            title="Click to edit"
            className={`${common.className} tracking-widest cursor-pointer`}
          />
        );
        break;
      }
      if (field.type === 'tel') {
        control = (
          <input
            {...common}
            {...MOBILE_INPUT_PROPS}
            value={value}
            onChange={(e) => onChange(cleanMobile(e.target.value))}
          />
        );
        break;
      }
      control = (
        <input
          {...common}
          type={type}
          inputMode={field.type === 'number' ? 'decimal' : undefined}
          min={field.type === 'number' ? 1 : undefined}
          autoComplete={field.role === 'name' ? 'name' : field.role === 'phone' ? 'tel-national' : field.role === 'company' ? 'organization' : undefined}
          value={value}
          placeholder={field.placeholder}
          autoFocus={field.masked && editing}
          onBlur={field.masked ? () => setEditing(false) : undefined}
          onChange={(e) => onChange(field.type === 'tel' ? formatMobile10Input(e.target.value) : e.target.value)}
        />
      );
    }
  }

  return (
    <div className={field.wide || field.type === 'textarea' ? 'sm:col-span-2' : ''} data-error={error ? 'true' : undefined}>
      {label}
      {control}
      {error && <span className="mt-1 block text-xs font-semibold text-red-600">{error}</span>}
    </div>
  );
};

/** Renders a list of field definitions as a two-column grid. `emailSlot` is inserted after `emailAfter`. */
export const FieldGrid: React.FC<{
  fields: FieldDef[];
  values: FormValues;
  errors: Record<string, string>;
  idPrefix: string;
  onChange: (key: string, value: string) => void;
  emailSlot?: React.ReactNode;
  emailAfter?: string;
  /** 3 = three columns on large screens (the e-mail then takes a single cell). */
  columns?: 2 | 3;
}> = ({ fields, values, errors, idPrefix, onChange, emailSlot, emailAfter, columns = 2 }) => {
  const after = emailAfter ?? fields.find((f) => f.role === 'phone')?.key ?? fields[fields.length - 1]?.key;
  return (
    <div className={`grid grid-cols-1 sm:grid-cols-2 gap-4 ${columns === 3 ? 'lg:grid-cols-3' : ''}`}>
      {fields.map((f) => (
        <React.Fragment key={f.key}>
          <FieldInput field={f} value={values[f.key] ?? ''} error={errors[f.key]} idPrefix={idPrefix} onChange={(v) => onChange(f.key, v)} />
          {emailSlot && f.key === after && <div className={columns === 3 ? 'text-xs' : 'sm:col-span-2 text-xs'}>{emailSlot}</div>}
        </React.Fragment>
      ))}
    </div>
  );
};

export const whatsappUrl = (text: string) =>
  `https://wa.me/${APP_CONFIG.ENQUIRY_WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;

export const scrollToFirstError = () =>
  window.setTimeout(() => document.querySelector('[data-error="true"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 0);

interface ServiceFormProps {
  def: FormDef;
  /** Values filled in before the visitor starts (e.g. the service they clicked). */
  initialValues?: FormValues;
  /** Extra context stored with the enquiry. */
  extraDetails?: Record<string, string>;
  onDone?: () => void;
  /** Called whenever any field changes (e.g. to drive a map from the location field). */
  onValuesChange?: (values: FormValues) => void;
}

/**
 * Company / contact / phone / e-mail used to pre-fill the matching form fields: the signed-in
 * account, or (for visitors) the details they entered in a form during the last hour.
 */
export function useAccountDetails() {
  const { user, profile } = useAuth();
  if (!user) {
    const r = loadContact();
    if (!r.name && !r.phone && !r.company && !r.email) return null;
    return {
      source: 'memory' as const,
      byRole: { name: r.name || undefined, company: r.company || undefined, phone: r.phone || undefined } as Partial<Record<FieldRole, string>>,
      email: r.email,
    };
  }
  const meta = (user.user_metadata ?? {}) as Record<string, string | undefined>;
  // Customer accounts store their display name as "Company (Contact person)".
  const display = profile?.displayName ?? meta.full_name ?? '';
  const m = display.match(/^(.+?)\s*\((.+)\)$/);
  const rawPhone = (profile?.phone ?? meta.phone ?? user.phone ?? '').trim();
  const byRole: Partial<Record<FieldRole, string>> = {
    name: (m ? m[2] : display).trim() || undefined,
    company: (meta.company_name ?? (m ? m[1] : '')).trim() || undefined,
    phone: rawPhone ? prefillMobile10(rawPhone) || undefined : undefined,
  };
  return { source: 'account' as const, byRole, email: (profile?.email ?? user.email ?? '').trim() };
}

/** Signed in: hide the contact fields the account already fills (name, phone, company). */
export function hiddenContactRoles(signedIn: boolean, account: ReturnType<typeof useAccountDetails>): FieldRole[] {
  if (!signedIn || account?.source !== 'account') return [];
  return (['name', 'phone', 'company'] as FieldRole[]).filter((r) => !!account.byRole[r]);
}

/** A website form built from a {@link FormDef}: fields, verified e-mail, one or more submit actions. */
export const ServiceForm: React.FC<ServiceFormProps> = ({ def, initialValues, extraDetails, onDone, onValuesChange }) => {
  const [values, setValues] = useState<FormValues>(initialValues ?? {});
  useEffect(() => {
    onValuesChange?.(values);
  }, [values]); // eslint-disable-line react-hooks/exhaustive-deps
  const [errors, setErrors] = useState<Record<string, string>>({});
  const enquiry = useEnquiry({ verifyEmail: def.verifyEmail });
  const account = useAccountDetails();
  const whatsappOnly = def.actions.length === 0;
  // Signed in: contact fields the account fills are not shown or asked for.
  const hidden = hiddenContactRoles(enquiry.signedIn, account);
  const visibleFields = def.fields.filter((f) => !(f.role && hidden.includes(f.role)));
  const [onFollowUp, setOnFollowUp] = useState(false);
  useRememberTyped(enquiry.signedIn, toPayloadParts(def.fields, values).main);

  // Fill the common details from the signed-in account, without overwriting anything typed.
  const accountKey = account ? JSON.stringify(account) : '';
  useEffect(() => {
    if (!account) return;
    setValues((prev) => {
      const next = { ...prev };
      for (const f of def.fields) {
        const v = f.role && account.byRole[f.role];
        if (v && !(next[f.key] ?? '').trim()) next[f.key] = v;
      }
      return next;
    });
    if (account.email && !enquiry.email) enquiry.setEmail(account.email);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountKey, def]);

  const set = (key: string, value: string) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) setErrors((prev) => { const next = { ...prev }; delete next[key]; return next; });
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    // No submit buttons (WhatsApp-only forms): Enter moves on instead.
    if (def.actions.length === 0) {
      if (def.followUp) continueToFollowUp();
      else openWhatsapp();
      return;
    }
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const action = submitter?.value || def.actions[0].label;
    const next = validateFields(visibleFields, values);
    setErrors(next);
    if (Object.keys(next).length > 0) {
      scrollToFirstError();
      return;
    }
    const { main, details } = toPayloadParts(def.fields, values);
    const receipt = await enquiry.submit({
      formType: def.formType,
      name: main.name ?? '',
      phone: main.phone,
      company: main.company,
      city: main.city,
      message: main.message,
      details: { 'Form': def.title, 'Requested action': action, ...details, ...extraDetails },
    });
    if (!receipt) return;
    try {
      confetti({ particleCount: 70, spread: 60, origin: { y: 0.7 } });
    } catch {
      // decorative only
    }
  };

  const reset = () => {
    setValues(initialValues ?? {});
    setErrors({});
    setOnFollowUp(false);
    enquiry.reset();
    onDone?.();
  };

  const whatsappText = () => {
    const lines = [...def.fields, ...(def.followUp?.fields ?? [])]
      .filter((f) => (values[f.key] ?? '').trim())
      .map((f) => `${f.label}: ${values[f.key].trim()}`);
    return [`Hi Chasehorse, ${def.title}`, '', ...lines, ...(enquiry.email ? [`Email: ${enquiry.email}`] : [])].join('\n');
  };

  /** WhatsApp as the only call to action: check the form first, then open the pre-filled chat. */
  const openWhatsapp = () => {
    const next = validateFields(onFollowUp && def.followUp ? def.followUp.fields : visibleFields, values);
    if (!isValidEmail(enquiry.email)) next.__email = 'Enter a valid e-mail address.';
    setErrors(next);
    if (Object.keys(next).length > 0) {
      scrollToFirstError();
      return;
    }
    window.open(whatsappUrl(whatsappText()), '_blank', 'noopener');
  };

  if (enquiry.receipt) {
    const redirectMap: Partial<Record<FormDef['formType'], { to: string; label: string }>> = {
      TERMINAL_SPACE: { to: '/live-market', label: 'Live Market' },
      TRIP_FINANCE: { to: '/live-market', label: 'Live Market' },
      HSE_ONSITE_STORE: { to: '/hse-shop', label: 'HSE Shop' },
      CONTACT: { to: '/', label: 'Home' },
    };
    const dest = redirectMap[def.formType];
    return (
      <EnquiryReceiptCard
        receipt={enquiry.receipt}
        email={enquiry.email}
        whatsappUrl={whatsappUrl(`Hi Chasehorse, following up on ${def.title} — reference ${enquiry.receipt.reference}`)}
        onDone={reset}
        doneLabel={onDone ? 'Done' : 'Submit another'}
        redirectTo={onDone ? undefined : dest?.to}
        redirectLabel={dest?.label}
      />
    );
  }

  const whatsappButton = (
    <button
      type="button"
      onClick={openWhatsapp}
      className="flex-1 min-w-[10rem] px-6 py-3.5 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 bg-[#25D366] text-white hover:bg-[#1EBE5D] transition-colors"
    >
      <MessageCircle className="w-4 h-4" /> Chat on WhatsApp
    </button>
  );

  /** Two-step form: check the first step, then open the follow-up questions. */
  const continueToFollowUp = () => {
    const next = validateFields(visibleFields, values);
    if (!isValidEmail(enquiry.email)) next.__email = 'Enter a valid e-mail address.';
    setErrors(next);
    if (Object.keys(next).length > 0) {
      scrollToFirstError();
      return;
    }
    setOnFollowUp(true);
  };

  if (def.followUp && onFollowUp) {
    return (
      <div className="space-y-6">
        <button type="button" onClick={() => setOnFollowUp(false)} aria-label="Back" className="inline-flex items-center gap-1.5 text-xs font-bold text-[#625E58] hover:text-[#C8582F] transition-colors">
          <ArrowLeft className="w-4 h-4" /> Back
        </button>
        <div className="flex items-center justify-between gap-3 p-4 rounded-2xl bg-[#FAF8F5] border border-[#E2DED5]">
          <div className="min-w-0">
            <span className="block text-[11px] font-mono font-bold uppercase tracking-wider text-[#C8582F]">{def.followUp.buttonLabel}</span>
            <span className="block text-sm font-bold text-[#171717] truncate">
              {[values.company, values.location, values.taskDate].filter(Boolean).join(' · ')}
            </span>
          </div>
          <button type="button" onClick={() => setOnFollowUp(false)} className="shrink-0 text-xs font-bold text-[#625E58] hover:text-[#C8582F]">
            Edit details
          </button>
        </div>
        <FieldGrid fields={def.followUp.fields} values={values} errors={errors} idPrefix={`${def.id}-more`} onChange={set} />
        <div className="flex flex-col sm:flex-row gap-3">{whatsappButton}</div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6">
      <FieldGrid
        fields={visibleFields}
        values={values}
        errors={errors}
        idPrefix={def.id}
        onChange={set}
        emailAfter={def.emailAfter}
        emailSlot={<VerifiedEmailField {...enquiry.emailField} skipVerification={enquiry.emailField.skipVerification || whatsappOnly} id={`${def.id}-email`} label={def.emailLabel ?? 'Email Address *'} />}
      />

      {enquiry.rememberedVisitor && (
        <ContactSummary
          signedIn={false}
          remembered
          name={values.name ?? ''}
          email={enquiry.email}
          onForget={() => {
            enquiry.forget();
            setValues((prev) => {
              const next = { ...prev };
              for (const f of def.fields) if (f.role === 'name' || f.role === 'phone' || f.role === 'company') next[f.key] = '';
              return next;
            });
          }}
        />
      )}

      <EnquiryError message={enquiry.error} />

      <div className="flex flex-col sm:flex-row flex-wrap gap-3">
        {def.actions.map((a, i) => {
          const primary = a.primary ?? i === 0;
          return (
            <button
              key={a.label}
              type="submit"
              value={a.label}
              disabled={enquiry.submitting}
              className={`flex-1 min-w-[10rem] px-6 py-3.5 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                primary
                  ? 'bg-[#C8582F] text-white hover:bg-[#AE4A26] shadow-md'
                  : 'bg-white text-[#171717] border border-[#171717]/20 hover:border-[#171717]'
              }`}
            >
              <span>{enquiry.submitting ? 'Submitting…' : a.label}</span>
              {primary && <ArrowRight className="w-4 h-4" />}
            </button>
          );
        })}
        {def.followUp && (
          <button
            type="button"
            onClick={continueToFollowUp}
            className="flex-1 min-w-[10rem] px-6 py-3.5 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 bg-[#C8582F] text-white hover:bg-[#AE4A26] shadow-md transition-colors"
          >
            {def.followUp.buttonLabel} <ArrowRight className="w-4 h-4" />
          </button>
        )}
        {def.whatsapp && whatsappOnly && !def.followUp && whatsappButton}
        {def.whatsapp && !whatsappOnly && (
          <a
            href={whatsappUrl(whatsappText())}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 min-w-[10rem] px-6 py-3.5 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 bg-[#25D366] text-white hover:bg-[#1EBE5D] transition-colors"
          >
            <MessageCircle className="w-4 h-4" /> Chat on WhatsApp
          </a>
        )}
      </div>
      {whatsappOnly && errors.__email && (
        <p className="text-xs font-semibold text-red-600 text-center">{errors.__email === 'required' ? 'Please enter a valid e-mail address.' : errors.__email}</p>
      )}
      {!whatsappOnly && !enquiry.token && (
        <p className="text-xs text-[#8C877D] text-center">Verify your e-mail above to enable submission.</p>
      )}
    </form>
  );
};

/** Card wrapper used on pages that host a form inline. */
export const ServiceFormCard: React.FC<ServiceFormProps & { heading?: string; id?: string }> = ({ heading, id, ...props }) => (
  <section id={id} className="bg-white rounded-3xl border border-[#E2DED5] p-6 sm:p-10 shadow-sm space-y-6 scroll-mt-24">
    {heading && <h2 className="text-xl sm:text-2xl font-extrabold text-[#171717]">{heading}</h2>}
    <ServiceForm {...props} />
  </section>
);

/** The same form in a modal dialog. */
export const ServiceFormModal: React.FC<ServiceFormProps & { isOpen: boolean; onClose: () => void; eyebrow?: string }> = ({
  isOpen, onClose, eyebrow = 'Chasehorse', ...props
}) => {
  if (!isOpen) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 overflow-y-auto p-4 sm:p-6 flex items-start sm:items-center justify-center" role="dialog" aria-modal="true" aria-label={props.def.title}>
      <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-[#E2DED5] z-10 my-auto">
        <div className="p-6 border-b border-[#E2DED5] flex items-center justify-between bg-[#FAF8F5] rounded-t-3xl">
          <div>
            <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#C8582F] block">{eyebrow}</span>
            <h3 className="font-bold text-lg text-[#171717]">{props.def.title}</h3>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1.5 rounded-lg text-[#625E58] hover:text-[#171717] hover:bg-[#E2DED5]/50">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6">
          <ServiceForm {...props} onDone={onClose} />
        </div>
      </div>
    </div>,
    document.body,
  );
};
