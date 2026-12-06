import React, { useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Baby,
  Bell,
  ClipboardCheck,
  Clock,
  FileWarning,
  LifeBuoy,
  RefreshCw,
  ShieldCheck,
  ShieldAlert,
  Users,
  ArrowRight,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { CoreAdminStats } from "../hooks/useAdminCounts";
import { adminApiFetch, formatDateTimeId } from "../lib/adminActions";
import { UserProfile } from "../../../types";
import { useLanguage } from "../../../contexts/LanguageContext";
import ChartA11yWrapper from "../../ui/ChartA11yWrapper";

export type AdminTabKey =
  | "overview"
  | "users"
  | "nakes"
  | "assignments"
  | "analytics"
  | "followups"
  | "rusdi"
  | "system"
  | "announcements"
  | "reports"
  | "governance"
  | "logs";

interface OverviewTabProps {
  userProfile: UserProfile;
  stats: CoreAdminStats | null;
  loading: boolean;
  onRefresh: () => void;
  onNavigateTab: (tab: AdminTabKey) => void;
}

export default function OverviewTab({
  userProfile,
  stats,
  loading,
  onRefresh,
  onNavigateTab,
}: OverviewTabProps) {
  const { t, language } = useLanguage();
  const isEn = language === "en";
  const [healthWarnings, setHealthWarnings] = useState<string[]>([]);

  useEffect(() => {
    adminApiFetch<{ warnings?: string[] }>("/system/health").then((res) => {
      if (res.ok && Array.isArray(res.data?.warnings)) {
        setHealthWarnings(res.data!.warnings);
      }
    });
  }, []);

  if (loading && !stats) {
    return (
      <div className="flex items-center justify-center p-16">
        <Activity className="w-8 h-8 text-[#0F766E] animate-spin" />
      </div>
    );
  }

  const s = stats ?? {
    totalOrangTua: 0,
    totalAnak: 0,
    totalNakesVerified: 0,
    totalNakesPending: 0,
    totalScreenings: 0,
    outcomeAppropriate: 0,
    outcomeDoubtful: 0,
    outcomeDeviation: 0,
    openTickets: 0,
    pendingDataRequests: 0,
    fetchedAt: Date.now(),
  };

  const chartData = [
    { name: isEn ? "Parents" : "Orang Tua", total: s.totalOrangTua },
    { name: isEn ? "Children" : "Anak", total: s.totalAnak },
    {
      name: isEn ? "Verified Nakes" : "Nakes Aktif",
      total: s.totalNakesVerified,
    },
    { name: isEn ? "Screenings" : "Skrining KPSP", total: s.totalScreenings },
  ];

  const kpiCards = [
    {
      label: t("admin.stats.parents"),
      value: s.totalOrangTua,
      icon: Users,
      accent: "bg-blue-500/10 text-blue-600 dark:text-blue-400",
      tab: "users" as AdminTabKey,
    },
    {
      label: t("admin.stats.children"),
      value: s.totalAnak,
      icon: Baby,
      accent: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
      tab: "analytics" as AdminTabKey,
    },
    {
      label: t("admin.stats.nakes_verified"),
      value: s.totalNakesVerified,
      icon: ShieldCheck,
      accent: "bg-purple-500/10 text-purple-600 dark:text-purple-400",
      tab: "nakes" as AdminTabKey,
    },
    {
      label: t("admin.stats.nakes_pending"),
      value: s.totalNakesPending,
      icon: Clock,
      accent:
        s.totalNakesPending > 0
          ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
          : "bg-slate-500/10 text-slate-500",
      tab: "nakes" as AdminTabKey,
    },
    {
      label: t("admin.stats.screenings"),
      value: s.totalScreenings,
      icon: ClipboardCheck,
      accent: "bg-teal-500/10 text-[#0F766E] dark:text-teal-400",
      tab: "analytics" as AdminTabKey,
    },
    {
      label: t("admin.stats.deviations"),
      value: s.outcomeDeviation,
      icon: AlertTriangle,
      accent:
        s.outcomeDeviation > 0
          ? "bg-rose-500/15 text-rose-600 dark:text-rose-400"
          : "bg-slate-500/10 text-slate-500",
      tab: "followups" as AdminTabKey,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            {t("admin.tab.overview")}
          </h2>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex items-center gap-2 min-h-11 px-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <RefreshCw
            aria-hidden="true"
            className={`w-4 h-4 ${loading ? "animate-spin" : ""}`}
          />
          {t("admin.refresh")}
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={() => onNavigateTab(card.tab)}
              className="text-left bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 hover:border-[#0F766E]/40 p-5 rounded-[24px] shadow-sm transition-all flex items-center gap-4 group cursor-pointer"
            >
              <div
                className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${card.accent}`}
              >
                <Icon className="w-6 h-6" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 truncate">
                  {card.label}
                </p>
                <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-0.5">
                  {card.value.toLocaleString("id-ID")}
                </p>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-[#0F766E] group-hover:translate-x-0.5 transition-all" />
            </button>
          );
        })}
      </div>

      {/* Actionable Alerts + Security Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-[28px] p-6 shadow-sm">
          <h3 className="font-bold text-slate-900 dark:text-white text-base border-b border-slate-100 dark:border-slate-800 pb-3 mb-5">
            {isEn ? "Platform Overview Chart" : "Ringkasan Statistik Platform"}
          </h3>
          <ChartA11yWrapper
            summaryLabel={
              isEn
                ? `Platform overview: ${s.totalOrangTua} parents, ${s.totalAnak} children, ${s.totalNakesVerified} verified health workers, ${s.totalScreenings} KPSP screenings.`
                : `Ringkasan platform: ${s.totalOrangTua} orang tua, ${s.totalAnak} anak, ${s.totalNakesVerified} nakes aktif, ${s.totalScreenings} skrining KPSP.`
            }
            tableCaption={isEn ? "Platform overview statistics" : "Tabel ringkasan statistik platform"}
            columns={[
              { key: "name", header: isEn ? "Metric" : "Metrik", render: (r) => <span className="font-semibold">{r.name}</span> },
              { key: "total", header: isEn ? "Total" : "Jumlah", align: "right", render: (r) => r.total.toLocaleString("id-ID") },
            ]}
            rows={chartData}
            getRowKey={(r) => r.name}
          >
            <div className="h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartData}
                  margin={{ top: 10, right: 12, left: -16, bottom: 5 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="#E2E8F0"
                  />
                  <XAxis
                    dataKey="name"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: "#64748B" }}
                    minTickGap={16}
                    dy={8}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: "#64748B" }}
                    allowDecimals={false}
                  />
                  <Tooltip
                    cursor={{ fill: "rgba(15,118,110,0.06)" }}
                    contentStyle={{
                      borderRadius: "14px",
                      border: "none",
                      boxShadow: "0 10px 20px -5px rgb(0 0 0 / 0.15)",
                    }}
                  />
                  <Bar
                    dataKey="total"
                    fill="#0F766E"
                    radius={[8, 8, 8, 8]}
                    barSize={40}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </ChartA11yWrapper>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 text-center">
            <div className="p-2.5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30">
              <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                {isEn ? "Appropriate (9-10)" : "Sesuai (9–10)"}
              </p>
              <p className="text-lg font-extrabold text-emerald-900 dark:text-emerald-100">
                {s.outcomeAppropriate}
              </p>
            </div>
            <div className="p-2.5 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30">
              <p className="text-[11px] font-bold text-amber-700 dark:text-amber-300">
                {isEn ? "Doubtful (7-8)" : "Meragukan (7–8)"}
              </p>
              <p className="text-lg font-extrabold text-amber-900 dark:text-amber-100">
                {s.outcomeDoubtful}
              </p>
            </div>
            <div className="p-2.5 rounded-2xl bg-rose-50/70 dark:bg-rose-950/30">
              <p className="text-[11px] font-bold text-rose-700 dark:text-rose-300">
                {isEn ? "Deviation (<7)" : "Penyimpangan (<7)"}
              </p>
              <p className="text-lg font-extrabold text-rose-900 dark:text-rose-100">
                {s.outcomeDeviation}
              </p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 space-y-4">
          {/* Operational Queue Box */}
          <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-[28px] p-6 shadow-sm">
            <h3 className="font-bold text-slate-900 dark:text-white text-base mb-4 flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#0F766E]" />
              {isEn ? "Operational Alerts" : "Perlu Perhatian Segera"}
            </h3>
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => onNavigateTab("nakes")}
                className="w-full min-h-12 flex items-center justify-between gap-2 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <span className="text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-2 text-left">
                  <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0" aria-hidden="true" />
                  {isEn
                    ? "Pending Nakes Verifications"
                    : "Antrean Verifikasi Nakes"}
                </span>
                <span
                  className={`text-xs font-extrabold px-2.5 py-0.5 rounded-full tabular-nums shrink-0 ${s.totalNakesPending > 0 ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300" : "bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300"}`}
                >
                  {s.totalNakesPending}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onNavigateTab("followups")}
                className="w-full min-h-12 flex items-center justify-between gap-2 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <span className="text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-2 text-left">
                  <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" aria-hidden="true" />
                  {isEn
                    ? "High-Risk Screenings (<7)"
                    : "Skrining Penyimpangan (<7)"}
                </span>
                <span className="text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 tabular-nums shrink-0">
                  {s.outcomeDeviation}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onNavigateTab("governance")}
                className="w-full min-h-12 flex items-center justify-between gap-2 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <span className="text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-2 text-left">
                  <LifeBuoy className="w-4 h-4 text-blue-500 shrink-0" aria-hidden="true" />
                  {isEn ? "Open Support Tickets" : "Tiket Bantuan Terbuka"}
                </span>
                <span className="text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 tabular-nums shrink-0">
                  {s.openTickets}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onNavigateTab("governance")}
                className="w-full min-h-12 flex items-center justify-between gap-2 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <span className="text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-2 text-left">
                  <FileWarning className="w-4 h-4 text-purple-500 shrink-0" aria-hidden="true" />
                  {isEn
                    ? "Pending PDP Data Requests"
                    : "Permintaan Data UU PDP"}
                </span>
                <span className="text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300 tabular-nums shrink-0">
                  {s.pendingDataRequests}
                </span>
              </button>
            </div>

            {healthWarnings.length > 0 && (
              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                {healthWarnings.map((w, idx) => (
                  <p
                    key={idx}
                    className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 px-3 py-2 rounded-xl leading-relaxed"
                  >
                    • {w}
                  </p>
                ))}
              </div>
            )}
          </div>

          {/* EF-14 Single Admin Security Card */}
          <div className="bg-gradient-to-br from-[#263c32] to-[#1a2c24] text-white rounded-[28px] p-5 shadow-md">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" />
                {isEn ? "Single Admin Account" : "Akun Admin Tunggal (K-2)"}
              </span>
              <button
                type="button"
                onClick={() => onNavigateTab("system")}
                className="text-[11px] font-semibold text-white/75 hover:text-white underline cursor-pointer"
              >
                {isEn ? "Security Guide" : "Panduan Keamanan"}
              </button>
            </div>
            <p className="text-sm font-bold truncate">
              {userProfile.name || userProfile.email}
            </p>
            <p className="text-xs text-white/70 mt-1">
              {isEn ? "Last active: " : "Aktivitas terakhir: "}
              {formatDateTimeId(userProfile.lastActive || new Date())}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
