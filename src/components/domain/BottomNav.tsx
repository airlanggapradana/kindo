import React from 'react';
import { Activity, BookOpen, ClipboardCheck, Menu, MessageSquare } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { cn } from '../../lib/utils';
import { useLanguage } from '../../contexts/LanguageContext';

export type BottomNavTab = 'dashboard' | 'screening' | 'education' | 'growth' | 'chat' | 'profile' | 'menu';

interface BottomNavProps {
  currentTab: BottomNavTab | string;
  onSelectTab: (tab: BottomNavTab) => void;
  unreadCount?: number;
  userRole?: 'orang_tua' | 'nakes' | 'admin';
  inert?: boolean;
  className?: string;
}

export default function BottomNav({
  currentTab,
  onSelectTab,
  unreadCount = 0,
  userRole = 'orang_tua',
  inert = false,
  className,
}: BottomNavProps) {
  const { t } = useLanguage();
  const prefersReducedMotion = useReducedMotion();

  if (userRole === 'admin') {
    return null;
  }

  const items: Array<{
    id: BottomNavTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> =
    userRole === 'nakes'
      ? [
          { id: 'dashboard', label: t('nav.patients'), icon: Activity },
          { id: 'chat', label: t('nav.consultation'), icon: MessageSquare, badge: unreadCount },
          { id: 'menu', label: t('nav.menu'), icon: Menu },
        ]
      : [
          { id: 'dashboard', label: t('nav.home'), icon: Activity },
          { id: 'screening', label: t('nav.screening'), icon: ClipboardCheck },
          { id: 'education', label: t('nav.education'), icon: BookOpen },
          { id: 'chat', label: t('nav.consultation'), icon: MessageSquare, badge: unreadCount },
        ];

  return (
    <div className="lg:hidden fixed inset-x-0 bottom-[calc(0.75rem+env(safe-area-inset-bottom,0px))] z-40 flex justify-center px-3 sm:px-6 pointer-events-none">
      <nav
        aria-label={t('nav.mobile_label')}
        inert={inert || undefined}
        className={cn(
          'pointer-events-auto w-full max-w-[420px] rounded-full p-1.5',
          'bg-white/88 dark:bg-slate-900/88 backdrop-blur-xl backdrop-saturate-150',
          'border border-slate-200/80 dark:border-slate-700/70',
          'ring-1 ring-slate-900/[0.03] dark:ring-white/[0.05]',
          'shadow-[0_10px_30px_-6px_rgb(15,23,42,0.14),0_2px_8px_-2px_rgb(15,23,42,0.06)]',
          'dark:shadow-[0_14px_34px_-6px_rgb(2,6,23,0.7),0_2px_10px_rgb(2,6,23,0.4)]',
          className,
        )}
      >
        <div className="flex items-center gap-0.5 sm:gap-1">
          {items.map((item) => {
            const Icon = item.icon;
            const isActive = currentTab === item.id;
            const hasBadge = Boolean(item.badge && item.badge > 0);

            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => onSelectTab(item.id)}
                className={cn(
                  'relative flex flex-col items-center justify-center flex-1 min-w-0 min-h-[50px] px-1.5 py-1.5 rounded-full transition-colors duration-200 select-none touch-manipulation cursor-pointer',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] dark:focus-visible:ring-[#5EEAD4] focus-visible:ring-offset-1',
                  isActive
                    ? 'text-[#0F766E] dark:text-[#5EEAD4]'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100',
                )}
              >
                {/* Floating active pill indicator (non-color shape & border distinction) */}
                {isActive && (
                  <motion.span
                    layoutId={prefersReducedMotion ? undefined : 'kindo-floating-nav-pill'}
                    aria-hidden="true"
                    transition={{ type: 'spring', stiffness: 420, damping: 32, mass: 0.8 }}
                    className="absolute inset-0 rounded-full bg-[#F0FDFA] dark:bg-teal-400/15 ring-1 ring-[#0F766E]/20 dark:ring-[#5EEAD4]/30"
                  />
                )}

                <span className="relative z-10 flex items-center justify-center">
                  <Icon
                    aria-hidden="true"
                    className={cn(
                      'w-[19px] h-[19px] transition-transform duration-200',
                      isActive ? 'stroke-[2.3] scale-[1.04]' : 'stroke-[1.8]',
                    )}
                  />
                  {hasBadge && (
                    <>
                      <span
                        aria-hidden="true"
                        className="absolute -top-1.5 -right-2.5 min-w-4 h-4 px-1 flex items-center justify-center bg-rose-600 text-white text-[10px] font-bold leading-none rounded-full ring-2 ring-white dark:ring-slate-900 tabular-nums"
                      >
                        {item.badge! > 99 ? '99+' : item.badge}
                      </span>
                      <span className="sr-only">
                        {t('nav.unread_sr', { count: item.badge! })}
                      </span>
                    </>
                  )}
                </span>

                <span
                  className={cn(
                    'relative z-10 text-[10.5px] sm:text-[11px] leading-tight mt-0.5 text-center max-w-full truncate tracking-[-0.01em]',
                    isActive ? 'font-bold' : 'font-medium',
                  )}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
