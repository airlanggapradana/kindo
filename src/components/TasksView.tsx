import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from "firebase/firestore";
import {
  Activity,
  Baby,
  CalendarClock,
  Check,
  CheckCircle2,
  Flame,
  Loader2,
  MessageSquare,
  Play,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
} from "lucide-react";
import { db } from "../lib/firebase";
import { cn } from "../lib/utils";
import { computeChildAgeInMonths } from "../lib/childAge";
import { useLanguage } from "../contexts/LanguageContext";
import {
  computeDailyStreak,
  generateRecommendedTasks,
  isCompletedToday,
  todayIsoDate,
} from "../lib/taskRecommendations";
import type {
  ChildProfile,
  ChildTask,
  ChildTaskCategory,
  ChildTaskFrequency,
  QuestionnaireResult,
} from "../types";
import ModalSheet from "./ui/ModalSheet";
import { FormField, MOBILE_INPUT_CLASS } from "./ui/FormField";
import { LiveStatusBanner } from "./ui/LiveStatus";

interface TasksViewProps {
  uid: string;
  profiles: ChildProfile[];
  activeProfileId: string | null;
  onSelectProfile: (id: string) => void;
  onStartScreening: () => void;
  onGoToChat: () => void;
}

const CATEGORY_META: Record<
  ChildTaskCategory,
  { id: string; en: string; badge: string }
> = {
  gerak_kasar: {
    id: "Gerak Kasar",
    en: "Gross Motor",
    badge:
      "bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-950/50 dark:text-teal-300 dark:border-teal-800",
  },
  gerak_halus: {
    id: "Gerak Halus",
    en: "Fine Motor",
    badge:
      "bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800",
  },
  bicara_bahasa: {
    id: "Bicara & Bahasa",
    en: "Speech & Language",
    badge:
      "bg-purple-50 text-purple-800 border-purple-200 dark:bg-purple-950/50 dark:text-purple-300 dark:border-purple-800",
  },
  kemandirian: {
    id: "Sosial & Mandiri",
    en: "Social & Independence",
    badge:
      "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800",
  },
  skrining: {
    id: "Jadwal Skrining",
    en: "Screening Schedule",
    badge:
      "bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800",
  },
  antropometri: {
    id: "Antropometri",
    en: "Growth Check",
    badge:
      "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800",
  },
};

