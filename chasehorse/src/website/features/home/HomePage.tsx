import React from 'react';
import { HeroSection } from './HeroSection';
import { GelpLayersBand } from './GelpLayersBand';
import { ThreeTierSection } from './ThreeTierSection';
import { IndiaLogisticsNetwork } from '../discover/network/IndiaLogisticsNetwork';

export const HomePage: React.FC = () => {
  return (
    <div className="w-full bg-white">
      {/* 1. Hero Section (fills the first screen) */}
      <HeroSection />

      {/* What sits inside GELP: compact dark band, starts the second screen */}
      <GelpLayersBand />

      {/* 2. India Logistics Network (sits above the services) */}
      <div id="network-map" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 scroll-mt-16">
        <IndiaLogisticsNetwork />
      </div>

      {/* 3. Our Service Categories (Tier 1, Tier 2, Tier 3) */}
      <ThreeTierSection />
    </div>
  );
};

export default HomePage;
