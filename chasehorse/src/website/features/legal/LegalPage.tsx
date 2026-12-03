import React from 'react';
import { Mail } from 'lucide-react';
import { TitleBanner } from '../../components/layout/SubPageShell';
import { APP_CONFIG } from '../../lib/config';

export type LegalTopic = 'legal' | 'terms' | 'privacy';

const TITLES: Record<LegalTopic, string> = {
  legal: 'Legal',
  terms: 'Terms & Conditions',
  privacy: 'Privacy Policy',
};

/**
 * Footer legal pages. PLACEHOLDER: the documents are not written yet.
 * Replace the notice below with the approved text before publishing.
 */
export const LegalPage: React.FC<{ topic: LegalTopic }> = ({ topic }) => (
  <div className="w-full bg-white">
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <TitleBanner title={TITLES[topic]} />
      <div className="rounded-2xl border border-[#171717]/10 bg-[#F7F5F0] p-6 sm:p-8 space-y-3 text-[#3A3833]">
        <p className="text-base">This page is being prepared and will be published soon.</p>
        <p className="text-sm text-[#625E58]">For any questions in the meantime, write to us:</p>
        <a
          href={`mailto:${APP_CONFIG.SUPPORT_EMAIL}?subject=${encodeURIComponent(TITLES[topic])}`}
          className="inline-flex items-center gap-2 text-sm font-semibold text-[#C8582F] hover:underline"
        >
          <Mail className="w-4 h-4" />
          {APP_CONFIG.SUPPORT_EMAIL}
        </a>
      </div>
    </div>
  </div>
);

export default LegalPage;
