import React, { useState } from 'react';
import { ArrowRight, MessageSquare, Mail, MapPin, Phone } from 'lucide-react';
import { APP_CONFIG } from '../../lib/config';
import { EnquiryModal } from '../../components/ui/EnquiryModal';

const HUBS = [
  { name: 'Bengaluru', hq: true },
  { name: 'New Delhi' },
  { name: 'Mumbai' },
  { name: 'Chennai' },
  { name: 'Kolkata' },
  { name: 'Hyderabad' },
];

export const SiteFooter: React.FC = () => {
  const [demoOpen, setDemoOpen] = useState(false);

  return (
    <footer className="bg-[#171717] text-white pt-16 pb-12 border-t border-[#333333]">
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

        {/* Bottom Bar: brand + contact, operating hubs, copyright */}
        <div className="pt-10 border-t border-white/10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            {/* Brand */}
            <div className="lg:col-span-4 flex flex-col items-center lg:items-start gap-4 text-center lg:text-left">
              <img
                src="/images/chasehorse-logiworkx-logo-v3.png"
                alt="Chasehorse Logiworkx"
                draggable={false}
                className="h-6 w-auto select-none"
              />
            </div>

            {/* Operating hubs */}
            <div className="lg:col-span-8 flex flex-col items-center lg:items-start gap-3">
              <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-white/50">
                Operating hubs
              </span>
              <ul className="flex flex-wrap justify-center lg:justify-start gap-2">
                {HUBS.map((hub) => (
                  <li
                    key={hub.name}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs ${
                      hub.hq
                        ? 'border-[#C8582F]/60 bg-[#C8582F]/10 text-white font-semibold'
                        : 'border-white/15 text-[#E2DED5]/80'
                    }`}
                  >
                    <MapPin className={`w-3 h-3 ${hub.hq ? 'text-[#C8582F]' : 'text-white/40'}`} />
                    {hub.name}
                    {hub.hq && <span className="text-[10px] font-bold text-[#C8582F]">HQ</span>}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Bottom row: copyright + phone, e-mail and Support Us in one line */}
          <div className="mt-10 pt-6 border-t border-white/10 flex flex-col lg:flex-row items-center justify-between gap-4">
            <span className="text-xs text-[#E2DED5]/50 order-2 lg:order-1">
              © {new Date().getFullYear()} Chasehorse. All rights reserved.
            </span>
            <div className="order-1 lg:order-2 flex flex-wrap items-center justify-center gap-x-6 gap-y-3">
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
        </div>

      </div>
      <EnquiryModal isOpen={demoOpen} onClose={() => setDemoOpen(false)} title="Book your demo" defaultService="Platform demo" />
    </footer>
  );
};

