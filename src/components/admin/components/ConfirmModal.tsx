import React, { useEffect, useState } from 'react';
import { AlertTriangle, Loader2 } from 'lucide-react';
import { cn } from '../../../lib/utils';
import ModalSheet from '../../ui/ModalSheet';
import { FormField, MOBILE_INPUT_CLASS } from '../../ui/FormField';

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
    <ModalSheet
      open={open}
      onClose={() => {
        if (!loading) onCancel();
      }}
      dismissible={!loading}
      mobileVariant="sheet"
      maxWidthClass="sm:max-w-md"
      title={title}
      description={description}
      headerIcon={
        <div
          className={cn(
            'w-11 h-11 rounded-2xl flex items-center justify-center',
            tone === 'danger' && 'bg-rose-100 dark:bg-rose-950 text-rose-600 dark:text-rose-400',
            tone === 'warning' && 'bg-amber-100 dark:bg-amber-950 text-amber-600 dark:text-amber-400',
            tone === 'primary' && 'bg-teal-100 dark:bg-teal-950 text-[#0F766E] dark:text-teal-400',
          )}
        >
          <AlertTriangle className="w-5 h-5" aria-hidden="true" />
        </div>
      }
      footer={
        <div className="flex flex-col-reverse sm:flex-row gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="flex-1 min-h-11 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-sm font-bold transition-colors cursor-pointer"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={!canSubmit}
            onClick={() => onConfirm(reason.trim())}
            className={cn(
              'flex-1 min-h-11 px-4 rounded-xl text-white text-sm font-bold transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer',
              tone === 'danger' && 'bg-rose-600 hover:bg-rose-700',
              tone === 'warning' && 'bg-amber-600 hover:bg-amber-700',
              tone === 'primary' && 'bg-[#0F766E] hover:bg-[#115E59]',
            )}
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
            <span>{confirmLabel}</span>
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        {extraContent}

        {requireReason && (
          <div className="space-y-2.5">
            {reasonPresets && reasonPresets.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {reasonPresets.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setReason(preset)}
                    className="min-h-11 text-xs sm:text-sm px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-medium transition-colors cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            )}
            <FormField label={reasonLabel} required>
              {(props) => (
                <textarea
                  {...props}
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder={reasonPlaceholder}
                  className={MOBILE_INPUT_CLASS}
                />
              )}
            </FormField>
          </div>
        )}
      </div>
    </ModalSheet>
  );
}
