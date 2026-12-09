import type { AppointmentStatus, PracticeSchedule } from '../types';

export const DAY_OPTIONS = [
  { key: 'Sen', labelId: 'Senin', labelEn: 'Mon' },
  { key: 'Sel', labelId: 'Selasa', labelEn: 'Tue' },
  { key: 'Rab', labelId: 'Rabu', labelEn: 'Wed' },
  { key: 'Kam', labelId: 'Kamis', labelEn: 'Thu' },
  { key: 'Jum', labelId: 'Jumat', labelEn: 'Fri' },
  { key: 'Sab', labelId: 'Sabtu', labelEn: 'Sat' },
  { key: 'Min', labelId: 'Minggu', labelEn: 'Sun' },
] as const;

export const DEFAULT_PRACTICE_SCHEDULE: PracticeSchedule = {
  days: ['Sen', 'Sel', 'Rab', 'Kam', 'Jum'],
  startTime: '08:00',
  endTime: '15:00',
  slotMinutes: 30,
  facility: 'Puskesmas / Klinik Pendamping',
  note: '',
};

/**
 * Formats a Nakes `PracticeSchedule` into a clean localized display string.
 */
export function formatPracticeSchedule(
  schedule: PracticeSchedule | undefined,
  isEn: boolean,
): string {
  const s = schedule && schedule.days?.length ? schedule : DEFAULT_PRACTICE_SCHEDULE;
  const dayNames = s.days.map((code) => {
    const found = DAY_OPTIONS.find((d) => d.key === code);
    if (!found) return code;
    return isEn ? found.labelEn : found.labelId;
  });
  const daysText =
    dayNames.length === 5 &&
    ['Sen', 'Sel', 'Rab', 'Kam', 'Jum'].every((d) => s.days.includes(d))
      ? isEn
        ? 'Mon - Fri'
        : 'Senin - Jumat'
      : dayNames.join(', ');
  return `${daysText}, ${s.startTime} - ${s.endTime} WIB`;
}

function parseHmToMinutes(hm: string): number | null {
  const m = /^(\d{2}):(\d{2})$/.exec(hm.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

function formatMinutesToHm(total: number): string {
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Generates deterministic bookable time slots between startTime and endTime.
 */
export function generateTimeSlots(schedule?: PracticeSchedule): string[] {
  const s = schedule || DEFAULT_PRACTICE_SCHEDULE;
  const start = parseHmToMinutes(s.startTime) ?? 8 * 60;
  const end = parseHmToMinutes(s.endTime) ?? 15 * 60;
  const step = Math.max(15, Math.min(120, Math.round(s.slotMinutes || 30)));
  if (end <= start) return ['08:00', '09:00', '10:00'];

  const slots: string[] = [];
  for (let cur = start; cur + step <= end && slots.length < 32; cur += step) {
    slots.push(formatMinutesToHm(cur));
  }
  return slots.length > 0 ? slots : [formatMinutesToHm(start)];
}

/**
 * Checks whether a given YYYY-MM-DD date falls on one of the Nakes's active practice days.
 */
export function isDateMatchingPracticeDays(
  isoDate: string,
  schedule?: PracticeSchedule,
): boolean {
  const s = schedule && schedule.days?.length ? schedule : DEFAULT_PRACTICE_SCHEDULE;
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return false;
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  const jsDay = d.getUTCDay(); // 0=Sun..6=Sat
  const map = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
  return s.days.includes(map[jsDay]);
}

/**
 * Validates allowed appointment status transitions by role.
 */
export function canTransitionAppointmentStatus(
  role: 'orang_tua' | 'nakes' | 'admin',
  from: AppointmentStatus,
  to: AppointmentStatus,
): boolean {
  if (from === to) return false;
  if (from === 'completed' || from === 'cancelled') return false;
  if (role === 'orang_tua') {
    return to === 'cancelled' && (from === 'pending' || from === 'confirmed');
  }
  if (role === 'nakes' || role === 'admin') {
    if (from === 'pending') return to === 'confirmed' || to === 'cancelled';
    if (from === 'confirmed') return to === 'completed' || to === 'cancelled';
  }
  return false;
}

const DEFAULT_STUN_SERVERS: RTCIceServer[] = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  { urls: ['stun:stun.cloudflare.com:3478'] },
];

/**
 * Resolves ICE servers for WebRTC peer connections. Supports optional JSON override
 * via `VITE_WEBRTC_ICE_SERVERS` when custom TURN servers are provisioned in production.
 */
export function resolveIceServers(envOverride?: string): RTCIceServer[] {
  const raw = envOverride?.trim();
  if (!raw) return DEFAULT_STUN_SERVERS;
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as RTCIceServer[];
    }
  } catch {
    // fall back safely to public STUN servers
  }
  return DEFAULT_STUN_SERVERS;
}
