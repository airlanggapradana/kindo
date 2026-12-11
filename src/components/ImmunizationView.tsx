import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  where,
} from "firebase/firestore";
import {
  AlertTriangle,
  Baby,
  Building2,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  Download,
  Loader2,
  Pill,
  ShieldCheck,
  Syringe,
  Trash2,
} from "lucide-react";
import { db } from "../lib/firebase";
import { cn } from "../lib/utils";
import { computeChildAgeInMonths, formatChildAgeLabel } from "../lib/childAge";
import { useLanguage } from "../contexts/LanguageContext";
import {
  IMMUNIZATION_SCHEDULE,
  evaluateImmunizationStatus,
  summarizeImmunizationProgress,
  type ImmunizationScheduleItem,
  type ImmunizationStatus,
} from "../data/immunizationSchedule";
import type {
  ChildProfile,
  ImmunizationCategory,
  ImmunizationRecord,
} from "../types";
import ModalSheet from "./ui/ModalSheet";
import { FormField, MOBILE_INPUT_CLASS } from "./ui/FormField";
import { LiveStatusBanner } from "./ui/LiveStatus";
import DisclaimerNote from "./domain/DisclaimerNote";

interface ImmunizationViewProps {
  uid: string;
  profiles: ChildProfile[];
  activeProfileId: string | null;
  onSelectProfile: (id: string) => void;
  onOpenPuskesmasMap?: () => void;
}

const CATEGORY_TABS: Array<{
  key: "all" | ImmunizationCategory;
  labelId: string;
  labelEn: string;
}> = [
  { key: "all", labelId: "Semua", labelEn: "All" },
  { key: "dasar", labelId: "Imunisasi Dasar", labelEn: "Primary Vaccines" },
  { key: "lanjutan", labelId: "Lanjutan / Booster", labelEn: "Boosters" },
  {
    key: "vitamin_obat",
    labelId: "Vitamin A & Obat Cacing",
    labelEn: "Vitamin A & Deworming",
  },
];

