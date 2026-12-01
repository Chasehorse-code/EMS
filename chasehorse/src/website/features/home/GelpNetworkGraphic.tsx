import React from 'react';

/** GELP network infographic: the four pillars joined through one hub (brand artwork on white). */
export const GelpNetworkGraphic: React.FC<{ className?: string }> = ({ className = '' }) => (
  <img
    src="/gelp-network.png"
    alt="GELP Network: Ready-to-Deploy Talent, Ready-to-Use Technology, Market Integrated, and ESG Reportable Sustainability Framework, joined through one hub"
    width={650}
    height={380}
    draggable={false}
    className={`block w-full h-auto select-none ${className}`}
  />
);
