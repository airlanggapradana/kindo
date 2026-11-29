import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, Loader2, X } from 'lucide-react';
import { cn } from '../../../lib/utils';

export interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'warning' | 'primary';
  requireReason?: boolean;
  reasonLabel?: string;
  reasonPlaceholder?: string;
  reasonPresets?: string[];
  loading?: boolean;
  onCancel: () => void;
  onConfirm: (reason: string) => void | Promise<void>;
  extraContent?: React.ReactNode;
}

export default function ConfirmModal({
  open,
  title,
  description,
  confirmLabel = 'Konfirmasi',
  cancelLabel = 'Batal',
  tone = 'primary',
  requireReason = false,
  reasonLabel = 'Alasan (Wajib)',
  reasonPlaceholder = 'Tuliskan alasan tindakan ini...',
  reasonPresets,
  loading = false,
  onCancel,
  onConfirm,
  extraContent,
}: ConfirmModalProps) {
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (open) setReason('');
  }, [open]);

  const canSubmit = !loading && (!requireReason || reason.trim().length > 0);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-sm">
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            className="bg-white dark:bg-slate-900 rounded-[28px] p-6 sm:p-7 max-w-md w-full shadow-2xl border border-slate-200 dark:border-slate-800 relative"
          >
            <button
              type="button"
              onClick={onCancel}
              disabled={loading}
              className="absolute top-5 right-5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-start gap-3.5 mb-4">
              <div
                className={cn(
                  'w-11 h-11 rounded-2xl flex items-center justify-center shrink-0',
                  tone === 'danger' && 'bg-rose-100 dark:bg-rose-950 text-rose-600 dark:text-rose-400',
                  tone === 'warning' && 'bg-amber-100 dark:bg-amber-950 text-amber-600 dark:text-amber-400',
                  tone === 'primary' && 'bg-teal-100 dark:bg-teal-950 text-[#0F766E] dark:text-teal-400',
                )}
              >
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="pr-6">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white leading-snug">{title}</h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">{description}</p>
              </div>
            </div>

            {extraContent && <div className="mb-4">{extraContent}</div>}

            {requireReason && (
              <div className="space-y-2.5 mb-5">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  {reasonLabel}
                </label>
                {reasonPresets && reasonPresets.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {reasonPresets.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setReason(preset)}
                        className="text-xs px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                )}
                <textarea
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder={reasonPlaceholder}
                  className="w-full rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]/50"
                />
              </div>
            )}

            <div className="flex gap-3">
              <button
                type="button"
                onClick={onCancel}
                disabled={loading}
                className="flex-1 px-4 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-sm font-bold transition-colors cursor-pointer"
              >
                {cancelLabel}
              </button>
              <button
                type="button"
                disabled={!canSubmit}
                onClick={() => onConfirm(reason.trim())}
                className={cn(
                  'flex-1 px-4 py-2.5 rounded-2xl text-white text-sm font-bold transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer',
                  tone === 'danger' && 'bg-rose-600 hover:bg-rose-700',
                  tone === 'warning' && 'bg-amber-600 hover:bg-amber-700',
                  tone === 'primary' && 'bg-[#0F766E] hover:bg-[#115E59]',
                )}
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                {confirmLabel}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
