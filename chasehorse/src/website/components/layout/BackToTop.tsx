import React, { useEffect, useState } from 'react';
import { ArrowUp } from 'lucide-react';

/** Floating "go to top" button, bottom-right. Appears once the visitor has scrolled down a screen. */
export const BackToTop: React.FC = () => {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > window.innerHeight * 0.8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <button
      type="button"
      aria-label="Go to top"
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      className={`fixed right-4 sm:right-6 bottom-20 lg:bottom-6 z-40 w-11 h-11 rounded-full bg-[#C8582F] hover:bg-[#AE4A26] text-white shadow-lg shadow-[#C8582F]/30 flex items-center justify-center transition-all duration-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C8582F] ${
        visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3 pointer-events-none'
      }`}
    >
      <ArrowUp className="w-5 h-5" />
    </button>
  );
};
