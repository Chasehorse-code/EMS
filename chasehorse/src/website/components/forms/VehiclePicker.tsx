import React from 'react';
import { Check, Download, Info } from 'lucide-react';
import {
  GOODS_VEHICLES,
  VEHICLE_CATEGORIES,
  VEHICLE_GUIDE_URL,
  VEHICLE_SELECTION_TIPS,
} from '../../data/goodsVehicles';

/**
 * Book Truck vehicle choice: the goods vehicle types from the vehicle guide spreadsheet,
 * grouped by category, each with payload, body size and wheels. The value is the vehicle name.
 */
export const VehiclePicker: React.FC<{
  id: string;
  value: string;
  error?: string;
  onChange: (value: string) => void;
}> = ({ id, value, error, onChange }) => (
  <div className="space-y-3">
    {VEHICLE_CATEGORIES.map((category) => (
      <div key={category} className="space-y-1.5">
        <div className="text-[11px] font-bold text-[#8C877D]">{category}</div>
        <div role="radiogroup" aria-labelledby={`${id}-label`} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {GOODS_VEHICLES.filter((v) => v.category === category).map((v) => {
            const on = value === v.name;
            return (
              <button
                key={v.name}
                type="button"
                role="radio"
                aria-checked={on}
                title={`${v.models ? `${v.models}. ` : ''}Used for: ${v.uses}`}
                onClick={() => onChange(on ? '' : v.name)}
                className={`relative text-left px-3 py-2 rounded-xl border transition-colors ${
                  on
                    ? 'border-[#C8582F] bg-[#C8582F]/[0.08] ring-1 ring-[#C8582F]'
                    : `bg-white hover:border-[#171717]/40 ${error ? 'border-red-300' : 'border-[#E2DED5]'}`
                }`}
              >
                {on && (
                  <span className="absolute top-2 right-2 w-4 h-4 rounded-full bg-[#C8582F] text-white flex items-center justify-center">
                    <Check className="w-3 h-3" strokeWidth={3} />
                  </span>
                )}
                <span className="block pr-5 text-[13px] font-bold text-[#171717] leading-tight">{v.name}</span>
                <span className="block mt-0.5 text-[12px] font-semibold text-[#C8582F]">{v.payload}</span>
                <span className="block text-[11px] text-[#8C877D]">
                  {v.size} · {v.wheels} wheels
                </span>
              </button>
            );
          })}
        </div>
      </div>
    ))}

    {/* Help choosing, from the guide's "Key Selection Factors" sheet */}
    <details className="rounded-xl border border-[#E2DED5] bg-[#FAF8F5] px-3 py-2 text-[12px] text-[#625E58]">
      <summary className="cursor-pointer font-bold text-[#171717] inline-flex items-center gap-1.5">
        <Info className="w-3.5 h-3.5 text-[#C8582F]" /> Not sure which vehicle? How to choose
      </summary>
      <ul className="mt-2 space-y-1.5">
        {VEHICLE_SELECTION_TIPS.map((t) => (
          <li key={t.title}>
            <span className="font-bold text-[#171717]">{t.title}: </span>
            {t.text}
          </li>
        ))}
      </ul>
      <a
        href={VEHICLE_GUIDE_URL}
        download
        className="mt-2 inline-flex items-center gap-1.5 font-bold text-[#C8582F] hover:underline"
      >
        <Download className="w-3.5 h-3.5" /> Download the full vehicle guide (Excel)
      </a>
    </details>
  </div>
);
