import React from 'react';
import { Service, TierId, TierMeta } from './types';

/** Tier diagrams cut from public/images/dys.png (90°, 180°, 360°, CX bulb). */
const TIER_DIAGRAMS: Record<TierId, string> = {
  T1: '/images/dys-t1.png',
  T2: '/images/dys-t2.png',
  T3: '/images/dys-t3.png',
  CX: '/images/dys-cx.png',
};
import { GroupCard } from './GroupCard';

interface TierColumnProps {
  tier: TierMeta;
  index: number;
  groups: [string, Service[]][];
  selectedIds: Set<string>;
  onToggleService: (serviceId: string) => void;
  onToggleGroup: (groupServices: Service[], shouldSelectAll: boolean) => void;
  onRowMouseEnter: (service: Service, el: HTMLElement) => void;
  onRowMouseLeave: () => void;
  onRowFocus: (service: Service, el: HTMLElement) => void;
  onRowBlur: () => void;
  onRowInfoClick: (service: Service, el: HTMLElement, e: React.MouseEvent) => void;
  activeHoverServiceId: string | null;
}

/** One tier of the catalogue: numbered tier heading followed by its category cards. */
export const TierColumn: React.FC<TierColumnProps> = ({ tier, index, groups, selectedIds, ...cardProps }) => {
  const total = groups.reduce((n, [, list]) => n + list.length, 0);
  const selected = groups.reduce((n, [, list]) => n + list.filter((s) => selectedIds.has(s.id)).length, 0);
  const headingId = `tier-heading-${tier.id}`;
  // "Tier I – 90° AdvantageC+" → kicker "Tier I", heading "90° AdvantageC+"; CX Centre keeps its name.
  const [kickerPart, namePart] = tier.title.split(' – ');
  const shortTitle = namePart ?? tier.title;
  const kicker = namePart ? kickerPart : 'Centre of Excellence';

  const pct = total ? (selected / total) * 100 : 0;

  return (
    <section
      aria-labelledby={headingId}
      className="min-w-0 h-full rounded-[22px] flex flex-col overflow-hidden transition-shadow duration-300"
      style={{
        background: 'var(--card)',
        border: `1px solid ${selected > 0 ? 'color-mix(in srgb, var(--acc) 30%, var(--line))' : 'var(--line)'}`,
        boxShadow: 'var(--shadow-card)',
      }}
    >
      {/* Tier header */}
      <header className="px-4 pt-4 pb-3.5 border-b" style={{ borderColor: 'var(--line)' }}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-mono font-bold tracking-[0.16em] uppercase" style={{ color: 'var(--mut)' }}>
              {kicker}
            </p>
            <h2 id={headingId} className="mt-0.5 text-[18px] font-extrabold tracking-tight leading-tight" style={{ color: 'var(--ink)' }}>
              {shortTitle}
            </h2>
          </div>
          <img
            src={TIER_DIAGRAMS[tier.id]}
            alt=""
            aria-hidden="true"
            draggable={false}
            className="h-10 w-auto max-w-[72px] object-contain shrink-0 select-none"
          />
        </div>
        <div className="mt-3 flex items-center gap-2.5">
          <div className="flex-1 h-[3px] rounded-full overflow-hidden" style={{ background: 'var(--line)' }}>
            <div className="h-full rounded-full transition-[width] duration-300 ease-out" style={{ width: `${pct}%`, background: 'var(--acc)' }} />
          </div>
          <span
            className="text-[11px] font-mono font-semibold tabular-nums"
            style={{ color: selected > 0 ? 'var(--acc)' : 'var(--mut)' }}
            aria-label={`${selected} of ${total} services selected in ${tier.title}`}
          >
            {selected}/{total}
          </span>
        </div>
      </header>

      {/* Categories */}
      <div className="flex-1 px-2 py-2 divide-y">
        {groups.map(([groupName, groupServices]) => (
          <GroupCard key={`${tier.id}-${groupName}`} groupName={groupName} services={groupServices} selectedIds={selectedIds} {...cardProps} />
        ))}
      </div>
    </section>
  );
};
