import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Building2, CheckCircle2, Phone, ShieldCheck, User } from 'lucide-react';
import '../../components/solution-builder/themes.css';
import { SolutionBuilder } from '../../components/solution-builder/SolutionBuilder';
import type { InitialBlueprintContact } from '../../components/solution-builder/BlueprintRequestModal';
import { VerifiedEmailField } from '../../components/enquiries/VerifiedEmailField';
import { useEnquiry } from '../../components/enquiries/useEnquiry';
import { ContactSummary, usePrefillContact, useRememberTyped } from '../../components/enquiries/ContactPrefill';
import { saveContact } from '../../lib/contactMemory';
import {
  COMPANY_NAME_ERROR,
  formatMobile10Input,
  isValidCompanyName,
  isValidEmail,
  isValidMobile10,
  MOBILE_10_ERROR,
} from '../../lib/enquiries';

export const DesignSolutionPage: React.FC = () => {
  const navigate = useNavigate();
  // Leave without filling the form: back to the previous page, or home if opened directly
  const goBack = () => {
    if (window.history.state && window.history.state.idx > 0) navigate(-1);
    else navigate('/');
  };
  const [name, setName] = useState('');
  const [company, setCompany] = useState('');
  const [phone, setPhone] = useState('');
  // Shared with every website form: e-mail + its verification are remembered for an hour,
  // and a signed-in account needs no code at all.
  const enquiry = useEnquiry({ verifyEmail: true });
  const email = enquiry.email;
  const verificationToken = enquiry.token;
  const [error, setError] = useState<string | null>(null);
  const [unlockedContact, setUnlockedContact] = useState<InitialBlueprintContact | null>(null);

  usePrefillContact(enquiry.contactDefaults, (d) => {
    setName((v) => v || d.name);
    setCompany((v) => v || d.company);
    setPhone((v) => v || d.phone);
  });
  useRememberTyped(enquiry.signedIn, { name, company, phone });

  const unlock = () => {
    const contact = { name: name.trim(), company: company.trim(), phone: phone.trim(), email: email.trim() };
    // Remember the details so every other form is pre-filled for the next hour.
    if (!enquiry.signedIn) saveContact(contact);
    setUnlockedContact({ ...contact, verificationToken: verificationToken ?? '' });
  };

  // Everything already known (signed in, or filled and verified in the last hour): open straight away.
  const autoOpened = useRef(false);
  useEffect(() => {
    if (autoOpened.current || unlockedContact) return;
    const complete = name.trim().length >= 2 && isValidCompanyName(company) && isValidMobile10(phone)
      && isValidEmail(email) && !!verificationToken;
    if (complete) {
      autoOpened.current = true;
      unlock();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, company, phone, email, verificationToken]);

  const handleOpenDesigner = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (name.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!isValidCompanyName(company)) {
      setError(COMPANY_NAME_ERROR);
      return;
    }
    if (!isValidMobile10(phone)) {
      setError(MOBILE_10_ERROR);
      return;
    }
    if (!isValidEmail(email)) {
      setError('Enter a valid email address and verify it with OTP.');
      return;
    }
    if (!verificationToken) {
      setError('Please verify your email ID via OTP before opening Design Your Solution.');
      return;
    }

    unlock();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const locked = !unlockedContact;

  return (
    <div data-theme="classic" className="sb-scope relative min-h-screen">
      {/* Underlying Design Your Solution configurator (blurred & non-interactive until verified) */}
      <div
        aria-hidden={locked}
        className={
          locked
            ? 'blur-[6px] opacity-75 pointer-events-none select-none transition-all duration-300'
            : 'transition-all duration-300'
        }
      >
        <SolutionBuilder
          initialContact={unlockedContact ?? undefined}
          onEditContact={() => setUnlockedContact(null)}
        />
      </div>

      {/* Verification form overlay */}
      {locked && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="design-solution-gate-title"
          className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-4 sm:p-6 bg-black/30 backdrop-blur-[2px] overflow-y-auto"
        >
          <div
            className="w-full max-w-lg my-auto rounded-3xl border p-6 sm:p-8 shadow-2xl space-y-5"
            style={{
              background: 'var(--card)',
              borderColor: 'var(--line)',
              color: 'var(--ink)',
              boxShadow: '0 24px 60px rgba(0, 0, 0, 0.22)',
            }}
          >
            <button
              type="button"
              onClick={goBack}
              className="inline-flex items-center gap-1.5 -mt-1 text-sm font-semibold opacity-70 hover:opacity-100 hover:text-[#C8582F] transition"
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </button>

            <div className="text-center space-y-2">
              <div
                className="inline-flex items-center gap-2 pl-2.5 pr-3.5 py-1 rounded-full text-[11px] font-mono font-bold tracking-[0.14em] uppercase"
                style={{ background: 'var(--soft)', border: '1px solid var(--line)', color: 'var(--acc)' }}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                Service Configurator
              </div>
              <h2 id="design-solution-gate-title" className="text-2xl sm:text-3xl font-black tracking-[-0.03em] leading-tight">
                Design your <span style={{ color: 'var(--acc)' }}>solution.</span>
              </h2>
              <p className="text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--mut)' }}>
                Enter your details and verify your email via OTP to unlock the interactive solution designer.
              </p>
            </div>

            <form onSubmit={handleOpenDesigner} noValidate className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1 text-xs font-bold">
                  <span className="flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5" style={{ color: 'var(--acc)' }} />
                    Name *
                  </span>
                  <input
                    type="text"
                    required
                    autoComplete="name"
                    value={name}
                    onChange={(e) => { setName(e.target.value); setError(null); }}
                    placeholder="e.g. Anand Verma"
                    className="w-full px-3 py-2.5 rounded-xl border text-sm bg-[#FAF8F5] border-[#E2DED5] text-[#171717] focus:outline-none focus:border-[#C8582F]"
                  />
                </label>

                <label className="block space-y-1 text-xs font-bold">
                  <span className="flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5" style={{ color: 'var(--acc)' }} />
                    Company Name *
                  </span>
                  <input
                    type="text"
                    required
                    autoComplete="organization"
                    value={company}
                    onChange={(e) => { setCompany(e.target.value); setError(null); }}
                    placeholder="e.g. Tata Autocomp"
                    className="w-full px-3 py-2.5 rounded-xl border text-sm bg-[#FAF8F5] border-[#E2DED5] text-[#171717] focus:outline-none focus:border-[#C8582F]"
                  />
                </label>
              </div>

              <label className="block space-y-1 text-xs font-bold">
                <span className="flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5" style={{ color: 'var(--acc)' }} />
                  Phone Number (10 digits) *
                </span>
                <input
                  type="tel"
                  required
                  inputMode="numeric"
                  maxLength={10}
                  autoComplete="tel-national"
                  value={phone}
                  onChange={(e) => { setPhone(formatMobile10Input(e.target.value)); setError(null); }}
                  placeholder="9876543210"
                  className="w-full px-3 py-2.5 rounded-xl border text-sm bg-[#FAF8F5] border-[#E2DED5] text-[#171717] focus:outline-none focus:border-[#C8582F]"
                />
              </label>

              <div className="text-xs">
                <VerifiedEmailField
                  {...enquiry.emailField}
                  id="design-solution-email"
                  label="Mail ID *"
                  placeholder="name@company.com"
                  onChange={(next) => { enquiry.emailField.onChange(next); setError(null); }}
                  onVerified={(tok) => { enquiry.emailField.onVerified(tok); setError(null); }}
                />
              </div>
              {enquiry.rememberedVisitor && (
                <ContactSummary
                  signedIn={false}
                  remembered
                  name={name}
                  email={email}
                  onForget={() => { enquiry.forget(); setName(''); setCompany(''); setPhone(''); }}
                />
              )}

              {error && (
                <p className="text-xs font-semibold text-red-600 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5" role="alert">
                  {error}
                </p>
              )}

              <button
                type="submit"
                className="w-full py-3.5 rounded-xl font-bold text-sm text-white flex items-center justify-center gap-2 transition-all hover:brightness-110 active:scale-[0.99] cursor-pointer"
                style={{ backgroundColor: 'var(--acc)', boxShadow: 'var(--glow)' }}
              >
                {verificationToken ? <CheckCircle2 className="w-4 h-4" /> : null}
                <span>Open Design Your Solution</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <p className="text-[11px] font-mono text-center" style={{ color: 'var(--mut)' }}>
                Verify your Mail ID via OTP above to unlock and save details for your blueprint.
              </p>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default DesignSolutionPage;
