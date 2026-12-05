import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Banknote, Check, IdCard, Repeat, Truck, Users, Warehouse } from 'lucide-react';
import confetti from 'canvas-confetti';
import { VerifiedEmailField } from '../../components/enquiries/VerifiedEmailField';
import { usePrefillContact, useRememberTyped } from '../../components/enquiries/ContactPrefill';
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

type Step = 'role' | 'common' | 'details';

const STEPS: { id: Step; label: string }[] = [
  { id: 'role', label: 'Select services' },
  { id: 'common', label: 'Basic information' },
  { id: 'details', label: 'Service details' },
];

const COMPANY_FIELD: FieldDef = { key: 'company', label: 'Company Name', type: 'text', required: true, role: 'company', placeholder: 'e.g. Premier Roadlines' };

/**
 * Each chosen role's own questions. A question shared by several roles
 * (company, GST, location) is asked once, in the first role that needs it.
 */
const sectionsFor = (roles: PartnerRole[]) => {
  const seen = new Set<string>();
  return roles
    .map((r) => {
      const fields = (r.needsCompany ? [COMPANY_FIELD, ...r.fields] : r.fields).filter((f) => {
        if (seen.has(f.key)) return false;
        seen.add(f.key);
        return true;
      });
      return { role: r, fields };
    })
    .filter((sec) => sec.fields.length > 0);
};

/**
 * Market Partners application.
 * Step 1 picks one or more kinds of work, step 2 asks for contact details,
 * step 3 opens the questions for the chosen work only.
 */
