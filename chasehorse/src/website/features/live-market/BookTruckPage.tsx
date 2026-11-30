import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { BOOK_TRUCK_FORM } from '../../data/serviceForms';
import { LiveFormPage } from './LiveFormPage';

export const BookTruckPage: React.FC = () => (
  <LiveFormPage
    eyebrow="Spot freight dispatch"
    title="Book Truck Now"
    intro="Tell us what's moving, from where and when. Book straight away or ask for a quote first — our dispatch team confirms the vehicle and rate."
    def={BOOK_TRUCK_FORM}
    aside={
      <div className="bg-white rounded-3xl border border-[#E2DED5] p-6 space-y-3 shadow-sm text-xs text-[#625E58]">
        <h3 className="font-bold text-base text-[#171717]">Every booking includes</h3>
        {['Verified driver KYC', 'GPS tracking for the whole trip', 'Transit insurance cover', 'FASTag tolls handled'].map((t) => (
          <p key={t} className="flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-green-600 shrink-0" /> {t}
          </p>
        ))}
      </div>
    }
  />
);
