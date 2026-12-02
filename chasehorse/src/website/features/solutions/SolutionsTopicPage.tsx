import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Factory, Truck, Store, Warehouse, Users } from 'lucide-react';
import { SubPageShell, SubSectionHeading, InfoCard } from '../../components/layout/SubPageShell';
import { SECTORS_AND_INDUSTRIES } from './SolutionsPage';

export type SolutionsTopic = 'sectors' | 'industries' | 'ecosystem';

const primaryBtn =
  'px-6 py-3.5 bg-[#C8582F] text-white font-bold rounded-xl hover:bg-[#AE4A26] transition-colors text-sm inline-flex items-center gap-2 shadow-lg';

export const SolutionsTopicPage: React.FC<{ topic: SolutionsTopic }> = ({ topic }) => {
  const designCta = (
    <Link to="/design-your-solution" className={primaryBtn}>
      Design Your Solution (DIY) <ArrowRight className="w-4 h-4" />
    </Link>
  );

  let page: { eyebrow: string; title: string; intro: string; actions?: React.ReactNode; body: React.ReactNode };

  switch (topic) {
    case 'sectors':
      page = {
        eyebrow: 'By Market Scope',
        title: 'Sectors',
        intro: 'Shippers, 3PLs, retailers, and freight operators — each runs on a different operating model, and GELP is configured for each one.',
        actions: designCta,
        body: (
          <>
            <SubSectionHeading eyebrow="WHO WE SERVE" title="Built for Every Side of the Freight Network" />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <InfoCard icon={Factory} title="Shippers & Manufacturers" text="Get guaranteed truck placement, dock supervisor presence, and zero-defect transit at benchmarked rates." />
              <InfoCard icon={Warehouse} title="3PL Service Providers" text="Transparent client reporting, audited warehouse operations, and on-ground leads that protect your SLAs." />
              <InfoCard icon={Store} title="Retailers & Distributors" text="High-velocity cross-docking, rapid secondary replenishment, and inward visibility across every store and depot." />
              <InfoCard icon={Truck} title="Freight Operators & Transporters" text="Steady return loads, terminal space parking, driver safety gear, and rapid trip finance against digital PODs." />
            </div>
          </>
        ),
      };
      break;

    case 'industries':
      page = {
        eyebrow: 'By Market Scope',
        title: 'Industries',
        intro: 'Every vertical faces distinct operational challenges. Chasehorse crafts customized SOPs and staffing for specific cargo profiles.',
        actions: designCta,
        body: (
          <>
            <SubSectionHeading eyebrow="INDUSTRY SPECIALIZATION" title="Industries We Serve" />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {SECTORS_AND_INDUSTRIES.map((ind) => (
                <InfoCard key={ind.title} icon={ind.icon} title={ind.title} text={ind.desc} footer={`Impact: ${ind.metrics}`} />
              ))}
            </div>
          </>
        ),
      };
      break;

    case 'ecosystem':
    default:
      page = {
        eyebrow: 'By Market Scope',
        title: 'Partner Ecosystem',
        intro: 'Chasehorse brings together trusted partners for services, infrastructure and operations, so your logistics runs as one network.',
        body: (
          <>
            <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
              <SubSectionHeading eyebrow="OUR PARTNER NETWORK" title="Services, Infrastructure & Operations" />
              <Link
                to="/partners/apply"
                className="shrink-0 self-start sm:self-auto inline-flex items-center gap-2 px-5 py-2.5 bg-[#C8582F] text-white text-sm font-bold rounded-xl hover:bg-[#AE4A26] transition-colors"
              >
                Apply as a Partner <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
              {[
                { icon: Truck, title: 'Services', text: 'Transporters, fleet owners and service providers who move your goods on time across India.' },
                { icon: Warehouse, title: 'Infrastructure', text: 'Parking terminals, yards and warehouses that give your trucks and cargo a safe place to stop and store.' },
                { icon: Users, title: 'Operations', text: 'On-field leads, supervisors and trained crews who run the work on ground and keep every task on track.' },
              ].map(({ icon: Icon, title, text }) => (
                <div key={title} className="h-full flex flex-col gap-3 bg-white rounded-2xl border border-[#E2DED5] p-6 shadow-sm">
                  <div className="flex items-center gap-3">
                    <span className="shrink-0 w-10 h-10 rounded-xl bg-[#F7ECE6] text-[#C8582F] flex items-center justify-center">
                      <Icon className="w-5 h-5" />
                    </span>
                    <h3 className="font-bold text-base text-[#171717]">{title}</h3>
                  </div>
                  <p className="text-sm text-[#625E58] leading-relaxed">{text}</p>
                </div>
              ))}
            </div>
          </>
        ),
      };
      break;

  }

  return (
    <SubPageShell navId="solutions" hideSidebar eyebrow={page.eyebrow} title={page.title} intro={page.intro} actions={page.actions}>
      {page.body}
    </SubPageShell>
  );
};
