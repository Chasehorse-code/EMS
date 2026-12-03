import React from 'react';
import {
  Cpu,
  Gauge,
  Eye,
  Lightbulb,
  Users,
  Leaf,
  Store,
  Rocket,
  Landmark,
  ShieldCheck,
  TrendingUp,
  Plug,
  Brain,
  CreditCard,
  Headset,
  CloudUpload,
  CircleCheck,
  Handshake,
  IndianRupee,
  Network,
  Link2,
  Lock,
  Layers,
  MonitorPlay,
  Workflow,
  SlidersHorizontal,
  Zap,
  RefreshCw,
} from 'lucide-react';

// Copy on these pages follows the Chasehorse GELP brochure.

// Sections render inside the topic page's content column, so no page-width wrapper here.
const Container: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <section className="mb-10">{children}</section>
);

const Eyebrow: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span className="text-xs font-mono uppercase tracking-widest text-[#C8582F] font-bold">● {children}</span>
);

const Heading: React.FC<{ eyebrow: string; title: string; text: string; center?: boolean }> = ({ eyebrow, title, text, center }) => (
  <div className={`max-w-3xl space-y-3 ${center ? 'text-center mx-auto' : ''}`}>
    <Eyebrow>{eyebrow}</Eyebrow>
    <h2 className="text-3xl sm:text-4xl font-extrabold text-[#171717] tracking-tight">{title}</h2>
    <p className="text-sm sm:text-base text-[#625E58] leading-relaxed">{text}</p>
  </div>
);

// ---------------------------------------------------------------------------
// What is GELP?  (brochure: Who We Are)
// ---------------------------------------------------------------------------
const LAYERS = [
  { icon: Users, title: 'Skilled Resources', text: 'Deploys vetted, execution-ready logistics talent on the ground.' },
  { icon: Cpu, title: 'Smart Technology', text: 'Provides real-time supply chain visibility and intelligent workflow automation.' },
  { icon: Leaf, title: 'ESG Sustainability', text: 'Integrates ready-to-deploy environmental, social, and governance (ESG) operational frameworks.' },
  { icon: Store, title: 'Market Access', text: 'Connects businesses directly to broader distribution networks to help scale reach.' },
];

