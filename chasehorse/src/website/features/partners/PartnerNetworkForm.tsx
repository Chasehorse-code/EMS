import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Banknote, Check, IdCard, Repeat, Truck, Users, Warehouse } from 'lucide-react';
import confetti from 'canvas-confetti';
import { VerifiedEmailField } from '../../components/enquiries/VerifiedEmailField';
import { useEnquiry } from '../../components/enquiries/useEnquiry';
import { EnquiryError, EnquiryReceiptCard } from '../../components/enquiries/EnquiryReceiptCard';
import { FieldGrid, scrollToFirstError, toPayloadParts, validateFields, whatsappUrl } from '../../components/forms/ServiceForm';
import type { FieldDef, FormValues } from '../../components/forms/formTypes';
import { APP_CONFIG } from '../../lib/config';
import { PARTNER_COMMON_FIELDS, PARTNER_ROLES, type PartnerRole } from '../../data/serviceForms';

const ROLE_ICONS: Record<string, React.ElementType> = {
  'transport-professional': Truck,
  'fleet-owner': Users,
  driver: IdCard,
  'freight-trader': Repeat,
  'freight-financials': Banknote,
  'terminal-owner': Warehouse,
};

type Step = 'common' | 'role' | 'details';

const STEPS: { id: Step; label: string }[] = [
  { id: 'common', label: 'Your details' },
  { id: 'role', label: 'Choose your role' },
  { id: 'details', label: 'Role details' },
];

/**
 * Transport & Fleet Partners application.
 * Step 1 asks the questions every role shares, step 2 picks a role,
 * step 3 opens only that role's own questions.
 */
