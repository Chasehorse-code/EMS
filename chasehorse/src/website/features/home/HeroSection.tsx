import React from 'react';
import { Link } from 'react-router-dom';
import { HeroTrackEnquiry } from './HeroTrackEnquiry';
import { GelpNetworkGraphic } from './GelpNetworkGraphic';
import { motion } from 'framer-motion';
import { 
  ArrowRight, 
  Check
} from 'lucide-react';

export const HeroSection: React.FC = () => {
  return (
    <section className="relative w-full bg-white pt-6 pb-12 lg:py-6 lg:min-h-[calc(100svh-4rem)] lg:flex lg:items-center overflow-hidden">
      {/* Soft divider into the next section: fades out at both ends */}
      <div aria-hidden className="pointer-events-none absolute bottom-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-[#C8582F]/40 to-transparent" />
      
      {/* Background Subtle Grid Pattern */}
      <div 
        className="absolute inset-0 opacity-30 pointer-events-none"
        style={{
          backgroundImage: 'radial-gradient(#D5CEBE 1.2px, transparent 1.2px)',
          backgroundSize: '28px 28px'
        }}
      />

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* ================= 2-COLUMN HERO: content (left) + Track / Enquiry card (right) ================= */}
        {/* The India map now lives on Discover → Find Us */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          <div className="lg:col-span-6 space-y-6">
            
            {/* Main Editorial Headline */}
            <div className="space-y-4">
              {/* Sub-headline (sits above the headline) */}
              <p className="flex flex-nowrap items-baseline gap-x-2 whitespace-nowrap text-[clamp(10px,2.4vw,17px)] lg:text-[clamp(13px,1.25vw,17px)] font-light text-[#171717] tracking-tight">
                <span
                  className="font-light tracking-[0.08em] text-[#C8582F]"
                  style={{ fontFamily: "'Lexend Exa', 'Montserrat', sans-serif" }}
                >
                  GELP
                </span>
                <span aria-hidden className="text-[#8C877D]">&ndash;</span>
                <span
                  className="font-light tracking-[0.08em]"
                  style={{ fontFamily: "'Lexend Exa', 'Montserrat', sans-serif" }}
                >
                  Growth Enabler LOGIWORKX Platform
                </span>
              </p>
              <h1 className="text-[#171717]">
                <motion.span
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                  className="block font-hero font-extrabold text-[34px] sm:text-[52px] lg:text-[44px] xl:text-[54px] leading-[46px] sm:leading-[68px] lg:leading-[58px] xl:leading-[70px] tracking-[-0.035em]"
                >
                  India&rsquo;s First
                </motion.span>

                <motion.span
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.6, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
                  className="inline-flex flex-col"
                >
                  <span className="font-serif italic font-normal text-[#C8582F] text-[40px] min-[400px]:text-[44px] sm:text-[68px] lg:text-[56px] xl:text-[70px] leading-[46px] sm:leading-[68px] lg:leading-[58px] xl:leading-[70px] tracking-[-0.02em] pr-2">
                    Muscled Supply Chain
                  </span>
                  <span className="font-hero font-extrabold text-[#171717] text-[34px] sm:text-[52px] lg:text-[44px] xl:text-[54px] leading-[46px] sm:leading-[68px] lg:leading-[58px] xl:leading-[70px] tracking-[-0.035em]">
                    Network.
                  </span>

                  {/* Route: origin → line draws in once → delivered */}
                  <span aria-hidden className="mt-3 sm:mt-4 flex items-center gap-2">
                    <span className="shrink-0 w-3 h-3 rounded-full border-[2.5px] border-[#C8582F] bg-white" />

                    <motion.span
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: 1 }}
                      transition={{ duration: 0.9, delay: 0.45, ease: [0.65, 0, 0.35, 1] }}
                      className="flex-1 h-[2px] origin-left rounded-full bg-[#171717]"
                    />

                    <motion.span
                      initial={{ scale: 0.4, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ duration: 0.45, delay: 1.3, ease: [0.22, 1, 0.36, 1] }}
                      className="flex shrink-0 items-center justify-center w-5 h-5 rounded-full bg-[#C8582F] text-white ring-4 ring-[#C8582F]/15"
                    >
                      <Check className="w-3 h-3" strokeWidth={3.5} />
                    </motion.span>
                  </span>
                </motion.span>
              </h1>
            </div>

            {/* Description */}
            <p
              className="text-[14px] sm:text-[15px] text-[#625E58] leading-[1.75] max-w-lg text-justify"
              style={{ fontFamily: "'Figtree', 'Plus Jakarta Sans', sans-serif" }}
            >
              Chasehorse integrates the core pillars of logistics: ready-to-deploy talent, ready-to-use digital solutions,
              reportable sustainability framework and real market access. Together they form one platform for industry,
              bringing a consistent, effective, high-quality customer experience and rapid growth.
            </p>

            {/* Primary Action Buttons */}
            <div className="pt-2 flex flex-wrap items-center gap-3">
              <Link
                to="/platform/what-is-gelp"
                className="w-full sm:w-auto justify-center px-6 py-3.5 bg-[#C8582F] hover:bg-[#AE4A26] text-white font-bold rounded-xl text-sm flex items-center space-x-2 shadow-lg shadow-[#C8582F]/25 transition-all group"
              >
                <span>Know More</span>
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
              </Link>

              <Link
                to="/partners"
                className="group/partner w-full sm:w-auto justify-center px-5 py-3.5 bg-white hover:bg-[#FAF8F5] text-[#171717] border border-[#E2DED5] hover:border-[#171717] font-bold rounded-xl text-sm inline-flex items-center gap-2 transition-all shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C8582F]"
              >
                <span>Partner with GELP</span>
                <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover/partner:translate-x-0.5 motion-reduce:transition-none" />
              </Link>
            </div>

          </div>

          {/* ================= RIGHT: LIVE + TRACK ================= */}
          <div className="lg:col-span-6 space-y-1">
            <GelpNetworkGraphic className="w-full lg:w-[115%] lg:max-w-none lg:-mx-[7.5%]" />
            <HeroTrackEnquiry />
          </div>

        </div>

      </div>
    </section>
  );
};
