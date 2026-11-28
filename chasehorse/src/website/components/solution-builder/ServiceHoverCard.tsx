import React from 'react';
import { FloatingPortal } from '@floating-ui/react';
import { motion, useReducedMotion } from 'framer-motion';
import { Service } from './types';

interface ServiceHoverCardProps {
  service: Service | null;
  isOpen: boolean;
  isSelected: boolean;
  floatingRef: (node: HTMLElement | null) => void;
  floatingStyles: React.CSSProperties;
  placement?: string;
  middlewareData?: {
    arrow?: {
      x?: number;
      y?: number;
    };
  };
  arrowRef?: React.RefObject<HTMLDivElement>;
  getFloatingProps: (userProps?: React.HTMLProps<HTMLElement>) => Record<string, unknown>;
  onClose: () => void;
  onToggleSelect: (serviceId: string) => void;
  theme?: string;
}

export const ServiceHoverCard: React.FC<ServiceHoverCardProps> = ({
  service,
  isOpen,
  floatingRef,
  floatingStyles,
  placement = 'right',
  getFloatingProps,
  theme = 'classic',
}) => {
  const shouldReduceMotion = useReducedMotion();

  if (!isOpen || !service) return null;

  const basePlacement = placement.split('-')[0];
  const transformOriginMap: Record<string, string> = {
    top: 'bottom center',
    bottom: 'top center',
    left: 'right center',
    right: 'left center',
  };
  const transformOrigin = transformOriginMap[basePlacement] || 'center center';

  return (
    <FloatingPortal>
      <div
        ref={floatingRef}
        data-theme={theme}
        className="ch-site sb-scope"
        style={{
          ...floatingStyles,
          zIndex: 9999,
          pointerEvents: 'auto',
          boxSizing: 'border-box',
        }}
        {...getFloatingProps()}
      >
        <motion.div
          id={`service-hover-card-${service.id}`}
          role="tooltip"
          aria-label={`${service.name} details`}
          initial={
            shouldReduceMotion
              ? { opacity: 0 }
              : { opacity: 0, scale: 0.96 }
          }
          animate={
            shouldReduceMotion
              ? { opacity: 1 }
              : { opacity: 1, scale: 1 }
          }
          exit={
            shouldReduceMotion
              ? { opacity: 0 }
              : { opacity: 0, scale: 0.96 }
          }
          transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          style={{
            transformOrigin,
            backgroundColor: '#ffffff',
            borderColor: '#eae6dd',
            color: '#171717',
            borderRadius: '28px',
            overflow: 'hidden',
            boxShadow: '0 20px 48px -10px rgba(0, 0, 0, 0.14), 0 4px 16px rgba(0, 0, 0, 0.05)',
            boxSizing: 'border-box',
          }}
          className="relative w-[320px] sm:w-[350px] rounded-[28px] border border-[#eae6dd] px-6 py-5 bg-white overflow-hidden"
        >
          {/* Header Tag: TIER · GROUP */}
          <div className="flex items-center gap-2">
            <span
              className="text-[11px] font-mono font-bold tracking-wider uppercase px-2 py-0.5 rounded-[5px]"
              style={{
                backgroundColor: '#F7ECE6',
                color: '#C8582F',
                display: 'inline-block',
                lineHeight: '1.4',
              }}
            >
              {service.tier}
            </span>
            <span className="text-[10px] font-mono text-[#A8A29A]">•</span>
            <span
              className="text-[11px] font-mono font-bold tracking-[0.14em] uppercase truncate text-[#71717a]"
            >
              {service.group}
            </span>
          </div>

          {/* Service Name */}
          <h4
            className="text-[20px] font-bold text-[#171717] tracking-tight leading-tight mt-3 mb-2"
          >
            {service.name}
          </h4>

          {/* Description */}
          <p
            className="text-[13.5px] text-[#52525b] leading-[1.65] font-normal"
          >
            {service.description}
          </p>

        </motion.div>
      </div>
    </FloatingPortal>
  );
};
