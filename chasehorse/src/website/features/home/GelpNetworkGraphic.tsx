import React from 'react';

/**
 * GELP network infographic: the four pillars joined through one hub, with the Chasehorse Logiworkx logo at the centre.
 * The artwork's cream background is removed (transparent PNG), so it sits directly on the page background.
 */
export const GelpNetworkGraphic: React.FC<{ className?: string }> = ({ className = '' }) => (
  <img
    src="/images/gelp-network-v5.png"
    alt="GELP Network: Ready-to-Deploy Talent, Ready-to-Use Technology, Market Integrated, and ESG Reportable Sustainability Framework, joined through one hub"
    width={1672}
    height={941}
    draggable={false}
    className={`block w-full h-auto select-none ${className}`}
  />
);
