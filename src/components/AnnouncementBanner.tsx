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

  return (
    <div className="space-y-2 mb-5">
      {items.slice(0, 2).map((item) => (
        <div
          key={item.id}
          role="status"
          className={cn(
            'rounded-2xl border px-4 py-3 flex items-start gap-3 shadow-xs',
            item.level === 'important' && 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200',
            item.level === 'warning' && 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200',
            item.level === 'info' && 'bg-teal-50 dark:bg-teal-950/40 border-teal-200 dark:border-teal-800 text-teal-900 dark:text-teal-200',
          )}
        >
          <div className="shrink-0 mt-0.5">
            {item.level === 'important' ? (
              <Megaphone className="w-4 h-4" />
            ) : item.level === 'warning' ? (
              <AlertTriangle className="w-4 h-4" />
            ) : (
              <Info className="w-4 h-4" />
            )}
          </div>
          <div className="flex-1 min-w-0 text-xs">
            <p className="font-bold">{isEn && item.titleEn ? item.titleEn : item.title}</p>
            <p className="mt-0.5 opacity-90 leading-relaxed">{isEn && item.bodyEn ? item.bodyEn : item.body}</p>
          </div>
          <button
            type="button"
            onClick={() => item.id && dismiss(item.id)}
            className="opacity-60 hover:opacity-100 p-1 cursor-pointer"
            aria-label="Tutup pengumuman"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
