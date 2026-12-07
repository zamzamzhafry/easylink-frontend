'use client';

import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

export default function ModalShell({
  title,
  subtitle,
  onClose,
  children,
  maxWidth = 'max-w-md',
  contentClassName,
  hideClose = false,
  closeLabel = 'Close dialog',
  returnFocusRef,
}) {
  const panelRef = useRef(null);
  const previousFocusRef = useRef(null);
  const explicitReturnTargetRef = useRef(returnFocusRef);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);
  useEffect(() => {
    previousFocusRef.current = document.activeElement;
    const explicitReturnTarget = returnFocusRef;
    const explicitReturnNode = explicitReturnTarget?.current;
    const panel = panelRef.current;
    const focusable = () =>
      [
        ...(panel?.querySelectorAll(
          'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        ) || []),
      ].filter((node) => node.getClientRects().length);
    const priorOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    (focusable()[0] || panel)?.focus();
    const keydown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current?.();
      }
      if (event.key !== 'Tab') return;
      const nodes = focusable();
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (
        event.shiftKey &&
        (document.activeElement === first || document.activeElement === panel)
      ) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener('keydown', keydown);
    return () => {
      document.body.style.overflow = priorOverflow;
      document.removeEventListener('keydown', keydown);
      requestAnimationFrame(() => {
      const previousFocus = explicitReturnNode || previousFocusRef.current;
        if (previousFocus instanceof HTMLElement && previousFocus.isConnected)
          previousFocus.focus();
      });
    };
  }, [returnFocusRef]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        className="modal-shell-overlay absolute inset-0"
        onClick={onClose}
        aria-label={closeLabel}
      />
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? 'modal-shell-title' : undefined}
        aria-describedby={subtitle ? 'modal-shell-subtitle' : undefined}
        className={cn(
          'modal-shell-panel relative w-full rounded-2xl border p-6 shadow-2xl',
          maxWidth,
          contentClassName
        )}
      >
        {!hideClose && (
          <button
            type="button"
            onClick={onClose}
            className="modal-shell-close absolute right-4 top-4 transition-colors"
            aria-label={closeLabel}
          >
            <X className="h-4 w-4" />
          </button>
        )}

        {title && (
          <h2 id="modal-shell-title" className="modal-shell-title text-lg font-bold">
            {title}
          </h2>
        )}
        {subtitle && (
          <p id="modal-shell-subtitle" className="modal-shell-subtitle mb-5 mt-1 text-xs">
            {subtitle}
          </p>
        )}

        {children}
      </div>
    </div>
  );
}
