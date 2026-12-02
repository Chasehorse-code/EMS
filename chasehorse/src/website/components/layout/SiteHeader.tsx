import React, { useState, useRef, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { MAIN_NAVIGATION } from '../../data/navigation';
import { NAV_DROPDOWNS, type NavCard, type NavCardLink, type NavSideGroup } from '../../data/navCards';
import { useCart } from '../../hooks/useCart';
import { Search, ShoppingBag, Menu, X, ChevronDown, ArrowRight, MessageSquare } from 'lucide-react';

// Navbar items shown in the header, in order
const NAV_IDS = ['platform', 'solutions', 'live-market', 'discover', 'hse-shop', 'partners'];
const NAV_ITEMS = MAIN_NAVIGATION.filter((item) => NAV_IDS.includes(item.id));

const isExternal = (link: NavCardLink) => link.external || link.path.startsWith('http');

/** Internal routes use the router; external ones open in a new tab. */
const MenuLink: React.FC<{ link: NavCardLink; onNavigate: () => void; className: string; style?: React.CSSProperties; children?: React.ReactNode }> = ({
  link, onNavigate, className, style, children,
}) =>
  isExternal(link) ? (
    <a href={link.path} target="_blank" rel="noopener noreferrer" onClick={onNavigate} className={className} style={style}>
      {children ?? link.title}
    </a>
  ) : (
    <Link to={link.path} onClick={onNavigate} className={className} style={style}>
      {children ?? link.title}
    </Link>
  );

const BRAND_TILE = 'linear-gradient(135deg, #C8582F 0%, #8E3A1C 100%)';

/** Tesla-style tile (text only): name, short tagline, and its link text ("Learn more" unless the card sets one). The whole tile is one link. Highlighted tiles use the brand gradient. */

const MenuTile: React.FC<{ card: NavCard; onNavigate: () => void }> = ({ card, onNavigate }) =>
  card.highlight ? (
    <MenuLink link={card} onNavigate={onNavigate} className="group/tile flex flex-col items-center text-center px-3 py-4 rounded-xl text-white shadow-md hover:brightness-110 transition outline-none focus-visible:ring-2 focus-visible:ring-[#171717]" style={{ background: BRAND_TILE }}>
      <span className="text-[15px] font-bold leading-snug">{card.title}</span>
      <span className="mt-1 text-[12.5px] leading-[1.45] text-white/85 whitespace-nowrap" data-desc>{card.short}</span>
      <span className="mt-1.5 text-[12.5px] font-semibold underline underline-offset-4 decoration-white/50 group-hover/tile:decoration-white">
        {card.cta ?? 'Learn more'}
      </span>
    </MenuLink>
  ) : (
    <MenuLink link={card} onNavigate={onNavigate} className="group/tile flex flex-col items-center text-center px-3 py-4 rounded-xl hover:bg-[#F4F4F4] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#C8582F]">
      <span className="text-[15px] font-semibold text-[#171A20] leading-snug">{card.title}</span>
      <span className="mt-1 text-[12.5px] leading-[1.45] text-[#5C5E62] whitespace-nowrap" data-desc>{card.short}</span>
      <span className="mt-1.5 text-[12.5px] font-medium text-[#393C41] underline underline-offset-4 decoration-[#C9C9C9] group-hover/tile:decoration-[#171A20]">
        {card.cta ?? 'Learn more'}
      </span>
    </MenuLink>
  );

/** The plain text-link column on the right of a dropdown (secondary / folded-in pages). */
const SideLinks: React.FC<{ groups: NavSideGroup[]; onNavigate: () => void }> = ({ groups, onNavigate }) => (
  <div className="space-y-6">
    {groups.map((group, i) => (
      <div key={group.title ?? i}>
        {group.title && <p className="mb-2.5 text-[12px] font-semibold uppercase tracking-wider text-[#8C8C8C]">{group.title}</p>}
        <ul className="space-y-2.5">
          {group.links.map((link) => (
            <li key={link.path + link.title}>
              <MenuLink link={link} onNavigate={onNavigate}
                className="text-[14px] font-medium text-[#171A20] hover:underline underline-offset-4" />
            </li>
          ))}
        </ul>
      </div>
    ))}
  </div>
);

/** Mobile row: name and short tagline. */
const MobileTile: React.FC<{ card: NavCard; onNavigate: () => void }> = ({ card, onNavigate }) => (
  <MenuLink
    link={card}
    onNavigate={onNavigate}
    className={`flex items-center gap-3 p-2 rounded-xl ${card.highlight ? 'px-3 py-2.5 [&_*]:!text-white' : 'hover:bg-[#F4F4F4]'}`}
    style={card.highlight ? { background: BRAND_TILE } : undefined}
  >
    <span className="min-w-0">
      <span className="flex items-center gap-1 text-[14px] font-semibold text-[#171A20]">
        {card.title} <ArrowRight className="w-3.5 h-3.5 text-[#8C8C8C]" />
      </span>
      <span className="block text-[12px] leading-snug text-[#5C5E62]">{card.short}</span>
    </span>
  </MenuLink>
);

/** Every dropdown is a single horizontal row of tiles. */
const tileColumns = (n: number) => Math.max(n, 1);

export const SiteHeader: React.FC<{ onOpenSearch?: () => void }> = ({ onOpenSearch }) => {
  const [openId, setOpenId] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileExpanded, setMobileExpanded] = useState<string | null>(null);
  const headerRef = useRef<HTMLElement>(null);
  const location = useLocation();
  const { itemCount, setIsCartOpen } = useCart();

  const closeTimer = useRef<number | null>(null);

  const cancelClose = () => {
    if (closeTimer.current !== null) {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  };

  // Hover: open immediately, close after a short grace period so the cursor
  // can travel from the nav item down into the dropdown without it flickering shut.
  const hoverOpen = (id: string) => {
    cancelClose();
    setOpenId(id);
  };
  const hoverClose = () => {
    cancelClose();
    closeTimer.current = window.setTimeout(() => setOpenId(null), 150);
  };

  useEffect(() => cancelClose, []);

  const closeAll = () => {
    cancelClose();
    setOpenId(null);
    setMobileOpen(false);
    setMobileExpanded(null);
  };

  // Close on route change
  useEffect(() => {
    closeAll();
  }, [location.pathname, location.search, location.hash]);

  // Close on outside click and on Escape
  useEffect(() => {
    if (!openId && !mobileOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) closeAll();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeAll();
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [openId, mobileOpen]);

  const openItem = NAV_ITEMS.find((item) => item.id === openId);
  const dropdown = openItem ? NAV_DROPDOWNS[openItem.id] : undefined;
  const cards = dropdown?.cards ?? [];

  return (
    <>
    {/* Spacer so page content starts below the fixed header */}
    <div aria-hidden className="h-16 shrink-0" />
    <header ref={headerRef} onMouseLeave={hoverClose} className="fixed top-0 left-0 right-0 z-40 w-full bg-black">
      <div className="relative z-20 bg-black">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            {/* Logo */}
            <Link to="/" className="shrink-0" aria-label="Chasehorse home">
              <img src="/images/chasehorse-logiworkx-logo-v3.png" alt="Chasehorse Logiworkx" draggable={false} className="block h-5 sm:h-6 w-auto select-none" />
            </Link>

            {/* Desktop navigation — centred, opens on hover (click/keyboard also work) */}
            <nav className="hidden lg:flex absolute left-1/2 -translate-x-1/2 items-center gap-1" aria-label="Main">
              {NAV_ITEMS.map((item) => {
                const isOpen = openId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls="site-nav-dropdown"
                    onMouseEnter={() => hoverOpen(item.id)}
                    onFocus={() => hoverOpen(item.id)}
                    onClick={() => hoverOpen(item.id)}
                    className={`px-4 py-1.5 rounded text-sm font-semibold text-white transition-colors ${
                      isOpen ? 'bg-white/15' : 'hover:bg-white/10'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>

            {/* Right actions */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onOpenSearch}
                className="p-2 rounded text-white hover:bg-white/10 transition-colors"
                title="Search (Ctrl+K)"
                aria-label="Search"
              >
                <Search className="w-5 h-5" strokeWidth={1.75} />
              </button>

              <button
                type="button"
                onClick={() => setIsCartOpen(true)}
                className="relative p-2 rounded text-white hover:bg-white/10 transition-colors"
                title="View Cart"
                aria-label="View Cart"
              >
                <ShoppingBag className="w-5 h-5" strokeWidth={1.75} />
                {itemCount > 0 && (
                  <span className="absolute top-0.5 right-0.5 flex items-center justify-center min-w-4 h-4 px-1 text-[10px] font-bold text-white bg-[#C8582F] rounded-full">
                    {itemCount}
                  </span>
                )}
              </button>

              {/* Login — opens the app's existing sign-in page (Supabase), same tab */}
              <Link
                to="/login"
                className="hidden sm:inline-flex px-4 py-1.5 rounded text-sm font-semibold text-white hover:bg-white/10 transition-colors"
                title="Sign in to the Chasehorse portal"
              >
                Login
              </Link>

              {/* Mobile / tablet menu toggle */}
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(!mobileOpen);
                  setMobileExpanded(null);
                }}
                className="lg:hidden ml-1 px-3 py-1.5 rounded text-sm font-medium text-white bg-white/10 hover:bg-white/20 transition-colors inline-flex items-center gap-1.5"
                aria-expanded={mobileOpen}
                aria-label="Toggle navigation menu"
              >
                {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
                <span>Menu</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ================= DESKTOP DROPDOWN ================= */}
      {openItem && (
        <>
          <div
            id="site-nav-dropdown"
            onMouseEnter={cancelClose}
            className="hidden lg:block absolute z-20 left-0 right-0 top-full bg-white shadow-[0_24px_40px_-24px_rgba(0,0,0,0.25)] border-b border-[#E5E5E5]"
          >
            {/* Tesla-style: text tiles on the left, a plain link column on the right (if present) */}
            <div className="mx-auto max-w-[1400px] px-8 pt-5 pb-7 flex flex-col items-center">
              <div className="flex justify-center items-start gap-10 w-full">
                <div
                  className="grid gap-x-2 gap-y-2"
                  style={{ gridTemplateColumns: `repeat(${tileColumns(cards.length)}, minmax(${cards.length > 4 ? 182 : 220}px, max-content))` }}
                >
                  {cards.map((card) => (
                    <MenuTile key={card.path + card.title} card={card} onNavigate={closeAll} />
                  ))}
                </div>
                {dropdown?.side && (
                  <div className="self-stretch border-l border-[#E5E5E5] pl-12 pt-1 min-w-[200px]">
                    <SideLinks groups={dropdown.side} onNavigate={closeAll} />
                  </div>
                )}
              </div>

              {/* Optional footer actions (e.g. Join Partner WhatsApp Desk, Contact Us) */}
              {dropdown?.footerActions && dropdown.footerActions.length > 0 && (
                <div className="mt-5 pt-4 border-t border-[#EAE6DD] flex items-center justify-center gap-3 w-full">
                  {dropdown.footerActions.map((action) => {
                    const isWa = action.variant === 'whatsapp';
                    const isExt = action.path.startsWith('http');
                    const btnClass = isWa
                      ? 'inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-white bg-[#25D366] hover:bg-[#1EBE5D] transition-all shadow-sm'
                      : 'inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-[#171717] bg-[#FAF8F5] hover:bg-white border border-[#E2DED5] hover:border-[#171717] transition-all';
                    return isExt ? (
                      <a
                        key={action.title}
                        href={action.path}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={closeAll}
                        className={btnClass}
                      >
                        {isWa && <MessageSquare className="w-3.5 h-3.5" />}
                        <span>{action.title}</span>
                      </a>
                    ) : (
                      <Link
                        key={action.title}
                        to={action.path}
                        onClick={closeAll}
                        className={btnClass}
                      >
                        <span>{action.title}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Page dimmer — clicking it closes the dropdown */}
          <div
            aria-hidden
            onClick={closeAll}
            onMouseEnter={hoverClose}
            className="hidden lg:block fixed inset-0 top-16 z-10 bg-black/10 backdrop-blur-[2px]"
          />
        </>
      )}

      {/* ================= MOBILE / TABLET MENU ================= */}
      {mobileOpen && (
        <div className="lg:hidden absolute z-20 left-0 right-0 top-full bg-white border-t border-[#EEEEEE] max-h-[calc(100vh-4rem)] overflow-y-auto">
          <ul className="px-4 sm:px-6 py-3">
            {NAV_ITEMS.map((item) => {
              const expanded = mobileExpanded === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    aria-expanded={expanded}
                    onClick={() => setMobileExpanded(expanded ? null : item.id)}
                    className={`w-full flex items-center justify-between px-3 py-3 rounded text-[15px] font-medium text-[#171A20] ${
                      expanded ? 'bg-[#F4F4F4]' : 'hover:bg-[#F4F4F4]'
                    }`}
                  >
                    <span>{item.label}</span>
                    <ChevronDown className={`w-4 h-4 text-[#5C5E62] ${expanded ? 'rotate-180' : ''}`} />
                  </button>

                  {expanded && (
                    <div className="px-1 pt-2 pb-4 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                        {(NAV_DROPDOWNS[item.id]?.cards ?? []).map((card) => (
                          <MobileTile key={card.path + card.title} card={card} onNavigate={closeAll} />
                        ))}
                      </div>
                      {NAV_DROPDOWNS[item.id]?.side && (
                        <div className="px-2 pt-3 border-t border-[#EEEEEE]">
                          <SideLinks groups={NAV_DROPDOWNS[item.id].side!} onNavigate={closeAll} />
                        </div>
                      )}
                      {NAV_DROPDOWNS[item.id]?.footerActions && (
                        <div className="flex flex-wrap gap-2 pt-3 border-t border-[#EEEEEE]">
                          {NAV_DROPDOWNS[item.id].footerActions!.map((action) => {
                            const isWa = action.variant === 'whatsapp';
                            const isExt = action.path.startsWith('http');
                            const btnClass = isWa
                              ? 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-[#25D366]'
                              : 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-[#171717] bg-[#FAF8F5] border border-[#E2DED5]';
                            return isExt ? (
                              <a
                                key={action.title}
                                href={action.path}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={closeAll}
                                className={btnClass}
                              >
                                {isWa && <MessageSquare className="w-3.5 h-3.5" />}
                                <span>{action.title}</span>
                              </a>
                            ) : (
                              <Link
                                key={action.title}
                                to={action.path}
                                onClick={closeAll}
                                className={btnClass}
                              >
                                <span>{action.title}</span>
                                <ArrowRight className="w-3.5 h-3.5" />
                              </Link>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </li>
              );
            })}

            <li className="sm:hidden">
              <Link
                to="/login"
                onClick={closeAll}
                className="block px-3 py-3 rounded text-[15px] font-medium text-[#171A20] hover:bg-[#F4F4F4]"
              >
                Login
              </Link>
            </li>
          </ul>
        </div>
      )}
      {mobileOpen && (
        <div aria-hidden onClick={closeAll} className="lg:hidden fixed inset-0 top-16 z-10 bg-black/10 backdrop-blur-[2px]" />
      )}
    </header>
    </>
  );
};
