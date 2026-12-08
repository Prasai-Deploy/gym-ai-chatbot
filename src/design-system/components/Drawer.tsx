import React, { useId, useLayoutEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X } from '../icons';
import { IconButton } from './IconButton';
import { cn } from '../tokens';

export interface DrawerProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  side?: 'left' | 'right';
  className?: string;
  id?: string;
  closeLabel?: string;
  returnFocusRef?: React.RefObject<HTMLElement | null>;
}

const tabbableSelector = 'a[href], button, input:not([type="hidden"]), select, textarea, summary, [contenteditable="true"], [tabindex]';
const openDrawers: HTMLElement[] = [];
let previousBodyOverflow = '';

export function activateDrawerFocus(
  drawer: HTMLElement,
  initialFocus: HTMLElement,
  returnFocus: HTMLElement | null,
  onClose: () => void,
) {
  const isTopDrawer = () => openDrawers.at(-1) === drawer;
  if (openDrawers.length === 0) {
    previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  openDrawers.push(drawer);
  drawer.inert = false;

  const handleKeyDown = (event: KeyboardEvent) => {
    if (!isTopDrawer() || event.defaultPrevented) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key !== 'Tab') return;

    const tabbable = Array.from(drawer.querySelectorAll<HTMLElement>(tabbableSelector))
      .filter(element => element.tabIndex >= 0 && !element.matches(':disabled')
        && !element.closest('[inert]') && element.getClientRects().length > 0
        && getComputedStyle(element).visibility === 'visible');
    const first = tabbable[0] ?? drawer;
    const last = tabbable.at(-1) ?? drawer;
    const active = document.activeElement;
    if (!drawer.contains(active) || active === drawer || active === (event.shiftKey ? first : last)) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    }
  };
  const keepFocusInside = (event: FocusEvent) => {
    if (isTopDrawer() && event.target instanceof Node && !drawer.contains(event.target)) {
      initialFocus.focus({ preventScroll: true });
    }
  };

  document.addEventListener('keydown', handleKeyDown);
  document.addEventListener('focusin', keepFocusInside);
  initialFocus.focus({ preventScroll: true });

  return () => {
    const restoreFocus = isTopDrawer();
    document.removeEventListener('keydown', handleKeyDown);
    document.removeEventListener('focusin', keepFocusInside);
    openDrawers.splice(openDrawers.indexOf(drawer), 1);
    drawer.inert = true;
    if (openDrawers.length === 0) document.body.style.overflow = previousBodyOverflow;
    if (restoreFocus) {
      const remainingDrawer = openDrawers.at(-1);
      if (returnFocus?.isConnected && (!remainingDrawer || remainingDrawer.contains(returnFocus))) {
        returnFocus.focus({ preventScroll: true });
      } else {
        remainingDrawer?.focus({ preventScroll: true });
      }
    }
  };
}

export const Drawer: React.FC<DrawerProps> = ({
  isOpen,
  onClose,
  title,
  children,
  side = 'right',
  className,
  id,
  closeLabel = 'Close drawer',
  returnFocusRef,
}) => {
  const titleId = useId();
  const drawerRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);

  useLayoutEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useLayoutEffect(() => {
    if (!isOpen || !drawerRef.current || !closeButtonRef.current) return;
    const active = document.activeElement;
    const trigger = returnFocusRef?.current ?? (active instanceof HTMLElement ? active : null);
    return activateDrawerFocus(drawerRef.current, closeButtonRef.current, trigger, () => onCloseRef.current());
  }, [isOpen, returnFocusRef]);

  const sideVariants = {
    left: { initial: { x: '-100%' }, animate: { x: 0 }, exit: { x: '-100%' } },
    right: { initial: { x: '100%' }, animate: { x: 0 }, exit: { x: '100%' } },
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="ds-drawer-layer fixed inset-0 z-50 overflow-hidden">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="ds-overlay-backdrop fixed inset-0 bg-[#050608]/80 backdrop-blur-sm"
          />

          <motion.div
            ref={drawerRef}
            id={id}
            role="dialog"
            aria-modal="true"
            aria-labelledby={title ? titleId : undefined}
            aria-label={title ? undefined : 'Details'}
            tabIndex={-1}
            initial={sideVariants[side].initial}
            animate={sideVariants[side].animate}
            exit={sideVariants[side].exit}
            transition={{ type: 'spring', stiffness: 360, damping: 34 }}
            className={cn(
              'ds-overlay fixed top-0 bottom-0 z-10 w-full max-w-md bg-[#11141D] border-white/[0.08] p-6 shadow-2xl flex flex-col gap-6',
              side === 'right' ? 'right-0 border-l' : 'left-0 border-r',
              className
            )}
          >
            <div className="flex items-center justify-between">
              {title && <h3 id={titleId} className="ds-overlay-title text-lg font-bold text-white tracking-tight">{title}</h3>}
              <IconButton
                ref={closeButtonRef}
                icon={<X className="w-4 h-4" />}
                aria-label={closeLabel}
                type="button"
                size="sm"
                onClick={onClose}
              />
            </div>
            <div className="flex-1 overflow-y-auto">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
