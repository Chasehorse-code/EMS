import React, { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ALL_SERVICES } from '../../data/services';
import { 
  ArrowLeft, 
  ArrowRight, 
  CheckCircle2, 
  ChevronRight, 
  Users, 
  AlertTriangle, 
  Layers, 
  Sparkles,
  MessageSquare
} from 'lucide-react';
import { EnquiryModal } from '../../components/ui/EnquiryModal';
import { ServiceSpotlight, AccentTitle, HighlightMetrics } from '../../components/ui/ServiceSpotlight';

export const ServiceDetailPage: React.FC = () => {
  const { serviceSlug } = useParams<{ serviceSlug: string }>();
  const [enquiryOpen, setEnquiryOpen] = useState(false);

  const service = ALL_SERVICES.find((s) => s.slug === serviceSlug);

  if (!service) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-24 text-center space-y-4">
        <h2 className="text-2xl font-bold text-[#171717]">Service Not Found</h2>
        <p className="text-sm text-[#625E58]">The requested service could not be located in our catalogue.</p>
        <Link
          to="/solutions"
          className="inline-flex items-center space-x-2 px-5 py-2.5 bg-[#C8582F] text-white rounded-xl text-sm font-semibold"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Solutions</span>
        </Link>
      </div>
    );
  }

  const offerings = service.offerings && service.offerings.length > 0 ? service.offerings : null;
  const section3Intro = offerings
    ? service.offeringsIntro
    : service.workflowIntro ??
      'From initial dock assessment to ongoing quality governance, here is how our team executes this service.';

  const indexInTier =
    ALL_SERVICES.filter((s) => s.tier === service.tier).findIndex((s) => s.id === service.id) + 1;

  // Related services in the same tier or complementary
  const relatedServices = ALL_SERVICES.filter(
    (s) => s.tier === service.tier && s.id !== service.id
  ).slice(0, 3);

  return (
    <div className="w-full bg-white py-8 lg:py-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 sm:space-y-12">
        
        {/* Breadcrumb Hierarchy (Home → Solutions → Tier → Service) */}
        <nav className="flex items-center space-x-2 text-xs text-[#625E58] overflow-x-auto whitespace-nowrap">
          <Link to="/" className="hover:text-[#C8582F]">Home</Link>
          <ChevronRight className="w-3.5 h-3.5 text-[#8C877D]" />
          <Link to="/solutions" className="hover:text-[#C8582F]">Solutions</Link>
          <ChevronRight className="w-3.5 h-3.5 text-[#8C877D]" />
          <Link to={`/solutions/tier-${service.tier}`} className="hover:text-[#C8582F]">
            Tier {service.tier}
          </Link>
          <ChevronRight className="w-3.5 h-3.5 text-[#8C877D]" />
          <span className="font-bold text-[#171717]">{service.title}</span>
        </nav>

        {/* Hero Banner with Background Image */}
        <div className="relative rounded-3xl overflow-hidden bg-[#171717] text-white border border-[#E2DED5] shadow-2xl">
          <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[420px]">
            
            {/* Left Content */}
            <div className="lg:col-span-7 p-6 sm:p-12 flex flex-col justify-between space-y-6 z-10">
              <div className="space-y-4">
                <div className="inline-flex items-center px-3 py-1 rounded-lg sm:rounded-full bg-white/10 text-[#C8582F] text-[10px] sm:text-xs font-mono font-bold uppercase tracking-wider leading-relaxed">
                  <span>{service.tierName} • {service.category}</span>
                </div>

                <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white leading-tight">
                  <AccentTitle title={service.title} />
                </h1>

                <p className="text-base sm:text-lg text-[#E2DED5]/90 leading-relaxed max-w-xl font-medium">
                  {service.tagline ?? service.shortDesc}
                </p>
              </div>

              {/* Subservices Badges */}
              <div className="space-y-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[#E2DED5]/70">
                  Included Subservices & Modules:
                </span>
                <div className="flex flex-wrap gap-2">
                  {service.subservices.map((sub, idx) => (
                    <span
                      key={idx}
                      className="text-xs px-3 py-1 rounded-lg bg-white/10 text-white font-medium border border-white/10 backdrop-blur-sm"
                    >
                      {sub}
                    </span>
                  ))}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-2 flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3">
                <button
                  onClick={() => setEnquiryOpen(true)}
                  className="w-full sm:w-auto justify-center px-6 py-3.5 bg-[#C8582F] text-white font-bold rounded-xl hover:bg-[#AE4A26] transition-colors text-sm flex items-center space-x-2 shadow-lg"
                >
                  <span>Book Consultation / Pilot</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <a
                  href={`https://wa.me/917337369111?text=Hi%20Chasehorse%2C%20I%20am%20inquiring%20about%20${encodeURIComponent(service.title)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full sm:w-auto justify-center px-5 py-3.5 bg-[#25D366] text-white font-bold rounded-xl hover:bg-[#1EBE5D] transition-colors text-sm flex items-center space-x-2"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>WhatsApp Specialist</span>
                </a>

                <Link
                  to="/design-your-solution"
                  className="text-center sm:text-left px-4 py-2 sm:py-3.5 text-xs text-[#E2DED5] hover:text-white transition-colors"
                >
                  Add to DIY Proposal →
                </Link>
              </div>
            </div>

            {/* Right Typographic Outcomes Panel */}
            <ServiceSpotlight
              index={String(indexInTier).padStart(2, '0')}
              title={service.highlight?.title ?? 'Measurable Outcomes'}
              category={service.category}
              tierLabel={`Tier ${service.tier} • Capability ${String(indexInTier).padStart(2, '0')}`}
              headline={service.highlight ? service.highlight.subtitle : service.expectedOutcomes[0]}
              points={service.highlight?.points ?? service.expectedOutcomes.slice(1, 3)}
              stats={[
                { value: service.subservices.length, label: 'Modules' },
                offerings
                  ? { value: offerings.length, label: 'Services' }
                  : { value: service.workflow.length, label: 'Phases' },
                { value: service.tier, label: 'Tier' },
              ]}
              size="md"
              className="lg:col-span-5 min-h-[260px] lg:min-h-full border-t lg:border-t-0 lg:border-l border-white/10"
            />

          </div>
        </div>

        {/* Detailed Explanation & Problems Solved Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-8">
          
          {/* Detailed Narrative (7 cols) */}
          <div className="lg:col-span-7 bg-white rounded-3xl border border-[#E2DED5] p-5 sm:p-8 space-y-6 shadow-sm">
            <div className="space-y-3">
              <span className="text-xs font-mono uppercase tracking-widest text-[#C8582F] font-bold">
                ● SERVICE DEEP DIVE
              </span>
              <h2 className="text-xl sm:text-3xl font-bold text-[#171717]">
                Executive Overview & Operational Context
              </h2>
              <p className="text-sm sm:text-base text-[#625E58] leading-relaxed">
                {service.fullDesc}
              </p>
            </div>

            {/* Target Audience */}
            <div className="pt-4 border-t border-[#E2DED5] space-y-3">
              <h3 className="font-bold text-base text-[#171717] flex items-center space-x-2">
                <Users className="w-4 h-4 text-[#C8582F]" />
                <span>Who This Service Is Designed For:</span>
              </h3>
              <ul className="space-y-2 text-xs sm:text-sm text-[#625E58]">
                {service.targetAudience.map((target, tIdx) => (
                  <li key={tIdx} className="flex items-start space-x-2">
                    <CheckCircle2 className="w-4 h-4 text-[#C8582F] shrink-0 mt-0.5" />
                    <span>{target}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Business Problems Solved (5 cols) */}
          <div className="lg:col-span-5 bg-[#FAF8F5] rounded-3xl border border-[#E2DED5] p-5 sm:p-8 space-y-6">
            <div className="space-y-2">
              <span className="text-xs font-mono uppercase tracking-widest text-red-500 font-bold">
                ● PAIN POINTS ELIMINATED
              </span>
              <h3 className="text-xl font-bold text-[#171717]">
                Bottlenecks This Service Solves
              </h3>
            </div>

            <ul className="space-y-3 text-xs sm:text-sm text-[#625E58]">
              {service.problemsSolved.map((prob, pIdx) => (
                <li key={pIdx} className="p-3 bg-white rounded-xl border border-[#E2DED5] flex items-start space-x-2.5">
                  <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                  <span>{prob}</span>
                </li>
              ))}
            </ul>

            <div className="p-4 bg-[#F7ECE6] rounded-2xl border border-[#C8582F]/20 text-xs text-[#C8582F] space-y-1">
              <strong className="block font-bold">{service.callout?.title ?? 'Guaranteed SLA Delivery'}</strong>
              <p className="text-[#625E58]">
                {service.callout?.text ??
                  'All field deployments and digital tracking modules are governed by legally binding enterprise SLAs.'}
              </p>
            </div>
          </div>

        </div>

        {/* Step-by-Step Customized Workflow (MANDATORY REQUIREMENT) */}
        <div className="bg-white rounded-3xl border border-[#E2DED5] p-5 sm:p-12 shadow-sm space-y-6 sm:space-y-8">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <span className="text-xs font-mono uppercase tracking-widest text-[#C8582F] font-bold">
              {offerings ? '● WHAT WE OFFER' : '● STEP-BY-STEP EXECUTION'}
            </span>
            <h2 className="text-2xl sm:text-4xl font-extrabold text-[#171717]">
              {service.section3Title ?? 'Service Workflow & Delivery Model'}
            </h2>
            {section3Intro && <p className="text-xs sm:text-sm text-[#625E58]">{section3Intro}</p>}
          </div>

          {offerings ? (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {offerings.map((o, i) => (
                  <div
                    key={o.title}
                    className="p-4 sm:p-5 rounded-2xl bg-[#FAF8F5] border border-[#E2DED5] space-y-2 hover:border-[#C8582F] transition-colors"
                  >
                    <div className="w-8 h-8 rounded-lg bg-[#C8582F] text-white flex items-center justify-center font-bold text-xs">
                      {String(i + 1).padStart(2, '0')}
                    </div>
                    <h4 className="font-bold text-sm sm:text-base text-[#171717]">{o.title}</h4>
                    <p className="text-xs sm:text-sm text-[#625E58] leading-relaxed">{o.description}</p>
                  </div>
                ))}
              </div>
              {service.offeringsNote && (
                <p className="text-center text-xs sm:text-sm font-semibold text-[#625E58]">{service.offeringsNote}</p>
              )}
            </div>
          ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 relative">
            {service.workflow.map((step) => (
              <div
                key={step.step}
                className="p-4 sm:p-5 rounded-2xl bg-[#FAF8F5] border border-[#E2DED5] flex flex-col justify-between space-y-3 relative group hover:border-[#C8582F] transition-colors"
              >
                <div className="space-y-2">
                  <div className="w-8 h-8 rounded-lg bg-[#C8582F] text-white flex items-center justify-center font-bold text-xs">
                    0{step.step}
                  </div>
                  <h4 className="font-bold text-sm text-[#171717]">{step.title}</h4>
                  <p className="text-xs text-[#625E58] leading-relaxed">
                    {step.description}
                  </p>
                </div>

                <div className="pt-2 text-[10px] font-mono font-bold text-[#C8582F] uppercase">
                  Phase {step.step}
                </div>
              </div>
            ))}
          </div>
          )}
        </div>

        {/* Deliverables vs Expected Business Outcomes */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-8">
          
          {/* Key Deliverables */}
          <div className="bg-white rounded-3xl border border-[#E2DED5] p-5 sm:p-8 space-y-4 shadow-sm">
            <h3 className="font-bold text-lg text-[#171717] flex items-center space-x-2">
              <Layers className="w-5 h-5 text-[#C8582F]" />
              <span>{service.deliverablesTitle ?? 'Tangible Deliverables Provided'}</span>
            </h3>
            <ul className="space-y-2.5 text-xs sm:text-sm text-[#625E58]">
              {service.deliverables.map((del, dIdx) => (
                <li key={dIdx} className="flex items-start space-x-2.5">
                  <CheckCircle2 className="w-4 h-4 text-green-600 shrink-0 mt-0.5" />
                  <span>{del}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Expected Business Outcomes */}
          <div className="bg-white rounded-3xl border border-[#E2DED5] p-5 sm:p-8 space-y-4 shadow-sm">
            <h3 className="font-bold text-lg text-[#171717] flex items-center space-x-2">
              <Sparkles className="w-5 h-5 text-[#C8582F]" />
              <span>{service.outcomesTitle ?? 'Measurable Business Outcomes'}</span>
            </h3>
            <ul className="space-y-2.5 text-xs sm:text-sm text-[#625E58]">
              {service.expectedOutcomes.map((out, oIdx) => (
                <li key={oIdx} className="flex items-start space-x-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#C8582F] shrink-0 mt-0.5" />
                  <span><HighlightMetrics text={out} tone="dark" /></span>
                </li>
              ))}
            </ul>
          </div>

        </div>

        {service.closingLine && (
          <p className="rounded-3xl bg-[#171717] text-white px-5 py-5 sm:px-10 sm:py-8 text-center text-base sm:text-2xl font-extrabold tracking-tight">
            {service.closingLine}
          </p>
        )}

        {/* Related Services Navigation */}
        {relatedServices.length > 0 && (
          <div className="space-y-4 pt-6">
            <h3 className="font-bold text-lg text-[#171717]">Complementary Services in Tier {service.tier}</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {relatedServices.map((rel) => (
                <Link
                  key={rel.id}
                  to={`/services/${rel.slug}`}
                  className="p-5 rounded-2xl bg-white border border-[#E2DED5] hover:shadow-lg transition-all group flex flex-col justify-between"
                >
                  <div className="space-y-2">
                    <span className="text-[10px] font-bold text-[#C8582F] uppercase tracking-wider">
                      {rel.category}
                    </span>
                    <h4 className="font-bold text-sm text-[#171717] group-hover:text-[#C8582F] transition-colors">
                      {rel.title}
                    </h4>
                    <p className="text-xs text-[#625E58] line-clamp-2">{rel.shortDesc}</p>
                  </div>
                  <div className="pt-3 mt-3 border-t border-[#E2DED5] text-xs font-bold text-[#C8582F] flex items-center justify-between">
                    <span>View Service →</span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        )}

      </div>

      {/* Enquiry Modal */}
      <EnquiryModal
        isOpen={enquiryOpen}
        onClose={() => setEnquiryOpen(false)}
        title={`Inquire About ${service.title}`}
        defaultService={service.title}
      />
    </div>
  );
};

