import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { 
  ArrowRight, 
  ChevronRight, 
  X} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  TIER_GROUPS, 
  type ServiceCategoryItem, 
  type TierGroup 
} from '../../data/serviceTiers';
import { ServiceSpotlight } from '../../components/ui/ServiceSpotlight';
import { ALL_SERVICES } from '../../data/services';

// Card text under the header: the service's tagline (falls back to the short description)
const taglineFor = (slug: string, fallback: string) =>
  ALL_SERVICES.find((s) => s.slug === slug)?.tagline ?? fallback;

// Re-export types & data so existing imports remain backwards-compatible
export { TIER_GROUPS, type ServiceCategoryItem, type TierGroup };

// ==========================================
// 2. MAIN THREE TIER COMPONENT
// ==========================================
interface FloatingCardState {
  service: ServiceCategoryItem;
  left: number;
  top: number;
  arrowY: number;
  side: 'right' | 'left';
}

export const ThreeTierSection: React.FC = () => {
  const [activeTierId, setActiveTierId] = useState<1 | 2 | 3 | null>(null);
  const [activeService, setActiveService] = useState<ServiceCategoryItem | null>(null);
  const [floatingPlacement, setFloatingPlacement] = useState<FloatingCardState | null>(null);
  const [mobileModalService, setMobileModalService] = useState<ServiceCategoryItem | null>(null);

  const sectionContainerRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const closeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // While the page scrolls under the cursor, the hover card stays closed so scrolling stays smooth.
  const pageScrolling = useRef(false);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    const onScroll = () => {
      if (!pageScrolling.current) {
        pageScrolling.current = true;
        setActiveService(null);
        setFloatingPlacement(null);
      }
      if (t) clearTimeout(t);
      t = setTimeout(() => { pageScrolling.current = false; }, 180);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => { window.removeEventListener('scroll', onScroll); if (t) clearTimeout(t); };
  }, []);

  // Position calculation with Floating UI style flip & clamp
  const updatePosition = useCallback((targetEl: HTMLElement, service: ServiceCategoryItem) => {
    if (!sectionContainerRef.current) return;

    const containerRect = sectionContainerRef.current.getBoundingClientRect();
    const lineRect = targetEl.getBoundingClientRect();

    // Line center relative to container
    const anchorX = lineRect.left - containerRect.left;
    const anchorY = lineRect.top - containerRect.top + lineRect.height / 2;
    const lineWidth = lineRect.width;

    const cardWidth = cardRef.current ? cardRef.current.offsetWidth : 340;
    const cardHeight = cardRef.current ? cardRef.current.offsetHeight : 360;
    const offset = 16; // offset from line edge
    const pad = 16; // boundary margin

    // By default pop to the right
    let side: 'right' | 'left' = 'right';
    let left = anchorX + lineWidth + offset;
    // Keep the card level with the top of the tier column, so it does not jump
    // up and down while moving between rows (only its arrow follows the row).
    const column = targetEl.closest('[data-tier-column]');
    let top = column ? column.getBoundingClientRect().top - containerRect.top : anchorY - 140;

    // Flip to left if card overflows container right edge
    if (left + cardWidth > containerRect.width - pad) {
      side = 'left';
      left = anchorX - cardWidth - offset;
    }

    // Only keep it off the very top; never push it up for a tall card (that made it jump)
    if (top < pad) top = pad;

    // Calculate arrow Y relative to card top
    const arrowY = Math.max(20, Math.min(cardHeight - 20, anchorY - top));

    setFloatingPlacement({
      service,
      left,
      top,
      arrowY,
      side
    });
  }, []);

  // Hover and focus handlers for service line
  const handleLineMouseEnter = (
    e: React.MouseEvent<HTMLElement> | React.FocusEvent<HTMLElement>,
    service: ServiceCategoryItem
  ) => {
    if (window.innerWidth < 1024) return; // on mobile, use tap modal
    if (pageScrolling.current) return;

    if (closeTimeoutRef.current) {
      clearTimeout(closeTimeoutRef.current);
      closeTimeoutRef.current = null;
    }

    setActiveService(service);
    setActiveTierId(service.tier);
    updatePosition(e.currentTarget, service);
  };

  const handleLineMouseLeave = () => {
    if (window.innerWidth < 1024) return;

    closeTimeoutRef.current = setTimeout(() => {
      setActiveService(null);
      setFloatingPlacement(null);
    }, 140);
  };

  // Card hover handlers (hover bridge)
  const handleCardMouseEnter = () => {
    if (closeTimeoutRef.current) {
      clearTimeout(closeTimeoutRef.current);
      closeTimeoutRef.current = null;
    }
  };

  const handleCardMouseLeave = () => {
    closeTimeoutRef.current = setTimeout(() => {
      setActiveService(null);
      setFloatingPlacement(null);
    }, 140);
  };

  // Mobile tap handler
  const handleLineClick = (service: ServiceCategoryItem) => {
    if (window.innerWidth < 1024) {
      setMobileModalService(service);
    }
  };

  // Opened from a link to /#service-categories: scroll here once the section exists
  useEffect(() => {
    if (window.location.hash === '#service-categories') {
      sectionContainerRef.current?.scrollIntoView({ behavior: 'instant' as ScrollBehavior });
    }
  }, []);

  // Close card on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveService(null);
        setFloatingPlacement(null);
        setMobileModalService(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  return (
    <section 
      id="service-categories" 
      ref={sectionContainerRef}
      className="relative w-full py-20 lg:py-32 bg-white scroll-mt-16"
    >
      {/* Soft divider from the network map above: fades out at both ends */}
      <div aria-hidden className="pointer-events-none absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-[#C8582F]/40 to-transparent" />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* ================= SECTION HEADER ================= */}
        <div className="text-center max-w-3xl mx-auto mb-16 lg:mb-20 space-y-4">
          <div className="inline-flex items-center space-x-2 text-xs font-mono font-bold tracking-wider text-[#C8582F] uppercase">
            <span className="w-2.5 h-2.5 border-2 border-[#C8582F] rounded-sm bg-[#C8582F]/20 inline-block" />
            <span>MODULAR SERVICE ARCHITECTURE</span>
          </div>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-[#171717] tracking-tight">
            Our Service Categories
          </h2>
          <p className="text-sm sm:text-base text-[#625E58] leading-relaxed max-w-2xl mx-auto font-normal">
            Hover over any item in the list to dive deeper and understand more.
          </p>
        </div>

        {/* ================= 3 TIER CARDS GRID ================= */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 lg:gap-12 items-stretch relative">
          {TIER_GROUPS.map((group) => {
            const isTierActive = activeTierId === group.tier;

            return (
              <motion.div
                key={group.tier}
                onMouseEnter={() => setActiveTierId(group.tier)}
                onMouseLeave={() => {
                  if (!activeService) setActiveTierId(null);
                }}
                data-tier-column
                className={`bg-white rounded-2xl border transition-[border-color,box-shadow] duration-300 flex flex-col justify-between overflow-hidden shadow-md relative ${
                  isTierActive
                    ? 'border-[#C8582F] shadow-[0_16px_36px_rgba(200, 88, 47,0.12)] ring-1 ring-[#C8582F]'
                    : 'border-[#E2DED5] hover:border-[#171717]'
                }`}
              >
                <div>
                  {/* Top Solid Black Bar Header with White Text */}
                  <div className="bg-[#171717] text-white p-4 sm:p-5 flex items-center justify-between border-b border-[#171717]">
                    <h3 className="text-sm sm:text-base font-extrabold tracking-tight">
                      {group.title}
                    </h3>
                    <span 
                      className={`w-2.5 h-2.5 rounded-full transition-all duration-300 ${
                        isTierActive ? 'bg-[#C8582F] shadow-[0_0_8px_#C8582F] animate-pulse' : 'bg-white/40'
                      }`} 
                    />
                  </div>

                  {/* Service Lines List */}
                  <div className="divide-y divide-[#E2DED5]/80">
                    {group.services.map((service) => {
                      const isHovered = activeService?.id === service.id;

                      return (
                        <div
                          key={service.id}
                          tabIndex={0}
                          role="button"
                          aria-label={`Inspect ${service.title}`}
                          onMouseEnter={(e) => handleLineMouseEnter(e, service)}
                          onMouseMove={(e) => { if (!pageScrolling.current && activeService?.id !== service.id) handleLineMouseEnter(e, service); }}
                          onMouseLeave={handleLineMouseLeave}
                          onFocus={(e) => handleLineMouseEnter(e, service)}
                          onBlur={handleLineMouseLeave}
                          onClick={() => handleLineClick(service)}
                          className={`py-4 px-6 flex items-center justify-between text-xs sm:text-sm font-semibold transition-all duration-150 cursor-pointer outline-none relative group select-none ${
                            isHovered
                              ? 'bg-[#FAF8F5] text-[#C8582F] font-bold pl-8'
                              : 'text-[#171717] hover:text-[#C8582F] hover:bg-[#FAF8F5]'
                          }`}
                        >
                          {/* Active Left Indicator Bar */}
                          {isHovered && (
                            <span className="absolute left-0 top-0 bottom-0 w-1.5 bg-[#C8582F]" />
                          )}

                          <span className="flex items-center space-x-2">
                            <span>{service.title}</span>
                          </span>

                          <ChevronRight 
                            className={`w-3.5 h-3.5 transition-all duration-200 ${
                              isHovered 
                                ? 'opacity-100 text-[#C8582F] translate-x-1' 
                                : 'opacity-0 group-hover:opacity-60 text-[#8C877D]'
                            }`} 
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>

              </motion.div>
            );
          })}
        </div>

        {/* ================= DESKTOP ANCHORED DETAIL POPOUT CARD ================= */}
        <AnimatePresence>
          {activeService && floatingPlacement && (
            <motion.div
              ref={cardRef}
              key={`tier-${activeService.tier}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15, ease: 'easeOut' }}
              style={{
                position: 'absolute',
                left: `${floatingPlacement.left}px`,
                top: `${floatingPlacement.top}px`,
                width: '340px',
                zIndex: 60,
                transformOrigin: floatingPlacement.side === 'right' ? '0% 40%' : '100% 40%'
              }}
              className="hidden lg:block bg-white rounded-2xl border-2 border-[#171717] shadow-2xl overflow-hidden p-0 pointer-events-auto"
              onMouseEnter={handleCardMouseEnter}
              onMouseLeave={handleCardMouseLeave}
            >
              {/* Pointer Arrow on Card Edge */}
              {floatingPlacement.side === 'right' && (
                <div 
                  className="absolute -left-2 w-3.5 h-3.5 bg-white border-l-2 border-b-2 border-[#171717] rotate-45 pointer-events-none"
                  style={{ top: `${floatingPlacement.arrowY}px` }}
                />
              )}
              {floatingPlacement.side === 'left' && (
                <div 
                  className="absolute -right-2 w-3.5 h-3.5 bg-white border-r-2 border-t-2 border-[#171717] rotate-45 pointer-events-none"
                  style={{ top: `${floatingPlacement.arrowY}px` }}
                />
              )}

              {/* Typographic Header */}
              <ServiceSpotlight
                index={activeService.indexInTier}
                title={activeService.title}
                category={activeService.category}
                tierLabel={`Tier ${activeService.tier}`}
                stats={[
                  { value: activeService.modules.length, label: 'Capabilities' },
                  { value: 6, label: 'Active hubs' },
                ]}
                size="sm"
              />

              {/* Card Body with Staggered Reveal */}
              <div className="p-4 space-y-3">

                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[#171717] leading-snug">
                    {taglineFor(activeService.slug, activeService.shortDesc)}
                  </p>
                </div>

                {/* Included Modules Pill Chips */}
                <div className="space-y-2 pt-3 border-t border-[#E2DED5]/80">
                  <span className="text-[10px] font-bold text-[#171717] uppercase tracking-wider block">
                    INCLUDED MODULES:
                  </span>
                  <ul className="grid grid-cols-2 gap-1.5 items-stretch">
                    {activeService.modules.map((mod, mIdx) => (
                      <li
                        key={mIdx}
                        className="h-full flex items-start gap-1.5 px-2 py-1.5 rounded-lg bg-[#FAF8F5] border border-[#E2DED5] text-[11px] leading-snug font-semibold text-[#171717]"
                      >
                        <span className="mt-[5px] w-1.5 h-1.5 shrink-0 rounded-full bg-[#C8582F]" />
                        <span className="min-w-0">{mod}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Action Buttons */}
                <div className="pt-1 grid grid-cols-2 gap-2">
                  <Link
                    to={`/services/${activeService.slug}`}
                    className="py-2.5 px-3 bg-[#C8582F] hover:bg-[#AE4A26] text-white text-xs font-bold rounded-xl transition-all flex items-center justify-center gap-1 shadow-sm"
                  >
                    <span>Explore</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>

                  <Link
                    to="/design-your-solution"
                    className="py-2.5 px-3 bg-[#FAF8F5] hover:bg-white border border-[#E2DED5] text-[#171717] text-xs font-bold rounded-xl transition-colors flex items-center justify-center"
                  >
                    Add to Builder
                  </Link>
                </div>

              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ================= TABLET / MOBILE BOTTOM SHEET DRAWER ================= */}
        <AnimatePresence>
          {mobileModalService && (
            <>
              {/* Dimmed Backdrop */}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setMobileModalService(null)}
                className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm lg:hidden"
              />

              {/* Bottom Sheet Modal */}
              <motion.div
                initial={{ y: '100%' }}
                animate={{ y: 0 }}
                exit={{ y: '100%' }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                className="fixed bottom-0 left-0 right-0 z-50 bg-white rounded-t-3xl max-h-[85vh] overflow-y-auto p-5 shadow-2xl lg:hidden space-y-4"
              >
                <div className="flex items-center justify-between pb-2 border-b border-[#E2DED5]">
                  <span className="text-xs font-mono font-bold text-[#C8582F]">
                    SERVICE CAPABILITY {mobileModalService.indexInTier} • TIER {mobileModalService.tier}
                  </span>
                  <button
                    onClick={() => setMobileModalService(null)}
                    className="p-1 rounded-full bg-[#FAF8F5] border border-[#E2DED5] text-[#171717]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <ServiceSpotlight
                  index={mobileModalService.indexInTier}
                  title={mobileModalService.title}
                  category={mobileModalService.category}
                  tierLabel={`Tier ${mobileModalService.tier}`}
                  stats={[
                    { value: mobileModalService.modules.length, label: 'Capabilities' },
                    { value: 6, label: 'Active hubs' },
                  ]}
                  size="md"
                  className="rounded-xl"
                />

                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[#171717] leading-snug">
                    {taglineFor(mobileModalService.slug, mobileModalService.shortDesc)}
                  </p>
                </div>

                <div className="space-y-2">
                  <span className="text-[10px] font-bold text-[#171717] uppercase tracking-wider block">
                    INCLUDED MODULES:
                  </span>
                  <ul className="grid grid-cols-2 gap-2 items-stretch">
                    {mobileModalService.modules.map((m, idx) => (
                      <li
                        key={idx}
                        className="h-full flex items-start gap-1.5 px-2.5 py-2 rounded-lg bg-[#FAF8F5] border border-[#E2DED5] text-xs leading-snug font-semibold text-[#171717]"
                      >
                        <span className="mt-[5px] w-1.5 h-1.5 shrink-0 rounded-full bg-[#C8582F]" />
                        <span className="min-w-0">{m}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-2 flex items-center space-x-2">
                  <Link
                    to={`/services/${mobileModalService.slug}`}
                    className="flex-1 py-3 bg-[#C8582F] text-white text-xs font-bold rounded-xl text-center shadow-md"
                  >
                    Explore →
                  </Link>
                  <Link
                    to="/design-your-solution"
                    className="py-3 px-4 bg-[#FAF8F5] border border-[#E2DED5] text-[#171717] text-xs font-bold rounded-xl text-center"
                  >
                    Add to Builder
                  </Link>
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>

      </div>
    </section>
  );
};
