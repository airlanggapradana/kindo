import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  Calendar,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  MessageSquare,
  Phone,
  Save,
  Settings2,
  Video,
  XCircle,
} from 'lucide-react';
import { db } from '../lib/firebase';
import { cn } from '../lib/utils';
import { buildNakesDirectoryPayload } from '../lib/nakesDirectory';
import {
  DAY_OPTIONS,
  DEFAULT_PRACTICE_SCHEDULE,
  canTransitionAppointmentStatus,
  formatPracticeSchedule,
  generateTimeSlots,
  isDateMatchingPracticeDays,
} from '../lib/teleconsultation';
import { useLanguage } from '../contexts/LanguageContext';
import type {
  AppointmentMode,
  AppointmentStatus,
  ChildProfile,
  ConsultationAppointment,
  PracticeSchedule,
  UserProfile,
} from '../types';
import { FormField, MOBILE_INPUT_CLASS } from './ui/FormField';
import { LiveStatusBanner } from './ui/LiveStatus';

interface ConsultationSchedulePanelProps {
  currentUser: UserProfile;
  /** For parent: their assigned Nakes info. For nakes: optional focused parent. */
  peerNakes?: {
    uid: string;
    name: string;
    facility?: string;
    practiceSchedule?: PracticeSchedule;
  } | null;
  filterParentUid?: string;
  compact?: boolean;
}

const MODE_OPTIONS: Array<{
  value: AppointmentMode;
  labelId: string;
  labelEn: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { value: 'chat', labelId: 'Chat Klinis', labelEn: 'Clinical Chat', icon: MessageSquare },
  { value: 'audio', labelId: 'Panggilan Suara', labelEn: 'Voice Call', icon: Phone },
  { value: 'video', labelId: 'Video WebRTC', labelEn: 'Video Call', icon: Video },
  { value: 'posyandu', labelId: 'Kunjungan Posyandu/Faskes', labelEn: 'In-Person Visit', icon: MapPin },
];

