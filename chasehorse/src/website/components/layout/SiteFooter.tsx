import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, MessageSquare, Mail, MapPin } from 'lucide-react';

const HUBS = [
  { name: 'Bengaluru', hq: true },
  { name: 'New Delhi' },
  { name: 'Mumbai' },
  { name: 'Chennai' },
  { name: 'Kolkata' },
  { name: 'Hyderabad' },
];

export const SiteFooter: React.FC = () => {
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
              Ready to eliminate transit damages, dock delays, and logistics blind spots?
            </h3>
            <p className="text-sm text-[#E2DED5]/80 leading-relaxed">
              Deploy vetted field supervisors, digitize E-way bill tracking, or customize a Tier 1-3 operational framework for your supply chain today.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 shrink-0">
            <Link
              to="/design-your-solution"
              className="px-6 py-3.5 bg-[#C8582F] text-white font-bold rounded-xl hover:bg-[#AE4A26] transition-all shadow-lg hover:shadow-[#C8582F]/20 flex items-center space-x-2 text-sm"
            >
              <span>Design Your Solution</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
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
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
            {/* Brand */}
            <div className="lg:col-span-4 flex flex-col items-center lg:items-start gap-4 text-center lg:text-left">
              <img
                src="/chasehorse-logiworkx-logo-v2.png"
                alt="Chasehorse Logiworkx"
                draggable={false}
                className="h-8 w-auto select-none"
              />
              <p className="text-sm text-[#E2DED5]/70 leading-relaxed max-w-xs">
                Growth Enabling Logiworkx Partner (GELP) — vetted people, technology and market access for on-ground logistics.
              </p>
            </div>

            {/* Operating hubs */}
            <div className="lg:col-span-5 flex flex-col items-center lg:items-start gap-3">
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

            {/* Contact */}
            <div className="lg:col-span-3 flex flex-col items-center lg:items-end gap-3">
              <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-white/50">
                Get in touch
              </span>
              <Link
                to="/contact"
                className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-4 py-2.5 text-sm font-semibold text-white hover:border-[#C8582F] hover:text-[#C8582F] transition-colors"
              >
                <Mail className="w-4 h-4 text-[#C8582F]" />
                <span>Contact Us</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* Copyright */}
          <div className="mt-10 pt-6 border-t border-white/10 text-center lg:text-left text-xs text-[#E2DED5]/50">
            © {new Date().getFullYear()} Chasehorse. All rights reserved.
          </div>
        </div>

      </div>
    </footer>
  );
};

