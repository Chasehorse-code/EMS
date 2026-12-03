import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';

/**
 * Fades a section in and lifts it slightly the first time it scrolls into view,
 * so the home page flows from one section to the next. Shown as-is when the
 * visitor has asked their device for reduced motion.
 */
export const Reveal: React.FC<{
  children: React.ReactNode;
  className?: string;
  id?: string;
  /** Show at once, without the fade (e.g. when a link jumps straight to this section). */
  skip?: boolean;
}> = ({ children, className, id, skip }) => {
  const reduce = useReducedMotion();
  if (reduce || skip) {
    return (
      <div id={id} className={className}>
        {children}
      </div>
    );
  }
  return (
    <motion.div
      id={id}
      className={className}
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.7, ease: [0.25, 0.1, 0.25, 1] }}
    >
      {children}
    </motion.div>
  );
};