export default function ImmunizationView({
  uid,
  profiles,
  activeProfileId,
  onSelectProfile,
  onOpenPuskesmasMap,
}: ImmunizationViewProps) {
  const { language } = useLanguage();
  const isEn = language === "en";

  const activeProfile = useMemo(
    () => profiles.find((p) => p.id === activeProfileId) || profiles[0] || null,
    [profiles, activeProfileId],
  );

  const liveAgeMonths = useMemo(
    () => (activeProfile ? computeChildAgeInMonths(activeProfile) : 0),
    [activeProfile],
  );

  const [records, setRecords] = useState<ImmunizationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [cloudSynced, setCloudSynced] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState<
    "all" | ImmunizationCategory
  >("all");
  const [statusFilter, setStatusFilter] = useState<"all" | ImmunizationStatus>(
    "all",
  );
  const [feedback, setFeedback] = useState<{
    tone: "success" | "error" | "info";
    text: string;
  } | null>(null);

  // Record / Edit Modal State
  const [selectedItem, setSelectedItem] =
    useState<ImmunizationScheduleItem | null>(null);
  const [administeredDate, setAdministeredDate] = useState("");
  const [facility, setFacility] = useState("");
  const [batchNumber, setBatchNumber] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  const cacheKey = activeProfile?.id
    ? `kindo_immunizations_${uid}_${activeProfile.id}`
    : null;

  const loadRecords = useCallback(async () => {
    if (!activeProfile?.id) {
      setRecords([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const snap = await getDocs(
        query(
          collection(db, "childImmunizations"),
          where("userId", "==", uid),
          where("profileId", "==", activeProfile.id),
        ),
      );
      const list: ImmunizationRecord[] = snap.docs.map(
        (d) => ({ id: d.id, ...d.data() }) as ImmunizationRecord,
      );
      setRecords(list);
      setCloudSynced(true);
      if (cacheKey) localStorage.setItem(cacheKey, JSON.stringify(list));
    } catch {
      setCloudSynced(false);
      if (cacheKey) {
        try {
          const cached = JSON.parse(localStorage.getItem(cacheKey) || "[]");
          if (Array.isArray(cached)) setRecords(cached);
        } catch {
          setRecords([]);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [uid, activeProfile?.id, cacheKey]);

  useEffect(() => {
    void loadRecords();
  }, [loadRecords]);

  const recordsByCode = useMemo(() => {
    const map = new Map<string, ImmunizationRecord>();
    for (const r of records) {
      map.set(r.vaccineCode, r);
    }
    return map;
  }, [records]);

  const summary = useMemo(
    () => summarizeImmunizationProgress(liveAgeMonths, recordsByCode),
    [liveAgeMonths, recordsByCode],
  );

  const filteredItems = useMemo(() => {
    return IMMUNIZATION_SCHEDULE.filter((item) => {
      if (categoryFilter !== "all" && item.category !== categoryFilter)
        return false;
      const status = evaluateImmunizationStatus(
        item,
        liveAgeMonths,
        recordsByCode.get(item.code),
      );
      if (statusFilter !== "all" && status !== statusFilter) return false;
      return true;
    });
  }, [categoryFilter, statusFilter, liveAgeMonths, recordsByCode]);

  const openRecordModal = (item: ImmunizationScheduleItem) => {
    const existing = recordsByCode.get(item.code);
    setSelectedItem(item);
    setAdministeredDate(
      existing?.administeredDate || new Date().toISOString().split("T")[0],
    );
    setFacility(existing?.facility || "");
    setBatchNumber(existing?.batchNumber || "");
    setNote(existing?.note || "");
    setFeedback(null);
  };

  const handleSaveRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProfile?.id || !selectedItem || !administeredDate) return;
    setSaving(true);
    setFeedback(null);

    const docId = `${activeProfile.id}_${selectedItem.code}`;
    const record: ImmunizationRecord = {
      id: docId,
      userId: uid,
      profileId: activeProfile.id,
      vaccineCode: selectedItem.code,
      vaccineName: isEn ? selectedItem.nameEn : selectedItem.nameId,
      category: selectedItem.category,
      administeredDate,
      ...(facility.trim() ? { facility: facility.trim() } : {}),
      ...(batchNumber.trim() ? { batchNumber: batchNumber.trim() } : {}),
      ...(note.trim() ? { note: note.trim() } : {}),
    };

    const nextList = [
      ...records.filter((r) => r.vaccineCode !== selectedItem.code),
      record,
    ];
    setRecords(nextList);
    if (cacheKey) localStorage.setItem(cacheKey, JSON.stringify(nextList));

    try {
      const payload: Record<string, unknown> = {
        userId: uid,
        profileId: activeProfile.id,
        vaccineCode: record.vaccineCode,
        vaccineName: record.vaccineName,
        category: record.category,
        administeredDate: record.administeredDate,
        updatedAt: serverTimestamp(),
      };
      if (record.facility) payload.facility = record.facility;
      if (record.batchNumber) payload.batchNumber = record.batchNumber;
      if (record.note) payload.note = record.note;

      await setDoc(doc(db, "childImmunizations", docId), payload, {
        merge: true,
      });
      setCloudSynced(true);
      setFeedback({
        tone: "success",
        text: isEn
          ? `${selectedItem.nameEn} recorded and synced to cloud.`
          : `Catatan ${selectedItem.nameId} berhasil disimpan ke cloud.`,
      });
      setSelectedItem(null);
    } catch {
      setCloudSynced(false);
      setFeedback({
        tone: "info",
        text: isEn
          ? "Saved locally on this device. Cloud sync will retry when online."
          : "Tersimpan sementara di perangkat. Sinkronisasi cloud akan dicoba kembali.",
      });
      setSelectedItem(null);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRecord = async () => {
    if (!activeProfile?.id || !selectedItem) return;
    const existing = recordsByCode.get(selectedItem.code);
    if (!existing) return;
    setSaving(true);
    const nextList = records.filter((r) => r.vaccineCode !== selectedItem.code);
    setRecords(nextList);
    if (cacheKey) localStorage.setItem(cacheKey, JSON.stringify(nextList));

    try {
      await deleteDoc(doc(db, "childImmunizations", existing.id));
      setFeedback({
        tone: "info",
        text: isEn
          ? `Removed record for ${selectedItem.nameEn}.`
          : `Catatan ${selectedItem.nameId} dibatalkan.`,
      });
    } catch {
      // keep local deletion
    } finally {
      setSaving(false);
      setSelectedItem(null);
    }
  };

  const handleExportCsv = () => {
    if (!activeProfile) return;
    const headers = [
      "Kode",
      "Nama Vaksin / Suplemen",
      "Kategori",
      "Usia Anjuran",
      "Status",
      "Tanggal Diberikan",
      "Faskes",
      "No Batch",
      "Catatan",
    ];
    const rows = IMMUNIZATION_SCHEDULE.map((item) => {
      const rec = recordsByCode.get(item.code);
      const status = evaluateImmunizationStatus(item, liveAgeMonths, rec);
      const statusText =
        status === "completed"
          ? "Sudah Diberikan"
          : status === "overdue"
            ? "Perlu Kejar (Terlewat)"
            : status === "due_now"
              ? "Jadwal Saat Ini"
              : "Akan Datang";
      return [
        item.code,
        item.nameId,
        item.category,
        item.targetAgeLabelId,
        statusText,
        rec?.administeredDate || "-",
        rec?.facility || "-",
        rec?.batchNumber || "-",
        rec?.note || "-",
      ]
        .map((val) => `"${String(val).replace(/"/g, '""')}"`)
        .join(",");
    });
    const csv = "\uFEFF" + [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `imunisasi-${activeProfile.name.toLowerCase().replace(/\s+/g, "-")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!activeProfile) {
    return (
      <div className="max-w-3xl mx-auto py-12 text-center space-y-4">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-teal-50 dark:bg-teal-950/50 text-[#0F766E] dark:text-[#5EEAD4] flex items-center justify-center">
          <Baby className="w-7 h-7" aria-hidden="true" />
        </div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">
          {isEn
            ? "Add a Child Profile First"
            : "Tambahkan Profil Anak Terlebih Dahulu"}
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          {isEn
            ? "Immunization, Vitamin A, and deworming schedules are personalized by your child’s age."
            : "Jadwal imunisasi dasar, lanjutan, Vitamin A, dan obat cacing disesuaikan otomatis dengan usia anak Anda."}
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-full mx-auto space-y-6 pb-16 font-sans">
      {/* Header Banner */}
      <section className="rounded-3xl p-5 sm:p-8 bg-gradient-to-br from-[#0F766E] via-[#0E7490] to-[#155E75] text-white shadow-xl space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-teal-100">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              {isEn
                ? "Kemenkes RI / IDAI Immunization & Nutrition Card"
                : "Kartu Imunisasi, Vitamin A & Obat Cacing (Kemenkes RI)"}
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              {isEn
                ? `Immunization Record — ${activeProfile.name}`
                : `Pelacak Imunisasi ${activeProfile.name}`}
            </h1>
            <p className="text-sm text-teal-50/90 max-w-2xl leading-relaxed">
              {isEn
                ? `Age: ${formatChildAgeLabel(liveAgeMonths, true)}. Track primary vaccines, boosters, February/August Vitamin A, and preventive deworming.`
                : `Usia saat ini: ${formatChildAgeLabel(liveAgeMonths, false)}. Catat imunisasi dasar, lanjutan, kapsul Vitamin A (Februari/Agustus), dan obat cacing.`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onOpenPuskesmasMap && (
              <button
                type="button"
                onClick={onOpenPuskesmasMap}
                className="min-h-11 px-4 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Building2 className="w-4 h-4" aria-hidden="true" />
                <span>{isEn ? "Find Puskesmas" : "Cari Puskesmas"}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleExportCsv}
              className="min-h-11 px-4 rounded-xl bg-white text-[#0F766E] hover:bg-teal-50 text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 shadow-sm transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>{isEn ? "Export CSV" : "Ekspor CSV"}</span>
            </button>
          </div>
        </div>

        {/* Multi-child switcher */}
        {profiles.length > 1 && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/15">
            {profiles.map((child) => {
              const isSelected = child.id === activeProfile.id;
              return (
                <button
                  key={child.id}
                  type="button"
                  onClick={() => child.id && onSelectProfile(child.id)}
                  className={cn(
                    "min-h-9 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer",
                    isSelected
                      ? "bg-white text-[#0F766E] shadow-xs"
                      : "bg-white/10 text-white/85 hover:bg-white/20",
                  )}
                >
                  {child.name} ({computeChildAgeInMonths(child)}{" "}
                  {isEn ? "mo" : "bln"})
                </button>
              );
            })}
          </div>
        )}

        {/* Progress Summary */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
          <div className="rounded-2xl bg-white/12 backdrop-blur-xs p-3.5 border border-white/15">
            <p className="text-[11px] font-bold uppercase tracking-wider text-teal-100">
              {isEn ? "Age-Eligible Coverage" : "Kelengkapan Sesuai Usia"}
            </p>
            <p className="text-2xl font-extrabold mt-1">
              {summary.completionPct}%
            </p>
            <p className="text-[11px] text-teal-100/90 mt-0.5">
              {summary.eligibleCompleted}/{summary.eligibleTotal}{" "}
              {isEn ? "doses" : "dosis"}
            </p>
          </div>
          <div className="rounded-2xl bg-white/12 backdrop-blur-xs p-3.5 border border-white/15">
            <p className="text-[11px] font-bold uppercase tracking-wider text-teal-100">
              {isEn ? "Completed" : "Sudah Diberikan"}
            </p>
            <p className="text-2xl font-extrabold mt-1 text-emerald-200">
              {summary.completed}
            </p>
            <p className="text-[11px] text-teal-100/90 mt-0.5">
              {isEn
                ? `of ${summary.total} items`
                : `dari ${summary.total} jadwal`}
            </p>
          </div>
          <div className="rounded-2xl bg-white/12 backdrop-blur-xs p-3.5 border border-white/15">
            <p className="text-[11px] font-bold uppercase tracking-wider text-teal-100">
              {isEn ? "Due / Catch-Up" : "Segera / Kejar"}
            </p>
            <p className="text-2xl font-extrabold mt-1 text-amber-200">
              {summary.dueNow + summary.overdue}
            </p>
            <p className="text-[11px] text-teal-100/90 mt-0.5">
              {summary.overdue > 0
                ? isEn
                  ? `${summary.overdue} overdue`
                  : `${summary.overdue} perlu kejar`
                : isEn
                  ? "On schedule"
                  : "Sesuai jadwal"}
            </p>
          </div>
          <div className="rounded-2xl bg-white/12 backdrop-blur-xs p-3.5 border border-white/15">
            <p className="text-[11px] font-bold uppercase tracking-wider text-teal-100">
              {isEn ? "Upcoming" : "Terjadwal Nanti"}
            </p>
            <p className="text-2xl font-extrabold mt-1">{summary.upcoming}</p>
            <p className="text-[11px] text-teal-100/90 mt-0.5">
              {cloudSynced
                ? isEn
                  ? "Cloud synced"
                  : "Tersinkron Cloud"
                : isEn
                  ? "Local cache"
                  : "Cache lokal"}
            </p>
          </div>
        </div>
      </section>

      {feedback && (
        <LiveStatusBanner tone={feedback.tone}>
          {feedback.text}
        </LiveStatusBanner>
      )}

      {/* Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-[#111A2B] p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="tablist"
          aria-label={isEn ? "Immunization category" : "Kategori imunisasi"}
        >
          {CATEGORY_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={categoryFilter === tab.key}
              onClick={() => setCategoryFilter(tab.key)}
              className={cn(
                "min-h-10 px-3.5 rounded-xl text-xs font-bold transition-colors cursor-pointer",
                categoryFilter === tab.key
                  ? "bg-[#0F766E] text-white shadow-xs"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700",
              )}
            >
              {isEn ? tab.labelEn : tab.labelId}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <label
            htmlFor="imm-status-filter"
            className="text-xs font-semibold text-slate-500 dark:text-slate-400"
          >
            Status:
          </label>
          <select
            id="imm-status-filter"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as "all" | ImmunizationStatus)
            }
            className="min-h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-200 outline-none focus:ring-2 focus:ring-[#0F766E]"
          >
            <option value="all">
              {isEn ? "All Statuses" : "Semua Status"}
            </option>
            <option value="overdue">
              {isEn ? "Overdue / Catch-Up" : "Perlu Kejar (Terlewat)"}
            </option>
            <option value="due_now">
              {isEn ? "Due Now" : "Jadwal Saat Ini"}
            </option>
            <option value="completed">
              {isEn ? "Completed" : "Sudah Diberikan"}
            </option>
            <option value="upcoming">
              {isEn ? "Upcoming" : "Akan Datang"}
            </option>
          </select>
        </div>
      </div>

      {/* Schedule List */}
      {loading ? (
        <div className="py-12 flex items-center justify-center gap-2 text-slate-500 dark:text-slate-400">
          <Loader2
            className="w-5 h-5 animate-spin text-[#0F766E]"
            aria-hidden="true"
          />
          <span className="text-sm font-medium">
            {isEn
              ? "Loading immunization records..."
              : "Memuat catatan imunisasi..."}
          </span>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="bg-white dark:bg-[#111A2B] rounded-3xl p-8 border border-slate-200 dark:border-slate-800 text-center space-y-2">
          <p className="font-bold text-slate-800 dark:text-slate-100">
            {isEn
              ? "No matching immunization items"
              : "Tidak ada jadwal yang cocok dengan filter"}
          </p>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {isEn
              ? "Try switching the category or status filter above."
              : "Coba ubah filter kategori atau status di atas."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredItems.map((item) => {
            const record = recordsByCode.get(item.code);
            const status = evaluateImmunizationStatus(
              item,
              liveAgeMonths,
              record,
            );
            const isVit = item.category === "vitamin_obat";

            const statusBadge =
              status === "completed"
                ? {
                    label: isEn ? "Completed" : "Sudah Diberikan",
                    cls: "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800",
                    Icon: CheckCircle2,
                  }
                : status === "overdue"
                  ? {
                      label: isEn ? "Catch-Up Needed" : "Perlu Kejar",
                      cls: "bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800",
                      Icon: AlertTriangle,
                    }
                  : status === "due_now"
                    ? {
                        label: isEn ? "Due Now" : "Jadwal Saat Ini",
                        cls: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800",
                        Icon: CalendarCheck2,
                      }
                    : {
                        label: isEn ? "Upcoming" : "Akan Datang",
                        cls: "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
                        Icon: Clock,
                      };

            return (
              <article
                key={item.code}
                className={cn(
                  "bg-white dark:bg-[#111A2B] rounded-2xl p-4 sm:p-5 border transition-all flex flex-col justify-between gap-4 shadow-xs",
                  status === "completed"
                    ? "border-emerald-200/80 dark:border-emerald-900/60"
                    : status === "overdue"
                      ? "border-rose-200 dark:border-rose-900/70"
                      : status === "due_now"
                        ? "border-amber-200 dark:border-amber-900/70"
                        : "border-slate-200 dark:border-slate-800",
                )}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={cn(
                          "w-10 h-10 rounded-xl flex items-center justify-center shrink-0",
                          isVit
                            ? "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300"
                            : "bg-[#F0FDFA] dark:bg-teal-950/40 text-[#0F766E] dark:text-[#5EEAD4]",
                        )}
                      >
                        {isVit ? (
                          <Pill className="w-5 h-5" aria-hidden="true" />
                        ) : (
                          <Syringe className="w-5 h-5" aria-hidden="true" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <h2 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white leading-snug">
                          {isEn ? item.nameEn : item.nameId}
                        </h2>
                        <p className="text-xs font-semibold text-[#0F766E] dark:text-[#5EEAD4] mt-0.5">
                          {isEn
                            ? `Recommended: ${item.targetAgeLabelEn}`
                            : `Usia anjuran: ${item.targetAgeLabelId}`}
                        </p>
                      </div>
                    </div>

                    <span
                      className={cn(
                        "inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border shrink-0",
                        statusBadge.cls,
                      )}
                    >
                      <statusBadge.Icon
                        className="w-3.5 h-3.5"
                        aria-hidden="true"
                      />
                      {statusBadge.label}
                    </span>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {isEn ? item.protectionEn : item.protectionId}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isEn ? "Method: " : "Cara pemberian: "}
                    <span className="font-medium text-slate-700 dark:text-slate-200">
                      {isEn ? item.routeEn : item.routeId}
                    </span>
                  </p>

                  {record && (
                    <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900/60 text-xs space-y-1">
                      <p className="font-bold text-emerald-900 dark:text-emerald-200">
                        {isEn ? "Administered: " : "Tanggal diberikan: "}
                        <span>{record.administeredDate}</span>
                      </p>
                      {record.facility && (
                        <p className="text-emerald-800/90 dark:text-emerald-300/90">
                          {isEn ? "Facility: " : "Faskes: "}
                          {record.facility}
                        </p>
                      )}
                      {record.batchNumber && (
                        <p className="text-emerald-800/80 dark:text-emerald-300/80">
                          Batch: {record.batchNumber}
                        </p>
                      )}
                      {record.note && (
                        <p className="text-emerald-800/80 dark:text-emerald-300/80 italic">
                          “{record.note}”
                        </p>
                      )}
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end">
                  <button
                    type="button"
                    onClick={() => openRecordModal(item)}
                    className={cn(
                      "min-h-10 px-4 rounded-xl text-xs font-bold transition-colors cursor-pointer",
                      record
                        ? "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
                        : "bg-[#0F766E] hover:bg-[#115E59] text-white shadow-xs",
                    )}
                  >
                    {record
                      ? isEn
                        ? "Edit Record"
                        : "Ubah Catatan"
                      : isEn
                        ? "Mark as Given"
                        : "Catat Sudah Diberikan"}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <DisclaimerNote
        text={
          isEn
            ? "This digital immunization tracker follows the Indonesian Ministry of Health (Kemenkes RI / Buku KIA) schedule as a personal reminder. Always verify vaccine catch-up schedules, contraindications, and official batch records with your pediatrician, midwife, or Puskesmas."
            : "Pelacak imunisasi ini mengacu pada jadwal Imunisasi Nasional Kemenkes RI (Buku KIA) sebagai pengingat pribadi. Jika ada imunisasi terlewat (catch-up) atau kondisi medis khusus, selalu konsultasikan langsung dengan Dokter Anak, Bidan, atau Puskesmas setempat."
        }
      />

      {/* Record / Edit Modal */}
      <ModalSheet
        open={Boolean(selectedItem)}
        onClose={() => setSelectedItem(null)}
        title={
          selectedItem
            ? isEn
              ? `Record ${selectedItem.nameEn}`
              : `Catat ${selectedItem.nameId}`
            : ""
        }
        description={
          selectedItem
            ? isEn
              ? `Recommended age: ${selectedItem.targetAgeLabelEn}`
              : `Usia anjuran: ${selectedItem.targetAgeLabelId}`
            : undefined
        }
        maxWidthClass="sm:max-w-lg"
      >
        <form onSubmit={handleSaveRecord} className="space-y-4">
          <FormField
            label={isEn ? "Date Administered" : "Tanggal Pemberian"}
            required
          >
            {(props) => (
              <input
                {...props}
                type="date"
                required
                max={new Date().toISOString().split("T")[0]}
                value={administeredDate}
                onChange={(e) => setAdministeredDate(e.target.value)}
                className={MOBILE_INPUT_CLASS}
              />
            )}
          </FormField>

          <FormField
            label={
              isEn
                ? "Health Facility / Posyandu (Optional)"
                : "Faskes / Posyandu / Dokter (Opsional)"
            }
          >
            {(props) => (
              <input
                {...props}
                type="text"
                maxLength={120}
                value={facility}
                onChange={(e) => setFacility(e.target.value)}
                className={MOBILE_INPUT_CLASS}
                placeholder={
                  isEn
                    ? "e.g. Puskesmas Kecamatan / Posyandu Melati"
                    : "Contoh: Puskesmas / Posyandu Melati"
                }
              />
            )}
          </FormField>

          <FormField
            label={
              isEn
                ? "Vaccine Batch / Lot No. (Optional)"
                : "Nomor Batch Vaksin (Opsional)"
            }
          >
            {(props) => (
              <input
                {...props}
                type="text"
                maxLength={60}
                value={batchNumber}
                onChange={(e) => setBatchNumber(e.target.value)}
                className={MOBILE_INPUT_CLASS}
                placeholder={isEn ? "e.g. BIO-2409A" : "Contoh: BIO-2409A"}
              />
            )}
          </FormField>

          <FormField
            label={
              isEn
                ? "Post-Vaccination Notes (Optional)"
                : "Catatan / KIPI Ringan (Opsional)"
            }
          >
            {(props) => (
              <textarea
                {...props}
                rows={2}
                maxLength={300}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className={cn(
                  MOBILE_INPUT_CLASS,
                  "min-h-20 py-2.5 resize-none",
                )}
                placeholder={
                  isEn
                    ? "e.g. Mild fever managed with paracetamol"
                    : "Contoh: Demam ringan 1 hari, sudah membaik"
                }
              />
            )}
          </FormField>

          <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            {selectedItem && recordsByCode.has(selectedItem.code) ? (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleDeleteRecord()}
                className="min-h-11 px-4 rounded-xl border border-rose-200 dark:border-rose-900/70 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                <span>{isEn ? "Remove Record" : "Hapus Catatan"}</span>
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2 justify-end">
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="min-h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                {isEn ? "Cancel" : "Batal"}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-11 px-5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {saving && (
                  <Loader2
                    className="w-4 h-4 animate-spin"
                    aria-hidden="true"
                  />
                )}
                <span>{isEn ? "Save Record" : "Simpan Catatan"}</span>
              </button>
            </div>
          </div>
        </form>
      </ModalSheet>
    </div>
  );
}
