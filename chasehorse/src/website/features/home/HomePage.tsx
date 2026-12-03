import React from 'react';
import { HeroSection } from './HeroSection';
import { ThreeTierSection } from './ThreeTierSection';
import { IndiaLogisticsNetwork } from '../discover/network/IndiaLogisticsNetwork';
import { Reveal } from '../../components/ui/Reveal';

export const HomePage: React.FC = () => {
  // A link straight to the services (/#service-categories) skips the fades so it lands exactly there
  const jumpToServices = typeof window !== 'undefined' && window.location.hash === '#service-categories';

  return (
    <div className="w-full bg-white">
      {/* 1. Hero Section (fills the first screen); fades in as the page opens */}
      <Reveal skip={jumpToServices}>
        <HeroSection />
      </Reveal>

      {/* 2. India Logistics Network (sits above the services); fades in on scroll */}
      <Reveal id="network-map" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 scroll-mt-16" skip={jumpToServices}>
        <IndiaLogisticsNetwork />
      </Reveal>

      {/* 3. Our Service Categories (Tier 1, Tier 2, Tier 3); fades in on scroll */}
      <Reveal skip={jumpToServices}>
        <ThreeTierSection />
      </Reveal>
    </div>
  );
};

export default HomePage;
