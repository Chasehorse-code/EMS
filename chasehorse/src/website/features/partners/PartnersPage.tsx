import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { 
  MessageSquare, 
  ArrowRight,
} from 'lucide-react';
import { EnquiryModal } from '../../components/ui/EnquiryModal';

export const PartnersPage: React.FC = () => {
  const [enquiryOpen, setEnquiryOpen] = useState(false);
  const [enquiryTitle, setEnquiryTitle] = useState('Partner Network Application');

  const openModal = (title: string) => {
    setEnquiryTitle(title);
    setEnquiryOpen(true);
  };

  return (
    <div className="w-full bg-white py-10 lg:py-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-16">
        
        {/* Hero */}
        <div className="bg-[#171717] rounded-3xl text-white p-8 sm:p-12 relative overflow-hidden shadow-2xl border border-white/10">
          <div className="relative z-10 max-w-3xl space-y-4">
            <span className="text-xs font-mono uppercase tracking-widest text-[#C8582F] font-bold">
              ● GROW WITH INDIA&apos;S PREMIER NETWORK
            </span>
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight">
              Partners & Workforce Network
            </h1>
            <p className="text-sm sm:text-base text-[#E2DED5]/90 leading-relaxed font-light">
              Join hands with Chasehorse. We provide steady freight loads, verified enterprise shippers, guaranteed prompt payment cycles, and on-ground field execution support.
            </p>

            <div className="pt-4 flex flex-wrap gap-3">
              <Link
                to="/partners/apply"
                className="px-6 py-3.5 bg-[#C8582F] text-white font-bold rounded-xl hover:bg-[#AE4A26] transition-colors text-sm flex items-center space-x-2 shadow-lg"
              >
                <span>Complete Partner Onboarding Form</span>
                <ArrowRight className="w-4 h-4" />
              </Link>

              <a
                href="https://wa.me/917337369111?text=Hi%20Chasehorse%2C%20I%20want%20to%20join%20the%20Partner%20Network"
                target="_blank"
                rel="noopener noreferrer"
                className="px-5 py-3.5 bg-[#25D366] text-white font-bold rounded-xl hover:bg-[#1EBE5D] transition-colors text-sm flex items-center space-x-2 shadow-sm"
              >
                <MessageSquare className="w-4 h-4" />
                <span>Join Partner WhatsApp Desk</span>
              </a>

              <Link
                to="/contact"
                className="px-5 py-3.5 bg-white/10 hover:bg-white text-white hover:text-[#171717] border border-white/20 font-bold rounded-xl transition-all text-sm flex items-center space-x-2"
              >
                <span>Contact Us</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>

        <OnFieldPartnerSection onEnquire={openModal} />

        <TransportPartnerSection onEnquire={openModal} />

      </div>

      {/* Enquiry Modal */}
      <EnquiryModal
        isOpen={enquiryOpen}
        onClose={() => setEnquiryOpen(false)}
        title={enquiryTitle}
      />
    </div>
  );
};

/** Partners › Logistics Professionals */
export const OnFieldPartnerSection: React.FC<{ onEnquire: (title: string) => void }> = () => (
    <div id="on-field" className="bg-white rounded-3xl border border-[#E2DED5] p-8 sm:p-12 shadow-sm space-y-6 scroll-mt-24">
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
        <div className="space-y-3 max-w-2xl">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#171717]">
            Logistics Professionals
          </h2>
          <p className="text-sm text-[#625E58] leading-relaxed">
            We invite skilled warehouse supervisors, dock inspection leads, packaging auditors, and GST liaison specialists to join our certified field roster across our 6 metro zones.
          </p>
        </div>

        {/* On-site registration card */}
        <div className="p-6 bg-[#FAF8F5] rounded-2xl border border-[#E2DED5] text-center space-y-3 shrink-0 md:w-80">
          <span className="text-[11px] font-mono text-[#C8582F] font-bold block uppercase">
            Field Partner Registration
          </span>
          <p className="text-xs text-[#625E58]">Submit your personal details and work experience directly to our HR team.</p>
          <Link
            to="/partners/apply?type=on-field"
            className="w-full py-3 bg-[#C8582F] hover:bg-[#AE4A26] text-white font-bold rounded-xl text-xs flex items-center justify-center space-x-2 shadow-sm transition-colors"
          >
            <span>Apply Now</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    </div>
);

/** Partners › Transportation Professionals (same layout as Logistics Professionals) */
export const TransportPartnerSection: React.FC<{ onEnquire: (title: string) => void }> = () => (
    <div id="transportation" className="bg-white rounded-3xl border border-[#E2DED5] p-8 sm:p-12 shadow-sm space-y-6 scroll-mt-24">
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
        <div className="space-y-3 max-w-2xl">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#171717]">
            Transportation Professionals
          </h2>
          <p className="text-sm text-[#625E58] leading-relaxed">
            We partner across the complete freight value chain. Whether you operate single-truck runs, manage large fleets, or offer freight financing, Chasehorse gives you transparent loads and fast cashflow.
          </p>
        </div>

        {/* Application card */}
        <div className="p-6 bg-[#FAF8F5] rounded-2xl border border-[#E2DED5] text-center space-y-3 shrink-0 md:w-80">
          <span className="text-[11px] font-mono text-[#C8582F] font-bold block uppercase">
            Partner Application Form
          </span>
          <p className="text-xs text-[#625E58]">
            Share your details once, pick your role, and our partner desk gets back to you within 2 business days.
          </p>
          <Link
            to="/partners/apply#apply"
            className="w-full py-3 bg-[#C8582F] hover:bg-[#AE4A26] text-white font-bold rounded-xl text-xs flex items-center justify-center space-x-2 shadow-sm transition-colors"
          >
            <span>Apply Now</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    </div>
);
