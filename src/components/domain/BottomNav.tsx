import React from 'react';
import { Activity, BookOpen, ClipboardCheck, Menu, MessageSquare } from 'lucide-react';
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
    <nav
      aria-label={t('nav.mobile_label')}
      inert={inert || undefined}
      className={cn(
        'lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 px-1.5 pb-safe shadow-lg',
        className,
      )}
    >
      <div className="flex items-stretch justify-around min-h-16">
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
                'relative flex flex-col items-center justify-center flex-1 min-h-[48px] min-w-[48px] px-1.5 py-1.5 rounded-xl transition-colors select-none touch-manipulation cursor-pointer',
                isActive
                  ? 'text-[#0F766E] dark:text-[#5EEAD4] font-bold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 font-medium',
              )}
            >
              {/* Non-color active indicator bar */}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 inset-x-3 mx-auto max-w-10 h-1 bg-[#0F766E] dark:bg-[#5EEAD4] rounded-b-full"
                />
              )}

              <div
                className={cn(
                  'relative flex items-center justify-center px-3 py-0.5 rounded-full transition-colors',
                  isActive && 'bg-[#F0FDFA] dark:bg-teal-950/60',
                )}
              >
                <Icon
                  aria-hidden="true"
                  className={cn('w-5 h-5', isActive ? 'stroke-[2.5]' : 'stroke-[1.9]')}
                />
                {hasBadge && (
                  <>
                    <span
                      aria-hidden="true"
                      className="absolute -top-1 -right-1 bg-rose-600 text-white text-[10px] font-extrabold px-1.5 py-0.5 leading-none rounded-full ring-2 ring-white dark:ring-slate-900 tabular-nums"
                    >
                      {item.badge! > 99 ? '99+' : item.badge}
                    </span>
                    <span className="sr-only">
                      {t('nav.unread_sr', { count: item.badge! })}
                    </span>
                  </>
                )}
              </div>

              <span
                className={cn(
                  'text-[11px] sm:text-xs leading-tight mt-0.5 text-center max-w-full truncate',
                  isActive ? 'font-bold underline decoration-2 underline-offset-4 decoration-[#0F766E]/40 dark:decoration-[#5EEAD4]/40' : 'font-medium',
                )}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
