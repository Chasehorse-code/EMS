import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { EnquiryModal } from '../../components/ui/EnquiryModal';
import { PLATFORM_TOPICS } from './platformTopics';

const pad = (n: number) => String(n).padStart(2, '0');

/** GELP overview: a short intro, then the numbered topic pages. */
export const PlatformPage: React.FC = () => {
  const [enquiryOpen, setEnquiryOpen] = useState(false);
  const [enquiryTitle, setEnquiryTitle] = useState('Schedule GELP Demo');
  const first = PLATFORM_TOPICS[0];

  const openModal = (title: string) => {
    setEnquiryTitle(title);
    setEnquiryOpen(true);
  };

  return (
    <div className="w-full bg-white pt-8 pb-20">
      {/* Hero */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mb-12">
        <div className="bg-[#171717] rounded-3xl text-white p-8 sm:p-12 relative overflow-hidden shadow-2xl border border-white/10">
          <div className="absolute top-0 right-0 w-96 h-96 bg-[#C8582F]/10 rounded-full blur-3xl pointer-events-none" />

          <div className="relative z-10 max-w-3xl space-y-5">
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.1]">
              Growth Enabler Logiworkx Platform
            </h1>
            <p className="text-base sm:text-lg text-[#E2DED5]/85">
              A first of its kind, plug and play Logistics as a Service platform.
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-3">
              <Link
                to={`/platform/${first.slug}`}
                className="px-6 py-3.5 bg-[#C8582F] text-white font-bold rounded-xl hover:bg-[#AE4A26] transition-all text-sm flex items-center gap-2 shadow-lg"
              >
                <span>Start the guide</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <button
                type="button"
                onClick={() => openModal('Book a Live GELP Demo')}
                className="px-5 py-3.5 bg-white/10 hover:bg-white text-white hover:text-[#171717] border border-white/20 font-bold rounded-xl transition-all text-sm"
              >
                Book a Demo
              </button>
            </div>
          </div>

        </div>
      </section>

      {/* Guide: the topic pages, in reading order */}
      <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <h2 className="mb-6 text-2xl sm:text-3xl font-extrabold text-[#171717] tracking-tight">
          Learn GELP in {PLATFORM_TOPICS.length} steps
        </h2>

        <ol className="relative space-y-3">
          {PLATFORM_TOPICS.map((t, i) => {
            const TIcon = t.icon;
            return (
              <li key={t.slug}>
                <Link
                  to={`/platform/${t.slug}`}
                  className="group flex items-center gap-4 sm:gap-5 p-4 sm:p-5 rounded-2xl bg-white border border-[#E2DED5] hover:border-[#171717] hover:shadow-lg transition-all"
                >
                  <span className="shrink-0 w-11 h-11 rounded-full bg-[#171717] group-hover:bg-[#C8582F] text-white font-mono text-sm font-bold flex items-center justify-center transition-colors">
                    {pad(i + 1)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <TIcon className="w-4 h-4 text-[#C8582F] shrink-0" />
                      <h3 className="font-bold text-base sm:text-lg text-[#171717]">{t.title}</h3>
                    </div>
                    <p className="mt-0.5 text-sm text-[#625E58]">{t.summary}</p>
                  </div>
                  <ArrowRight className="hidden sm:block shrink-0 w-5 h-5 text-[#8C877D] group-hover:text-[#C8582F] transition-all group-hover:translate-x-1" />
                </Link>
              </li>
            );
          })}
        </ol>
      </section>

      <EnquiryModal isOpen={enquiryOpen} onClose={() => setEnquiryOpen(false)} title={enquiryTitle} />
    </div>
  );
};
