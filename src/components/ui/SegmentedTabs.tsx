import React, { useRef } from 'react';
import { cn } from '../../lib/utils';

export interface SegmentedTabItem<T extends string = string> {
  id: T;
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
  badge?: number | string;
  accentClass?: string;
}

interface SegmentedTabsProps<T extends string = string> {
  items: SegmentedTabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  /** 'tabs' uses role="tablist"/"tab" with arrow-key roving; 'group' uses aria-pressed toggle buttons */
  mode?: 'tabs' | 'group';
  wrap?: boolean;
  className?: string;
}

export default function SegmentedTabs<T extends string = string>({
  items,
  value,
  onChange,
  ariaLabel,
  mode = 'tabs',
  wrap = false,
  className,
}: SegmentedTabsProps<T>) {
  const containerRef = useRef<HTMLDivElement>(null);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (mode !== 'tabs' || items.length === 0) return;
    let nextIndex = -1;
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % items.length;
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + items.length) % items.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = items.length - 1;

    if (nextIndex >= 0) {
      event.preventDefault();
      const nextItem = items[nextIndex];
      onChange(nextItem.id);
      const buttons = containerRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
      buttons?.[nextIndex]?.focus();
    }
  };

  return (
    <div
      ref={containerRef}
      role={mode === 'tabs' ? 'tablist' : 'group'}
      aria-label={ariaLabel}
      className={cn(
        'flex items-center gap-1.5 p-1 bg-slate-100/90 dark:bg-slate-800/90 rounded-2xl',
        wrap ? 'flex-wrap' : 'overflow-x-auto no-scrollbar max-w-full',
        className,
      )}
    >
      {items.map((item, idx) => {
        const Icon = item.icon;
        const active = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            role={mode === 'tabs' ? 'tab' : undefined}
            aria-selected={mode === 'tabs' ? active : undefined}
            aria-pressed={mode === 'group' ? active : undefined}
            tabIndex={mode === 'tabs' ? (active ? 0 : -1) : 0}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            onClick={() => onChange(item.id)}
            className={cn(
              'min-h-11 px-3.5 py-2 rounded-xl text-xs sm:text-sm transition-all inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer border',
              active
                ? cn(
                    'bg-white dark:bg-slate-900 text-[#0F766E] dark:text-[#5EEAD4] font-bold shadow-xs border-[#0F766E]/30 dark:border-[#5EEAD4]/40',
                    item.accentClass,
                  )
                : 'border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white font-semibold',
            )}
          >
            {Icon && <Icon aria-hidden="true" className="w-4 h-4 shrink-0" />}
            <span>{item.label}</span>
            {item.badge !== undefined && item.badge !== 0 && (
              <span
                className={cn(
                  'px-1.5 py-0.5 rounded-full text-[11px] font-extrabold tabular-nums leading-none',
                  active
                    ? 'bg-[#0F766E]/15 text-[#0F766E] dark:bg-teal-400/20 dark:text-teal-200'
                    : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200',
                )}
              >
                {item.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
