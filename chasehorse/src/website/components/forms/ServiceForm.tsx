import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, MessageCircle, X } from 'lucide-react';
import confetti from 'canvas-confetti';
import { VerifiedEmailField } from '../enquiries/VerifiedEmailField';
import { useEnquiry } from '../enquiries/useEnquiry';
import { EnquiryError, EnquiryReceiptCard } from '../enquiries/EnquiryReceiptCard';
import { APP_CONFIG } from '../../lib/config';
import type { FieldDef, FormDef, FormValues } from './formTypes';

const inputCls =
  'w-full px-3 py-2.5 text-sm bg-[#FAF8F5] border border-[#E2DED5] text-[#171717] rounded-xl placeholder:text-[#A8A29A] focus:outline-none focus:border-[#C8582F] focus:ring-2 focus:ring-[#C8582F]/15 transition';
const labelCls = 'block text-xs font-bold text-[#171717] mb-1.5';

const digits = (s: string) => s.replace(/\D/g, '');

/** Checks required fields and formats; returns one message per invalid field key. */
export function validateFields(fields: FieldDef[], values: FormValues): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const f of fields) {
    const v = (values[f.key] ?? '').trim();
    if (!v) {
      if (f.required) errors[f.key] = f.type === 'select' || f.type === 'yesno' ? 'Please choose an option.' : 'This field is required.';
      continue;
    }
    if (f.type === 'tel' && (digits(v).length < 10 || digits(v).length > 13)) errors[f.key] = 'Enter a valid mobile number.';
    if (f.type === 'number' && !(Number(v) > 0)) errors[f.key] = 'Enter a number greater than 0.';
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

const FieldInput: React.FC<{
  field: FieldDef;
  value: string;
  error?: string;
  idPrefix: string;
  onChange: (value: string) => void;
}> = ({ field, value, error, idPrefix, onChange }) => {
  const id = `${idPrefix}-${field.key}`;
  const label = (
    <label htmlFor={id} className={labelCls}>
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
      control = (
        <input
          {...common}
          type={type}
          inputMode={field.type === 'tel' ? 'tel' : field.type === 'number' ? 'numeric' : undefined}
          min={field.type === 'number' ? 1 : undefined}
          autoComplete={field.role === 'name' ? 'name' : field.role === 'phone' ? 'tel' : field.role === 'company' ? 'organization' : undefined}
          value={value}
          placeholder={field.placeholder}
          onChange={(e) => onChange(e.target.value)}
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
}> = ({ fields, values, errors, idPrefix, onChange, emailSlot, emailAfter }) => {
  const after = emailAfter ?? fields.find((f) => f.role === 'phone')?.key ?? fields[fields.length - 1]?.key;
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      {fields.map((f) => (
        <React.Fragment key={f.key}>
          <FieldInput field={f} value={values[f.key] ?? ''} error={errors[f.key]} idPrefix={idPrefix} onChange={(v) => onChange(f.key, v)} />
          {emailSlot && f.key === after && <div className="sm:col-span-2 text-xs">{emailSlot}</div>}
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
}

/** A website form built from a {@link FormDef}: fields, verified e-mail, one or more submit actions. */
export const ServiceForm: React.FC<ServiceFormProps> = ({ def, initialValues, extraDetails, onDone }) => {
  const [values, setValues] = useState<FormValues>(initialValues ?? {});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const enquiry = useEnquiry();

  const set = (key: string, value: string) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) setErrors((prev) => { const next = { ...prev }; delete next[key]; return next; });
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const action = submitter?.value || def.actions[0].label;
    const next = validateFields(def.fields, values);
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
    enquiry.reset();
    onDone?.();
  };

  const whatsappText = () => {
    const lines = def.fields
      .filter((f) => (values[f.key] ?? '').trim())
      .map((f) => `${f.label}: ${values[f.key].trim()}`);
    return [`Hi Chasehorse, ${def.title}`, '', ...lines, ...(enquiry.email ? [`Email: ${enquiry.email}`] : [])].join('\n');
  };

  if (enquiry.receipt) {
    return (
      <EnquiryReceiptCard
        receipt={enquiry.receipt}
        email={enquiry.email}
        whatsappUrl={whatsappUrl(`Hi Chasehorse, following up on ${def.title} — reference ${enquiry.receipt.reference}`)}
        onDone={reset}
        doneLabel={onDone ? 'Done' : 'Submit another'}
      />
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6">
      <FieldGrid
        fields={def.fields}
        values={values}
        errors={errors}
        idPrefix={def.id}
        onChange={set}
        emailAfter={def.emailAfter}
        emailSlot={<VerifiedEmailField {...enquiry.emailField} id={`${def.id}-email`} label={def.emailLabel ?? 'Email Address *'} />}
      />

      <EnquiryError message={enquiry.error} />

      <div className="flex flex-col sm:flex-row flex-wrap gap-3">
        {def.actions.map((a, i) => {
          const primary = a.primary ?? i === 0;
          return (
            <button
              key={a.label}
              type="submit"
              value={a.label}
              disabled={!enquiry.token || enquiry.submitting}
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
        {def.whatsapp && (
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
      {!enquiry.token && (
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
