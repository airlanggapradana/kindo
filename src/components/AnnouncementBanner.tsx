import React, { useEffect, useState } from 'react';
import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { AlertTriangle, Info, Megaphone, X } from 'lucide-react';
import { db } from '../lib/firebase';
import { Announcement, UserProfile } from '../types';
import { useLanguage } from '../contexts/LanguageContext';
import { cn } from '../lib/utils';

const DISMISSED_KEY = 'kindo_dismissed_announcements';

function getDismissedIds(): string[] {
  try {
    const raw = window.localStorage.getItem(DISMISSED_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveDismissedId(id: string) {
  try {
    const next = Array.from(new Set([...getDismissedIds(), id])).slice(-50);
    window.localStorage.setItem(DISMISSED_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}

export default function AnnouncementBanner({ userProfile }: { userProfile: UserProfile }) {
  const { language } = useLanguage();
  const isEn = language === 'en';
  const [items, setItems] = useState<Announcement[]>([]);

  useEffect(() => {
    if (!userProfile || userProfile.role === 'admin') return;
    let active = true;
    getDocs(query(collection(db, 'announcements'), orderBy('createdAt', 'desc'), limit(10)))
      .then((snap) => {
        if (!active) return;
        const now = Date.now();
        const dismissed = new Set(getDismissedIds());
        const matched = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }) as Announcement)
          .filter((a) => {
            if (!a.id || a.archived || dismissed.has(a.id)) return false;
            const start = new Date(a.startsAt).getTime();
            const end = new Date(a.endsAt).getTime();
            if (Number.isFinite(start) && now < start) return false;
            if (Number.isFinite(end) && now > end) return false;
            const roles = a.audience?.roles || [];
            if (roles.length > 0 && !roles.includes(userProfile.role)) return false;
            const provs = a.audience?.provinces || [];
            if (provs.length > 0 && (!userProfile.province || !provs.includes(userProfile.province))) return false;
            return true;
          });
        setItems(matched);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [userProfile]);

  if (items.length === 0) return null;

  const dismiss = (id: string) => {
    saveDismissedId(id);
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const levelBadgeText = (level: Announcement['level']) => {
    if (level === 'important') return isEn ? 'Important' : 'Penting';
    if (level === 'warning') return isEn ? 'Warning' : 'Peringatan';
    return isEn ? 'Information' : 'Info';
  };

  return (
    <section
      aria-label={isEn ? 'Announcements' : 'Pengumuman'}
      className="space-y-2.5 mb-5"
    >
      {items.slice(0, 2).map((item) => (
        <div
          key={item.id}
          role="status"
          aria-live="polite"
          className={cn(
            'rounded-2xl border px-4 py-3.5 flex items-start gap-3 shadow-xs',
            item.level === 'important' && 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-100',
            item.level === 'warning' && 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-950 dark:text-amber-100',
            item.level === 'info' && 'bg-teal-50 dark:bg-teal-950/40 border-teal-200 dark:border-teal-800 text-teal-950 dark:text-teal-100',
          )}
        >
          <div className="shrink-0 mt-0.5" aria-hidden="true">
            {item.level === 'important' ? (
              <Megaphone className="w-5 h-5" />
            ) : item.level === 'warning' ? (
              <AlertTriangle className="w-5 h-5" />
            ) : (
              <Info className="w-5 h-5" />
            )}
          </div>
          <div className="flex-1 min-w-0 text-sm sm:text-base">
            <div className="flex flex-wrap items-center gap-2 mb-0.5">
              <span
                className={cn(
                  'inline-flex items-center px-2 py-0.5 rounded-full text-xs font-extrabold uppercase tracking-wider border',
                  item.level === 'important' && 'bg-rose-100 dark:bg-rose-900/60 border-rose-300 dark:border-rose-700 text-rose-900 dark:text-rose-100',
                  item.level === 'warning' && 'bg-amber-100 dark:bg-amber-900/60 border-amber-300 dark:border-amber-700 text-amber-950 dark:text-amber-100',
                  item.level === 'info' && 'bg-teal-100 dark:bg-teal-900/60 border-teal-300 dark:border-teal-700 text-teal-950 dark:text-teal-100',
                )}
              >
                {levelBadgeText(item.level)}
              </span>
              <p className="font-bold leading-snug break-words">
                {isEn && item.titleEn ? item.titleEn : item.title}
              </p>
            </div>
            <p className="mt-1 opacity-95 leading-relaxed break-words">
              {isEn && item.bodyEn ? item.bodyEn : item.body}
            </p>
          </div>
          <button
            type="button"
            onClick={() => item.id && dismiss(item.id)}
            className="w-11 h-11 -mr-2 -mt-1.5 flex items-center justify-center rounded-xl opacity-80 hover:opacity-100 hover:bg-black/5 dark:hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
            aria-label={isEn ? 'Dismiss announcement' : 'Tutup pengumuman'}
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
      ))}
    </section>
  );
}
