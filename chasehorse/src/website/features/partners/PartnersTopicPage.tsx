import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Banknote, IdCard, Repeat, Truck, Users, Warehouse } from 'lucide-react';
import { SubPageShell } from '../../components/layout/SubPageShell';
import { OnFieldPartnerSection } from './PartnersPage';

export type PartnersTopic = 'on-field' | 'network';

const PAGES: Record<PartnersTopic, { title: string; intro: string }> = {
  'on-field': {
    title: 'On-field Logistics Professionals',
    intro: 'Join our vetted network of warehouse supervisors, dock inspection leads, packaging auditors, and GST liaison specialists.',
  },
  network: {
    title: 'Transport & Fleet Partners',
    intro: 'Steady loads, verified clients and fast payments. Fill in one short form and pick your role.',
  },
};

/** Who can apply as a Transport & Fleet partner — one short line each. */
const NETWORK_ROLES: { icon: React.ElementType; title: string; text: string }[] = [
  { icon: Truck, title: 'Transporters', text: 'Daily spot and contract loads, with no broker cut.' },
  { icon: Users, title: 'Fleet Owners', text: 'Return loads, verified shippers and quick settlements.' },
  { icon: IdCard, title: 'Drivers', text: 'Fair conditions, rest lounges and safety bonuses.' },
  { icon: Repeat, title: 'Freight Traders', text: 'Verified loads and clear, live pricing.' },
  { icon: Banknote, title: 'Freight Financials', text: 'Fund verified trip invoices with low risk.' },
  { icon: Warehouse, title: 'Terminal Space Owners', text: 'List your yard or bays and earn steady rent.' },
];

/** Partners › <category> — each partner category on its own page. */
export const PartnersTopicPage: React.FC<{ topic: PartnersTopic }> = ({ topic }) => {
  const page = PAGES[topic];

  return (
    <SubPageShell
      navId="partners"
      eyebrow="Partner Categories"
      title={page.title}
      intro={page.intro}
      hideSidebar
      actions={
        <Link
          to={topic === 'on-field' ? '/partners/apply?type=on-field#apply' : '/partners/apply#apply'}
          className="px-6 py-3.5 bg-[#C8582F] text-white font-bold rounded-xl hover:bg-[#AE4A26] transition-colors text-sm inline-flex items-center gap-2 shadow-lg"
        >
          {topic === 'on-field' ? 'Apply as On-field Professional' : 'Apply as Transport & Fleet Partner'} <ArrowRight className="w-4 h-4" />
        </Link>
      }
    >
      {topic === 'on-field' && <OnFieldPartnerSection onEnquire={() => {}} compact />}

      {topic === 'network' && (
        <section className="bg-white rounded-3xl border border-[#E2DED5] p-6 sm:p-10 shadow-sm space-y-6">
          <h2 className="text-xl sm:text-2xl font-extrabold text-[#171717]">Who can join</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {NETWORK_ROLES.map(({ icon: Icon, title, text }) => (
              <div key={title} className="flex items-start gap-3 p-4 rounded-2xl bg-[#FAF8F5] border border-[#E2DED5]">
                <span className="shrink-0 w-9 h-9 rounded-xl bg-[#F7ECE6] text-[#C8582F] flex items-center justify-center">
                  <Icon className="w-[18px] h-[18px]" />
                </span>
                <div className="space-y-0.5">
                  <h3 className="font-bold text-sm text-[#171717]">{title}</h3>
                  <p className="text-xs text-[#625E58] leading-relaxed">{text}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </SubPageShell>
  );
};
