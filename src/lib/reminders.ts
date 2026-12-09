import { addDays, differenceInCalendarDays } from 'date-fns';
import { computeChildAgeInMonths } from './childAge';
import {
  IMMUNIZATION_SCHEDULE,
  summarizeImmunizationProgress,
} from '../data/immunizationSchedule';
import type {
  ChildProfile,
  ConsultationAppointment,
  ImmunizationRecord,
  NotificationPreferences,
  QuestionnaireResult,
} from '../types';

export type ReminderPriority = 'urgent' | 'soon' | 'info';
export type ReminderCategory = 'kpsp' | 'immunization' | 'chat' | 'appointment';

export interface SmartReminder {
  id: string;
  category: ReminderCategory;
  priority: ReminderPriority;
  titleId: string;
  titleEn: string;
  bodyId: string;
  bodyEn: string;
  dueDate?: string;
  childId?: string;
  actionTarget: 'dashboard' | 'immunization' | 'chat';
}

export const DEFAULT_NOTIFICATION_PREFS: NotificationPreferences = {
  enabled: false,
  kpspReminders: true,
  immunizationReminders: true,
  chatAlerts: true,
  appointmentReminders: true,
};

/**
 * Evaluates personalized reminders across KPSP schedules (including 14-day
 * re-screening for "Meragukan" results), immunization/Vitamin A windows,
 * unread Nakes messages, and confirmed upcoming appointments.
 */
export function buildSmartReminders(params: {
  children: ChildProfile[];
  screenings: QuestionnaireResult[];
  immunizations: ImmunizationRecord[];
  appointments?: ConsultationAppointment[];
  unreadMessagesCount?: number;
  prefs?: NotificationPreferences;
  now?: Date;
}): SmartReminder[] {
  const now = params.now ?? new Date();
  const prefs = { ...DEFAULT_NOTIFICATION_PREFS, ...(params.prefs || {}) };
  const reminders: SmartReminder[] = [];

  // 1. Unread Nakes messages
  if (prefs.chatAlerts && (params.unreadMessagesCount || 0) > 0) {
    const cnt = params.unreadMessagesCount!;
    reminders.push({
      id: 'rem_unread_chat',
      category: 'chat',
      priority: 'urgent',
      titleId: `${cnt} Pesan Baru dari Tenaga Kesehatan`,
      titleEn: `${cnt} Unread Health Worker Message${cnt > 1 ? 's' : ''}`,
      bodyId: 'Buka ruang Konsultasi Nakes untuk membaca arahan klinis terbaru.',
      bodyEn: 'Open Health Worker Consultation to read the latest clinical guidance.',
      actionTarget: 'chat',
    });
  }

  // 2. Per-child KPSP & Immunization reminders
  for (const child of params.children) {
    if (!child.id) continue;
    const ageMonths = computeChildAgeInMonths(child, now);

    if (prefs.kpspReminders) {
      const childScreenings = params.screenings
        .filter((s) => s.profileId === child.id)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

      const latest = childScreenings[0];
      if (!latest) {
        if (ageMonths >= 3) {
          reminders.push({
            id: `rem_kpsp_first_${child.id}`,
            category: 'kpsp',
            priority: 'soon',
            titleId: `Skrining KPSP Awal untuk ${child.name}`,
            titleEn: `Initial KPSP Screening for ${child.name}`,
            bodyId: `${child.name} sudah berusia ${ageMonths} bulan. Lakukan skrining KPSP pertama untuk memantau 4 aspek perkembangannya.`,
            bodyEn: `${child.name} is ${ageMonths} months old. Complete the first KPSP screening to track all 4 developmental domains.`,
            childId: child.id,
            actionTarget: 'dashboard',
          });
        }
      } else {
        const lastDate = new Date(latest.createdAt);
        if (!Number.isNaN(lastDate.getTime())) {
          if (latest.totalScore < 7) {
            reminders.push({
              id: `rem_kpsp_dev_${child.id}`,
              category: 'kpsp',
              priority: 'urgent',
              titleId: `Tindak Lanjut KPSP ${child.name} (Skor ${latest.totalScore}/10)`,
              titleEn: `KPSP Follow-Up Needed for ${child.name} (${latest.totalScore}/10)`,
              bodyId: 'Hasil skrining terakhir menunjukkan indikasi Penyimpangan. Segera konsultasikan dengan Nakes atau Puskesmas.',
              bodyEn: 'The latest screening indicated possible Deviation. Please follow up promptly with your health worker or Puskesmas.',
              childId: child.id,
              actionTarget: 'chat',
            });
          } else if (latest.totalScore <= 8) {
            // 14-day re-screening rule for Meragukan
            const dueDate = addDays(lastDate, 14);
            const daysLeft = differenceInCalendarDays(dueDate, now);
            if (daysLeft <= 3) {
              reminders.push({
                id: `rem_kpsp_rescreen_${child.id}`,
                category: 'kpsp',
                priority: daysLeft <= 0 ? 'urgent' : 'soon',
                titleId:
                  daysLeft <= 0
                    ? `Waktunya Skrining Ulang KPSP ${child.name}`
                    : `Skrining Ulang KPSP ${child.name} dalam ${daysLeft} Hari`,
                titleEn:
                  daysLeft <= 0
                    ? `Time to Re-Screen ${child.name} (KPSP)`
                    : `KPSP Re-Screening for ${child.name} in ${daysLeft} Days`,
                bodyId: 'Hasil sebelumnya Meragukan (7–8/10). Evaluasi ulang setelah 2 minggu stimulasi intensif.',
                bodyEn: 'Previous score was Doubtful (7–8/10). Re-evaluate after 2 weeks of focused stimulation.',
                dueDate: dueDate.toISOString().slice(0, 10),
                childId: child.id,
                actionTarget: 'dashboard',
              });
            }
          } else {
            // 90-day routine interval for Sesuai
            const nextDue = addDays(lastDate, 90);
            const daysLeft = differenceInCalendarDays(nextDue, now);
            if (daysLeft <= 7) {
              reminders.push({
                id: `rem_kpsp_routine_${child.id}`,
                category: 'kpsp',
                priority: daysLeft <= 0 ? 'soon' : 'info',
                titleId:
                  daysLeft <= 0
                    ? `Jadwal Skrining Berkala KPSP ${child.name}`
                    : `Skrining Berkala ${child.name} dalam ${daysLeft} Hari`,
                titleEn:
                  daysLeft <= 0
                    ? `Routine KPSP Screening Due for ${child.name}`
                    : `Routine KPSP for ${child.name} in ${daysLeft} Days`,
                bodyId: 'Sudah mendekati interval 3 bulanan pemantauan perkembangan KPSP.',
                bodyEn: 'Approaching the 3-month routine KPSP developmental check interval.',
                dueDate: nextDue.toISOString().slice(0, 10),
                childId: child.id,
                actionTarget: 'dashboard',
              });
            }
          }
        }
      }
    }

    if (prefs.immunizationReminders) {
      const childImm = params.immunizations.filter((i) => i.profileId === child.id);
      const map = new Map(childImm.map((r) => [r.vaccineCode, r]));
      const summary = summarizeImmunizationProgress(ageMonths, map, IMMUNIZATION_SCHEDULE);
      if (summary.overdue > 0 || summary.dueNow > 0) {
        reminders.push({
          id: `rem_imm_${child.id}`,
          category: 'immunization',
          priority: summary.overdue > 0 ? 'urgent' : 'soon',
          titleId: `Jadwal Imunisasi & Vitamin A ${child.name}`,
          titleEn: `Immunization & Vitamin A Due for ${child.name}`,
          bodyId:
            summary.overdue > 0
              ? `${summary.overdue} jadwal perlu kejar dan ${summary.dueNow} jadwal aktif bulan ini.`
              : `${summary.dueNow} jadwal imunisasi/suplemen sesuai usia anak bulan ini.`,
          bodyEn:
            summary.overdue > 0
              ? `${summary.overdue} catch-up item(s) and ${summary.dueNow} item(s) due this month.`
              : `${summary.dueNow} vaccine/supplement item(s) due for your child’s current age.`,
          childId: child.id,
          actionTarget: 'immunization',
        });
      }
    }
  }

  // 3. Upcoming confirmed consultation appointments (within 3 days)
  if (prefs.appointmentReminders && params.appointments?.length) {
    for (const appt of params.appointments) {
      if (appt.status !== 'confirmed') continue;
      const apptDate = new Date(`${appt.scheduledDate}T00:00:00`);
      if (Number.isNaN(apptDate.getTime())) continue;
      const diff = differenceInCalendarDays(apptDate, now);
      if (diff >= 0 && diff <= 3) {
        reminders.push({
          id: `rem_appt_${appt.id}`,
          category: 'appointment',
          priority: diff === 0 ? 'urgent' : 'soon',
          titleId:
            diff === 0
              ? `Konsultasi Hari Ini pukul ${appt.timeSlot} WIB`
              : `Jadwal Konsultasi ${appt.scheduledDate} (${appt.timeSlot} WIB)`,
          titleEn:
            diff === 0
              ? `Consultation Today at ${appt.timeSlot} WIB`
              : `Scheduled Consultation on ${appt.scheduledDate} (${appt.timeSlot} WIB)`,
          bodyId: `${appt.nakesName || 'Nakes Pendamping'} — ${appt.topic}`,
          bodyEn: `${appt.nakesName || 'Health Worker'} — ${appt.topic}`,
          dueDate: appt.scheduledDate,
          actionTarget: 'chat',
        });
      }
    }
  }

  const order: Record<ReminderPriority, number> = { urgent: 0, soon: 1, info: 2 };
  return reminders.sort((a, b) => order[a.priority] - order[b.priority]);
}