export const WhatIsGelpSection: React.FC = () => (
  <Container>
    <div className="bg-white rounded-3xl border border-[#E2DED5] p-6 sm:p-10 shadow-sm space-y-8">
      <div className="max-w-3xl space-y-3">
        <Eyebrow>WHO WE ARE</Eyebrow>
        <h2 className="text-3xl sm:text-4xl font-extrabold text-[#171717] tracking-tight">What is GELP?</h2>
        <p className="text-base text-[#625E58] leading-relaxed">
          As a growth-enabling partner, Chasehorse brings need-of-the-hour solutions together with future-ready capabilities.
        </p>
        <p className="text-base text-[#625E58] leading-relaxed">
          GELP is a first-of-its-kind <strong className="text-[#171717]">Logistics-as-a-Service (LaaS)</strong> platform: a simple,
          plug-and-play model with pre-integrated, ready resources. It closes the gaps in your customer-experience chain and helps
          you lead your industry.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 auto-rows-fr gap-4">
        {LAYERS.map(({ icon: Icon, title, text }) => (
          <div key={title} className="h-full flex flex-col gap-2.5 p-5 rounded-2xl bg-[#FAF8F5] border border-[#E2DED5]">
            <span className="w-9 h-9 rounded-xl bg-[#F7ECE6] text-[#C8582F] flex items-center justify-center">
              <Icon className="w-[18px] h-[18px]" />
            </span>
            <h3 className="font-bold text-base text-[#171717]">{title}</h3>
            <p className="text-xs text-[#625E58] leading-relaxed">{text}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center gap-3 p-4 rounded-2xl bg-[#171717] text-white">
        <span className="text-[11px] font-mono font-bold uppercase tracking-widest text-[#DB8160] shrink-0">One integrated solution</span>
        <span className="text-sm font-semibold">
          Four layers, one platform: the Growth Enabler Logiworkx Platform. Solutions are mixed and matched to suit your needs.
        </span>
      </div>
    </div>
  </Container>
);

// ---------------------------------------------------------------------------
// How it works?  (brochure: the tiers)
// ---------------------------------------------------------------------------
// The GELP roadmap: four tiers joined by one continuous pathway, cards alternating above and below it.
interface Tier {
  n: string;
  /** Brochure tier name. */
  title: string;
  /** What this tier does, in plain words. */
  stage: string;
  icon: React.ElementType;
  line: string;
  tags: string[];
}

const TIERS: Tier[] = [
  {
    n: '01',
    title: 'Tier I · 90° Advantage+',
    stage: 'See everything',
    icon: Eye,
    line: 'Track every truck, order and complaint, with our people on site.',
    tags: ['Tracking software', 'On-site staff', 'Complaint fixing'],
  },
  {
    n: '02',
    title: 'Tier II · 180° World Class',
    stage: 'Do it better',
    icon: Gauge,
    line: 'Cut costs and make operations smoother, safer and greener.',
    tags: ['Cheaper routes', 'Fleet care', 'Green reporting'],
  },
  {
    n: '03',
    title: 'Tier III · 360° Futuristic',
    stage: 'Use smart tech',
    icon: Cpu,
    line: 'Bring in AI, drones, robots and automation to run ahead.',
    tags: ['AI & IoT', 'Robots & drones', 'Smart supply chain'],
  },
  {
    n: '04',
    title: 'CX Centre',
    stage: 'Grow your business',
    icon: Lightbulb,
    line: 'Plan strategy, new products and new markets with our experts.',
    tags: ['Strategy', 'New markets', 'Partners'],
  },
];

/** Smooth wave across the strip, crossing the centre line at each milestone (x = 12.5%, 37.5%, 62.5%, 87.5%). */
const WAVE_PATH = (() => {
  const pts: string[] = [];
  for (let x = 0; x <= 1000; x += 10) {
    const y = 60 - 34 * Math.sin(((x - 125) / 250) * Math.PI);
    pts.push(`${x === 0 ? 'M' : 'L'} ${x} ${y.toFixed(1)}`);
  }
  return pts.join(' ');
})();

const TierCard: React.FC<{ tier: Tier; below: boolean }> = ({ tier, below }) => {
  const Icon = tier.icon;
  const last = tier.n === '04';
  return (
    <div className={`relative flex flex-col ${below ? 'items-stretch' : 'justify-end'} h-full`}>
      {/* stem joining the card to its milestone */}
      {below && <span aria-hidden className="hidden lg:block mx-auto w-px h-5 bg-gradient-to-b from-[#C8582F] to-[#C8582F]/20" />}
      <div
        className={`rounded-2xl p-4 border shadow-[0_14px_30px_-18px_rgba(23,23,23,0.35)] ${
          last ? 'bg-[#171717] border-[#171717] text-white' : 'bg-white border-[#E2DED5] text-[#171717]'
        }`}
      >
        <div className="flex items-center gap-2.5">
          <span className={`shrink-0 w-9 h-9 rounded-xl flex items-center justify-center ${last ? 'bg-[#C8582F] text-white' : 'bg-[#F7ECE6] text-[#C8582F]'}`}>
            <Icon className="w-[18px] h-[18px]" />
          </span>
          <div className="min-w-0">
            <div className={`text-[10px] font-mono font-bold uppercase tracking-wider ${last ? 'text-[#DB8160]' : 'text-[#C8582F]'}`}>{tier.title}</div>
            <div className="text-[16px] font-extrabold leading-tight">{tier.stage}</div>
          </div>
        </div>
        <p className={`mt-2.5 text-[12.5px] leading-snug ${last ? 'text-white/75' : 'text-[#625E58]'}`}>{tier.line}</p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {tier.tags.map((tag) => (
            <span
              key={tag}
              className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${last ? 'bg-white/10 text-white/85' : 'bg-[#F6F1EA] text-[#3A3833]'}`}
            >
              {tag}
            </span>
          ))}
        </div>
      </div>
      {!below && <span aria-hidden className="hidden lg:block mx-auto w-px h-5 bg-gradient-to-t from-[#C8582F] to-[#C8582F]/20" />}
    </div>
  );
};

const Milestone: React.FC<{ n: string; last?: boolean }> = ({ n, last }) => (
  <span
    className={`relative z-10 w-11 h-11 rounded-full flex items-center justify-center font-mono text-sm font-black ring-[5px] ring-white shadow-[0_6px_16px_-4px_rgba(23,23,23,0.4)] ${
      last ? 'bg-[#C8582F] text-white' : 'bg-[#171717] text-white'
    }`}
  >
    {n}
  </span>
);

export const HowItWorksSection: React.FC = () => (
  <Container>
    <div className="mb-8">
      <Heading
        center
        eyebrow="MIX & MATCH TIERS"
        title="How GELP Works"
        text="Four simple steps. Start where you need, add the next step when you are ready. Each step builds on the one before."
      />
    </div>

    {/* Wide screens: pathway with alternating cards */}
    <div className="hidden lg:block" role="list" aria-label="GELP tiers, in order">
      {/* Cards above the path: 01 and 03 */}
      <div className="grid grid-cols-4 gap-3">
        {TIERS.map((t, i) => (
          <div key={t.n} className="h-full" role={i % 2 === 0 ? 'listitem' : undefined}>
            {i % 2 === 0 && <TierCard tier={t} below={false} />}
          </div>
        ))}
      </div>

      {/* The pathway */}
      <div className="relative h-[120px]">
        <svg aria-hidden className="absolute inset-0 w-full h-full" viewBox="0 0 1000 120" preserveAspectRatio="none">
          <defs>
            <linearGradient id="gelp-road" x1="0" x2="1" y1="0" y2="0">
              <stop offset="0%" stopColor="#E9A184" />
              <stop offset="45%" stopColor="#C8582F" />
              <stop offset="100%" stopColor="#171717" />
            </linearGradient>
          </defs>
          <path d={WAVE_PATH} fill="none" stroke="#F1EAE0" strokeWidth={14} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          <path d={WAVE_PATH} fill="none" stroke="url(#gelp-road)" strokeWidth={4} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          <path
            d={WAVE_PATH}
            fill="none"
            stroke="#FFFFFF"
            strokeOpacity={0.9}
            strokeWidth={1.5}
            strokeDasharray="2 10"
            vectorEffect="non-scaling-stroke"
            className="animate-[gelp-road_1.2s_linear_infinite] motion-reduce:animate-none"
          />
        </svg>
        <style>{'@keyframes gelp-road { to { stroke-dashoffset: -12; } }'}</style>
        <div className="absolute inset-0 grid grid-cols-4 grid-rows-1 gap-3">
          {TIERS.map((t, i) => (
            <div key={t.n} className="relative h-full flex items-center justify-center">
              {/* connector from the card down (or up) to the milestone */}
              <span
                aria-hidden
                className={`absolute left-1/2 -translate-x-1/2 w-px bg-[#C8582F]/30 ${i % 2 === 0 ? 'top-0 h-1/2' : 'bottom-0 h-1/2'}`}
              />
              <Milestone n={t.n} last={t.n === '04'} />
            </div>
          ))}
        </div>
      </div>

      {/* Cards below the path: 02 and 04 */}
      <div className="grid grid-cols-4 gap-3">
        {TIERS.map((t, i) => (
          <div key={t.n} role={i % 2 === 1 ? 'listitem' : undefined}>
            {i % 2 === 1 && <TierCard tier={t} below />}
          </div>
        ))}
      </div>
    </div>

    {/* Phones and tablets: vertical timeline */}
    <ol className="lg:hidden relative space-y-5 pl-14">
      <span aria-hidden className="absolute left-[21px] top-2 bottom-2 w-1 rounded-full bg-gradient-to-b from-[#E9A184] via-[#C8582F] to-[#171717]" />
      {TIERS.map((t) => (
        <li key={t.n} className="relative">
          <span className="absolute -left-14 top-3">
            <Milestone n={t.n} last={t.n === '04'} />
          </span>
          <TierCard tier={t} below={false} />
        </li>
      ))}
    </ol>
  </Container>
);

// ---------------------------------------------------------------------------
// Platform Features  (brochure: Why Chasehorse GELP?)
// ---------------------------------------------------------------------------
// The 24 brochure features, sorted into four simple groups.
interface Feature { icon: React.ElementType; label: string }
const FEATURE_GROUPS: { title: string; features: Feature[] }[] = [
  {
    title: 'Grow faster',
    features: [
      { icon: TrendingUp, label: 'Rapid Business Scalability' },
      { icon: Plug, label: 'Plug & Play Resources' },
      { icon: SlidersHorizontal, label: 'Highly Flexible Resource Models' },
      { icon: Network, label: 'Design & Customizable Network Platform' },
      { icon: Rocket, label: 'Future Prepared' },
      { icon: RefreshCw, label: 'Continuous Improvement' },
    ],
  },
  {
    title: 'Spend smarter',
    features: [
      { icon: IndianRupee, label: 'Feasible Cost Models' },
      { icon: CreditCard, label: 'Finance Options' },
      { icon: Brain, label: 'Market Intelligence' },
      { icon: Handshake, label: 'Ecosystem Partner' },
      { icon: Landmark, label: 'Government & Policy Integration' },
    ],
  },
  {
    title: 'Stay in control',
    features: [
      { icon: Workflow, label: 'Transparent Workflow' },
      { icon: Gauge, label: 'Efficiency & KPIs' },
      { icon: CircleCheck, label: 'Audit & Compliance' },
      { icon: Lock, label: 'Security of Data' },
      { icon: ShieldCheck, label: 'Critical Support' },
      { icon: Headset, label: 'CH CX' },
    ],
  },
  {
    title: 'People & technology',
    features: [
      { icon: Layers, label: 'Manpower+ Technology+ Sustainable Process+ Market' },
      { icon: CloudUpload, label: 'Technology Upgrades' },
      { icon: Link2, label: 'Ease of SCM' },
      { icon: MonitorPlay, label: 'On-Job Tech Training' },
    ],
  },
];

export const FeaturesSection: React.FC = () => (
  <Container>
    <div className="bg-white rounded-3xl border border-[#E2DED5] p-6 sm:p-10 shadow-sm space-y-8">
      <Heading
        eyebrow="WHY CHASEHORSE GELP"
        title="Platform Features"
        text="Value creation. Futuristic. Practical. One transparent platform."
      />

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4 rounded-2xl bg-[#171717] text-white">
        <span className="flex items-center gap-2 font-bold">
          <Zap className="w-5 h-5 text-[#DB8160]" />
          Thunder-speed Onboarding
        </span>
        <span className="text-sm text-white/80">
          <span className="font-bold text-[#DB8160]">24 hours</span> Tier I
          <span className="mx-2 text-white/30">|</span>
          <span className="font-bold text-[#DB8160]">48 hours</span> Tier II
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {FEATURE_GROUPS.map((g) => (
          <section key={g.title} className="rounded-2xl border border-[#E2DED5] bg-[#FAF8F5] p-5">
            <h3 className="mb-3 text-base font-extrabold text-[#171717]">{g.title}</h3>
            <ul className="space-y-2.5">
              {g.features.map(({ icon: Icon, label }) => (
                <li key={label} className="flex items-center gap-3 text-sm text-[#3A3833]">
                  <Icon className="w-4 h-4 shrink-0 text-[#C8582F]" />
                  {label}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  </Container>
);

// ---------------------------------------------------------------------------
// Capabilities  (brochure: Transformation in Phases)
// ---------------------------------------------------------------------------
const PHASES = [
  {
    n: '1',
    title: 'Cost arbitrage',
    tier: 'Tier I · Visibility & transparency',
    points: ['Use cost advantages for repetitive tasks and operations', 'Focus on efficiency and scale'],
  },
  {
    n: '2',
    title: 'Process excellence',
    tier: 'Tier II · World-class matrix',
    points: ['Standardize processes and quality metrics', 'Reach best-in-class performance', 'Focus on continuous improvement'],
  },
  {
    n: '3',
    title: 'Value creation',
    tier: 'Tier III · Future preparedness',
    points: ['Go beyond efficiency to real business value', 'Build core competencies and shape strategy', 'Focus on strategic contribution'],
  },
  {
    n: '4',
    title: 'Innovation & repositioning',
    tier: 'CX Centre · Strategic alignment',
    points: ['Lead innovation through R&D and product development', 'Drive new business models from India', 'Focus on global transformation'],
  },
];

// Each phase sits a step higher than the last on wide screens
const PHASE_OFFSET = ['lg:mt-24', 'lg:mt-16', 'lg:mt-8', 'lg:mt-0'];

export const CapabilitiesSection: React.FC = () => (
  <Container>
    <div className="bg-white rounded-3xl border border-[#E2DED5] p-6 sm:p-10 shadow-sm space-y-8">
      <Heading
        eyebrow="TRANSFORMATION IN PHASES"
        title="Capability Building"
        text="In line with global standards, GELP transforms your operations in four phases, each one building on the last."
      />

      <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-start">
        {PHASES.map((p, i) => {
          const last = i === PHASES.length - 1;
          return (
            <li
              key={p.n}
              className={`${PHASE_OFFSET[i]} rounded-2xl p-5 border space-y-3 ${
                last ? 'bg-[#171717] border-[#171717] text-white' : 'bg-[#FAF8F5] border-[#E2DED5] text-[#171717]'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className={`w-8 h-8 rounded-full flex items-center justify-center font-mono text-sm font-black ${last ? 'bg-[#C8582F] text-white' : 'bg-[#171717] text-white'}`}>
                  {p.n}
                </span>
                <span aria-hidden className="flex gap-0.5">
                  {PHASES.map((_, k) => (
                    <span key={k} className={`w-1.5 rounded-sm ${k <= i ? 'bg-[#C8582F]' : last ? 'bg-white/15' : 'bg-[#E2DED5]'}`} style={{ height: 6 + k * 4 }} />
                  ))}
                </span>
              </div>
              <div>
                <h3 className="font-extrabold text-base leading-snug">{p.title}</h3>
                <div className={`text-[10.5px] font-mono font-bold uppercase tracking-wider ${last ? 'text-[#DB8160]' : 'text-[#C8582F]'}`}>{p.tier}</div>
              </div>
              <ul className={`space-y-1.5 text-[12.5px] leading-snug ${last ? 'text-white/75' : 'text-[#625E58]'}`}>
                {p.points.map((pt) => (
                  <li key={pt} className="flex items-start gap-1.5">
                    <span className={`mt-[6px] w-1 h-1 rounded-full shrink-0 ${last ? 'bg-[#DB8160]' : 'bg-[#C8582F]'}`} />
                    {pt}
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ol>
    </div>
  </Container>
);

// ---------------------------------------------------------------------------
// Business Scalability  (brochure: Cost : Value Proposition)
// ---------------------------------------------------------------------------
const COMPARE = [
  { name: 'Own operations', cost: 100, value: 5.0 },
  { name: 'General outsourcing', cost: 70, value: 6.5 },
  { name: 'Chasehorse GELP', cost: 45, value: 9.2, us: true },
];

const Bar: React.FC<{ label: string; shown: string; pct: number; us?: boolean }> = ({ label, shown, pct, us }) => (
  <div className="space-y-1">
    <div className="flex items-baseline justify-between text-[13px]">
      <span className={us ? 'font-bold text-[#171717]' : 'text-[#625E58]'}>{label}</span>
      <span className={`font-mono font-bold ${us ? 'text-[#C8582F]' : 'text-[#171717]'}`}>{shown}</span>
    </div>
    <div className="h-2.5 rounded-full bg-[#F1EDE6] overflow-hidden">
      <div className={`h-full rounded-full ${us ? 'bg-[#C8582F]' : 'bg-[#171717]/70'}`} style={{ width: `${pct}%` }} />
    </div>
  </div>
);

export const ScalabilitySection: React.FC = () => (
  <Container>
    <div className="bg-white rounded-3xl border border-[#E2DED5] p-6 sm:p-10 shadow-sm space-y-8">
      <Heading
        eyebrow="COST : VALUE PROPOSITION"
        title="Business Scalability"
        text="Through Chasehorse's plug-and-play platform, offered through its Logistics-as-a-Service (LaaS) network, business scalability can be achieved rapidly, creating more value than other models."
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-5 rounded-2xl bg-[#FAF8F5] border border-[#E2DED5] space-y-4">
          <div>
            <h3 className="font-bold text-base text-[#171717]">Cost</h3>
            <p className="text-xs text-[#625E58]">Relative cost of running the same operation</p>
          </div>
          {COMPARE.map((c) => (
            <Bar key={c.name} label={c.name} shown={`${c.cost}%`} pct={c.cost} us={c.us} />
          ))}
        </div>
        <div className="p-5 rounded-2xl bg-[#FAF8F5] border border-[#E2DED5] space-y-4">
          <div>
            <h3 className="font-bold text-base text-[#171717]">Value</h3>
            <p className="text-xs text-[#625E58]">Value delivered, out of 10</p>
          </div>
          {[...COMPARE].reverse().map((c) => (
            <Bar key={c.name} label={c.name} shown={`${c.value.toFixed(1)}/10`} pct={c.value * 10} us={c.us} />
          ))}
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-5 rounded-2xl bg-[#171717] text-white">
        <span className="text-sm">
          <span className="font-bold text-[#DB8160]">High value, low cost.</span> Includes fleet, manpower, technology, compliance,
          overheads and management, with customer experience.
        </span>
      </div>
    </div>
  </Container>
);
