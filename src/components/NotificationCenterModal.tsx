import React, { useEffect, useMemo, useState } from 'react';
import { collection, doc, getDocs, query, updateDoc, where } from 'firebase/firestore';
import {
  Bell,
  BellOff,
  BellRing,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Loader2,
  MessageSquare,
  ShieldCheck,
} from 'lucide-react';
import { db } from '../lib/firebase';
import { cn } from '../lib/utils';
import {
  buildSmartReminders,
  DEFAULT_NOTIFICATION_PREFS,
  dispatchLocalNotification,
  requestPushNotificationOptIn,
  type SmartReminder,
} from '../lib/reminders';
import { useLanguage } from '../contexts/LanguageContext';
import type {
  ChildProfile,
  ConsultationAppointment,
  ImmunizationRecord,
  NotificationPreferences,
  QuestionnaireResult,
  UserProfile,
} from '../types';
import ModalSheet from './ui/ModalSheet';
import { LiveStatusBanner } from './ui/LiveStatus';

interface NotificationCenterModalProps {
  open: boolean;
  onClose: () => void;
  userProfile: UserProfile;
  childProfiles: ChildProfile[];
  unreadCount: number;
  onNavigateTarget: (target: 'dashboard' | 'immunization' | 'chat', childId?: string) => void;
}

