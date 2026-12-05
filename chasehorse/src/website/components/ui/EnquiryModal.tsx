import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, ShieldCheck, ArrowRight } from 'lucide-react';
import confetti from 'canvas-confetti';
import { VerifiedEmailField } from '../enquiries/VerifiedEmailField';
import { useEnquiry } from '../enquiries/useEnquiry';
import { ContactSummary, usePrefillContact, useRememberTyped } from '../enquiries/ContactPrefill';
import { EnquiryError, EnquiryReceiptCard } from '../enquiries/EnquiryReceiptCard';
import {
  COMPANY_NAME_PATTERN,
  COMPANY_NAME_ERROR,
  formatMobile10Input,
  isValidCompanyName,
  isValidMobile10,
  MOBILE_10_ERROR,
  type EnquiryFormType,
} from '../../lib/enquiries';

interface EnquiryModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultService?: string;
  title?: string;
  /** How the enquiry is classified in the Enquiry Management System. */
  formType?: EnquiryFormType;
  /** Extra context recorded with the enquiry (e.g. the planned corridor on the network map). */
  extraDetails?: Record<string, string>;
}

export const EnquiryModal: React.FC<EnquiryModalProps> = ({
  isOpen,
  onClose,
  defaultService,
  title = 'Schedule an Operations Consultation',
  formType = 'ENQUIRY_POPUP',
  extraDetails,
}) => {
  const [formData, setFormData] = useState({
    name: '',
    company: '',
    phone: '',
    serviceNeeded: defaultService || 'General GELP Consultation',
    message: '',
  });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const enquiry = useEnquiry();
  usePrefillContact(enquiry.contactDefaults, (d) =>
    setFormData((f) => ({ ...f, name: f.name || d.name, company: f.company || d.company, phone: f.phone || d.phone })));
  useRememberTyped(enquiry.signedIn, formData);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    // Signed in: the account supplies the contact details.
    if (!enquiry.signedIn) {
      if (formData.name.trim().length < 2) errs.name = 'Enter your full name.';
      if (!isValidCompanyName(formData.company)) errs.company = COMPANY_NAME_ERROR;
      if (!isValidMobile10(formData.phone)) errs.phone = MOBILE_10_ERROR;
    }
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    const receipt = await enquiry.submit({
      formType,
      name: formData.name.trim(),
      company: formData.company.trim(),
      phone: formData.phone.trim(),
      message: formData.message.trim(),
      details: {
        'Primary service area': formData.serviceNeeded,
        'Requested via': title,
        ...extraDetails,
      },
    });
    if (!receipt) return;
    try {
      confetti({ particleCount: 80, spread: 60, origin: { y: 0.6 } });
    } catch {
      // fallback
    }
  };

  const handleReset = () => {
    enquiry.reset();
    onClose();
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 overflow-y-auto p-4 sm:p-6 flex items-center justify-center">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-black/60 backdrop-blur-sm"
        />

        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-[#E2DED5] overflow-hidden z-10"
        >
          {/* Header */}
          <div className="p-6 border-b border-[#E2DED5] flex items-center justify-between bg-[#FAF8F5]">
            <div>
              <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#C8582F] block">
                ● ENTERPRISE INQUIRY
              </span>
              <h3 className="font-bold text-lg text-[#171717]">{title}</h3>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-[#625E58] hover:text-[#171717] hover:bg-[#E2DED5]/50"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {enquiry.receipt ? (
            <div className="p-6">
              <EnquiryReceiptCard
                receipt={enquiry.receipt}
                email={enquiry.email}
                whatsappUrl={`https://wa.me/917337369111?text=${encodeURIComponent(`Hi Chasehorse, following up on my consultation request ${enquiry.receipt.reference}`)}`}
                onDone={handleReset}
                doneLabel="Done"
              />
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="p-6 space-y-4">
              {enquiry.signedIn ? (
                <ContactSummary signedIn remembered={false} name={formData.name} email={enquiry.email} phone={formData.phone} onForget={enquiry.forget} />
              ) : (
              <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-[#171717]">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => { setFormData({ ...formData, name: e.target.value }); setFieldErrors((p) => ({ ...p, name: '' })); }}
                    placeholder="e.g. Anand Verma"
                    className="w-full px-3 py-2 text-xs bg-white border border-[#E2DED5] rounded-xl focus:outline-none focus:border-[#C8582F]"
                  />
                  {fieldErrors.name && <p className="text-[11px] font-semibold text-red-600">{fieldErrors.name}</p>}
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-[#171717]">Company Name *</label>
                  <input
                    type="text"
                    required
                    pattern={COMPANY_NAME_PATTERN}
                    title={COMPANY_NAME_ERROR}
                    value={formData.company}
                    onChange={(e) => { setFormData({ ...formData, company: e.target.value }); setFieldErrors((p) => ({ ...p, company: '' })); }}
                    placeholder="e.g. Tata Autocomp"
                    className="w-full px-3 py-2 text-xs bg-white border border-[#E2DED5] rounded-xl focus:outline-none focus:border-[#C8582F]"
                  />
                  {fieldErrors.company && <p className="text-[11px] font-semibold text-red-600">{fieldErrors.company}</p>}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="text-xs">
                  <VerifiedEmailField {...enquiry.emailField} id="enquiry-modal-email" />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-[#171717]">Mobile Number (10 digits) *</label>
                  <input
                    type="tel"
                    maxLength={10}
                    inputMode="numeric"
                    required
                    value={formData.phone}
                    onChange={(e) => { setFormData({ ...formData, phone: formatMobile10Input(e.target.value) }); setFieldErrors((p) => ({ ...p, phone: '' })); }}
                    placeholder="9876543210"
                    className="w-full px-3 py-2 text-xs bg-white border border-[#E2DED5] rounded-xl focus:outline-none focus:border-[#C8582F]"
                  />
                  {fieldErrors.phone && <p className="text-[11px] font-semibold text-red-600">{fieldErrors.phone}</p>}
                </div>
              </div>
              {enquiry.rememberedVisitor && (
                <ContactSummary signedIn={false} remembered name={formData.name} email={enquiry.email}
                  onForget={() => { enquiry.forget(); setFormData((f) => ({ ...f, name: '', company: '', phone: '' })); }} />
              )}
              </>
              )}

              <div className="space-y-1">
                <label className="text-xs font-bold text-[#171717]">Primary Service Area</label>
                <input
                  type="text"
                  value={formData.serviceNeeded}
                  onChange={(e) => setFormData({ ...formData, serviceNeeded: e.target.value })}
                  placeholder="e.g. CH Deploy, TMS, 8D Root Cause"
                  className="w-full px-3 py-2 text-xs bg-white border border-[#E2DED5] rounded-xl focus:outline-none focus:border-[#C8582F]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-[#171717]">Operational Requirements (Optional)</label>
                <textarea
                  rows={2}
                  value={formData.message}
                  onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                  placeholder="Tell us about your facility locations, shipment volumes, or specific pain points..."
                  className="w-full px-3 py-2 text-xs bg-white border border-[#E2DED5] rounded-xl focus:outline-none focus:border-[#C8582F]"
                />
              </div>

              <EnquiryError message={enquiry.error} />
              <button
                type="submit"
                disabled={enquiry.submitting}
                className="w-full py-3.5 bg-[#C8582F] text-white font-bold rounded-xl hover:bg-[#AE4A26] transition-colors text-sm shadow-md flex items-center justify-center space-x-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <span>{enquiry.submitting ? 'Submitting…' : enquiry.token ? 'Request Operations Consultation' : 'Verify your e-mail to submit'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <div className="flex items-center justify-center space-x-1.5 text-[11px] text-[#8C877D] pt-1">
                <ShieldCheck className="w-3.5 h-3.5 text-green-600" />
                <span>Zero spam • Official NDA protection available upon request</span>
              </div>
            </form>
          )}
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