export const PartnerNetworkForm: React.FC = () => {
  const [step, setStep] = useState<Step>('role');
  const [values, setValues] = useState<FormValues>({});
  const [roleValues, setRoleValues] = useState<FormValues>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [roles, setRoles] = useState<PartnerRole[]>([]);
  const [roleError, setRoleError] = useState('');
  const enquiry = useEnquiry({ offline: APP_CONFIG.PARTNER_FORMS_OFFLINE, verifyEmail: APP_CONFIG.PARTNER_EMAIL_VERIFICATION });
  usePrefillContact(enquiry.contactDefaults, (d) =>
    setValues((x) => ({ ...x, name: x.name || d.name, phone: x.phone || d.phone, company: x.company || d.company })));
  useRememberTyped(enquiry.signedIn, values);

  const setCommon = (key: string, v: string) => {
    setValues((p) => ({ ...p, [key]: v }));
    setErrors((p) => { const n = { ...p }; delete n[key]; return n; });
  };
  const setRoleValue = (key: string, v: string) => {
    setRoleValues((p) => ({ ...p, [key]: v }));
    setErrors((p) => { const n = { ...p }; delete n[key]; return n; });
  };

  // Keep the chosen roles in the order they are listed
  const toggleRole = (r: PartnerRole) => {
    setRoleError('');
    setRoles((cur) => (cur.some((x) => x.id === r.id) ? cur.filter((x) => x.id !== r.id) : PARTNER_ROLES.filter((x) => x.id === r.id || cur.some((c) => c.id === x.id))));
  };

  const continueFromRoles = () => {
    if (roles.length === 0) {
      setRoleError('Please choose at least one.');
      return;
    }
    setErrors({});
    setStep('common');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const continueFromCommon = () => {
    const next = validateFields(PARTNER_COMMON_FIELDS, values);
    setErrors(next);
    if (Object.keys(next).length > 0) return scrollToFirstError();
    if (!enquiry.token) {
      enquiry.setError(enquiry.offline ? 'Please enter a valid e-mail address.' : 'Please verify your e-mail address with the code we send you.');
      return;
    }
    enquiry.setError(null);
    setStep('details');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (roles.length === 0) return;
    const fields = sectionsFor(roles).flatMap((sec) => sec.fields);
    const next = validateFields(fields, roleValues);
    setErrors(next);
    if (Object.keys(next).length > 0) return scrollToFirstError();

    const common = toPayloadParts(PARTNER_COMMON_FIELDS, values);
    const specific = toPayloadParts(fields, roleValues);
    const main = { ...common.main, ...specific.main };
    const receipt = await enquiry.submit({
      // Terminal owners only → terminal form; anything else is a transport partner
      formType: roles.every((r) => r.formType === 'PARTNER_TERMINAL') ? 'PARTNER_TERMINAL' : 'PARTNER_TRANSPORT',
      name: main.name ?? '',
      phone: main.phone,
      company: main.company,
      city: main.city,
      message: main.message,
      details: { Form: 'Market Partners', 'Partner roles': roles.map((r) => r.label).join(', '), ...common.details, ...specific.details },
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
    setRoles([]);
    setErrors({});
    setStep('role');
    enquiry.reset();
  };

  if (enquiry.receipt) {
    return (
      <EnquiryReceiptCard
        receipt={enquiry.receipt}
        email={enquiry.email}
        whatsappUrl={enquiry.offlineUrl ?? whatsappUrl(`Hi Chasehorse, following up on my partner application (${roles.map((r) => r.label).join(', ')}) — reference ${enquiry.receipt.reference}`)}
        onDone={reset}
        doneLabel="Submit another application"
        offline={enquiry.offline}
        redirectTo="/partners"
        redirectLabel="Partners"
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
                i < stepIndex ? 'bg-[#C8582F] text-white' : i === stepIndex ? 'bg-[#171717] text-white' : 'bg-white text-[#8C877D]'
              }`}
            >
              {i < stepIndex ? <Check className="w-3.5 h-3.5" /> : i + 1}
            </span>
            <span className={`truncate font-semibold ${i === stepIndex ? 'text-[#171717]' : 'text-[#8C877D]'}`}>{s.label}</span>
            {i < STEPS.length - 1 && <span className="w-6 sm:w-10 h-px bg-[#E2DED5] shrink-0" />}
          </li>
        ))}
      </ol>

      {step === 'role' && (
        <div className="space-y-5">
          <p className="text-sm text-[#625E58]">Select the services you offer. You can choose more than one.</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3" role="group" aria-label="Services">
            {PARTNER_ROLES.map((r) => {
              const Icon = ROLE_ICONS[r.id] ?? Truck;
              const active = roles.some((x) => x.id === r.id);
              return (
                <button
                  key={r.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleRole(r)}
                  className={`group relative text-left p-4 rounded-2xl border transition-colors ${
                    active ? 'border-[#C8582F] bg-[#F7ECE6]' : 'border-[#E2DED5] bg-[#FAF8F5] hover:border-[#C8582F]/60'
                  }`}
                >
                  <span
                    className={`absolute top-3 right-3 w-5 h-5 rounded-md border flex items-center justify-center ${
                      active ? 'bg-[#C8582F] border-[#C8582F] text-white' : 'bg-white border-[#D6D0C4]'
                    }`}
                  >
                    {active && <Check className="w-3.5 h-3.5" />}
                  </span>
                  <Icon className={`w-5 h-5 mb-2 ${active ? 'text-[#C8582F]' : 'text-[#625E58] group-hover:text-[#C8582F]'}`} />
                  <span className="block pr-6 text-sm font-bold text-[#171717]">{r.label}</span>
                  <span className="block text-xs text-[#625E58]">{r.hint}</span>
                </button>
              );
            })}
          </div>
          {roleError && <p className="text-xs font-semibold text-red-600">{roleError}</p>}
          <button
            type="button"
            onClick={continueFromRoles}
            className="w-full sm:w-auto px-8 py-3.5 rounded-xl bg-[#C8582F] hover:bg-[#AE4A26] text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-md transition-colors"
          >
            Continue{roles.length > 0 ? ` (${roles.length} selected)` : ''} <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {step === 'common' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            {roles.map((r) => (
              <span key={r.id} className="px-3 py-1 rounded-full bg-[#F7ECE6] text-[#C8582F] text-xs font-bold">{r.label}</span>
            ))}
            <button type="button" onClick={() => setStep('role')} className="text-xs font-bold text-[#625E58] hover:text-[#C8582F]">
              Change
            </button>
          </div>
          <FieldGrid
            fields={PARTNER_COMMON_FIELDS}
            values={values}
            errors={errors}
            idPrefix="partner"
            onChange={setCommon}
            emailSlot={<VerifiedEmailField {...enquiry.emailField} id="partner-email" label="Email Address *" />}
          />
          <EnquiryError message={enquiry.error} />
          <div className="flex flex-col-reverse sm:flex-row sm:items-center gap-3">
            <button type="button" onClick={() => setStep('role')} className="inline-flex items-center justify-center gap-1.5 px-5 py-3.5 rounded-xl border border-[#E2DED5] text-sm font-bold text-[#171717] hover:border-[#171717]">
              <ArrowLeft className="w-4 h-4" /> Back
            </button>
            <button
              type="button"
              onClick={continueFromCommon}
              className="flex-1 sm:flex-none px-8 py-3.5 rounded-xl bg-[#C8582F] hover:bg-[#AE4A26] text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-md transition-colors"
            >
              Continue <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {step === 'details' && roles.length > 0 && (
        <form onSubmit={submit} noValidate className="space-y-6">
          <p className="text-sm text-[#625E58]">A few questions for each service you selected.</p>
          {sectionsFor(roles).map(({ role: r, fields }) => {
            const Icon = ROLE_ICONS[r.id] ?? Truck;
            return (
              <section key={r.id} className="space-y-4 p-4 sm:p-5 rounded-2xl border border-[#E2DED5] bg-[#FAF8F5]">
                <h3 className="flex items-center gap-2 text-base font-extrabold text-[#171717]">
                  <span className="w-8 h-8 rounded-lg bg-[#F7ECE6] text-[#C8582F] flex items-center justify-center">
                    <Icon className="w-4 h-4" />
                  </span>
                  {r.label}
                </h3>
                <FieldGrid fields={fields} values={roleValues} errors={errors} idPrefix={`partner-${r.id}`} onChange={setRoleValue} />
              </section>
            );
          })}

          <EnquiryError message={enquiry.error} />
          <div className="flex flex-col-reverse sm:flex-row sm:items-center gap-3">
            <button type="button" onClick={() => setStep('common')} className="inline-flex items-center justify-center gap-1.5 px-5 py-3.5 rounded-xl border border-[#E2DED5] text-sm font-bold text-[#171717] hover:border-[#171717]">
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