export default function ConsultationSchedulePanel({
  currentUser,
  peerNakes,
  filterParentUid,
  compact = false,
}: ConsultationSchedulePanelProps) {
  const { language } = useLanguage();
  const isEn = language === 'en';
  const isNakes = currentUser.role === 'nakes';

  const [appointments, setAppointments] = useState<ConsultationAppointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error' | 'info'; text: string } | null>(null);

  // Parent booking form state
  const [children, setChildren] = useState<ChildProfile[]>([]);
  const [selectedChildId, setSelectedChildId] = useState('');
  const [scheduledDate, setScheduledDate] = useState(() => {
    const tomorrow = new Date(Date.now() + 86400000);
    return tomorrow.toISOString().split('T')[0];
  });
  const [timeSlot, setTimeSlot] = useState('09:00');
  const [mode, setMode] = useState<AppointmentMode>('video');
  const [topic, setTopic] = useState('');
  const [submittingBooking, setSubmittingBooking] = useState(false);

  // Nakes practice schedule editor state
  const [editingHours, setEditingHours] = useState(false);
  const [scheduleDraft, setScheduleDraft] = useState<PracticeSchedule>(
    currentUser.practiceSchedule || DEFAULT_PRACTICE_SCHEDULE,
  );
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [nakesNotes, setNakesNotes] = useState<Record<string, string>>({});

  useEffect(() => {
    if (currentUser.practiceSchedule) {
      setScheduleDraft(currentUser.practiceSchedule);
    }
  }, [currentUser.practiceSchedule]);

  // Load parent's children for appointment booking
  useEffect(() => {
    if (isNakes) return;
    let active = true;
    getDocs(query(collection(db, 'childProfiles'), where('userId', '==', currentUser.uid)))
      .then((snap) => {
        if (!active) return;
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as ChildProfile);
        setChildren(list);
        if (list[0]?.id) setSelectedChildId(list[0].id);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isNakes, currentUser.uid]);

  // Real-time appointments subscription
  useEffect(() => {
    setLoading(true);
    const q = isNakes
      ? query(collection(db, 'appointments'), where('nakesId', '==', currentUser.uid))
      : query(collection(db, 'appointments'), where('parentId', '==', currentUser.uid));

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map(
          (d) => ({ id: d.id, ...d.data() }) as ConsultationAppointment,
        );
        list.sort((a, b) => {
          const ka = `${a.scheduledDate} ${a.timeSlot}`;
          const kb = `${b.scheduledDate} ${b.timeSlot}`;
          return kb.localeCompare(ka);
        });
        setAppointments(list);
        setLoading(false);
      },
      () => {
        setAppointments([]);
        setLoading(false);
      },
    );
    return () => unsub();
  }, [isNakes, currentUser.uid]);

  const effectiveSchedule = useMemo(
    () =>
      isNakes
        ? currentUser.practiceSchedule || DEFAULT_PRACTICE_SCHEDULE
        : peerNakes?.practiceSchedule || DEFAULT_PRACTICE_SCHEDULE,
    [isNakes, currentUser.practiceSchedule, peerNakes?.practiceSchedule],
  );

  const availableSlots = useMemo(() => generateTimeSlots(effectiveSchedule), [effectiveSchedule]);

  useEffect(() => {
    if (availableSlots.length > 0 && !availableSlots.includes(timeSlot)) {
      setTimeSlot(availableSlots[0]);
    }
  }, [availableSlots, timeSlot]);

  const visibleAppointments = useMemo(() => {
    if (!filterParentUid) return appointments;
    return appointments.filter((a) => a.parentId === filterParentUid);
  }, [appointments, filterParentUid]);

  const toggleDay = (dayKey: string) => {
    setScheduleDraft((prev) => {
      const exists = prev.days.includes(dayKey);
      const nextDays = exists
        ? prev.days.filter((d) => d !== dayKey)
        : [...prev.days, dayKey];
      return { ...prev, days: nextDays.length > 0 ? nextDays : prev.days };
    });
  };

  const handleSavePracticeHours = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isNakes) return;
    setSavingSchedule(true);
    setFeedback(null);
    try {
      const cleanedSchedule: PracticeSchedule = {
        days: scheduleDraft.days,
        startTime: scheduleDraft.startTime || '08:00',
        endTime: scheduleDraft.endTime || '15:00',
        slotMinutes: Number(scheduleDraft.slotMinutes) || 30,
        facility: (scheduleDraft.facility || '').trim(),
        note: (scheduleDraft.note || '').trim(),
      };
      await updateDoc(doc(db, 'users', currentUser.uid), {
        practiceSchedule: cleanedSchedule,
        ...(cleanedSchedule.facility ? { facility: cleanedSchedule.facility } : {}),
      });
      if (currentUser.isVerified) {
        await setDoc(
          doc(db, 'nakesDirectory', currentUser.uid),
          buildNakesDirectoryPayload({
            ...currentUser,
            practiceSchedule: cleanedSchedule,
            facility: cleanedSchedule.facility || currentUser.facility,
          }),
          { merge: true },
        ).catch(() => {});
      }
      setEditingHours(false);
      setFeedback({
        tone: 'success',
        text: isEn
          ? 'Practice hours updated and synced to assigned parents.'
          : 'Jam praktik berhasil disimpan dan ditampilkan kepada orang tua dampingan.',
      });
    } catch (err) {
      console.error('Failed to save practice hours:', err);
      setFeedback({
        tone: 'error',
        text: isEn
          ? 'Could not save practice hours. Please try again.'
          : 'Gagal menyimpan jam praktik. Silakan coba lagi.',
      });
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleBookAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isNakes || !peerNakes?.uid || !scheduledDate || !topic.trim()) return;
    setSubmittingBooking(true);
    setFeedback(null);
    try {
      const child = children.find((c) => c.id === selectedChildId);
      await addDoc(collection(db, 'appointments'), {
        parentId: currentUser.uid,
        parentName: currentUser.name || currentUser.email,
        nakesId: peerNakes.uid,
        nakesName: peerNakes.name,
        ...(child?.id ? { profileId: child.id, childName: child.name } : {}),
        scheduledDate,
        timeSlot,
        mode,
        topic: topic.trim(),
        status: 'pending' as AppointmentStatus,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setTopic('');
      setFeedback({
        tone: 'success',
        text: isEn
          ? 'Consultation request submitted. Waiting for health worker confirmation.'
          : 'Pengajuan jadwal konsultasi berhasil dikirim. Menunggu konfirmasi dari Nakes.',
      });
    } catch (err) {
      console.error('Failed to book appointment:', err);
      setFeedback({
        tone: 'error',
        text: isEn
          ? 'Failed to submit consultation request.'
          : 'Gagal mengajukan jadwal konsultasi. Periksa koneksi Anda.',
      });
    } finally {
      setSubmittingBooking(false);
    }
  };

  const handleTransitionStatus = useCallback(
    async (appt: ConsultationAppointment, nextStatus: AppointmentStatus) => {
      if (!canTransitionAppointmentStatus(currentUser.role, appt.status, nextStatus)) return;
      setUpdatingId(appt.id);
      setFeedback(null);
      try {
        const noteText = (nakesNotes[appt.id] || '').trim();
        await updateDoc(doc(db, 'appointments', appt.id), {
          status: nextStatus,
          ...(noteText ? { nakesNote: noteText } : {}),
          updatedAt: serverTimestamp(),
        });
        setFeedback({
          tone: 'success',
          text:
            nextStatus === 'confirmed'
              ? isEn
                ? 'Appointment confirmed.'
                : 'Jadwal konsultasi disetujui.'
              : nextStatus === 'completed'
                ? isEn
                  ? 'Appointment marked as completed.'
                  : 'Sesi konsultasi ditandai selesai.'
                : isEn
                  ? 'Appointment cancelled.'
                  : 'Jadwal konsultasi dibatalkan.',
        });
      } catch (err) {
        console.error('Failed to update appointment:', err);
        setFeedback({
          tone: 'error',
          text: isEn ? 'Failed to update appointment status.' : 'Gagal memperbarui status jadwal.',
        });
      } finally {
        setUpdatingId(null);
      }
    },
    [currentUser.role, isEn, nakesNotes],
  );

  const dateMatchesDay = isDateMatchingPracticeDays(scheduledDate, effectiveSchedule);

  const statusPill = (status: AppointmentStatus) => {
    if (status === 'confirmed') {
      return {
        label: isEn ? 'Confirmed' : 'Disetujui',
        cls: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800',
      };
    }
    if (status === 'completed') {
      return {
        label: isEn ? 'Completed' : 'Selesai',
        cls: 'bg-teal-50 text-[#0F766E] border-teal-200 dark:bg-teal-950/50 dark:text-[#5EEAD4] dark:border-teal-800',
      };
    }
    if (status === 'cancelled') {
      return {
        label: isEn ? 'Cancelled' : 'Dibatalkan',
        cls: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700',
      };
    }
    return {
      label: isEn ? 'Pending' : 'Menunggu Konfirmasi',
      cls: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800',
    };
  };

  return (
    <div className={cn('space-y-5', !compact && 'w-full')}>
      {feedback && <LiveStatusBanner tone={feedback.tone}>{feedback.text}</LiveStatusBanner>}

      {/* Practice Hours Card */}
      <div className="p-4 rounded-2xl bg-[#F0FDFA] dark:bg-teal-950/35 border border-[#CCFBF1] dark:border-teal-800/70 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#0F766E] text-white flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {isEn ? 'Consultation Practice Hours' : 'Jam Layanan & Praktik Nakes'}
              </h3>
              <p className="text-xs font-semibold text-[#0F766E] dark:text-[#5EEAD4]">
                {formatPracticeSchedule(effectiveSchedule, isEn)}
              </p>
            </div>
          </div>
          {isNakes && (
            <button
              type="button"
              onClick={() => setEditingHours((v) => !v)}
              className="min-h-9 px-3 rounded-xl bg-white dark:bg-slate-800 border border-teal-200 dark:border-teal-800 text-xs font-bold text-[#0F766E] dark:text-[#5EEAD4] hover:bg-teal-50 dark:hover:bg-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Settings2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{editingHours ? (isEn ? 'Close Editor' : 'Tutup') : isEn ? 'Edit Hours' : 'Atur Jam Praktik'}</span>
            </button>
          )}
        </div>

        {(effectiveSchedule.facility || effectiveSchedule.note) && !editingHours && (
          <div className="text-xs text-slate-600 dark:text-slate-300 space-y-0.5 pl-11">
            {effectiveSchedule.facility && (
              <p className="font-medium flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#5EEAD4] shrink-0" aria-hidden="true" />
                <span>{effectiveSchedule.facility}</span>
              </p>
            )}
            {effectiveSchedule.note && <p className="italic opacity-90">{effectiveSchedule.note}</p>}
          </div>
        )}

        {/* Nakes Practice Hours Editor */}
        {isNakes && editingHours && (
          <form onSubmit={handleSavePracticeHours} className="pt-3 border-t border-teal-200/80 dark:border-teal-800/60 space-y-3.5">
            <div>
              <span className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-2">
                {isEn ? 'Active Practice Days' : 'Hari Praktik Aktif'}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {DAY_OPTIONS.map((d) => {
                  const active = scheduleDraft.days.includes(d.key);
                  return (
                    <button
                      key={d.key}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleDay(d.key)}
                      className={cn(
                        'min-h-9 px-3 rounded-xl text-xs font-bold border transition-colors cursor-pointer',
                        active
                          ? 'bg-[#0F766E] text-white border-[#0F766E]'
                          : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700',
                      )}
                    >
                      {isEn ? d.labelEn : d.labelId}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <FormField label={isEn ? 'Start Time' : 'Jam Mulai'}>
                {(props) => (
                  <input
                    {...props}
                    type="time"
                    value={scheduleDraft.startTime}
                    onChange={(e) => setScheduleDraft((p) => ({ ...p, startTime: e.target.value }))}
                    className={MOBILE_INPUT_CLASS}
                  />
                )}
              </FormField>
              <FormField label={isEn ? 'End Time' : 'Jam Selesai'}>
                {(props) => (
                  <input
                    {...props}
                    type="time"
                    value={scheduleDraft.endTime}
                    onChange={(e) => setScheduleDraft((p) => ({ ...p, endTime: e.target.value }))}
                    className={MOBILE_INPUT_CLASS}
                  />
                )}
              </FormField>
              <FormField label={isEn ? 'Slot Duration' : 'Durasi Sesi'}>
                {(props) => (
                  <select
                    {...props}
                    value={scheduleDraft.slotMinutes}
                    onChange={(e) =>
                      setScheduleDraft((p) => ({ ...p, slotMinutes: Number(e.target.value) }))
                    }
                    className={MOBILE_INPUT_CLASS}
                  >
                    <option value={15}>15 {isEn ? 'min' : 'menit'}</option>
                    <option value={30}>30 {isEn ? 'min' : 'menit'}</option>
                    <option value={45}>45 {isEn ? 'min' : 'menit'}</option>
                    <option value={60}>60 {isEn ? 'min' : 'menit'}</option>
                  </select>
                )}
              </FormField>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FormField label={isEn ? 'Facility / Posyandu Name' : 'Lokasi Faskes / Posyandu'}>
                {(props) => (
                  <input
                    {...props}
                    type="text"
                    maxLength={120}
                    value={scheduleDraft.facility || ''}
                    onChange={(e) => setScheduleDraft((p) => ({ ...p, facility: e.target.value }))}
                    className={MOBILE_INPUT_CLASS}
                    placeholder={isEn ? 'e.g. Puskesmas Pembina' : 'Contoh: Puskesmas / Posyandu Melati'}
                  />
                )}
              </FormField>
              <FormField label={isEn ? 'Availability Note (Optional)' : 'Catatan Tambahan (Opsional)'}>
                {(props) => (
                  <input
                    {...props}
                    type="text"
                    maxLength={160}
                    value={scheduleDraft.note || ''}
                    onChange={(e) => setScheduleDraft((p) => ({ ...p, note: e.target.value }))}
                    className={MOBILE_INPUT_CLASS}
                    placeholder={isEn ? 'e.g. Posyandu visits on Saturday mornings' : 'Contoh: Kunjungan Posyandu setiap Sabtu pagi'}
                  />
                )}
              </FormField>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingSchedule}
                className="min-h-11 px-5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {savingSchedule ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>{isEn ? 'Save Practice Schedule' : 'Simpan Jam Praktik'}</span>
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Parent Booking Form */}
      {!isNakes && peerNakes && (
        <form
          onSubmit={handleBookAppointment}
          className="p-4 rounded-2xl bg-white dark:bg-[#111A2B] border border-slate-200 dark:border-slate-800 space-y-4"
        >
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#0F766E] dark:text-[#5EEAD4]" aria-hidden="true" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {isEn ? `Request Session with ${peerNakes.name}` : `Ajukan Jadwal dengan ${peerNakes.name}`}
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {children.length > 0 && (
              <FormField label={isEn ? 'Child Profile' : 'Profil Anak'}>
                {(props) => (
                  <select
                    {...props}
                    value={selectedChildId}
                    onChange={(e) => setSelectedChildId(e.target.value)}
                    className={MOBILE_INPUT_CLASS}
                  >
                    {children.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                )}
              </FormField>
            )}
            <FormField label={isEn ? 'Preferred Date' : 'Tanggal Kunjungan/Sesi'} required>
              {(props) => (
                <input
                  {...props}
                  type="date"
                  required
                  min={new Date().toISOString().split('T')[0]}
                  value={scheduledDate}
                  onChange={(e) => setScheduledDate(e.target.value)}
                  className={MOBILE_INPUT_CLASS}
                />
              )}
            </FormField>
            <FormField label={isEn ? 'Time Slot' : 'Pilih Jam (WIB)'} required>
              {(props) => (
                <select
                  {...props}
                  value={timeSlot}
                  onChange={(e) => setTimeSlot(e.target.value)}
                  className={MOBILE_INPUT_CLASS}
                >
                  {availableSlots.map((slot) => (
                    <option key={slot} value={slot}>
                      {slot} WIB
                    </option>
                  ))}
                </select>
              )}
            </FormField>
          </div>

          {!dateMatchesDay && (
            <p className="text-xs font-medium text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 px-3 py-2 rounded-xl border border-amber-200 dark:border-amber-800/70">
              {isEn
                ? 'Note: The chosen date is outside regular practice days; confirmation depends on the health worker’s availability.'
                : 'Catatan: Tanggal yang dipilih berada di luar hari praktik rutin; persetujuan menyesuaikan ketersediaan Nakes.'}
            </p>
          )}

          <div>
            <span className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-2">
              {isEn ? 'Consultation Channel' : 'Metode Konsultasi'}
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {MODE_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = mode === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setMode(opt.value)}
                    className={cn(
                      'min-h-11 px-3 py-2 rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 transition-colors cursor-pointer',
                      active
                        ? 'bg-[#0F766E] text-white border-[#0F766E]'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100',
                    )}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{isEn ? opt.labelEn : opt.labelId}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <FormField label={isEn ? 'Consultation Topic / Questions' : 'Topik / Keluhan yang Ingin Dikonsultasikan'} required>
            {(props) => (
              <textarea
                {...props}
                rows={2}
                required
                maxLength={300}
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className={cn(MOBILE_INPUT_CLASS, 'min-h-20 py-2.5 resize-none')}
                placeholder={
                  isEn
                    ? 'e.g. Follow-up on KPSP speech milestone and weight gain curve'
                    : 'Contoh: Evaluasi hasil KPSP aspek bicara & kenaikan berat badan bulan ini'
                }
              />
            )}
          </FormField>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submittingBooking || !topic.trim()}
              className="min-h-11 px-5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {submittingBooking ? <Loader2 className="w-4 h-4 animate-spin" /> : <CalendarCheck2 className="w-4 h-4" />}
              <span>{isEn ? 'Submit Appointment Request' : 'Ajukan Jadwal Konsultasi'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Appointments List */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            {isNakes
              ? isEn
                ? `Incoming & Upcoming Sessions (${visibleAppointments.length})`
                : `Daftar Permintaan & Jadwal Sesi (${visibleAppointments.length})`
              : isEn
                ? `Your Scheduled Sessions (${visibleAppointments.length})`
                : `Riwayat & Jadwal Konsultasi Anda (${visibleAppointments.length})`}
          </h3>
        </div>

        {loading ? (
          <div className="py-8 flex items-center justify-center gap-2 text-slate-500 text-xs">
            <Loader2 className="w-4 h-4 animate-spin text-[#0F766E]" />
            <span>{isEn ? 'Loading schedules...' : 'Memuat jadwal...'}</span>
          </div>
        ) : visibleAppointments.length === 0 ? (
          <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/70 text-center text-xs text-slate-500 dark:text-slate-400">
            {isNakes
              ? isEn
                ? 'No consultation appointments requested yet.'
                : 'Belum ada pengajuan jadwal konsultasi dari orang tua dampingan.'
              : isEn
                ? 'You have no scheduled sessions yet. Use the form above to book one.'
                : 'Belum ada jadwal konsultasi. Gunakan formulir di atas untuk mengajukan sesi.'}
          </div>
        ) : (
          <div className="space-y-3">
            {visibleAppointments.map((appt) => {
              const pill = statusPill(appt.status);
              const modeMeta = MODE_OPTIONS.find((m) => m.value === appt.mode) || MODE_OPTIONS[0];
              const ModeIcon = modeMeta.icon;
              const busy = updatingId === appt.id;

              return (
                <article
                  key={appt.id}
                  className="p-4 rounded-2xl bg-white dark:bg-[#111A2B] border border-slate-200 dark:border-slate-800 space-y-3 shadow-2xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900 dark:text-white">
                          {appt.scheduledDate} • {appt.timeSlot} WIB
                        </span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                          <ModeIcon className="w-3 h-3" aria-hidden="true" />
                          {isEn ? modeMeta.labelEn : modeMeta.labelId}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 font-medium">
                        {isNakes
                          ? `${appt.parentName || 'Orang Tua'}${appt.childName ? ` — Anak: ${appt.childName}` : ''}`
                          : `${appt.nakesName || 'Nakes Pendamping'}${appt.childName ? ` — Anak: ${appt.childName}` : ''}`}
                      </p>
                    </div>
                    <span className={cn('px-2.5 py-1 rounded-full text-[11px] font-bold border', pill.cls)}>
                      {pill.label}
                    </span>
                  </div>

                  <p className="text-xs text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800/60 p-3 rounded-xl leading-relaxed">
                    {appt.topic}
                  </p>

                  {appt.nakesNote && (
                    <p className="text-xs text-[#0F766E] dark:text-[#5EEAD4] font-medium">
                      {isEn ? 'Clinician note: ' : 'Catatan Nakes: '}
                      {appt.nakesNote}
                    </p>
                  )}

                  {/* Action Controls */}
                  {appt.status === 'pending' || appt.status === 'confirmed' ? (
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                      {isNakes && (
                        <input
                          type="text"
                          maxLength={200}
                          value={nakesNotes[appt.id] ?? appt.nakesNote ?? ''}
                          onChange={(e) =>
                            setNakesNotes((prev) => ({ ...prev, [appt.id]: e.target.value }))
                          }
                          placeholder={
                            isEn
                              ? 'Optional note for parent (e.g. room/prep instructions)...'
                              : 'Catatan opsional untuk orang tua (mis. persiapan buku KIA)...'
                          }
                          className="w-full min-h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100 outline-none focus:border-[#0F766E]"
                        />
                      )}

                      <div className="flex flex-wrap items-center justify-end gap-2">
                        {isNakes && appt.status === 'pending' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleTransitionStatus(appt, 'confirmed')}
                            className="min-h-9 px-3.5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{isEn ? 'Confirm' : 'Setujui'}</span>
                          </button>
                        )}
                        {isNakes && appt.status === 'confirmed' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleTransitionStatus(appt, 'completed')}
                            className="min-h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{isEn ? 'Mark Completed' : 'Tandai Selesai'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleTransitionStatus(appt, 'cancelled')}
                          className="min-h-9 px-3.5 rounded-xl border border-rose-200 dark:border-rose-900/70 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                        >
                          <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{isEn ? 'Cancel' : 'Batalkan'}</span>
                        </button>
                      </div>
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