export default function NotificationCenterModal({
  open,
  onClose,
  userProfile,
  childProfiles,
  unreadCount,
  onNavigateTarget,
}: NotificationCenterModalProps) {
  const { language } = useLanguage();
  const isEn = language === 'en';

  const [loading, setLoading] = useState(false);
  const [screenings, setScreenings] = useState<QuestionnaireResult[]>([]);
  const [immunizations, setImmunizations] = useState<ImmunizationRecord[]>([]);
  const [appointments, setAppointments] = useState<ConsultationAppointment[]>([]);

  const [prefs, setPrefs] = useState<NotificationPreferences>({
    ...DEFAULT_NOTIFICATION_PREFS,
    ...(userProfile.notificationPrefs || {}),
  });
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ tone: 'success' | 'info' | 'error'; text: string } | null>(null);

  useEffect(() => {
    setPrefs({
      ...DEFAULT_NOTIFICATION_PREFS,
      ...(userProfile.notificationPrefs || {}),
    });
  }, [userProfile.notificationPrefs]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setStatusMsg(null);

    const load = async () => {
      try {
        if (userProfile.role === 'orang_tua') {
          const [resSnap, immSnap, apptSnap] = await Promise.all([
            getDocs(query(collection(db, 'questionnaireResults'), where('userId', '==', userProfile.uid))).catch(() => null),
            getDocs(query(collection(db, 'childImmunizations'), where('userId', '==', userProfile.uid))).catch(() => null),
            getDocs(query(collection(db, 'appointments'), where('parentId', '==', userProfile.uid))).catch(() => null),
          ]);
          if (cancelled) return;
          setScreenings(
            (resSnap?.docs || []).map((d) => {
              const data = d.data();
              return {
                id: d.id,
                ...data,
                createdAt: data.createdAt?.toDate
                  ? data.createdAt.toDate().toISOString()
                  : typeof data.createdAt === 'string'
                    ? data.createdAt
                    : new Date().toISOString(),
              } as QuestionnaireResult;
            }),
          );
          setImmunizations((immSnap?.docs || []).map((d) => ({ id: d.id, ...d.data() }) as ImmunizationRecord));
          setAppointments((apptSnap?.docs || []).map((d) => ({ id: d.id, ...d.data() }) as ConsultationAppointment));
        } else if (userProfile.role === 'nakes') {
          const apptSnap = await getDocs(
            query(collection(db, 'appointments'), where('nakesId', '==', userProfile.uid)),
          ).catch(() => null);
          if (!cancelled) {
            setAppointments((apptSnap?.docs || []).map((d) => ({ id: d.id, ...d.data() }) as ConsultationAppointment));
          }
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [open, userProfile.uid, userProfile.role]);

  const reminders = useMemo<SmartReminder[]>(
    () =>
      buildSmartReminders({
        children: childProfiles,
        screenings,
        immunizations,
        appointments,
        unreadMessagesCount: unreadCount,
        prefs,
      }),
    [childProfiles, screenings, immunizations, appointments, unreadCount, prefs],
  );

  const persistPrefs = async (nextPrefs: NotificationPreferences) => {
    setPrefs(nextPrefs);
    setSavingPrefs(true);
    try {
      await updateDoc(doc(db, 'users', userProfile.uid), {
        notificationPrefs: {
          ...nextPrefs,
          updatedAt: new Date().toISOString(),
        },
      });
    } catch {
      // keep local state
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleEnablePush = async () => {
    setStatusMsg(null);
    const result = await requestPushNotificationOptIn();
    if (result.permission === 'unsupported') {
      setStatusMsg({
        tone: 'info',
        text: isEn
          ? 'Browser push notifications are not supported on this device; in-app reminders remain active.'
          : 'Notifikasi push browser tidak didukung di perangkat ini; pengingat dalam aplikasi tetap aktif.',
      });
      return;
    }
    if (result.permission !== 'granted') {
      setStatusMsg({
        tone: 'error',
        text: isEn
          ? 'Notification permission was denied. Enable notifications in browser site settings to receive push alerts.'
          : 'Izin notifikasi ditolak. Aktifkan izin notifikasi pada pengaturan situs browser Anda.',
      });
      return;
    }
    const nextPrefs: NotificationPreferences = {
      ...prefs,
      enabled: true,
      ...(result.fcmToken ? { fcmToken: result.fcmToken } : {}),
    };
    await persistPrefs(nextPrefs);
    await dispatchLocalNotification(
      isEn ? 'KINDO Reminders Enabled' : 'Pengingat KINDO Aktif',
      isEn
        ? 'You will receive reminders for KPSP screenings, vaccines, and clinician messages.'
        : 'Anda akan menerima pengingat jadwal KPSP, imunisasi, dan pesan tenaga kesehatan.',
    );
    setStatusMsg({
      tone: 'success',
      text: result.fcmToken
        ? isEn
          ? 'Push notifications & FCM token registered successfully.'
          : 'Notifikasi push & token FCM berhasil diaktifkan.'
        : isEn
          ? 'Browser notifications enabled successfully.'
          : 'Notifikasi browser berhasil diaktifkan.',
    });
  };

  const handleDisablePush = async () => {
    await persistPrefs({ ...prefs, enabled: false });
    setStatusMsg({
      tone: 'info',
      text: isEn ? 'Push notifications paused.' : 'Notifikasi push dijeda.',
    });
  };

  const categoryIcon = (cat: SmartReminder['category']) => {
    if (cat === 'kpsp') return ClipboardList;
    if (cat === 'immunization') return ShieldCheck;
    if (cat === 'appointment') return Calendar;
    return MessageSquare;
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      mobileVariant="sheet"
      maxWidthClass="sm:max-w-xl"
      title={
        <span className="inline-flex items-center gap-2">
          <BellRing className="w-5 h-5 text-[#0F766E] dark:text-[#5EEAD4]" aria-hidden="true" />
          <span>{isEn ? 'Reminders & Notifications' : 'Pusat Pengingat & Notifikasi'}</span>
        </span>
      }
      description={
        isEn
          ? 'Stay on top of 3-month KPSP screenings, 2-week re-checks, immunizations, and Nakes replies.'
          : 'Pantau jadwal skrining KPSP 3 bulanan, evaluasi ulang 2 minggu, imunisasi, dan pesan Nakes.'
      }
    >
      <div className="space-y-5">
        {statusMsg && <LiveStatusBanner tone={statusMsg.tone}>{statusMsg.text}</LiveStatusBanner>}

        {/* Opt-in Push Controls */}
        <div className="p-4 rounded-2xl bg-[#F0FDFA] dark:bg-teal-950/35 border border-[#CCFBF1] dark:border-teal-800/70 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#0F766E] text-white flex items-center justify-center shrink-0">
                {prefs.enabled ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
              </div>
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  {isEn ? 'Browser & Push Notifications' : 'Notifikasi Push Browser (Opt-In)'}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {prefs.enabled
                    ? isEn
                      ? 'Active — reminders enabled with your consent'
                      : 'Aktif — pengingat diizinkan sesuai preferensi Anda'
                    : isEn
                      ? 'Disabled — click to enable scheduled reminders'
                      : 'Belum aktif — aktifkan agar jadwal penting tidak terlewat'}
                </p>
              </div>
            </div>

            {prefs.enabled ? (
              <button
                type="button"
                disabled={savingPrefs}
                onClick={() => void handleDisablePush()}
                className="min-h-10 px-3.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 cursor-pointer"
              >
                {isEn ? 'Turn Off' : 'Nonaktifkan'}
              </button>
            ) : (
              <button
                type="button"
                disabled={savingPrefs}
                onClick={() => void handleEnablePush()}
                className="min-h-10 px-4 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-bold cursor-pointer"
              >
                {isEn ? 'Enable Notifications' : 'Aktifkan Notifikasi'}
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-teal-200/70 dark:border-teal-800/60 text-xs">
            {(
              [
                ['kpspReminders', isEn ? 'KPSP Schedules' : 'Jadwal KPSP'],
                ['immunizationReminders', isEn ? 'Immunization & Vit A' : 'Imunisasi & Vit A'],
                ['chatAlerts', isEn ? 'Nakes Messages' : 'Pesan Nakes'],
                ['appointmentReminders', isEn ? 'Appointments' : 'Janji Konsultasi'],
              ] as const
            ).map(([field, label]) => (
              <label key={field} className="inline-flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prefs[field]}
                  onChange={(e) => void persistPrefs({ ...prefs, [field]: e.target.checked })}
                  className="w-4 h-4 accent-[#0F766E] rounded"
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </div>

        {/* Active Reminders Feed */}
        <div className="space-y-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            {isEn ? `Active Reminders (${reminders.length})` : `Pengingat Aktif (${reminders.length})`}
          </h3>

          {loading ? (
            <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin text-[#0F766E]" />
              <span>{isEn ? 'Checking schedules...' : 'Memeriksa jadwal pengingat...'}</span>
            </div>
          ) : reminders.length === 0 ? (
            <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/70 text-center space-y-1.5">
              <CheckCircle2 className="w-6 h-6 mx-auto text-emerald-500" />
              <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                {isEn ? 'All caught up!' : 'Semua jadwal terpantau baik!'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isEn ? 'No urgent or overdue reminders right now.' : 'Tidak ada jadwal yang terlewat atau mendesak saat ini.'}
              </p>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[320px] overflow-y-auto pr-1">
              {reminders.map((rem) => {
                const Icon = categoryIcon(rem.category);
                return (
                  <button
                    key={rem.id}
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigateTarget(rem.actionTarget, rem.childId);
                    }}
                    className={cn(
                      'w-full p-3.5 rounded-2xl border text-left flex items-start gap-3 transition-colors cursor-pointer',
                      rem.priority === 'urgent'
                        ? 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900/70 hover:bg-rose-50'
                        : rem.priority === 'soon'
                          ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900/70 hover:bg-amber-50'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:bg-slate-50',
                    )}
                  >
                    <div
                      className={cn(
                        'w-9 h-9 rounded-xl flex items-center justify-center shrink-0',
                        rem.priority === 'urgent'
                          ? 'bg-rose-600 text-white'
                          : rem.priority === 'soon'
                            ? 'bg-amber-500 text-white'
                            : 'bg-[#0F766E] text-white',
                      )}
                    >
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-snug">
                        {isEn ? rem.titleEn : rem.titleId}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                        {isEn ? rem.bodyEn : rem.bodyId}
                      </p>
                      {rem.dueDate && (
                        <p className="text-[11px] font-semibold text-slate-500 mt-1">
                          {isEn ? 'Target date: ' : 'Target tanggal: '}
                          {rem.dueDate}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </ModalSheet>
  );
}
