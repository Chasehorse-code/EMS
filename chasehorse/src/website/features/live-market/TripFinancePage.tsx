import React from 'react';
import { CheckCircle2 } from 'lucide-react';
import { TRIP_FINANCE_FORM } from '../../data/serviceForms';
import { LiveFormPage } from './LiveFormPage';

export const TripFinancePage: React.FC = () => (
  <LiveFormPage
    eyebrow="Freight working capital"
    title="Secure Trip Finance"
    intro="Never let payment delays stall your fleet. Get liquidity against verified freight bills, LRs and electronic proof of delivery."
    def={TRIP_FINANCE_FORM}
    aside={
      <>
        <div className="bg-white rounded-3xl border border-[#E2DED5] p-6 space-y-4 shadow-sm">
          <h3 className="font-bold text-base text-[#171717]">Why transporters choose Chasehorse</h3>
          <ul className="space-y-3 text-xs text-[#625E58]">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#C8582F] shrink-0 mt-0.5" />
              <span><strong>Fast liquidity:</strong> don't wait 60–90 days for client bill settlements.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#C8582F] shrink-0 mt-0.5" />
              <span><strong>Digital paperwork:</strong> online KYC and electronic LR validation.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#C8582F] shrink-0 mt-0.5" />
              <span><strong>Keep drivers moving:</strong> fund diesel, FASTags and trip allowances.</span>
            </li>
          </ul>
        </div>
        <div className="p-6 bg-[#171717] rounded-3xl text-white space-y-2 border border-white/10">
          <h4 className="font-bold text-sm">NBFC regulated facility</h4>
          <p className="text-xs text-[#E2DED5]/80 leading-relaxed">
            Trip finance is provided through RBI-registered financial partners in line with digital lending guidelines.
          </p>
        </div>
      </>
    }
  />
);
