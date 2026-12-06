import React, { useEffect, useRef, useState } from 'react';
import { MoveHorizontal } from 'lucide-react';
import { cn } from '../../lib/utils';
import { useLanguage } from '../../contexts/LanguageContext';

interface ResponsiveTableProps {
  ariaLabel: string;
  children: React.ReactNode;
  /** Optional stacked card view rendered below md (768px) per KD-6 hybrid pattern */
  mobileCards?: React.ReactNode;
  className?: string;
}

export default function ResponsiveTable({
  ariaLabel,
  children,
  mobileCards,
  className,
}: ResponsiveTableProps) {
  const { language } = useLanguage();
  const isEn = language === 'en';
  const scrollRef = useRef<HTMLDivElement>(null);
  const [hasOverflow, setHasOverflow] = useState(false);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const check = () => {
      setHasOverflow(el.scrollWidth > el.clientWidth + 4);
    };
    check();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(check) : null;
    ro?.observe(el);
    window.addEventListener('resize', check);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', check);
    };
  }, [children]);

  return (
    <div className={cn('space-y-2', className)}>
      {mobileCards && <div className="md:hidden space-y-3">{mobileCards}</div>}

      <div className={cn(mobileCards && 'hidden md:block')}>
        {hasOverflow && (
          <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 mb-2 md:hidden">
            <MoveHorizontal className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>
              {isEn
                ? 'Swipe horizontally to see all table columns'
                : 'Geser tabel ke samping untuk melihat seluruh kolom'}
            </span>
          </p>
        )}
        <div
          ref={scrollRef}
          role="region"
          aria-label={ariaLabel}
          tabIndex={0}
          className="overflow-x-auto rounded-2xl border border-slate-100 dark:border-slate-800 focus-visible:ring-2 focus-visible:ring-[#0F766E] dark:focus-visible:ring-[#5EEAD4]"
        >
          {children}
        </div>
      </div>
    </div>
  );
}
