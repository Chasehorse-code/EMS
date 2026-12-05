import React, { useEffect, useState } from 'react';
import {
  Camera,
  Check,
  FileSpreadsheet,
  FileText,
  Layers,
  ListPlus,
  MessageCircle,
  Plus,
  Send,
  Trash2,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { api } from '@/api';
import { useAuth } from '@/context/AuthContext';
import { ExcelChecklistImporter } from '@/components/checklists/ExcelChecklistImporter';
import type { ChecklistDraftItem, ParsedChecklistReport } from '@/utils/checklistExcel';
import { FIELD_SERVICE_OPTIONS, type ChecklistTemplate, type TaskCategory } from '@/types';
import { VerifiedEmailField } from '../../components/enquiries/VerifiedEmailField';
import { useEnquiry } from '../../components/enquiries/useEnquiry';
import { useRememberTyped } from '../../components/enquiries/ContactPrefill';
import { EnquiryError, EnquiryReceiptCard } from '../../components/enquiries/EnquiryReceiptCard';
import { hiddenContactRoles, scrollToFirstError, useAccountDetails, whatsappUrl } from '../../components/forms/ServiceForm';
import { formatMobile10Input, isValidMobile10, MOBILE_10_ERROR } from '../../lib/enquiries';

const ALL_DEPLOY_SERVICES = [
  ...FIELD_SERVICE_OPTIONS,
  'Stock Taking',
  'Quality Testing',
] as const;

const PRIORITIES = ['High', 'Medium', 'Low'] as const;
type DeployPriority = (typeof PRIORITIES)[number];

const PRESET_CHECKLISTS: ChecklistTemplate[] = [
  {
    id: '11111111-1111-1111-1111-111111111111',
    name: 'Shelf audit',
    category: 'Shelf audit',
    updatedAt: '',
    items: [
      { id: 'sa-1', label: 'Exterior & store entrance photo', required: true, requiresPhoto: true },
      { id: 'sa-2', label: 'Verify shelf placement & SKU facing count', required: true, requiresPhoto: true },
      { id: 'sa-3', label: 'Inspect promotional standee and discount signage', required: true, requiresPhoto: true },
      { id: 'sa-4', label: 'Record product expiry date on top rack', required: true, requiresPhoto: false },
      { id: 'sa-5', label: 'Confirm competitor pricing tag', required: false, requiresPhoto: false },
    ],
  },
  {
    id: '22222222-2222-2222-2222-222222222222',
    name: 'Site survey',
    category: 'Site survey',
    updatedAt: '',
    items: [
      { id: 'ss-1', label: 'Capture GPS geotagged perimeter photo', required: true, requiresPhoto: true },
      { id: 'ss-2', label: 'Verify property boundary and access road width', required: true, requiresPhoto: false },
      { id: 'ss-3', label: 'Inspect utility line proximity (power/water)', required: true, requiresPhoto: false },
      { id: 'ss-4', label: 'Record store manager contact & signature', required: true, requiresPhoto: false },
    ],
  },
  {
    id: '33333333-3333-3333-3333-333333333333',
    name: 'Signage check',
    category: 'Signage check',
    updatedAt: '',
    items: [
      { id: 'sg-1', label: 'Photograph primary billboard / storefront sign', required: true, requiresPhoto: true },
      { id: 'sg-2', label: 'Verify illumination & electrical cabling', required: true, requiresPhoto: true },
      { id: 'sg-3', label: 'Report physical damage or vinyl peeling', required: false, requiresPhoto: false },
    ],
  },
  {
    id: '44444444-4444-4444-4444-444444444444',
    name: 'Equipment inspection',
    category: 'Equipment inspection',
    updatedAt: '',
    items: [
      { id: 'eq-1', label: 'Scan asset barcode / serial number', required: true, requiresPhoto: true },
      { id: 'eq-2', label: 'Inspect casing, lock & seal integrity', required: true, requiresPhoto: true },
      { id: 'eq-3', label: 'Record operating gauge / temperature reading', required: true, requiresPhoto: false },
      { id: 'eq-4', label: 'Confirm safety shutoff switch functionality', required: true, requiresPhoto: false },
    ],
  },
  {
    id: '55555555-5555-5555-5555-555555555555',
    name: 'Delivery proof',
    category: 'Delivery proof',
    updatedAt: '',
    items: [
      { id: 'dp-1', label: 'Photograph package at delivery doorstep / loading bay', required: true, requiresPhoto: true },
      { id: 'dp-2', label: 'Verify recipient identity and signature', required: true, requiresPhoto: false },
      { id: 'dp-3', label: 'Confirm tamper-evident seal is intact', required: true, requiresPhoto: false },
    ],
  },
];

const defaultDueAt = () => {
  const target = new Date(Date.now() + 48 * 3600 * 1000);
  target.setMinutes(target.getMinutes() - target.getTimezoneOffset());
  return target.toISOString().slice(0, 16);
};

const inputCls =
  'w-full px-3 py-2.5 text-sm bg-[#FAF8F5] border border-[#E2DED5] text-[#171717] rounded-xl placeholder:text-[#A8A29A] focus:outline-none focus:border-[#C8582F] focus:ring-2 focus:ring-[#C8582F]/15 transition';
const labelCls = 'block text-xs font-bold text-[#171717] mb-1.5';

interface FormErrors {
  contactPerson?: string;
  phone?: string;
  location?: string;
  landmark?: string;
  dueAt?: string;
  taskTitle?: string;
  services?: string;
  priority?: string;
  scopeOfWork?: string;
  checklist?: string;
  excelTemplateName?: string;
}

export const DeployLeadForm: React.FC<{
  initialCity?: string;
  onLocationChange?: (location: string) => void;
}> = ({ initialCity = '', onLocationChange }) => {
  const { user } = useAuth();
  const account = useAccountDetails();
  const enquiry = useEnquiry();
  // Signed in: the account's name and phone are used; those inputs are not shown.
  const hiddenRoles = hiddenContactRoles(enquiry.signedIn, account);
  const hideName = hiddenRoles.includes('name');
  const hidePhone = hiddenRoles.includes('phone');

  const [contactPerson, setContactPerson] = useState('');
  const [phone, setPhone] = useState('');
  useRememberTyped(enquiry.signedIn, { name: contactPerson, phone });
  const [location, setLocation] = useState(initialCity);
  const [landmark, setLandmark] = useState('');
  const [dueAt, setDueAt] = useState(defaultDueAt);
  const [taskTitle, setTaskTitle] = useState('');
  const [selectedServices, setSelectedServices] = useState<string[]>([]);
  const [priority, setPriority] = useState<DeployPriority>('Medium');
  const [scopeOfWork, setScopeOfWork] = useState('');

  // Checklist modes: Presets | Custom Builder | Upload Excel
  const [templates, setTemplates] = useState<ChecklistTemplate[]>(PRESET_CHECKLISTS);
  const [checklistMode, setChecklistMode] = useState<'preset' | 'custom' | 'excel'>('preset');
  const [presetId, setPresetId] = useState<string>(PRESET_CHECKLISTS[0].id);
  const [customTemplateName, setCustomTemplateName] = useState('');
  const [customItems, setCustomItems] = useState<ChecklistDraftItem[]>([
    { id: 'c1', label: 'Capture storefront / site entrance photo', required: true, requiresPhoto: true, requiresText: false },
    { id: 'c2', label: 'Verify inventory / cargo condition & count', required: true, requiresPhoto: true, requiresText: true },
    { id: 'c3', label: 'Record supervisor sign-off & remarks', required: false, requiresPhoto: false, requiresText: true },
  ]);

  const [excelTemplateName, setExcelTemplateName] = useState('');
  const [excelCategory, setExcelCategory] = useState<TaskCategory>('Shelf audit');
  const [excelItems, setExcelItems] = useState<ChecklistDraftItem[]>([]);
  const [excelReport, setExcelReport] = useState<ParsedChecklistReport | null>(null);

  const [errors, setErrors] = useState<FormErrors>({});

  // Load any saved DB checklist presets if user is signed in
  useEffect(() => {
    if (!user) return;
    let alive = true;
    api.listChecklists()
      .then((list) => {
        if (alive && list.length > 0) {
          setTemplates(list);
          setPresetId((prev) => (list.some((t) => t.id === prev) ? prev : list[0].id));
        }
      })
      .catch(() => {
        /* keep public standard presets */
      });
    return () => { alive = false; };
  }, [user]);

  // Pre-fill signed-in account contact details without overwriting typed values
  const accountKey = account ? JSON.stringify(account) : '';
  useEffect(() => {
    if (!account) return;
    if (account.byRole.name && !contactPerson.trim()) setContactPerson(account.byRole.name);
    if (account.byRole.phone && !phone.trim()) setPhone(account.byRole.phone);
    if (account.email && !enquiry.email) enquiry.setEmail(account.email);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountKey]);

  useEffect(() => {
    onLocationChange?.(location);
  }, [location, onLocationChange]);

  const selectedPreset = templates.find((t) => t.id === presetId) ?? templates[0];

  const activeChecklistItems = (): { name: string; items: ChecklistDraftItem[] } => {
    if (checklistMode === 'excel') {
      return {
        name: excelTemplateName.trim() || 'Uploaded Excel Checklist',
        items: excelItems.filter((i) => i.label.trim()),
      };
    }
    if (checklistMode === 'custom') {
      return {
        name: customTemplateName.trim() || `${taskTitle.trim() || 'Custom'} Checklist`,
        items: customItems.filter((i) => i.label.trim()),
      };
    }
    return {
      name: selectedPreset?.name || 'Preset Checklist',
      items: (selectedPreset?.items ?? []).map((i) => ({
        id: i.id,
        label: i.label,
        required: i.required,
        requiresPhoto: i.requiresPhoto,
        requiresText: Boolean(i.requiresText),
      })),
    };
  };

  const validate = (): FormErrors => {
    const errs: FormErrors = {};
    if (!hideName && contactPerson.trim().length < 2) errs.contactPerson = 'Enter contact person name.';
    if (!hidePhone && !isValidMobile10(phone)) errs.phone = MOBILE_10_ERROR;
    if (!location.trim()) errs.location = 'Enter city or operational location.';
    if (!landmark.trim()) errs.landmark = 'Enter site landmark or address.';
    if (!dueAt) {
      errs.dueAt = 'Select task date and time.';
    } else {
      const ts = new Date(dueAt).getTime();
      if (Number.isNaN(ts)) errs.dueAt = 'Enter a valid date and time.';
      else if (ts <= Date.now()) errs.dueAt = 'Date & time must be in the future.';
    }
    if (taskTitle.trim().length < 3) errs.taskTitle = 'Enter a task title (at least 3 characters).';
    if (selectedServices.length === 0) errs.services = 'Select at least one service.';
    if (!priority) errs.priority = 'Select a priority level.';
    if (scopeOfWork.trim().length < 10) errs.scopeOfWork = 'Enter scope of work (at least 10 characters).';

    if (checklistMode === 'preset' && (!selectedPreset || selectedPreset.items.length === 0)) {
      errs.checklist = 'Choose a verification checklist preset.';
    }
    if (checklistMode === 'custom') {
      if (customItems.some((i) => !i.label.trim())) {
        errs.checklist = 'All custom checklist steps must have a description.';
      }
    }
    if (checklistMode === 'excel') {
      if (excelItems.length === 0) {
        errs.checklist = 'Upload an Excel or CSV file with at least one verification step.';
      } else if (excelItems.some((i) => !i.label.trim())) {
        errs.checklist = 'All uploaded checklist steps must have a description.';
      }
      if (!excelTemplateName.trim()) {
        errs.excelTemplateName = 'Enter a name for the uploaded checklist.';
      }
    }
    return errs;
  };

  const formattedChecklist = () => {
    const { name, items } = activeChecklistItems();
    const lines = items.slice(0, 35).map(
      (it, i) => `${i + 1}. ${it.label.trim()} (${it.required ? 'Required' : 'Optional'}${it.requiresPhoto ? ', Photo' : ''}${it.requiresText ? ', Text' : ''})`,
    );
    return { name, summary: lines.join('\n').slice(0, 3800), lines };
  };

  const buildWhatsappSummary = (reference?: string) => {
    const { name, lines } = formattedChecklist();
    const when = dueAt ? dueAt.replace('T', ' ') : '';
    return [
      `Hi Chasehorse, Deploy On-field Lead Request${reference ? ` (${reference})` : ''}`,
      '',
      `Contact Person: ${contactPerson.trim()}`,
      `Phone: ${phone.trim()}`,
      ...(enquiry.email ? [`Email: ${enquiry.email.trim()}`] : []),
      `Location: ${location.trim()}`,
      `Landmark: ${landmark.trim()}`,
      `Date & Time: ${when}`,
      `Task Title: ${taskTitle.trim()}`,
      `Services: ${selectedServices.join(', ')}`,
      `Priority: ${priority}`,
      `Scope of work: ${scopeOfWork.trim()}`,
      `Verification Checklist (${checklistMode} - ${name}):`,
      ...lines.map((l) => `  ${l}`),
    ].join('\n');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next = validate();
    setErrors(next);
    if (Object.keys(next).length > 0) {
      scrollToFirstError();
      return;
    }
    const { name: checklistName, summary: checklistSteps } = formattedChecklist();
    const receipt = await enquiry.submit({
      formType: 'ONFIELD_LEAD',
      name: contactPerson.trim(),
      phone: phone.trim(),
      city: location.trim(),
      message: scopeOfWork.trim(),
      details: {
        Form: 'Deploy On-field Lead',
        'Task Title': taskTitle.trim(),
        Services: selectedServices,
        Priority: priority,
        Landmark: landmark.trim(),
        'Date and Time': dueAt.replace('T', ' '),
        'Checklist Mode': checklistMode === 'preset' ? 'Preset' : checklistMode === 'custom' ? 'Custom Builder' : 'Upload Excel',
        'Checklist Name': checklistName,
        'Verification Checklist': checklistSteps,
      },
    });
    if (!receipt) return;
    try {
      confetti({ particleCount: 70, spread: 60, origin: { y: 0.7 } });
    } catch {
      // decorative only
    }
  };

  const reset = () => {
    setContactPerson('');
    setPhone('');
    setLocation(initialCity);
    setLandmark('');
    setDueAt(defaultDueAt);
    setTaskTitle('');
    setSelectedServices([]);
    setPriority('Medium');
    setScopeOfWork('');
    setChecklistMode('preset');
    setCustomTemplateName('');
    setExcelTemplateName('');
    setExcelItems([]);
    setExcelReport(null);
    setErrors({});
    enquiry.reset();
  };

  if (enquiry.receipt) {
    return (
      <EnquiryReceiptCard
        receipt={enquiry.receipt}
        email={enquiry.email}
        whatsappUrl={whatsappUrl(buildWhatsappSummary(enquiry.receipt.reference))}
        onDone={reset}
        doneLabel="Submit another request"
      />
    );
  }

  const clearErr = (k: keyof FormErrors) => {
    if (errors[k]) setErrors((p) => ({ ...p, [k]: undefined }));
  };

  return (
    <section className="bg-white rounded-3xl border border-[#E2DED5] p-6 sm:p-10 shadow-sm space-y-6">
      <div>
        <h2 className="text-xl sm:text-2xl font-extrabold text-[#171717]">Deploy On-field Lead Request</h2>
        <p className="text-xs sm:text-sm text-[#625E58] mt-1">
          Submit your field task details, verification checklist, and schedule. Our ops desk dispatches certified leads to your site.
        </p>
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-6">
        {/* Contact Details */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {!hideName && (<div data-error={errors.contactPerson ? 'true' : undefined}>
            <label htmlFor="dl-contact" className={labelCls}>Contact Person <span className="text-[#C8582F]">*</span></label>
            <input
              id="dl-contact"
              required
              autoComplete="name"
              value={contactPerson}
              onChange={(e) => { setContactPerson(e.target.value); clearErr('contactPerson'); }}
              placeholder="e.g. Anand Verma"
              className={`${inputCls} ${errors.contactPerson ? 'border-red-400' : ''}`}
            />
            {errors.contactPerson && <span className="mt-1 block text-xs font-semibold text-red-600">{errors.contactPerson}</span>}
          </div>)}

          {!hidePhone && (<div data-error={errors.phone ? 'true' : undefined}>
            <label htmlFor="dl-phone" className={labelCls}>Phone Number (10 digits) <span className="text-[#C8582F]">*</span></label>
            <input
              id="dl-phone"
              type="tel"
              maxLength={10}
              inputMode="numeric"
              required
              autoComplete="tel-national"
              value={phone}
              onChange={(e) => { setPhone(formatMobile10Input(e.target.value)); clearErr('phone'); }}
              placeholder="9876543210"
              className={`${inputCls} ${errors.phone ? 'border-red-400' : ''}`}
            />
            {errors.phone && <span className="mt-1 block text-xs font-semibold text-red-600">{errors.phone}</span>}
          </div>)}

          <div className="sm:col-span-2 text-xs">
            <VerifiedEmailField {...enquiry.emailField} id="dl-email" label="Email ID *" placeholder="name@company.com" />
          </div>
        </div>

        {/* Task Title */}
        <div data-error={errors.taskTitle ? 'true' : undefined}>
          <label htmlFor="dl-title" className={labelCls}>Task Title <span className="text-[#C8582F]">*</span></label>
          <input
            id="dl-title"
            required
            value={taskTitle}
            onChange={(e) => { setTaskTitle(e.target.value); clearErr('taskTitle'); }}
            placeholder="e.g. Retail Shelf Facing & Planogram Audit"
            className={`${inputCls} ${errors.taskTitle ? 'border-red-400' : ''}`}
          />
          {errors.taskTitle && <span className="mt-1 block text-xs font-semibold text-red-600">{errors.taskTitle}</span>}
        </div>

        {/* Services (multi-select buttons) */}
        <div data-error={errors.services ? 'true' : undefined}>
          <span className={labelCls}>Services (multiple selection) <span className="text-[#C8582F]">*</span></span>
          <div role="group" aria-label="Field services" className="flex flex-wrap gap-2">
            {ALL_DEPLOY_SERVICES.map((svc) => {
              const active = selectedServices.includes(svc);
              return (
                <button
                  key={svc}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setSelectedServices((prev) =>
                      prev.includes(svc) ? prev.filter((s) => s !== svc) : [...prev, svc],
                    );
                    clearErr('services');
                  }}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold border transition-colors ${
                    active
                      ? 'border-[#C8582F] bg-[#C8582F]/10 text-[#AE4A26]'
                      : 'border-[#E2DED5] bg-[#FAF8F5] text-[#171717] hover:border-[#171717]/40'
                  }`}
                >
                  {active && <Check className="w-3.5 h-3.5" />}
                  <span>{svc}</span>
                </button>
              );
            })}
          </div>
          {errors.services && <span className="mt-1 block text-xs font-semibold text-red-600">{errors.services}</span>}
        </div>

        {/* Priority (single-choice buttons: High / Medium / Low) */}
        <div data-error={errors.priority ? 'true' : undefined}>
          <span className={labelCls}>Priority <span className="text-[#C8582F]">*</span></span>
          <div role="radiogroup" aria-label="Task priority" className="grid grid-cols-3 gap-2 max-w-sm">
            {PRIORITIES.map((p) => {
              const active = priority === p;
              return (
                <button
                  key={p}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => { setPriority(p); clearErr('priority'); }}
                  className={`py-2.5 px-4 rounded-xl text-xs sm:text-sm font-bold border transition-colors ${
                    active
                      ? 'border-[#C8582F] bg-[#C8582F] text-white shadow-sm'
                      : 'border-[#E2DED5] bg-[#FAF8F5] text-[#171717] hover:border-[#171717]/40'
                  }`}
                >
                  {p}
                </button>
              );
            })}
          </div>
          {errors.priority && <span className="mt-1 block text-xs font-semibold text-red-600">{errors.priority}</span>}
        </div>

        {/* Scope of work */}
        <div data-error={errors.scopeOfWork ? 'true' : undefined}>
          <label htmlFor="dl-scope" className={labelCls}>Scope of work <span className="text-[#C8582F]">*</span></label>
          <textarea
            id="dl-scope"
            required
            rows={3}
            value={scopeOfWork}
            onChange={(e) => { setScopeOfWork(e.target.value); clearErr('scopeOfWork'); }}
            placeholder="Describe what needs to be checked, photos required, and site instructions…"
            className={`${inputCls} ${errors.scopeOfWork ? 'border-red-400' : ''}`}
          />
          {errors.scopeOfWork && <span className="mt-1 block text-xs font-semibold text-red-600">{errors.scopeOfWork}</span>}
        </div>

        {/* Location, Landmark, Date & Time */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div data-error={errors.location ? 'true' : undefined}>
            <label htmlFor="dl-location" className={labelCls}>Location <span className="text-[#C8582F]">*</span></label>
            <input
              id="dl-location"
              required
              value={location}
              onChange={(e) => { setLocation(e.target.value); clearErr('location'); }}
              placeholder="City or industrial hub (e.g. Bengaluru)"
              className={`${inputCls} ${errors.location ? 'border-red-400' : ''}`}
            />
            {errors.location && <span className="mt-1 block text-xs font-semibold text-red-600">{errors.location}</span>}
          </div>

          <div data-error={errors.landmark ? 'true' : undefined}>
            <label htmlFor="dl-landmark" className={labelCls}>Landmark <span className="text-[#C8582F]">*</span></label>
            <input
              id="dl-landmark"
              required
              value={landmark}
              onChange={(e) => { setLandmark(e.target.value); clearErr('landmark'); }}
              placeholder="e.g. Gate 4, Peenya Industrial Area"
              className={`${inputCls} ${errors.landmark ? 'border-red-400' : ''}`}
            />
            {errors.landmark && <span className="mt-1 block text-xs font-semibold text-red-600">{errors.landmark}</span>}
          </div>

          <div className="sm:col-span-2" data-error={errors.dueAt ? 'true' : undefined}>
            <label htmlFor="dl-datetime" className={labelCls}>Date &amp; Time <span className="text-[#C8582F]">*</span></label>
            <input
              id="dl-datetime"
              type="datetime-local"
              required
              value={dueAt}
              onChange={(e) => { setDueAt(e.target.value); clearErr('dueAt'); }}
              className={`${inputCls} ${errors.dueAt ? 'border-red-400' : ''}`}
            />
            {errors.dueAt && <span className="mt-1 block text-xs font-semibold text-red-600">{errors.dueAt}</span>}
          </div>
        </div>

        {/* Verification Checklist: Preset | Custom Builder | Upload Excel */}
        <div className="pt-4 border-t border-[#E2DED5] space-y-4" data-error={errors.checklist || errors.excelTemplateName ? 'true' : undefined}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="block text-sm font-extrabold text-[#171717]">Verification Checklist <span className="text-[#C8582F]">*</span></span>
              <span className="block text-xs text-[#625E58]">Choose a preset, build steps manually, or upload an Excel/CSV file.</span>
            </div>

            <div className="flex flex-wrap gap-1 p-1 rounded-xl bg-[#FAF8F5] border border-[#E2DED5]">
              {([
                { id: 'preset', label: 'Preset', icon: Layers },
                { id: 'custom', label: 'Custom Builder', icon: ListPlus },
                { id: 'excel', label: 'Upload Excel', icon: FileSpreadsheet },
              ] as const).map(({ id, label, icon: Icon }) => {
                const active = checklistMode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => { setChecklistMode(id); clearErr('checklist'); clearErr('excelTemplateName'); }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                      active ? 'bg-[#171717] text-white' : 'text-[#625E58] hover:text-[#171717]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {checklistMode === 'preset' && selectedPreset && (
            <div className="space-y-3">
              <div>
                <label htmlFor="dl-preset" className={labelCls}>Preset Template</label>
                <select
                  id="dl-preset"
                  value={selectedPreset.id}
                  onChange={(e) => { setPresetId(e.target.value); clearErr('checklist'); }}
                  className={inputCls}
                >
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.items.length} steps)
                    </option>
                  ))}
                </select>
              </div>
              <ol className="rounded-2xl border border-[#E2DED5] bg-[#FAF8F5] divide-y divide-[#E2DED5] px-4">
                {selectedPreset.items.map((item, idx) => (
                  <li key={item.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-[#171717]">{idx + 1}. {item.label}</span>
                    <span className="flex items-center gap-1.5 shrink-0">
                      <span className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${item.required ? 'bg-[#F7ECE6] text-[#C8582F]' : 'bg-white border border-[#E2DED5] text-[#625E58]'}`}>
                        {item.required ? 'Required' : 'Optional'}
                      </span>
                      {item.requiresPhoto && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-[#E2DED5] text-[#171717] text-[10px] font-bold">
                          <Camera className="w-3 h-3" /> Photo
                        </span>
                      )}
                      {item.requiresText && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-[#E2DED5] text-[#171717] text-[10px] font-bold">
                          <FileText className="w-3 h-3" /> Text
                        </span>
                      )}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {checklistMode === 'custom' && (
            <div className="space-y-3">
              <div>
                <label htmlFor="dl-custom-name" className={labelCls}>Checklist Name (optional)</label>
                <input
                  id="dl-custom-name"
                  value={customTemplateName}
                  onChange={(e) => setCustomTemplateName(e.target.value)}
                  placeholder="e.g. Warehouse Dock Safety Audit"
                  className={inputCls}
                />
              </div>
              <div className="space-y-2">
                {customItems.map((item, idx) => (
                  <div key={item.id} className="p-3 rounded-xl border border-[#E2DED5] bg-[#FAF8F5] space-y-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-[#8C877D]">{idx + 1}.</span>
                      <input
                        value={item.label}
                        onChange={(e) => {
                          const val = e.target.value;
                          setCustomItems((prev) => prev.map((it) => (it.id === item.id ? { ...it, label: val } : it)));
                          clearErr('checklist');
                        }}
                        placeholder="Describe verification step…"
                        className="flex-1 px-3 py-2 text-xs bg-white border border-[#E2DED5] rounded-lg focus:outline-none focus:border-[#C8582F]"
                      />
                      {customItems.length > 1 && (
                        <button
                          type="button"
                          aria-label={`Remove step ${idx + 1}`}
                          onClick={() => setCustomItems((prev) => prev.filter((it) => it.id !== item.id))}
                          className="p-1.5 rounded-lg text-[#8C877D] hover:text-red-600"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-4 pl-5 text-xs text-[#625E58]">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={item.required}
                          onChange={(e) =>
                            setCustomItems((prev) =>
                              prev.map((it) => (it.id === item.id ? { ...it, required: e.target.checked } : it)),
                            )
                          }
                          className="accent-[#C8582F]"
                        />
                        Required
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={item.requiresPhoto}
                          onChange={(e) =>
                            setCustomItems((prev) =>
                              prev.map((it) => (it.id === item.id ? { ...it, requiresPhoto: e.target.checked } : it)),
                            )
                          }
                          className="accent-[#C8582F]"
                        />
                        Photo proof
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(item.requiresText)}
                          onChange={(e) =>
                            setCustomItems((prev) =>
                              prev.map((it) => (it.id === item.id ? { ...it, requiresText: e.target.checked } : it)),
                            )
                          }
                          className="accent-[#C8582F]"
                        />
                        Text note
                      </label>
                    </div>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    setCustomItems((prev) => [
                      ...prev,
                      { id: `c-${Date.now()}`, label: '', required: true, requiresPhoto: true, requiresText: false },
                    ])
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-dashed border-[#C8582F] text-xs font-bold text-[#C8582F] hover:bg-[#F7ECE6]"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Step
                </button>
              </div>
            </div>
          )}

          {checklistMode === 'excel' && (
            <ExcelChecklistImporter
              templateName={excelTemplateName}
              onTemplateNameChange={(val) => { setExcelTemplateName(val); clearErr('excelTemplateName'); }}
              category={excelCategory}
              onCategoryChange={setExcelCategory}
              items={excelItems}
              onItemsChange={(next) => { setExcelItems(next); clearErr('checklist'); }}
              report={excelReport}
              onReportChange={setExcelReport}
              nameError={errors.excelTemplateName}
              itemsError={errors.checklist}
            />
          )}

          {errors.checklist && checklistMode !== 'excel' && (
            <span className="block text-xs font-semibold text-red-600">{errors.checklist}</span>
          )}
        </div>

        <EnquiryError message={enquiry.error} />

        {/* Submit & Chat on WhatsApp */}
        <div className="flex flex-col sm:flex-row flex-wrap gap-3 pt-2">
          <button
            type="submit"
            disabled={!enquiry.token || enquiry.submitting}
            className="flex-1 min-w-[12rem] px-6 py-3.5 rounded-xl bg-[#C8582F] hover:bg-[#AE4A26] text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Send className="w-4 h-4" />
            <span>{enquiry.submitting ? 'Submitting…' : enquiry.token ? 'Submit Deploy Request' : 'Verify email to submit'}</span>
          </button>

          <a
            href={whatsappUrl(buildWhatsappSummary())}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 min-w-[12rem] px-6 py-3.5 rounded-xl bg-[#25D366] hover:bg-[#1EBE5D] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors"
          >
            <MessageCircle className="w-4 h-4" />
            <span>Chat on WhatsApp</span>
          </a>
        </div>

        {!enquiry.token && (
          <p className="text-xs text-[#8C877D] text-center">Verify your e-mail OTP above to enable form submission.</p>
        )}
      </form>
    </section>
  );
};
