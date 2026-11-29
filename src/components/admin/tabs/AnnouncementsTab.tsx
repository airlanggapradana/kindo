import React, { useCallback, useEffect, useState } from 'react';
import { addDoc, collection, doc, getDocs, orderBy, query, serverTimestamp, updateDoc } from 'firebase/firestore';
import { Archive, Bell, Info, Loader2, Megaphone, Send, AlertTriangle } from 'lucide-react';
import { db } from '../../../lib/firebase';
import { Announcement, AnnouncementLevel, UserProfile, UserRole } from '../../../types';
import { useLanguage } from '../../../contexts/LanguageContext';
import { ToastTone } from '../components/AdminToast';
import { fetchWilayahCached, formatDateTimeId, WilayahItem, writeAdminLog } from '../lib/adminActions';

interface AnnouncementsTabProps {
  userProfile: UserProfile;
  pushToast: (title: string, tone?: ToastTone, description?: string) => void;
}

export default function AnnouncementsTab({ userProfile, pushToast }: AnnouncementsTabProps) {
  const { t } = useLanguage();
  const [list, setList] = useState<Announcement[]>([]);
  const [provinces, setProvinces] = useState<WilayahItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [title, setTitle] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [body, setBody] = useState('');
  const [bodyEn, setBodyEn] = useState('');
  const [level, setLevel] = useState<AnnouncementLevel>('info');
  const [targetRole, setTargetRole] = useState<'all' | 'orang_tua' | 'nakes'>('all');
  const [targetProvince, setTargetProvince] = useState('');
  const [startsAt, setStartsAt] = useState(() => new Date().toISOString().slice(0, 16));
  const [endsAt, setEndsAt] = useState(() => new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 16));

  const loadAnnouncements = useCallback(async () => {
    setLoading(true);
    try {
      const snap = await getDocs(query(collection(db, 'announcements'), orderBy('createdAt', 'desc')));
      setList(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Announcement));
    } catch (err: any) {
      pushToast('Gagal memuat pengumuman', 'error', err?.message);
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    loadAnnouncements();
    fetchWilayahCached('/api/wilayah/provinces').then(setProvinces).catch(() => {});
  }, [loadAnnouncements]);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) {
      pushToast('Judul dan isi pengumuman wajib diisi', 'warning');
      return;
    }
    setSubmitting(true);
    try {
      const roles: UserRole[] = targetRole === 'all' ? ['orang_tua', 'nakes'] : [targetRole];
      const payload = {
        title: title.trim(),
        titleEn: titleEn.trim() || title.trim(),
        body: body.trim(),
        bodyEn: bodyEn.trim() || body.trim(),
        level,
        audience: {
          roles,
          provinces: targetProvince ? [targetProvince] : [],
        },
        startsAt: new Date(startsAt).toISOString(),
        endsAt: new Date(endsAt).toISOString(),
        archived: false,
        createdBy: userProfile.uid,
        createdAt: serverTimestamp(),
      };
      const ref = await addDoc(collection(db, 'announcements'), payload);
      await writeAdminLog({
        action: 'SEND_ANNOUNCEMENT',
        adminProfile: userProfile,
        targetUid: ref.id,
        targetType: 'announcement',
        details: { title: payload.title, level, targetRole, targetProvince: targetProvince || 'Semua' },
      });
      setTitle('');
      setTitleEn('');
      setBody('');
      setBodyEn('');
      setTargetProvince('');
      pushToast('Pengumuman berhasil diterbitkan', 'success');
      await loadAnnouncements();
    } catch (err: any) {
      pushToast('Gagal menerbitkan pengumuman', 'error', err?.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleArchive = async (item: Announcement) => {
    if (!item.id) return;
    try {
      await updateDoc(doc(db, 'announcements', item.id), { archived: !item.archived });
      await writeAdminLog({
        action: 'ARCHIVE_ANNOUNCEMENT',
        adminProfile: userProfile,
        targetUid: item.id,
        targetType: 'announcement',
        details: { title: item.title, archived: !item.archived },
      });
      pushToast(item.archived ? 'Pengumuman diaktifkan kembali' : 'Pengumuman diarsipkan', 'info');
      await loadAnnouncements();
    } catch (err: any) {
      pushToast('Gagal memperbarui status pengumuman', 'error', err?.message);
    }
  };

  const previewBannerStyle =
    level === 'important'
      ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200'
      : level === 'warning'
        ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
        : 'bg-teal-50 dark:bg-teal-950/40 border-teal-200 dark:border-teal-800 text-teal-900 dark:text-teal-200';

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      {/* Compose + Live Preview */}
      <form
        onSubmit={handlePublish}
        className="xl:col-span-6 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-[28px] p-6 shadow-sm space-y-4"
      >
        <div className="flex items-center gap-2.5 border-b border-slate-100 dark:border-slate-800 pb-3">
          <Megaphone className="w-5 h-5 text-[#0F766E]" />
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t('admin.announcements.title')}</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">Judul (ID) *</label>
            <input
              type="text"
              required
              maxLength={200}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Jadwal Posyandu Bulan Ini"
              className="mt-1 w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs dark:text-white"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">Title (EN - Opsional)</label>
            <input
              type="text"
              maxLength={200}
              value={titleEn}
              onChange={(e) => setTitleEn(e.target.value)}
              placeholder="e.g. Monthly Posyandu Schedule"
              className="mt-1 w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs dark:text-white"
            />
          </div>
        </div>

        <div>
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">Isi Pengumuman (ID) *</label>
          <textarea
            required
            rows={3}
            maxLength={3000}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Tuliskan pesan pengumuman untuk pengguna..."
            className="mt-1 w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs dark:text-white"
          />
        </div>

        <div>
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">Body (EN - Opsional)</label>
          <textarea
            rows={2}
            maxLength={3000}
            value={bodyEn}
            onChange={(e) => setBodyEn(e.target.value)}
            placeholder="English version..."
            className="mt-1 w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs dark:text-white"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">Tingkat</label>
            <select
              value={level}
              onChange={(e) => setLevel(e.target.value as AnnouncementLevel)}
              className="mt-1 w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs dark:text-white"
            >
              <option value="info">Info</option>
              <option value="warning">Peringatan</option>
              <option value="important">Penting</option>
            </select>
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">Target Peran</label>
            <select
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value as any)}
              className="mt-1 w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs dark:text-white"
            >
              <option value="all">Semua (Orang Tua & Nakes)</option>
              <option value="orang_tua">Hanya Orang Tua</option>
              <option value="nakes">Hanya Nakes</option>
            </select>
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">Target Provinsi</label>
            <select
              value={targetProvince}
              onChange={(e) => setTargetProvince(e.target.value)}
              className="mt-1 w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs dark:text-white"
            >
              <option value="">Semua Wilayah</option>
              {provinces.map((p) => (
                <option key={p.code} value={p.name}>{p.name}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">Mulai Tampil</label>
            <input
              type="datetime-local"
              value={startsAt}
              onChange={(e) => setStartsAt(e.target.value)}
              className="mt-1 w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs dark:text-white"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">Berakhir</label>
            <input
              type="datetime-local"
              value={endsAt}
              onChange={(e) => setEndsAt(e.target.value)}
              className="mt-1 w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs dark:text-white"
            />
          </div>
        </div>

        {/* Live Banner Preview */}
        {(title || body) && (
          <div className="space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Pratinjau Banner</p>
            <div className={`p-3.5 rounded-2xl border flex items-start gap-3 ${previewBannerStyle}`}>
              {level === 'info' ? <Info className="w-4 h-4 shrink-0 mt-0.5" /> : <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />}
              <div className="text-xs">
                <p className="font-bold">{title || '(Judul)'}</p>
                <p className="mt-0.5 opacity-90">{body || '(Isi pesan)'}</p>
              </div>
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full py-3 rounded-2xl bg-[#0F766E] hover:bg-[#115E59] text-white text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
        >
          {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          Terbitkan Pengumuman
        </button>
      </form>

      {/* Published & Archived List */}
      <div className="xl:col-span-6 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-[28px] p-6 shadow-sm space-y-4">
        <h3 className="font-bold text-slate-900 dark:text-white text-base border-b border-slate-100 dark:border-slate-800 pb-3 flex items-center gap-2">
          <Bell className="w-4 h-4 text-[#0F766E]" />
          Daftar Pengumuman ({list.length})
        </h3>
        {loading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="w-6 h-6 animate-spin text-[#0F766E]" />
          </div>
        ) : list.length === 0 ? (
          <p className="text-xs text-slate-500 py-8 text-center">Belum ada pengumuman diterbitkan.</p>
        ) : (
          <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1">
            {list.map((item) => {
              const now = Date.now();
              const isLive = !item.archived && new Date(item.startsAt).getTime() <= now && new Date(item.endsAt).getTime() >= now;
              return (
                <div
                  key={item.id}
                  className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-sm text-slate-900 dark:text-white">{item.title}</span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            isLive
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                              : item.archived
                                ? 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                                : 'bg-amber-100 text-amber-700'
                          }`}
                        >
                          {isLive ? 'Tayang' : item.archived ? 'Arsip' : 'Terjadwal / Berakhir'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{item.body}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleArchive(item)}
                      className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-600 dark:text-slate-300 inline-flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <Archive className="w-3 h-3" /> {item.archived ? 'Aktifkan' : 'Arsipkan'}
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Target: {item.audience?.roles?.join(', ') || 'Semua'} · Wilayah: {item.audience?.provinces?.length ? item.audience.provinces.join(', ') : 'Semua'} · {formatDateTimeId(item.startsAt)} s.d. {formatDateTimeId(item.endsAt)}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