export default function TasksView({
  uid,
  profiles,
  activeProfileId,
  onSelectProfile,
  onStartScreening,
  onGoToChat,
}: TasksViewProps) {
  const { language } = useLanguage();
  const isEn = language === "en";
  const today = todayIsoDate();

  const activeProfile = useMemo(
    () => profiles.find((p) => p.id === activeProfileId) || profiles[0] || null,
    [profiles, activeProfileId],
  );

  const [tasks, setTasks] = useState<ChildTask[]>([]);
  const [latestResult, setLatestResult] = useState<QuestionnaireResult | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<
    "all" | "pending" | "done" | "stimulation" | "schedule"
  >("all");
  const [feedback, setFeedback] = useState<{
    tone: "success" | "error" | "info";
    text: string;
  } | null>(null);
  const [savingTaskId, setSavingTaskId] = useState<string | null>(null);

  // Add custom task modal state
  const [addOpen, setAddOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newCategory, setNewCategory] =
    useState<ChildTaskCategory>("gerak_kasar");
  const [newFrequency, setNewFrequency] =
    useState<ChildTaskFrequency>("harian");
  const [newDueDate, setNewDueDate] = useState("");
  const [submittingCustom, setSubmittingCustom] = useState(false);

  const cacheKey = activeProfile?.id
    ? `kindo_tasks_${uid}_${activeProfile.id}`
    : null;

  const persistTask = useCallback(
    async (task: ChildTask) => {
      if (!activeProfile?.id) return;
      const payload: Record<string, unknown> = {
        userId: uid,
        profileId: activeProfile.id,
        title: task.title,
        description: task.description,
        category: task.category,
        frequency: task.frequency,
        source: task.source,
        completed: task.completed,
        completedDates: task.completedDates || [],
        updatedAt: serverTimestamp(),
      };
      if (task.titleEn) payload.titleEn = task.titleEn;
      if (task.descriptionEn) payload.descriptionEn = task.descriptionEn;
      if (task.dueDate) payload.dueDate = task.dueDate;
      await setDoc(doc(db, "childTasks", task.id), payload, { merge: true });
    },
    [uid, activeProfile?.id],
  );

  const loadTasks = useCallback(async () => {
    if (!activeProfile?.id) {
      setTasks([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [tasksSnap, resultsSnap] = await Promise.all([
        getDocs(
          query(
            collection(db, "childTasks"),
            where("userId", "==", uid),
            where("profileId", "==", activeProfile.id),
          ),
        ).catch(() => null),
        getDocs(
          query(
            collection(db, "questionnaireResults"),
            where("userId", "==", uid),
            orderBy("createdAt", "desc"),
          ),
        ).catch(() => null),
      ]);

      const childResults = (resultsSnap?.docs || [])
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ...data,
            createdAt: data.createdAt?.toDate
              ? data.createdAt.toDate().toISOString()
              : typeof data.createdAt === "string"
                ? data.createdAt
                : new Date().toISOString(),
          } as QuestionnaireResult;
        })
        .filter((r) => r.profileId === activeProfile.id);

      const latest = childResults[0] || null;
      setLatestResult(latest);

      const storedTasks: ChildTask[] = (tasksSnap?.docs || []).map(
        (d) => ({ id: d.id, ...d.data() }) as ChildTask,
      );

      if (storedTasks.length > 0) {
        setTasks(storedTasks);
        if (cacheKey)
          localStorage.setItem(cacheKey, JSON.stringify(storedTasks));
      } else {
        // Check local cache or generate initial recommendations from latest KPSP
        let initial: ChildTask[] = [];
        if (cacheKey) {
          try {
            const cached = JSON.parse(localStorage.getItem(cacheKey) || "null");
            if (Array.isArray(cached) && cached.length > 0) initial = cached;
          } catch {
            // ignore
          }
        }
        if (initial.length === 0) {
          initial = generateRecommendedTasks(uid, activeProfile, latest);
          // Persist generated tasks to Firestore in background
          await Promise.allSettled(initial.map((t) => persistTask(t)));
        }
        setTasks(initial);
        if (cacheKey) localStorage.setItem(cacheKey, JSON.stringify(initial));
      }
    } finally {
      setLoading(false);
    }
  }, [uid, activeProfile, cacheKey, persistTask]);

  useEffect(() => {
    void loadTasks();
  }, [loadTasks]);

  const handleToggleTask = async (task: ChildTask) => {
    setSavingTaskId(task.id);
    const doneNow = isCompletedToday(task, today);
    let updatedTask: ChildTask;

    if (task.frequency === "harian") {
      const prevDates = task.completedDates || [];
      const nextDates = doneNow
        ? prevDates.filter((d) => d !== today)
        : Array.from(new Set([...prevDates, today])).sort();
      updatedTask = {
        ...task,
        completed: !doneNow,
        completedDates: nextDates,
      };
    } else {
      updatedTask = {
        ...task,
        completed: !doneNow,
        completedDates: !doneNow
          ? Array.from(new Set([...(task.completedDates || []), today]))
          : task.completedDates || [],
      };
    }

    const nextList = tasks.map((item) =>
      item.id === task.id ? updatedTask : item,
    );
    setTasks(nextList);
    if (cacheKey) localStorage.setItem(cacheKey, JSON.stringify(nextList));

    try {
      await persistTask(updatedTask);
    } catch {
      setFeedback({
        tone: "info",
        text: isEn
          ? "Progress saved locally. Cloud sync will retry automatically."
          : "Progres tersimpan di perangkat. Sinkronisasi cloud akan dicoba kembali.",
      });
    } finally {
      setSavingTaskId(null);
    }
  };

  const handleSyncRecommendations = async () => {
    if (!activeProfile?.id) return;
    setLoading(true);
    setFeedback(null);
    try {
      const recommended = generateRecommendedTasks(
        uid,
        activeProfile,
        latestResult,
      );
      const customTasks = tasks.filter((t) => t.source === "custom");
      const existingMap = new Map(tasks.map((t) => [t.id, t]));
      const mergedAuto = recommended.map((rec) => {
        const existing = existingMap.get(rec.id);
        if (!existing) return rec;
        return {
          ...rec,
          completed: existing.completed,
          completedDates: existing.completedDates || [],
        };
      });
      const merged = [...mergedAuto, ...customTasks];
      setTasks(merged);
      if (cacheKey) localStorage.setItem(cacheKey, JSON.stringify(merged));
      await Promise.allSettled(mergedAuto.map((t) => persistTask(t)));
      setFeedback({
        tone: "success",
        text: isEn
          ? "Stimulation tasks refreshed from the latest KPSP screening."
          : "Daftar tugas stimulasi diperbarui sesuai hasil skrining KPSP terbaru.",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleCreateCustomTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProfile?.id || !newTitle.trim()) return;
    setSubmittingCustom(true);
    setFeedback(null);
    try {
      const id = `custom_${activeProfile.id}_${Date.now()}`;
      const created: ChildTask = {
        id,
        userId: uid,
        profileId: activeProfile.id,
        title: newTitle.trim(),
        description:
          newDesc.trim() ||
          (isEn
            ? "Parent custom stimulation task."
            : "Tugas stimulasi mandiri orang tua."),
        category: newCategory,
        frequency: newFrequency,
        source: "custom",
        completed: false,
        completedDates: [],
        ...(newDueDate ? { dueDate: newDueDate } : {}),
      };
      const next = [created, ...tasks];
      setTasks(next);
      if (cacheKey) localStorage.setItem(cacheKey, JSON.stringify(next));
      await persistTask(created).catch(() => {});
      setNewTitle("");
      setNewDesc("");
      setNewDueDate("");
      setAddOpen(false);
      setFeedback({
        tone: "success",
        text: isEn ? "Custom task added." : "Tugas baru berhasil ditambahkan.",
      });
    } finally {
      setSubmittingCustom(false);
    }
  };

  const handleDeleteTask = async (task: ChildTask) => {
    const next = tasks.filter((item) => item.id !== task.id);
    setTasks(next);
    if (cacheKey) localStorage.setItem(cacheKey, JSON.stringify(next));
    await deleteDoc(doc(db, "childTasks", task.id)).catch(() => {});
  };

  const stats = useMemo(() => {
    const total = tasks.length;
    const doneToday = tasks.filter((t) => isCompletedToday(t, today)).length;
    const pct = total > 0 ? Math.round((doneToday / total) * 100) : 0;
    const bestStreak = tasks.reduce(
      (max, t) => Math.max(max, computeDailyStreak(t.completedDates)),
      0,
    );
    return { total, doneToday, pct, bestStreak };
  }, [tasks, today]);

  const filteredTasks = useMemo(() => {
    return tasks.filter((task) => {
      const done = isCompletedToday(task, today);
      if (filter === "pending") return !done;
      if (filter === "done") return done;
      if (filter === "stimulation") {
        return [
          "gerak_kasar",
          "gerak_halus",
          "bicara_bahasa",
          "kemandirian",
        ].includes(task.category);
      }
      if (filter === "schedule") {
        return ["skrining", "antropometri"].includes(task.category);
      }
      return true;
    });
  }, [tasks, filter, today]);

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
            ? "Daily stimulation tasks and screening schedules will appear once a child profile is registered."
            : "Daftar tugas stimulasi harian dan jadwal skrining akan otomatis disusun setelah Anda menambahkan profil anak."}
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-full mx-auto space-y-6 pb-16 font-sans">
      {/* Header Banner */}
      <section className="rounded-3xl p-5 sm:p-8 bg-gradient-to-br from-[#0F766E] via-[#115E59] to-[#134E4A] text-white shadow-xl space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-teal-100">
              {isEn
                ? "Daily Stimulation & Care Checklist"
                : "Checklist Stimulasi & Jadwal Harian"}
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              {isEn
                ? `Tasks for ${activeProfile.name}`
                : `Tugas Stimulasi ${activeProfile.name}`}
            </h1>
            <p className="text-sm text-teal-50/90 max-w-2xl leading-relaxed">
              {isEn
                ? "Automatically tailored from KPSP screening results and Kemenkes RI monitoring intervals. Check off completed activities each day."
                : "Disusun otomatis dari hasil skrining KPSP terakhir dan jadwal pemantauan Kemenkes RI. Centang aktivitas yang sudah dilakukan hari ini."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => void handleSyncRecommendations()}
              disabled={loading}
              className="min-h-11 px-4 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
            >
              <RefreshCw
                className={cn("w-4 h-4", loading && "animate-spin")}
                aria-hidden="true"
              />
              <span>{isEn ? "Refresh Plan" : "Sinkronkan KPSP"}</span>
            </button>
            <button
              type="button"
              onClick={() => setAddOpen(true)}
              className="min-h-11 px-4 rounded-xl bg-white text-[#0F766E] hover:bg-teal-50 text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 shadow-sm transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>{isEn ? "Add Task" : "Tambah Tugas"}</span>
            </button>
          </div>
        </div>

        {/* Multi-child switcher pills */}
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

        {/* KPI progress bar */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
          <div className="rounded-2xl bg-white/10 border border-white/15 p-4">
            <div className="text-xs font-semibold text-teal-100">
              {isEn ? "Today’s Progress" : "Progres Hari Ini"}
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-extrabold tabular-nums">
                {stats.doneToday}/{stats.total}
              </span>
              <span className="text-xs font-bold text-teal-200 tabular-nums">
                ({stats.pct}%)
              </span>
            </div>
            <div className="mt-2 h-2 rounded-full bg-black/25 overflow-hidden">
              <div
                className="h-full bg-teal-300 rounded-full transition-all duration-300"
                style={{ width: `${stats.pct}%` }}
              />
            </div>
          </div>

          <div className="rounded-2xl bg-white/10 border border-white/15 p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-400/20 text-amber-200 flex items-center justify-center shrink-0">
              <Flame className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <div className="text-xs font-semibold text-teal-100">
                {isEn ? "Best Daily Streak" : "Runtutan Harian Terbaik"}
              </div>
              <div className="text-xl font-extrabold tabular-nums">
                {stats.bestStreak} {isEn ? "days" : "hari"}
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-white/10 border border-white/15 p-4 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-teal-100">
                {isEn ? "Latest KPSP Basis" : "Dasar KPSP Terakhir"}
              </div>
              <div className="text-base font-extrabold mt-0.5">
                {latestResult
                  ? `${isEn ? "Score" : "Skor"} ${latestResult.totalScore}/10`
                  : isEn
                    ? "Not screened yet"
                    : "Belum skrining"}
              </div>
            </div>
            <button
              type="button"
              onClick={
                latestResult && latestResult.totalScore < 7
                  ? onGoToChat
                  : onStartScreening
              }
              className="min-h-10 px-3 rounded-xl bg-white/20 hover:bg-white/30 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              {latestResult && latestResult.totalScore < 7 ? (
                <>
                  <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isEn ? "Consult" : "Konsultasi"}</span>
                </>
              ) : (
                <>
                  <Play
                    className="w-3.5 h-3.5 fill-current"
                    aria-hidden="true"
                  />
                  <span>{isEn ? "Screen" : "Skrining"}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </section>

      {feedback && (
        <LiveStatusBanner tone={feedback.tone}>
          {feedback.text}
        </LiveStatusBanner>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: "all", label: isEn ? "All Tasks" : "Semua Tugas" },
            { id: "pending", label: isEn ? "Remaining" : "Belum Selesai" },
            { id: "done", label: isEn ? "Completed" : "Selesai" },
            { id: "stimulation", label: isEn ? "Stimulation" : "Stimulasi" },
            { id: "schedule", label: isEn ? "Schedule" : "Jadwal" },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setFilter(item.id)}
            className={cn(
              "min-h-10 px-4 rounded-xl text-xs sm:text-sm font-bold border transition-colors cursor-pointer",
              filter === item.id
                ? "bg-[#0F766E] text-white border-[#0F766E] shadow-xs"
                : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Task List */}
      {loading ? (
        <div
          role="status"
          className="py-16 flex flex-col items-center gap-2 text-slate-500"
        >
          <Loader2
            className="w-7 h-7 animate-spin text-[#0F766E]"
            aria-hidden="true"
          />
          <span className="text-sm">
            {isEn ? "Loading tasks..." : "Memuat daftar tugas..."}
          </span>
        </div>
      ) : filteredTasks.length === 0 ? (
        <div className="p-10 text-center rounded-3xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 space-y-2">
          <CheckCircle2
            className="w-8 h-8 mx-auto text-[#0F766E] dark:text-[#5EEAD4]"
            aria-hidden="true"
          />
          <p className="font-bold text-slate-800 dark:text-slate-100">
            {isEn ? "No tasks in this view" : "Tidak ada tugas pada filter ini"}
          </p>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            {isEn
              ? "Great job! Switch filters or add a new custom stimulation activity."
              : "Hebat! Coba ganti filter atau tambahkan aktivitas stimulasi mandiri baru."}
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {filteredTasks.map((task) => {
            const done = isCompletedToday(task, today);
            const cat =
              CATEGORY_META[task.category] || CATEGORY_META.gerak_kasar;
            const streak =
              task.frequency === "harian"
                ? computeDailyStreak(task.completedDates)
                : 0;
            const titleText = isEn && task.titleEn ? task.titleEn : task.title;
            const descText =
              isEn && task.descriptionEn
                ? task.descriptionEn
                : task.description;

            return (
              <li
                key={task.id}
                className={cn(
                  "rounded-2xl border p-4 sm:p-5 transition-all flex items-start gap-3.5 sm:gap-4",
                  done
                    ? "bg-emerald-50/40 dark:bg-emerald-950/15 border-emerald-200/80 dark:border-emerald-900/50"
                    : "bg-white dark:bg-[#111A2B] border-slate-200 dark:border-slate-800 shadow-xs hover:border-[#0F766E]/50",
                )}
              >
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={done}
                  aria-label={titleText}
                  disabled={savingTaskId === task.id}
                  onClick={() => void handleToggleTask(task)}
                  className={cn(
                    "mt-0.5 w-7 h-7 rounded-xl border-2 flex items-center justify-center shrink-0 transition-all cursor-pointer",
                    done
                      ? "bg-[#0F766E] border-[#0F766E] text-white"
                      : "border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 hover:border-[#0F766E]",
                  )}
                >
                  {done && (
                    <Check className="w-4 h-4 stroke-[3]" aria-hidden="true" />
                  )}
                </button>

                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        "text-[11px] font-bold px-2.5 py-0.5 rounded-full border",
                        cat.badge,
                      )}
                    >
                      {isEn ? cat.en : cat.id}
                    </span>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 capitalize">
                      {task.frequency === "harian"
                        ? isEn
                          ? "Daily"
                          : "Harian"
                        : task.frequency === "mingguan"
                          ? isEn
                            ? "Weekly"
                            : "Mingguan"
                          : isEn
                            ? "One-time"
                            : "Sekali"}
                    </span>
                    {task.dueDate && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                        <CalendarClock
                          className="w-3.5 h-3.5"
                          aria-hidden="true"
                        />
                        <span>{task.dueDate}</span>
                      </span>
                    )}
                    {streak > 0 && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-600 dark:text-amber-400">
                        <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{streak}d</span>
                      </span>
                    )}
                  </div>

                  <h2
                    className={cn(
                      "text-sm sm:text-base font-bold leading-snug",
                      done
                        ? "line-through text-slate-500 dark:text-slate-400"
                        : "text-slate-900 dark:text-white",
                    )}
                  >
                    {titleText}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {descText}
                  </p>
                </div>

                {task.source === "custom" && (
                  <button
                    type="button"
                    onClick={() => void handleDeleteTask(task)}
                    aria-label={isEn ? "Delete task" : "Hapus tugas"}
                    className="w-10 h-10 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {/* Modal Tambah Tugas Mandiri */}
      <ModalSheet
        open={addOpen}
        onClose={() => setAddOpen(false)}
        mobileVariant="sheet"
        maxWidthClass="sm:max-w-lg"
        title={
          isEn
            ? "Add Custom Stimulation Task"
            : "Tambah Tugas Stimulasi Mandiri"
        }
        headerIcon={
          <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/50 text-[#0F766E] dark:text-[#5EEAD4] flex items-center justify-center">
            <Activity className="w-5 h-5" aria-hidden="true" />
          </div>
        }
      >
        <form onSubmit={handleCreateCustomTask} className="space-y-4">
          <FormField label={isEn ? "Task Title" : "Judul Tugas"} required>
            {(props) => (
              <input
                {...props}
                required
                maxLength={200}
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder={
                  isEn
                    ? "e.g. Read a picture book for 10 minutes"
                    : "Contoh: Membacakan buku cerita bergambar 10 menit"
                }
                className={MOBILE_INPUT_CLASS}
              />
            )}
          </FormField>

          <FormField
            label={isEn ? "Notes / Steps" : "Deskripsi / Cara Stimulasi"}
          >
            {(props) => (
              <textarea
                {...props}
                rows={3}
                maxLength={1000}
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder={
                  isEn
                    ? "Optional instructions or target milestone..."
                    : "Opsional: langkah bermain atau target kemampuan..."
                }
                className={MOBILE_INPUT_CLASS}
              />
            )}
          </FormField>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label={isEn ? "Aspect / Category" : "Aspek / Kategori"}>
              {(props) => (
                <select
                  {...props}
                  value={newCategory}
                  onChange={(e) =>
                    setNewCategory(e.target.value as ChildTaskCategory)
                  }
                  className={MOBILE_INPUT_CLASS}
                >
                  {(Object.keys(CATEGORY_META) as ChildTaskCategory[]).map(
                    (key) => (
                      <option key={key} value={key}>
                        {isEn ? CATEGORY_META[key].en : CATEGORY_META[key].id}
                      </option>
                    ),
                  )}
                </select>
              )}
            </FormField>

            <FormField label={isEn ? "Frequency" : "Frekuensi"}>
              {(props) => (
                <select
                  {...props}
                  value={newFrequency}
                  onChange={(e) =>
                    setNewFrequency(e.target.value as ChildTaskFrequency)
                  }
                  className={MOBILE_INPUT_CLASS}
                >
                  <option value="harian">{isEn ? "Daily" : "Harian"}</option>
                  <option value="mingguan">
                    {isEn ? "Weekly" : "Mingguan"}
                  </option>
                  <option value="sekali">{isEn ? "One-time" : "Sekali"}</option>
                </select>
              )}
            </FormField>
          </div>

          <FormField
            label={
              isEn ? "Target Date (Optional)" : "Target Tanggal (Opsional)"
            }
          >
            {(props) => (
              <input
                {...props}
                type="date"
                value={newDueDate}
                onChange={(e) => setNewDueDate(e.target.value)}
                className={MOBILE_INPUT_CLASS}
              />
            )}
          </FormField>

          <button
            type="submit"
            disabled={submittingCustom || !newTitle.trim()}
            className="w-full min-h-12 rounded-xl bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-60 text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {submittingCustom && (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            )}
            <span>{isEn ? "Save Task" : "Simpan Tugas"}</span>
          </button>
        </form>
      </ModalSheet>
    </div>
  );
}
