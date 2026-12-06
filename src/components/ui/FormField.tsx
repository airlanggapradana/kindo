import React, { useId, useState } from 'react';
import { AlertCircle, Eye, EyeOff } from 'lucide-react';
import { cn } from '../../lib/utils';
import { useLanguage } from '../../contexts/LanguageContext';

export const MOBILE_INPUT_CLASS =
  'w-full min-h-12 px-4 py-2.5 bg-white dark:bg-slate-900 border border-[#7C8BA1] dark:border-[#5B6F92] focus:border-[#0F766E] dark:focus:border-[#5EEAD4] focus:ring-2 focus:ring-[#99F6E4]/60 dark:focus:ring-teal-500/30 rounded-xl outline-none transition-colors text-base text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 disabled:opacity-55 disabled:cursor-not-allowed';

interface FormFieldProps {
  label: React.ReactNode;
  htmlFor?: string;
  hint?: React.ReactNode;
  error?: string;
  required?: boolean;
  children: (fieldProps: {
    id: string;
    'aria-describedby'?: string;
    'aria-invalid'?: boolean;
  }) => React.ReactNode;
  className?: string;
}

export function FormField({
  label,
  htmlFor,
  hint,
  error,
  required,
  children,
  className,
}: FormFieldProps) {
  const autoId = useId();
  const id = htmlFor || autoId;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ') || undefined;

  return (
    <div className={cn('space-y-1.5', className)}>
      <label
        htmlFor={id}
        className="block text-sm font-semibold text-slate-800 dark:text-slate-200"
      >
        {label}
        {required && <span aria-hidden="true" className="text-rose-600 dark:text-rose-400 ml-0.5">*</span>}
      </label>

      {children({
        id,
        'aria-describedby': describedBy,
        'aria-invalid': error ? true : undefined,
      })}

      {hint && !error && (
        <p id={hintId} className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          {hint}
        </p>
      )}

      {error && (
        <p
          id={errorId}
          role="alert"
          className="text-xs sm:text-sm font-semibold text-[#B91C1C] dark:text-rose-300 flex items-start gap-1.5 leading-snug pt-0.5"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}

interface PasswordInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  id: string;
}

export function PasswordInput({ id, className, ...rest }: PasswordInputProps) {
  const { language } = useLanguage();
  const isEn = language === 'en';
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <input
        {...rest}
        id={id}
        type={visible ? 'text' : 'password'}
        className={cn(MOBILE_INPUT_CLASS, 'pr-12', className)}
      />
      <button
        type="button"
        onClick={() => setVisible((prev) => !prev)}
        aria-pressed={visible}
        aria-label={
          visible
            ? isEn
              ? 'Hide password'
              : 'Sembunyikan kata sandi'
            : isEn
              ? 'Show password'
              : 'Tampilkan kata sandi'
        }
        className="absolute right-1 top-1/2 -translate-y-1/2 w-11 h-11 rounded-xl flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
      >
        {visible ? (
          <EyeOff className="w-5 h-5" aria-hidden="true" />
        ) : (
          <Eye className="w-5 h-5" aria-hidden="true" />
        )}
      </button>
    </div>
  );
}
