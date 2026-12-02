import React, { useState } from 'react';
import { Radio, ShieldCheck } from 'lucide-react';
import { BookTruckFlow } from './BookTruckFlow';
import { BookTruckRouteMap } from './BookTruckRouteMap';

const INCLUDED = ['Verified driver KYC', 'Free GPS tracking for the whole trip', 'Transit insurance cover', 'FASTag tolls handled'];

export const BookTruckPage: React.FC = () => {
  const [route, setRoute] = useState({ pickup: '', delivery: '' });

  return (
    <div className="w-full bg-white py-8 lg:py-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Hero */}
        <section className="rounded-3xl bg-[#0E0E0E] text-white px-6 sm:px-8 py-6 sm:py-7 grid grid-cols-1 lg:grid-cols-12 lg:items-center gap-6 lg:gap-8">
          <div className="lg:col-span-7 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center px-3 py-1 rounded-full bg-white/[0.08] border border-white/10 text-[#DB8160] text-[11px] font-mono font-bold uppercase tracking-wider">
                Spot freight dispatch
              </span>
              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#C8582F]/15 border border-[#C8582F]/30 text-[11px] font-bold">
                <span className="relative flex w-2 h-2">
                  <span className="absolute inset-0 rounded-full bg-[#C8582F] opacity-60 animate-ping" />
                  <span className="relative w-2 h-2 rounded-full bg-[#C8582F]" />
                </span>
                <Radio className="w-3.5 h-3.5 text-[#DB8160]" /> Live booking coming soon
              </span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">Book Truck Now</h1>
            <p className="text-sm text-white/65 max-w-lg">
              Check the rate for your route, then book straight away or get a detailed quote by e-mail.
            </p>
          </div>

          <ul className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2 lg:pl-6 lg:border-l lg:border-white/10">
            {INCLUDED.map((t) => (
              <li key={t} className="flex items-center gap-2 text-sm text-white/80">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" /> {t}
              </li>
            ))}
          </ul>
        </section>

        {/* Form + live route map */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7">
            <BookTruckFlow onRouteChange={(pickup, delivery) => setRoute({ pickup, delivery })} />
          </div>
          <aside className="lg:col-span-5 lg:sticky lg:top-24">
            <BookTruckRouteMap pickup={route.pickup} delivery={route.delivery} />
          </aside>
        </div>
      </div>
    </div>
  );
};
