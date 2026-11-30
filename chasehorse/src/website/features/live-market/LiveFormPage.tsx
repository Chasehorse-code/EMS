import React from 'react';
import { ServiceFormCard } from '../../components/forms/ServiceForm';
import type { FormDef } from '../../components/forms/formTypes';

/** Live Market page: header, the service form, and an optional side panel. */
export const LiveFormPage: React.FC<{
  eyebrow: string;
  title: string;
  intro: string;
  /** A form built from a definition, or `form` for a custom flow. */
  def?: FormDef;
  form?: React.ReactNode;
  aside?: React.ReactNode;
}> = ({ eyebrow, title, intro, def, form, aside }) => {
  const body = form ?? (def ? <ServiceFormCard def={def} /> : null);
  return (
  <div className="w-full bg-[#F4F1EA] py-10 lg:py-16">
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
      <div className="space-y-2">
        <div className="inline-flex items-center px-3 py-1 rounded-full bg-white text-[#C8582F] text-xs font-mono font-bold uppercase border border-[#E2DED5]">
          {eyebrow}
        </div>
        <h1 className="text-3xl sm:text-5xl font-extrabold text-[#171717]">{title}</h1>
        <p className="text-sm text-[#625E58] max-w-2xl">{intro}</p>
      </div>

      {aside ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-8">
            {body}
          </div>
          <aside className="lg:col-span-4 space-y-4">{aside}</aside>
        </div>
      ) : (
        body
      )}
    </div>
  </div>
  );
};
