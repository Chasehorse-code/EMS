import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { LiveFormPage } from './LiveFormPage';
import { BookTruckFlow } from './BookTruckFlow';

export const BookTruckPage: React.FC = () => (
  <LiveFormPage
    eyebrow="Spot freight dispatch"
    title="Book Truck Now"
    intro="Check the rate for your route, then book straight away or get a detailed quote by e-mail."
    form={<BookTruckFlow />}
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
