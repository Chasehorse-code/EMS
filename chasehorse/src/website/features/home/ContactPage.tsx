import React from 'react';
import { APP_CONFIG, getWhatsAppUrl } from '../../lib/config';
import { 
  Phone, 
  Mail, 
  MessageSquare, 
  ArrowRight 
} from 'lucide-react';
import { ServiceForm } from '../../components/forms/ServiceForm';
import { CONNECT_FORM } from '../../data/serviceForms';

export const ContactPage: React.FC = () => {
  return (
    <div className="w-full bg-[#F4F1EA] py-10 lg:py-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        
        {/* Header */}
        <div className="space-y-2">
          <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-white text-[#C8582F] text-xs font-mono font-bold uppercase border border-[#E2DED5]">
            <span>LET&apos;S CONNECT</span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-extrabold text-[#171717]">
            Contact Chasehorse
          </h1>
          <p className="text-sm text-[#625E58] max-w-2xl">
            Get in touch with our enterprise solutions team or connect with our 6 regional metro operational command centers.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          
          {/* Connect Now form (7 cols) */}
          <div className="lg:col-span-7 bg-white rounded-3xl border border-[#E2DED5] p-6 sm:p-10 shadow-sm space-y-6">
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#171717]">Connect Now</h2>
            <ServiceForm def={CONNECT_FORM} />
          </div>

          {/* Quick Connect & Direct Channels (5 cols) */}
          <div className="lg:col-span-5 space-y-4">
            
            <div className="bg-white rounded-3xl border border-[#E2DED5] p-6 space-y-4 shadow-sm">
              <h3 className="font-bold text-base text-[#171717]">Direct Support Channels</h3>
              
              <div className="space-y-3 text-xs">
                <a
                  href={getWhatsAppUrl('Hi Chasehorse, I would like to speak with an operations specialist')}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-4 rounded-2xl bg-[#FAF8F5] border border-[#E2DED5] hover:border-[#25D366] transition-colors flex items-center justify-between group"
                >
                  <div className="flex items-center space-x-3">
                    <div className="w-10 h-10 rounded-xl bg-[#25D366] text-white flex items-center justify-center">
                      <MessageSquare className="w-5 h-5" />
                    </div>
                    <div>
                      <span className="font-bold text-[#171717] block">WhatsApp Operations Desk</span>
                      <span className="text-[11px] text-[#625E58]">Instant response for spot requests</span>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#8C877D] group-hover:translate-x-1 group-hover:text-[#25D366] transition-all" />
                </a>

                <a
                  href={`tel:${APP_CONFIG.SUPPORT_PHONE.replace(/[^\d+]/g, '')}`}
                  className="p-4 rounded-2xl bg-[#FAF8F5] border border-[#E2DED5] hover:border-[#171717] transition-colors flex items-center space-x-3"
                >
                  <div className="w-10 h-10 rounded-xl bg-[#171717] text-white flex items-center justify-center">
                    <Phone className="w-5 h-5 text-[#C8582F]" />
                  </div>
                  <div>
                    <span className="font-bold text-[#171717] block">{APP_CONFIG.SUPPORT_PHONE}</span>
                    <span className="text-[11px] text-[#625E58]">Central Operations Hotline</span>
                  </div>
                </a>

                <a
                  href={`mailto:${APP_CONFIG.SUPPORT_EMAIL}`}
                  className="p-4 rounded-2xl bg-[#FAF8F5] border border-[#E2DED5] hover:border-[#171717] transition-colors flex items-center space-x-3"
                >
                  <div className="w-10 h-10 rounded-xl bg-[#171717] text-white flex items-center justify-center">
                    <Mail className="w-5 h-5 text-[#C8582F]" />
                  </div>
                  <div className="min-w-0">
                    <span className="font-bold text-[#171717] block break-all">{APP_CONFIG.SUPPORT_EMAIL}</span>
                    <span className="text-[11px] text-[#625E58]">Corporate Inquiry Desk</span>
                  </div>
                </a>
              </div>
            </div>

            {/* HQ Address Card */}
            <div className="bg-[#171717] rounded-3xl text-white p-6 border border-white/10 space-y-2 text-xs">
              <span className="text-[10px] font-mono text-[#C8582F] uppercase font-bold">
                HEADQUARTERS COMMAND
              </span>
              <h4 className="font-bold text-sm text-white">Chasehorse Technologies Pvt Ltd</h4>
              <p className="text-[#E2DED5]/80 leading-relaxed">
                Tech & Ops Tower, Hosur Road Logistics Hub, Bengaluru, Karnataka 560100
              </p>
            </div>

          </div>

        </div>

      </div>
    </div>
  );
};

