import React from 'react';
import { MapPin } from 'lucide-react';
import { TERMINAL_HUBS } from '../../data/liveMarket';
import { TERMINAL_SPACE_FORM } from '../../data/serviceForms';
import { LiveFormPage } from './LiveFormPage';

export const TerminalSpacePage: React.FC = () => (
  <LiveFormPage
    eyebrow="Infrastructure & cross-dock yards"
    title="Book Truck Terminal Space"
    intro="Secure truck parking, cross-docking bays, driver rest cabins and reefer plug-ins across our 6 terminals in India."
    def={TERMINAL_SPACE_FORM}
    aside={
      <div className="bg-white rounded-3xl border border-[#E2DED5] p-6 space-y-4 shadow-sm">
        <h3 className="font-bold text-base text-[#171717]">Our terminals</h3>
        <ul className="space-y-3">
          {TERMINAL_HUBS.map((hub) => (
            <li key={hub.id} className="text-xs">
              <span className="flex items-center gap-1.5 font-bold text-[#171717]">
                <MapPin className="w-3.5 h-3.5 text-[#C8582F] shrink-0" /> {hub.city}
              </span>
              <span className="block pl-5 text-[#625E58]">{hub.name}</span>
            </li>
          ))}
        </ul>
      </div>
    }
  />
);
