import React, { useCallback, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';
import { cn } from '../../../lib/utils';

export type ToastTone = 'success' | 'error' | 'info' | 'warning';

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  tone: ToastTone;
}

export function useAdminToast() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const pushToast = useCallback((title: string, tone: ToastTone = 'info', description?: string) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, title, description, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  return { toasts, pushToast, dismissToast };
}

export function AdminToastContainer({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="false"
      className="fixed inset-x-4 bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] sm:left-auto sm:right-6 sm:bottom-6 z-[60] flex flex-col gap-3 sm:max-w-sm sm:w-full pointer-events-none"
    >
      <AnimatePresence>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            role={toast.tone === 'error' ? 'alert' : 'status'}
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            className={cn(
              'pointer-events-auto rounded-2xl p-3.5 sm:p-4 shadow-2xl border flex items-start gap-3 text-white',
              toast.tone === 'success' && 'bg-[#16382c] border-emerald-500/30',
              toast.tone === 'error' && 'bg-rose-950 border-rose-500/40',
              toast.tone === 'warning' && 'bg-amber-950 border-amber-500/40',
              toast.tone === 'info' && 'bg-[#263c32] border-white/15',
            )}
          >
            <div
              className={cn(
                'w-9 h-9 rounded-full flex items-center justify-center shrink-0',
                toast.tone === 'success' && 'bg-emerald-500/20 text-emerald-300',
                toast.tone === 'error' && 'bg-rose-500/20 text-rose-300',
                toast.tone === 'warning' && 'bg-amber-500/20 text-amber-300',
                toast.tone === 'info' && 'bg-teal-500/20 text-teal-300',
              )}
            >
              {toast.tone === 'success' && <CheckCircle2 className="w-5 h-5" aria-hidden="true" />}
              {(toast.tone === 'error' || toast.tone === 'warning') && <AlertTriangle className="w-5 h-5" aria-hidden="true" />}
              {toast.tone === 'info' && <Info className="w-5 h-5" aria-hidden="true" />}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold leading-snug">{toast.title}</p>
              {toast.description && (
                <p className="text-xs sm:text-sm text-white/85 mt-1 leading-relaxed break-words">{toast.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="w-11 h-11 -mr-1.5 -mt-1.5 rounded-xl flex items-center justify-center text-white/75 hover:text-white hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
              aria-label="Tutup notifikasi"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
