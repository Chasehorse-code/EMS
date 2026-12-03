import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, MessageSquare, Mail, Phone } from 'lucide-react';
import { APP_CONFIG } from '../../lib/config';
import { EnquiryModal } from '../../components/ui/EnquiryModal';

const LEGAL_LINKS = [
  { label: 'Legal', path: '/legal' },
  { label: 'Terms & Conditions', path: '/terms' },
  { label: 'Privacy', path: '/privacy' },
];
export const SiteFooter: React.FC = () => {
  const [demoOpen, setDemoOpen] = useState(false);

  return (
    <footer className="bg-[#171717] text-white relative pt-16 pb-12">
      {/* Soft accent line along the top edge */}
      <div aria-hidden className="pointer-events-none absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-[#C8582F]/50 to-transparent" />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Top Pre-footer Banner: CTA */}
        <div className="bg-gradient-to-r from-[#222222] to-[#1c1c1c] rounded-3xl p-8 sm:p-10 mb-16 border border-white/10 flex flex-col lg:flex-row items-center justify-between gap-8 shadow-2xl">
          <div className="space-y-3 max-w-2xl text-center lg:text-left">
            <span className="text-xs font-mono uppercase tracking-widest text-[#C8582F]">
              ● PAN-INDIA FIELD EXECUTION
            </span>
            <h3 className="text-2xl sm:text-3xl font-extrabold text-white">
              Ready to scale your business with zero assets and high efficiency?
            </h3>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setDemoOpen(true)}
              className="px-6 py-3.5 bg-[#C8582F] text-white font-bold rounded-xl hover:bg-[#AE4A26] transition-all shadow-lg hover:shadow-[#C8582F]/20 flex items-center space-x-2 text-sm"
            >
              <span>Book Your Demo</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <a
              href="https://wa.me/917337369111?text=Hi%20Chasehorse%2C%20I%20want%20to%20connect%20regarding%20logistics%20services"
              target="_blank"
              rel="noopener noreferrer"
              className="px-5 py-3.5 bg-[#25D366] text-white font-bold rounded-xl hover:bg-[#1EBE5D] transition-all flex items-center space-x-2 text-sm shadow-md"
            >
              <MessageSquare className="w-4 h-4" />
              <span>Connect on WhatsApp</span>
            </a>
          </div>
        </div>

        {/* Bottom Bar: logo + legal links, then phone, e-mail and Support Us */}
        <div className="pt-10 border-t border-white/10">
          <div className="flex flex-col lg:flex-row items-center justify-between gap-6">
            {/* Logo with legal links beside it */}
            <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-12">
              <img
                src="/images/chasehorse-logiworkx-logo-v3.png"
                alt="Chasehorse Logiworkx"
                draggable={false}
                className="h-6 w-auto select-none"
              />
              <nav aria-label="Legal" className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
                {LEGAL_LINKS.map((link) => (
                  <Link key={link.path} to={link.path} className="text-sm text-[#E2DED5]/70 hover:text-[#C8582F] transition-colors">
                    {link.label}
                  </Link>
                ))}
              </nav>
            </div>

            {/* Phone, e-mail and Support Us (where the operating hubs were) */}
            <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-3">
              <a
                href={`tel:${APP_CONFIG.SUPPORT_PHONE.replace(/\s/g, '')}`}
                className="inline-flex items-center gap-2 text-sm font-semibold text-white hover:text-[#C8582F] transition-colors"
              >
                <Phone className="w-4 h-4 text-[#C8582F]" />
                {APP_CONFIG.SUPPORT_PHONE}
              </a>
              <a
                href={`mailto:${APP_CONFIG.SUPPORT_EMAIL}`}
                className="inline-flex items-center gap-2 text-sm font-semibold text-white hover:text-[#C8582F] transition-colors break-all"
              >
                <Mail className="w-4 h-4 text-[#C8582F] shrink-0" />
                {APP_CONFIG.SUPPORT_EMAIL}
              </a>
              <a
                href={`mailto:${APP_CONFIG.SUPPORT_EMAIL}?subject=${encodeURIComponent('Support request')}`}
                className="inline-flex items-center gap-2 rounded-xl bg-[#C8582F] hover:bg-[#AE4A26] px-4 py-2 text-sm font-bold text-white shadow-md shadow-[#C8582F]/25 transition-colors"
              >
                <span>Support Us</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>

          {/* Copyright */}
          <div className="mt-10 pt-6 border-t border-white/10 text-center lg:text-left">
            <span className="text-xs text-[#E2DED5]/50">
              © {new Date().getFullYear()} Chasehorse. All rights reserved.
            </span>
          </div>
        </div>

      </div>
      <EnquiryModal isOpen={demoOpen} onClose={() => setDemoOpen(false)} title="Book your demo" defaultService="Platform demo" />
    </footer>
  );
};

