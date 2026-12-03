import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, ChevronRight, MessageSquare } from 'lucide-react';
import { EnquiryModal } from '../../components/ui/EnquiryModal';
import { PLATFORM_TOPICS, getPlatformTopic } from './platformTopics';

const pad = (n: number) => String(n).padStart(2, '0');

export const PlatformTopicPage: React.FC = () => {
  const { topicSlug } = useParams<{ topicSlug: string }>();
  const [enquiryOpen, setEnquiryOpen] = useState(false);
  const activePillRef = useRef<HTMLAnchorElement>(null);


  const urlTopic = getPlatformTopic(topicSlug);
  /** All five sections sit on one page; this is the one being read (scroll-spy). */
  const [activeSlug, setActiveSlug] = useState(urlTopic?.slug ?? PLATFORM_TOPICS[0].slug);
  /** While a menu click is scrolling, the scroll-spy waits so the highlight doesn't flicker. */
  const clickScrolling = useRef(false);

  // Keep the active topic pill in view on the mobile topic bar
  useEffect(() => {
    // Scroll only the bar sideways (scrollIntoView would also move the page)
    const pill = activePillRef.current;
    const bar = pill?.parentElement;
    if (pill && bar) bar.scrollTo({ left: pill.offsetLeft - (bar.clientWidth - pill.clientWidth) / 2, behavior: 'smooth' });
  }, [activeSlug]); // eslint-disable-line react-hooks/exhaustive-deps

  const goTo = useCallback((slug: string, smooth = true) => {
    const el = document.getElementById(`gelp-${slug}`);
    if (!el) return;
    clickScrolling.current = smooth;
    setActiveSlug(slug);
    window.history.replaceState(window.history.state, '', `/platform/${slug}`);
    el.scrollIntoView({ behavior: smooth ? 'smooth' : ('instant' as ScrollBehavior), block: 'start' });
    if (smooth) window.setTimeout(() => (clickScrolling.current = false), 900);
  }, []);

  // Opening /platform/<topic> jumps to that section
  useEffect(() => {
    if (urlTopic && urlTopic.slug !== PLATFORM_TOPICS[0].slug) {
      requestAnimationFrame(() => goTo(urlTopic.slug, false));
    }
  }, [urlTopic?.slug]); // eslint-disable-line react-hooks/exhaustive-deps

  // Scroll-spy: the section crossing the upper third of the screen is the active one
  useEffect(() => {
    const els = PLATFORM_TOPICS.map((t) => document.getElementById(`gelp-${t.slug}`)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver(
      (entries) => {
        if (clickScrolling.current) return;
        const hit = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (!hit) return;
        const slug = hit.target.id.replace('gelp-', '');
        setActiveSlug(slug);
        window.history.replaceState(window.history.state, '', `/platform/${slug}`);
      },
      { rootMargin: '-30% 0px -65% 0px' }
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  if (!urlTopic) return <Navigate to="/platform" replace />;

  const topic = getPlatformTopic(activeSlug) ?? urlTopic;
  const index = PLATFORM_TOPICS.indexOf(topic);
  const whatsapp = `https://wa.me/917337369111?text=${encodeURIComponent(
    `Hi Chasehorse, I want to know more about GELP — ${topic.title}`
  )}`;
  const ctas = (
    <div className="grid grid-cols-2 lg:grid-cols-1 gap-2">
      <button
        type="button"
        onClick={() => setEnquiryOpen(true)}
        className="px-4 py-2.5 bg-[#C8582F] text-white font-bold rounded-xl hover:bg-[#AE4A26] transition-all text-sm flex items-center justify-center gap-2 shadow-md"
      >
        <span>Book a Demo</span>
        <ArrowRight className="w-4 h-4" />
      </button>
      <a
        href={whatsapp}
        target="_blank"
        rel="noopener noreferrer"
        className="px-4 py-2.5 bg-white hover:bg-[#171717] hover:text-white border border-[#E2DED5] text-[#171717] font-bold rounded-xl transition-all text-sm flex items-center justify-center gap-2"
      >
        <MessageSquare className="w-4 h-4" />
        <span>Let&apos;s Connect</span>
      </a>
    </div>
  );

  return (
    <div className="w-full bg-white pt-8 pb-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Breadcrumb */}
        <nav className="mb-6 flex items-center space-x-2 text-xs text-[#625E58] overflow-x-auto whitespace-nowrap">
          <Link to="/" className="hover:text-[#C8582F]">Home</Link>
          <ChevronRight className="w-3.5 h-3.5 text-[#8C877D]" />
          <Link to="/platform" className="hover:text-[#C8582F]">GELP overview</Link>
          <ChevronRight className="w-3.5 h-3.5 text-[#8C877D]" />
          <span className="font-bold text-[#171717]">{topic.title}</span>
        </nav>

        {/* ================= TOPIC BANNER ================= */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="relative overflow-hidden rounded-3xl bg-[#141414] text-white border border-white/10 shadow-xl mb-8"
          style={{
            backgroundImage: [
              'radial-gradient(90% 120% at 100% 0%, rgba(200, 88, 47,0.22) 0%, rgba(200, 88, 47,0) 55%)',
              'linear-gradient(rgba(255,255,255,0.035) 1px, transparent 1px)',
              'linear-gradient(90deg, rgba(255,255,255,0.035) 1px, transparent 1px)',
            ].join(','),
            backgroundSize: '100% 100%, 32px 32px, 32px 32px',
          }}
        >
          <div className="relative px-6 py-6 sm:px-8 sm:py-7 space-y-3 max-w-3xl">
            <div className="flex items-center gap-3">
              <span className="text-[11px] font-mono font-bold uppercase tracking-widest text-[#C8582F]">
                Step {index + 1} of {PLATFORM_TOPICS.length}
              </span>
              <span className="flex gap-1" aria-hidden>
                {PLATFORM_TOPICS.map((t, i) => (
                  <span key={t.slug} className={`h-1.5 rounded-full ${i <= index ? 'w-6 bg-[#C8582F]' : 'w-3 bg-white/20'}`} />
                ))}
              </span>
            </div>
            <h1 className="font-hero text-3xl sm:text-4xl font-extrabold tracking-[-0.03em] leading-[1.05]">{topic.title}</h1>
            <p className="text-sm sm:text-[15px] text-[#E2DED5]/80 leading-relaxed max-w-2xl">{topic.intro}</p>
          </div>

        </motion.section>

        {/* ================= MOBILE TOPIC BAR ================= */}
        <div className="lg:hidden -mx-4 px-4 mb-8 flex gap-2 overflow-x-auto pb-2 [scrollbar-width:none]">
          {PLATFORM_TOPICS.map((t, i) => {
            const active = t.slug === topic.slug;
            return (
              <Link
                key={t.slug}
                ref={active ? activePillRef : undefined}
                to={`/platform/${t.slug}`}
                onClick={(e) => {
                  e.preventDefault();
                  goTo(t.slug);
                }}
                className={`shrink-0 px-3.5 py-2 rounded-full text-xs font-bold border transition-colors ${
                  active
                    ? 'bg-[#171717] text-white border-[#171717]'
                    : 'bg-white text-[#171717] border-[#E2DED5] hover:border-[#171717]'
                }`}
              >
                <span className={`font-mono mr-1.5 ${active ? 'text-[#C8582F]' : 'text-[#8C877D]'}`}>{pad(i + 1)}</span>
                {t.title}
              </Link>
            );
          })}
        </div>
        <div className="lg:hidden -mt-4 mb-8">{ctas}</div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10">
          {/* ================= DESKTOP SIDEBAR ================= */}
          {/* The whole column sticks, so the menu stays on screen while the sections scroll */}
          <aside className="hidden lg:block lg:col-span-3 self-start sticky top-24">
            <div className="space-y-5">
              <nav className="bg-white rounded-2xl border border-[#E2DED5] p-2">
                <Link
                  to="/platform"
                  className="flex items-center gap-2 px-3 py-2.5 text-[11px] font-mono font-bold uppercase tracking-widest text-[#8C877D] hover:text-[#171717]"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  GELP overview
                </Link>
                <div className="h-px bg-[#E2DED5] mx-2 mb-1" />
                {PLATFORM_TOPICS.map((t, i) => {
                  const active = t.slug === topic.slug;
                  return (
                    <Link
                      key={t.slug}
                      to={`/platform/${t.slug}`}
                      onClick={(e) => {
                        e.preventDefault();
                        goTo(t.slug);
                      }}
                      aria-current={active ? 'location' : undefined}
                      className={`relative flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-colors ${
                        active ? 'bg-[#FAF8F5] text-[#171717] font-bold' : 'text-[#625E58] hover:text-[#171717] hover:bg-[#FAF8F5]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="platformTopicActive"
                          className="absolute left-0 top-2 bottom-2 w-1 rounded-full bg-[#C8582F]"
                        />
                      )}
                      <span className={`font-mono text-[11px] font-bold ${active ? 'text-[#C8582F]' : 'text-[#C9C3B6]'}`}>
                        {pad(i + 1)}
                      </span>
                      <span>{t.title}</span>
                    </Link>
                  );
                })}
              </nav>
              {ctas}
            </div>
          </aside>

          {/* ================= CONTENT ================= */}
          <main className="lg:col-span-9 min-w-0">
            {/* All five sections, one after another; the menu on the left stays in place */}
            {PLATFORM_TOPICS.map(({ slug, Section }) => (
              <div key={slug} id={`gelp-${slug}`} className="scroll-mt-24">
                <Section />
              </div>
            ))}

            <button
              type="button"
              onClick={() => setEnquiryOpen(true)}
              className="group w-full flex items-center justify-end gap-4 text-right rounded-2xl bg-[#C8582F] hover:bg-[#AE4A26] text-white p-5 transition-all hover:shadow-lg"
            >
              <span className="min-w-0">
                <span className="block text-[11px] font-mono font-bold uppercase tracking-widest text-white/70">You&apos;ve finished the guide</span>
                <span className="block font-bold">Book a demo to see GELP live</span>
              </span>
              <span className="shrink-0 w-11 h-11 rounded-full bg-white/15 flex items-center justify-center">
                <ArrowRight className="w-5 h-5" />
              </span>
            </button>
          </main>
        </div>
      </div>

      <EnquiryModal isOpen={enquiryOpen} onClose={() => setEnquiryOpen(false)} title={`Book a GELP Demo — ${topic.title}`} />
    </div>
  );
};
