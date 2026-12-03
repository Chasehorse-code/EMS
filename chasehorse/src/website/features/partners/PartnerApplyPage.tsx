import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SubPageShell } from '../../components/layout/SubPageShell';
import { EnquiryReceiptCard } from '../../components/enquiries/EnquiryReceiptCard';
import { whatsappUrl } from '../../components/forms/ServiceForm';
import type { EnquiryReceipt } from '../../lib/enquiries';
import { APP_CONFIG } from '../../lib/config';
import { OnFieldOnboardingForm } from './OnFieldOnboardingForm';
import { PartnerNetworkForm } from './PartnerNetworkForm';

/**
 * Partner applications. Two separate forms:
 *  - ?type=on-field → Logistics Professionals onboarding
 *  - anything else  → Market Partners (common details → role → that role's details)
 */
export const PartnerApplyPage: React.FC = () => {
  const [params] = useSearchParams();
  const onField = params.get('type') === 'on-field';
  const [sent, setSent] = useState<{ receipt: EnquiryReceipt; email: string; whatsappText: string } | null>(null);

  return (
    <SubPageShell
      navId="partners"
      hideSidebar
      eyebrow="Partner Onboarding"
      title={onField ? 'Logistics Professionals Application' : 'Market Partners Application'}
      intro={
        onField
          ? 'Supervisors, auditors and dock leads: tell us about your experience. Our partner desk reviews every application and gets back to you within 2 business days.'
          : 'Transporters, fleet owners, drivers, freight traders, freight financials and terminal space owners. Select your services, share your details once, then answer a few questions for each service.'
      }
    >
      <div id="apply" className="bg-white rounded-3xl border border-[#E2DED5] p-6 sm:p-10 shadow-sm scroll-mt-24">
        {onField ? (
          sent ? (
            <EnquiryReceiptCard
              receipt={sent.receipt}
              email={sent.email}
              whatsappUrl={whatsappUrl(sent.whatsappText)}
              onDone={() => setSent(null)}
              doneLabel="Submit another application"
              offline={APP_CONFIG.PARTNER_FORMS_OFFLINE}
              redirectTo="/partners"
              redirectLabel="Partners"
            />
          ) : (
            <OnFieldOnboardingForm onSent={(receipt, email, whatsappText) => setSent({ receipt, email, whatsappText })} />
          )
        ) : (
          <PartnerNetworkForm />
        )}
      </div>
    </SubPageShell>
  );
};
