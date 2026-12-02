import React, { useState } from 'react';
import { APP_CONFIG, getWhatsAppUrl } from '../../lib/config';
import { Phone, Mail, MessageSquare, ArrowRight, CalendarCheck, LifeBuoy, MapPin } from 'lucide-react';
import { ServiceForm } from '../../components/forms/ServiceForm';
import { CONNECT_FORM } from '../../data/serviceForms';
import { EnquiryModal } from '../../components/ui/EnquiryModal';

// Same dark-to-terracotta look as the rest of the site's banners
const BRAND_GRADIENT = 'linear-gradient(135deg, #171717 0%, #241712 55%, #6B2E17 100%)';

/** Connect With Us: Talk to Us, Demo and Support up top, then the form and our address. */
export const ContactPage: React.FC = () => {
  const [demoOpen, setDemoOpen] = useState(false);
  const tel = `tel:${APP_CONFIG.SUPPORT_PHONE.replace(/[^\d+]/g, '')}`;

  return (
    <div className="w-full bg-white py-10 lg:py-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        {/* Banner */}
        <section className="relative overflow-hidden rounded-3xl text-white p-8 sm:p-12 border border-white/10 shadow-xl" style={{ background: BRAND_GRADIENT }}>
          <div aria-hidden className="absolute -top-24 -right-24 w-96 h-96 rounded-full bg-[#C8582F]/30 blur-3xl" />
          <div className="relative max-w-3xl space-y-3">
            <span className="text-xs font-mono uppercase tracking-widest text-[#E9A184] font-bold">● Contact Us</span>
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight">
              Connect <span className="text-[#E9A184]">With Us</span>
            </h1>
            <p className="text-base sm:text-lg text-white/85">Together, we move towards a better world.</p>
          </div>

          {/* Talk to Us · Demo · Support */}
          <div className="relative mt-8 grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-2xl bg-white/[0.07] border border-white/15 backdrop-blur-sm p-5 space-y-3">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-xl bg-[#C8582F] flex items-center justify-center"><Phone className="w-5 h-5" /></span>
                <h2 className="text-lg font-bold">Talk to Us</h2>
              </div>
              <p className="text-sm text-white/70">Speak to our team about your logistics needs.</p>
              <div className="flex flex-wrap gap-2">
                <a href={tel} className="px-3.5 py-2 rounded-xl bg-white text-[#171717] text-xs font-bold hover:bg-[#F7ECE6]">Call {APP_CONFIG.SUPPORT_PHONE}</a>
                <a
                  href={getWhatsAppUrl('Hi Chasehorse, I would like to talk to your team')}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2 rounded-xl bg-[#25D366] text-white text-xs font-bold hover:bg-[#1EBE5D] inline-flex items-center gap-1.5"
                >
                  <MessageSquare className="w-3.5 h-3.5" /> WhatsApp
                </a>
              </div>
            </div>

            <div className="rounded-2xl bg-white/[0.07] border border-white/15 backdrop-blur-sm p-5 space-y-3">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-xl bg-[#C8582F] flex items-center justify-center"><CalendarCheck className="w-5 h-5" /></span>
                <h2 className="text-lg font-bold">Demo</h2>
              </div>
              <p className="text-sm text-white/70">See the GELP platform live with our team.</p>
              <button
                type="button"
                onClick={() => setDemoOpen(true)}
                className="px-3.5 py-2 rounded-xl bg-[#C8582F] hover:bg-[#AE4A26] text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                Book Your Demo <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="rounded-2xl bg-white/[0.07] border border-white/15 backdrop-blur-sm p-5 space-y-3">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-xl bg-[#C8582F] flex items-center justify-center"><LifeBuoy className="w-5 h-5" /></span>
                <h2 className="text-lg font-bold">Support</h2>
              </div>
              <p className="text-sm text-white/70">Already working with us? Get help fast.</p>
              <a
                href={`mailto:${APP_CONFIG.SUPPORT_EMAIL}?subject=${encodeURIComponent('Support request')}`}
                className="px-3.5 py-2 rounded-xl bg-white text-[#171717] text-xs font-bold hover:bg-[#F7ECE6] inline-flex items-center gap-1.5 max-w-full"
              >
                <Mail className="w-3.5 h-3.5 shrink-0" /> <span className="truncate">{APP_CONFIG.SUPPORT_EMAIL}</span>
              </a>
            </div>
          </div>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Form */}
          <div className="lg:col-span-8 bg-white rounded-3xl border border-[#E2DED5] p-6 sm:p-10 shadow-sm space-y-6">
            <div className="space-y-1">
              <h2 className="text-xl sm:text-2xl font-extrabold text-[#171717]">Send Us a Message</h2>
              <p className="text-sm text-[#625E58]">Share a few details and we&apos;ll get back to you within a day.</p>
            </div>
            <ServiceForm def={CONNECT_FORM} />
          </div>

          {/* Address */}
          <aside className="lg:col-span-4 lg:sticky lg:top-24 rounded-3xl text-white p-6 border border-white/10 space-y-3 shadow-sm" style={{ background: BRAND_GRADIENT }}>
            <span className="text-[10px] font-mono text-[#E9A184] uppercase font-bold tracking-wider">Headquarters</span>
            <h3 className="font-bold text-base">Chasehorse Logiworkx Pvt Ltd</h3>
            <p className="flex items-start gap-2 text-sm text-white/80 leading-relaxed">
              <MapPin className="w-4 h-4 mt-0.5 shrink-0 text-[#E9A184]" />
              Tech &amp; Ops Tower, Hosur Road Logistics Hub, Bengaluru, Karnataka 560100
            </p>
            <div className="pt-3 border-t border-white/10 space-y-2 text-sm">
              <a href={tel} className="flex items-center gap-2 text-white/90 hover:text-white"><Phone className="w-4 h-4 text-[#E9A184]" /> {APP_CONFIG.SUPPORT_PHONE}</a>
              <a href={`mailto:${APP_CONFIG.SUPPORT_EMAIL}`} className="flex items-center gap-2 text-white/90 hover:text-white break-all"><Mail className="w-4 h-4 shrink-0 text-[#E9A184]" /> {APP_CONFIG.SUPPORT_EMAIL}</a>
            </div>
          </aside>
        </div>
      </div>

      <EnquiryModal isOpen={demoOpen} onClose={() => setDemoOpen(false)} title="Book your demo" defaultService="Platform demo" />
    </div>
  );
};