/**
 * Requests browser Notification permission and attempts optional FCM token retrieval
 * when `VITE_FIREBASE_VAPID_KEY` is configured.
 */
export async function requestPushNotificationOptIn(): Promise<{
  permission: NotificationPermission | 'unsupported';
  fcmToken?: string;
}> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return { permission: 'unsupported' };
  }
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    return { permission };
  }

  const vapidKey = (import.meta as any).env?.VITE_FIREBASE_VAPID_KEY as string | undefined;
  if (vapidKey?.trim() && 'serviceWorker' in navigator) {
    try {
      const [{ getMessaging, getToken, isSupported }, { app }] = await Promise.all([
        import('firebase/messaging'),
        import('./firebase'),
      ]);
      if (await isSupported()) {
        const reg = await navigator.serviceWorker.ready;
        const messaging = getMessaging(app);
        const token = await getToken(messaging, {
          vapidKey: vapidKey.trim(),
          serviceWorkerRegistration: reg,
        });
        if (token) return { permission, fcmToken: token };
      }
    } catch {
      // Browser notifications still work cleanly even if FCM VAPID isn't active yet
    }
  }

  return { permission };
}

export async function dispatchLocalNotification(title: string, body: string, url = '/'): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'granted') {
    return false;
  }
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && reg.showNotification) {
        await reg.showNotification(title, {
          body,
          icon: 'https://res.cloudinary.com/airlanggapradana/image/upload/w_192,h_192,c_fit/v1793887621/Smiling_Child_Growth_Healthcare_Logo_bwwi6q.png',
          data: { url },
          tag: 'kindo-reminder',
        });
        return true;
      }
    }
    new Notification(title, { body });
    return true;
  } catch {
    return false;
  }
}