export const PartnerNetworkForm: React.FC = () => {
  const [step, setStep] = useState<Step>('common');
  const [values, setValues] = useState<FormValues>({});
  const [roleValues, setRoleValues] = useState<FormValues>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [role, setRole] = useState<PartnerRole | null>(null);
  const enquiry = useEnquiry({ offline: APP_CONFIG.PARTNER_FORMS_OFFLINE, verifyEmail: APP_CONFIG.PARTNER_EMAIL_VERIFICATION });

  const setCommon = (key: string, v: string) => {
    setValues((p) => ({ ...p, [key]: v }));
    setErrors((p) => { const n = { ...p }; delete n[key]; return n; });
  };
  const setRoleValue = (key: string, v: string) => {
    setRoleValues((p) => ({ ...p, [key]: v }));
    setErrors((p) => { const n = { ...p }; delete n[key]; return n; });
  };

  // Only roles whose sheet asks for a company name get the Company Name field.
  const roleFields = (r: PartnerRole): FieldDef[] =>
    r.needsCompany
      ? [{ key: 'company', label: 'Company Name', type: 'text', required: true, role: 'company', placeholder: 'e.g. Premier Roadlines' }, ...r.fields]
      : r.fields;

  const continueFromCommon = () => {
    const next = validateFields(PARTNER_COMMON_FIELDS, values);
    setErrors(next);
    if (Object.keys(next).length > 0) return scrollToFirstError();
    if (!enquiry.token) {
      enquiry.setError(enquiry.offline ? 'Please enter a valid e-mail address.' : 'Please verify your e-mail address with the code we send you.');
      return;
    }
    enquiry.setError(null);
    setStep('role');
  };

  const pickRole = (r: PartnerRole) => {
    if (role?.id !== r.id) setRoleValues({});
    setRole(r);
    setErrors({});
    setStep('details');
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!role) return;
    const fields = roleFields(role);
    const next = validateFields(fields, roleValues);
    setErrors(next);
    if (Object.keys(next).length > 0) return scrollToFirstError();

    const common = toPayloadParts(PARTNER_COMMON_FIELDS, values);
    const specific = toPayloadParts(fields, roleValues);
    const main = { ...common.main, ...specific.main };
    const receipt = await enquiry.submit({
      formType: role.formType,
      name: main.name ?? '',
      phone: main.phone,
      company: main.company,
      city: main.city,
      message: main.message,
      details: { Form: 'Transport & Fleet Partners', 'Partner role': role.label, ...common.details, ...specific.details },
    });
    if (!receipt) return;
    try {
      confetti({ particleCount: 70, spread: 60, origin: { y: 0.7 } });
    } catch {
      // decorative only
    }
  };

  const reset = () => {
    setValues({});
    setRoleValues({});
    setRole(null);
    setErrors({});
    setStep('common');
    enquiry.reset();
  };

  if (enquiry.receipt) {
    return (
      <EnquiryReceiptCard
        receipt={enquiry.receipt}
        email={enquiry.email}
        whatsappUrl={enquiry.offlineUrl ?? whatsappUrl(`Hi Chasehorse, following up on my partner application (${role?.label}) — reference ${enquiry.receipt.reference}`)}
        onDone={reset}
        doneLabel="Submit another application"
        offline={enquiry.offline}
      />
    );
  }

  const stepIndex = STEPS.findIndex((s) => s.id === step);

  return (
    <div className="space-y-8">
      {/* Progress */}
      <ol className="flex items-center gap-2 text-xs">
        {STEPS.map((s, i) => (
          <li key={s.id} className="flex items-center gap-2 min-w-0">
            <span
              className={`shrink-0 w-6 h-6 rounded-full flex items-center justify-center font-bold ${
                i < stepIndex ? 'bg-[#C8582F] text-white' : i === stepIndex ? 'bg-[#171717] text-white' : 'bg-[#F4F1EA] text-[#8C877D]'
              }`}
            >
              {i < stepIndex ? <Check className="w-3.5 h-3.5" /> : i + 1}
            </span>
            <span className={`truncate font-semibold ${i === stepIndex ? 'text-[#171717]' : 'text-[#8C877D]'}`}>{s.label}</span>
            {i < STEPS.length - 1 && <span className="w-6 sm:w-10 h-px bg-[#E2DED5] shrink-0" />}
          </li>
        ))}
      </ol>

      {step === 'common' && (
        <div className="space-y-6">
          <FieldGrid
            fields={PARTNER_COMMON_FIELDS}
            values={values}
            errors={errors}
            idPrefix="partner"
            onChange={setCommon}
            emailSlot={<VerifiedEmailField {...enquiry.emailField} id="partner-email" label="Email Address *" />}
          />
          <EnquiryError message={enquiry.error} />
          <button
            type="button"
            onClick={continueFromCommon}
            className="w-full sm:w-auto px-8 py-3.5 rounded-xl bg-[#C8582F] hover:bg-[#AE4A26] text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-md transition-colors"
          >
            Continue <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {step === 'role' && (
        <div className="space-y-5">
          <p className="text-sm text-[#625E58]">
            Thanks{values.name ? `, ${values.name.trim().split(' ')[0]}` : ''}. Which best describes you? Only that role's questions will open next.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {PARTNER_ROLES.map((r) => {
              const Icon = ROLE_ICONS[r.id] ?? Truck;
              const active = role?.id === r.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => pickRole(r)}
                  className={`group text-left p-4 rounded-2xl border transition-colors ${
                    active ? 'border-[#C8582F] bg-[#F7ECE6]' : 'border-[#E2DED5] bg-[#FAF8F5] hover:border-[#C8582F]/60'
                  }`}
                >
                  <Icon className={`w-5 h-5 mb-2 ${active ? 'text-[#C8582F]' : 'text-[#625E58] group-hover:text-[#C8582F]'}`} />
                  <span className="block text-sm font-bold text-[#171717]">{r.label}</span>
                  <span className="block text-xs text-[#625E58]">{r.hint}</span>
                </button>
              );
            })}
          </div>
          <button type="button" onClick={() => setStep('common')} className="inline-flex items-center gap-1.5 text-xs font-bold text-[#625E58] hover:text-[#C8582F]">
            <ArrowLeft className="w-3.5 h-3.5" /> Edit your details
          </button>
        </div>
      )}

      {step === 'details' && role && (
        <form onSubmit={submit} noValidate className="space-y-6">
          <div className="flex items-center justify-between gap-3 p-4 rounded-2xl bg-[#FAF8F5] border border-[#E2DED5]">
            <div className="min-w-0">
              <span className="block text-[11px] font-mono font-bold uppercase tracking-wider text-[#C8582F]">Applying as</span>
              <span className="block text-sm font-bold text-[#171717] truncate">{role.label}</span>
            </div>
            <button type="button" onClick={() => setStep('role')} className="shrink-0 text-xs font-bold text-[#625E58] hover:text-[#C8582F]">
              Change role
            </button>
          </div>

          <FieldGrid fields={roleFields(role)} values={roleValues} errors={errors} idPrefix={`partner-${role.id}`} onChange={setRoleValue} />

          <EnquiryError message={enquiry.error} />
          <div className="flex flex-col-reverse sm:flex-row sm:items-center gap-3">
            <button type="button" onClick={() => setStep('role')} className="inline-flex items-center justify-center gap-1.5 px-5 py-3.5 rounded-xl border border-[#E2DED5] text-sm font-bold text-[#171717] hover:border-[#171717]">
              <ArrowLeft className="w-4 h-4" /> Back
            </button>
            <button
              type="submit"
              disabled={enquiry.submitting}
              className="flex-1 px-8 py-3.5 rounded-xl bg-[#C8582F] hover:bg-[#AE4A26] text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-md transition-colors disabled:opacity-50"
            >
              {enquiry.submitting ? 'Submitting…' : 'Submit Application'} <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
