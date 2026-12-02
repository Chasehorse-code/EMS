import React from 'react';
import {
  Sparkles,
  Workflow,
  Layers,
  Network,
  TrendingUp,
} from 'lucide-react';
import {
  WhatIsGelpSection,
  HowItWorksSection,
  FeaturesSection,
  CapabilitiesSection,
  ScalabilitySection,
} from './sections';

export interface PlatformTopic {
  slug: string;
  title: string;
  eyebrow: string;
  summary: string;
  intro: string;
  icon: React.ElementType;
  /** Three headline numbers shown in the topic banner. */
  highlights: { value: string; label: string }[];
  Section: React.FC;
}

// Each topic gets its own page at /platform/<slug>
export const PLATFORM_TOPICS: PlatformTopic[] = [
  {
    slug: 'what-is-gelp',
    title: 'What is GELP?',
    eyebrow: 'Platform Overview',
    summary: 'Logistics-as-a-Service, plug & play',
    intro: 'A first-of-its-kind Logistics-as-a-Service platform: people, technology, sustainability and market access, pre-integrated in one plug-and-play model.',
    icon: Sparkles,
    highlights: [{ value: '3', label: 'Pillars: people, process, capital' }, { value: '6', label: 'Metro hubs' }, { value: '50K+', label: 'Field workers' }],
    Section: WhatIsGelpSection,
  },
  {
    slug: 'how-it-works',
    title: 'How it works?',
    eyebrow: 'Mix & Match Tiers',
    summary: 'Tiers you mix & match to suit your needs',
    intro: 'Pick from four tiers, from 90° visibility to the 360° future-ready stack and the CX Centre, and combine them to fit your operations.',
    icon: Workflow,
    highlights: [{ value: '3', label: 'Steps to go live' }, { value: '24h', label: 'Tier 1 deployment' }, { value: '48h', label: 'Tier 2 scale-up' }],
    Section: HowItWorksSection,
  },
  {
    slug: 'features',
    title: 'Platform Features',
    eyebrow: 'Why Chasehorse GELP',
    summary: 'Why Chasehorse GELP',
    intro: 'Value creation, future-ready and practical: everything you need on one transparent platform.',
    icon: Layers,
    highlights: [{ value: '6', label: 'Core modules' }, { value: '99.98%', label: 'Uptime SLA' }, { value: '8D', label: 'Root-cause engine' }],
    Section: FeaturesSection,
  },
  {
    slug: 'capabilities',
    title: 'Capability Building',
    eyebrow: 'Transformation in Phases',
    summary: 'Transformation in four phases',
    intro: 'In line with global standards, GELP moves your operations from cost advantage to process excellence, value creation and innovation.',
    icon: Network,
    highlights: [{ value: '1', label: 'Control layer for all vendors' }, { value: '6', label: 'Metro hubs' }, { value: '8D', label: 'Quality governance' }],
    Section: CapabilitiesSection,
  },
  {
    slug: 'scalability',
    title: 'Business Scalability',
    eyebrow: 'Cost : Value',
    summary: 'Lower cost, higher value',
    intro: 'Run fleet, manpower, technology and compliance for less than doing it yourself, with more value delivered.',
    icon: TrendingUp,
    highlights: [{ value: '6', label: 'Metro hub gateways' }, { value: 'Pan-India', label: 'Reach' }, { value: 'Asset-light', label: 'Growth model' }],
    Section: ScalabilitySection,
  },
];

export const getPlatformTopic = (slug?: string) => PLATFORM_TOPICS.find((t) => t.slug === slug);
