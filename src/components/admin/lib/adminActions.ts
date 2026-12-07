import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db } from '../../../lib/firebase';
import { authorizedFetch } from '../../../lib/api';
import { AdminAction, AdminLog, UserProfile } from '../../../types';

export interface WriteAuditLogInput {
  action: AdminAction;
  adminProfile: UserProfile;
  targetUid?: string;
  targetEmail?: string;
  targetType?: AdminLog['targetType'];
  details?: Record<string, unknown>;
}

export async function writeAdminLog({
  action,
  adminProfile,
  targetUid,
  targetEmail,
  targetType,
  details,
}: WriteAuditLogInput): Promise<void> {
  await addDoc(collection(db, 'adminLogs'), {
    action,
    adminId: adminProfile.uid,
    adminName: adminProfile.name || adminProfile.email || 'Admin',
    ...(targetUid ? { targetUid } : {}),
    ...(targetEmail ? { targetEmail } : {}),
    ...(targetType ? { targetType } : {}),
    ...(details ? { details } : {}),
    timestamp: serverTimestamp(),
  });
}

export async function adminApiFetch<T = any>(
  path: string,
  options: RequestInit = {},
): Promise<{ ok: boolean; status: number; data?: T; error?: string; code?: string }> {
  try {
    const headers = new Headers(options.headers);
    if (options.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    const res = await authorizedFetch(`/api/admin${path}`, { ...options, headers });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        error: json?.error || `HTTP ${res.status}`,
        code: json?.code,
      };
    }
    return { ok: true, status: res.status, data: json as T };
  } catch (err: any) {
    return { ok: false, status: 0, error: err?.message || 'Gagal menghubungi server admin.' };
  }
}

export function exportToCsv(filename: string, headers: string[], rows: Array<Array<string | number | null | undefined>>) {
  const escapeCell = (val: string | number | null | undefined) => {
    const str = val == null ? '' : String(val);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvLines = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ];
  const blob = new Blob(['\uFEFF' + csvLines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function toDateSafe(value: any): Date | null {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value?.toDate === 'function') return value.toDate();
  if (typeof value?.seconds === 'number') return new Date(value.seconds * 1000);
  if (typeof value === 'string' || typeof value === 'number') {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

export function formatRelativeDays(value: any): number {
  const d = toDateSafe(value);
  if (!d) return 0;
  return Math.max(0, Math.floor((Date.now() - d.getTime()) / 86_400_000));
}

export function formatDateTimeId(value: any): string {
  const d = toDateSafe(value);
  if (!d) return '-';
  return d.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
}

export function getInitials(name?: string): string {
  if (!name) return 'AN';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
}

export const ACTION_META: Record<
  string,
  { labelId: string; labelEn: string; tone: 'emerald' | 'rose' | 'amber' | 'blue' | 'purple' | 'slate' }
> = {
  VERIFY_NAKES: { labelId: 'Memverifikasi Nakes', labelEn: 'Verified Health Worker', tone: 'emerald' },
  REJECT_NAKES: { labelId: 'Menolak Verifikasi Nakes', labelEn: 'Rejected Health Worker', tone: 'rose' },
  REVOKE_NAKES: { labelId: 'Mencabut Verifikasi Nakes', labelEn: 'Revoked Health Worker', tone: 'rose' },
  ADD_NAKES: { labelId: 'Menambahkan Akun Nakes', labelEn: 'Added Health Worker', tone: 'blue' },
  SUSPEND_USER: { labelId: 'Menonaktifkan Pengguna', labelEn: 'Suspended User', tone: 'rose' },
  REACTIVATE_USER: { labelId: 'Mengaktifkan Kembali Pengguna', labelEn: 'Reactivated User', tone: 'emerald' },
  RESET_PASSWORD: { labelId: 'Mengirim Reset Password', labelEn: 'Sent Password Reset', tone: 'amber' },
  UPDATE_USER_REGION: { labelId: 'Mengubah Wilayah Pengguna', labelEn: 'Updated User Region', tone: 'blue' },
  REASSIGN_PATIENT: { labelId: 'Menugaskan / Memindahkan Pasien', labelEn: 'Reassigned Patient', tone: 'purple' },
  UPDATE_FOLLOW_UP: { labelId: 'Memperbarui Tindak Lanjut Kasus', labelEn: 'Updated Case Follow-Up', tone: 'blue' },
  VIEW_CASE_DETAIL: { labelId: 'Membuka Detail Kasus Berisiko', labelEn: 'Viewed High-Risk Case Detail', tone: 'amber' },
  SEND_ANNOUNCEMENT: { labelId: 'Menerbitkan Pengumuman', labelEn: 'Published Announcement', tone: 'blue' },
  ARCHIVE_ANNOUNCEMENT: { labelId: 'Mengarsipkan Pengumuman', labelEn: 'Archived Announcement', tone: 'slate' },
  EXPORT_DATA: { labelId: 'Mengekspor Data / Laporan', labelEn: 'Exported Data / Report', tone: 'purple' },
  DELETE_USER_DATA: { labelId: 'Menghapus Data Pengguna (UU PDP)', labelEn: 'Deleted User Data (PDP)', tone: 'rose' },
  UPDATE_DATA_REQUEST: { labelId: 'Memperbarui Permintaan Data', labelEn: 'Updated Data Request', tone: 'blue' },
  UPDATE_CONTENT: { labelId: 'Memperbarui Konten Edukasi', labelEn: 'Updated Education Content', tone: 'emerald' },
  TOGGLE_RUSDI: { labelId: 'Mengubah Status Kinar AI', labelEn: 'Toggled Kinar AI Status', tone: 'amber' },
  UPDATE_TICKET: { labelId: 'Membalas / Memperbarui Tiket', labelEn: 'Updated Support Ticket', tone: 'blue' },
  LOG_INCIDENT: { labelId: 'Mencatat Insiden Keamanan Data', labelEn: 'Logged Security Incident', tone: 'rose' },
};

export function getNakesEffectiveStatus(u: UserProfile): 'pending' | 'verified' | 'rejected' | 'revoked' {
  if (u.verificationStatus) return u.verificationStatus;
  return u.isVerified ? 'verified' : 'pending';
}

export interface WilayahItem {
  code: string;
  name: string;
}

const wilayahCache = new Map<string, WilayahItem[]>();

export async function fetchWilayahCached(url: string): Promise<WilayahItem[]> {
  if (wilayahCache.has(url)) return wilayahCache.get(url)!;
  const res = await fetch(url);
  if (!res.ok) throw new Error('Gagal memuat data wilayah');
  const json = await res.json();
  const data: WilayahItem[] = Array.isArray(json?.data) ? json.data : [];
  wilayahCache.set(url, data);
  return data;
}
