import React, { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { cn } from '../../lib/utils';
import { useLanguage } from '../../contexts/LanguageContext';

export interface ModalSheetProps {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  /** 'sheet' = bottom sheet on mobile, centered modal on sm+; 'fullscreen' = full-height sheet on mobile */
  mobileVariant?: 'sheet' | 'fullscreen' | 'center';
  maxWidthClass?: string;
  dismissible?: boolean;
  initialFocusRef?: React.RefObject<HTMLElement | null>;
  headerIcon?: React.ReactNode;
  className?: string;
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export default function ModalSheet({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  mobileVariant = 'sheet',
  maxWidthClass = 'sm:max-w-lg',
  dismissible = true,
  initialFocusRef,
  headerIcon,
  className,
}: ModalSheetProps) {
  const { t } = useLanguage();
  const titleId = useId();
  const descId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;

    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    const appRoot = document.getElementById('root');
    const wasRootInert = appRoot?.hasAttribute('inert') ?? false;

    document.body.style.overflow = 'hidden';
    if (appRoot && !wasRootInert) {
      appRoot.setAttribute('inert', '');
    }

    const focusFrame = window.requestAnimationFrame(() => {
      if (initialFocusRef?.current) {
        initialFocusRef.current.focus();
      } else if (closeBtnRef.current) {
        closeBtnRef.current.focus();
      } else {
        dialogRef.current?.focus();
      }
    });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && dismissible) {
        event.preventDefault();
        event.stopPropagation();
        onCloseRef.current();
        return;
      }

      if (event.key === 'Tab' && dialogRef.current) {
        const nodes = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
        ).filter((el) => el.offsetParent !== null || el === document.activeElement);

        if (nodes.length === 0) {
          event.preventDefault();
          dialogRef.current.focus();
          return;
        }

        const first = nodes[0];
        const last = nodes[nodes.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.cancelAnimationFrame(focusFrame);
      document.body.style.overflow = previousOverflow;
      if (appRoot && !wasRootInert) {
        appRoot.removeAttribute('inert');
      }
      document.removeEventListener('keydown', handleKeyDown);
      previousFocus?.focus?.();
    };
  }, [open, dismissible, initialFocusRef]);

  if (typeof document === 'undefined') return null;

  const isSheet = mobileVariant === 'sheet';
  const isFullscreen = mobileVariant === 'fullscreen';

  return createPortal(
    <AnimatePresence>
      {open && (
        <div
          className={cn(
            'fixed inset-0 z-[1000] flex',
            isSheet && 'items-end sm:items-center justify-center sm:p-4',
            isFullscreen && 'items-end sm:items-center justify-center sm:p-4',
            mobileVariant === 'center' && 'items-center justify-center p-4',
          )}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            aria-hidden="true"
            onClick={() => {
              if (dismissible) onClose();
            }}
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
          />

          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={description ? descId : undefined}
            tabIndex={-1}
            initial={
              isSheet || isFullscreen
                ? { opacity: 0, y: 32 }
                : { opacity: 0, scale: 0.96, y: 12 }
            }
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={
              isSheet || isFullscreen
                ? { opacity: 0, y: 24 }
                : { opacity: 0, scale: 0.96, y: 12 }
            }
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className={cn(
              'relative z-10 w-full bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col outline-none overflow-hidden',
              maxWidthClass,
              isSheet && 'rounded-t-3xl sm:rounded-3xl max-h-[90dvh] pb-safe',
              isFullscreen && 'h-[94dvh] sm:h-auto sm:max-h-[90dvh] rounded-t-3xl sm:rounded-3xl pb-safe',
              mobileVariant === 'center' && 'rounded-3xl max-h-[90dvh]',
              className,
            )}
          >
            {/* Mobile drag handle visual cue for bottom sheets */}
            {(isSheet || isFullscreen) && (
              <div aria-hidden="true" className="sm:hidden pt-2.5 pb-1 flex justify-center shrink-0">
                <span className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700" />
              </div>
            )}

            <header className="flex items-start justify-between gap-3 px-5 sm:px-6 pt-3 sm:pt-5 pb-4 border-b border-slate-100 dark:border-slate-800 shrink-0">
              <div className="flex items-start gap-3 min-w-0">
                {headerIcon && <div className="shrink-0 mt-0.5">{headerIcon}</div>}
                <div className="min-w-0">
                  <h2 id={titleId} className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white leading-snug">
                    {title}
                  </h2>
                  {description && (
                    <p id={descId} className="text-sm text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                      {description}
                    </p>
                  )}
                </div>
              </div>

              {dismissible && (
                <button
                  ref={closeBtnRef}
                  type="button"
                  onClick={onClose}
                  aria-label={t('common.close')}
                  className="w-11 h-11 -mr-1 -mt-1 rounded-xl flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              )}
            </header>

            <div className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-6 py-4 sm:py-5">
              {children}
            </div>

            {footer && (
              <footer className="px-5 sm:px-6 py-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/80 shrink-0">
                {footer}
              </footer>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
