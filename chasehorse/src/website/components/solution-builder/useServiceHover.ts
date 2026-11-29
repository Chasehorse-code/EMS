import { useState, useRef, useCallback } from 'react';
import {
  useFloating,
  offset,
  flip,
  shift,
  size,
  autoUpdate,
  useHover,
  useFocus,
  useDismiss,
  useRole,
  useInteractions,
  Placement,
} from '@floating-ui/react';
import { Service } from './types';

// Keep clear of the fixed 64px site header at the top, and the screen edges elsewhere
const VIEWPORT_PADDING = { top: 76, right: 12, bottom: 12, left: 12 };
const CARD_MAX_WIDTH = 350;

export function useServiceHover() {
  const [activeService, setActiveService] = useState<Service | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const arrowRef = useRef<HTMLDivElement | null>(null);

  const { refs, floatingStyles, context, placement, middlewareData } = useFloating({
    open: isOpen,
    onOpenChange: (nextOpen) => {
      setIsOpen(nextOpen);
      if (!nextOpen) {
        setActiveService(null);
      }
    },
    placement: 'right' as Placement,
    middleware: [
      offset(10),
      flip({
        fallbackAxisSideDirection: 'start',
        padding: VIEWPORT_PADDING,
      }),
      shift({ padding: VIEWPORT_PADDING, crossAxis: true }),
      // Never wider or taller than the space left on screen
      size({
        padding: VIEWPORT_PADDING,
        apply({ availableWidth, availableHeight, elements }) {
          Object.assign(elements.floating.style, {
            width: `${Math.min(CARD_MAX_WIDTH, Math.max(240, availableWidth))}px`,
            maxHeight: `${Math.max(160, availableHeight)}px`,
          });
        },
      }),
    ],
    whileElementsMounted: autoUpdate,
  });

  const hover = useHover(context, {
    delay: { open: 100, close: 100 },
    handleClose: null,
  });
  const focus = useFocus(context);
  const dismiss = useDismiss(context, {
    escapeKey: true,
    outsidePress: true,
  });
  const role = useRole(context, { role: 'tooltip' });

  const { getReferenceProps, getFloatingProps } = useInteractions([
    hover,
    focus,
    dismiss,
    role,
  ]);

  const openForService = useCallback(
    (service: Service, element: HTMLElement) => {
      refs.setReference(element);
      setActiveService(service);
      setIsOpen(true);
    },
    [refs]
  );

  const closeHover = useCallback(() => {
    setIsOpen(false);
    setActiveService(null);
    refs.setReference(null);
  }, [refs]);

  return {
    activeService,
    isOpen,
    openForService,
    closeHover,
    refs,
    floatingStyles,
    context,
    placement,
    middlewareData,
    arrowRef,
    getReferenceProps,
    getFloatingProps,
  };
}

