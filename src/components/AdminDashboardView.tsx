import React, { lazy, Suspense, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRightLeft,
  BarChart3,
  Bell,
  Bot,
  ChevronDown,
  FileBarChart2,
  FileText,
  LayoutDashboard,
  Megaphone,
  Scale,
  Server,
  ShieldCheck,
  Users,
} from "lucide-react";
import { UserProfile } from "../types";
import { cn } from "../lib/utils";
import { useLanguage } from "../contexts/LanguageContext";
import {
  AdminToastContainer,
  useAdminToast,
} from "./admin/components/AdminToast";
import { useCoreAdminStats } from "./admin/hooks/useAdminCounts";
import OverviewTab, { AdminTabKey } from "./admin/tabs/OverviewTab";
import ModalSheet from "./ui/ModalSheet";

// Lazy-loaded tabs so inactive tabs never load bundles or trigger Firestore queries (EF-01)
const UsersTab = lazy(() => import("./admin/tabs/UsersTab"));
const NakesVerificationTab = lazy(
  () => import("./admin/tabs/NakesVerificationTab"),
);
const AssignmentsTab = lazy(() => import("./admin/tabs/AssignmentsTab"));
const AnalyticsTab = lazy(() => import("./admin/tabs/AnalyticsTab"));
const FollowUpTab = lazy(() => import("./admin/tabs/FollowUpTab"));
const RusdiTab = lazy(() => import("./admin/tabs/RusdiTab"));
const SystemTab = lazy(() => import("./admin/tabs/SystemTab"));
const AnnouncementsTab = lazy(() => import("./admin/tabs/AnnouncementsTab"));
const ReportsTab = lazy(() => import("./admin/tabs/ReportsTab"));
const GovernanceTab = lazy(() => import("./admin/tabs/GovernanceTab"));
const AuditLogTab = lazy(() => import("./admin/tabs/AuditLogTab"));

export default function AdminDashboardView({
  userProfile,
}: {
  userProfile: UserProfile;
}) {
  const { language, t } = useLanguage();
  const isEn = language === "en";
  const [activeTab, setActiveTab] = useState<AdminTabKey>("overview");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const { toasts, pushToast, dismissToast } = useAdminToast();
  const { stats, loading, refresh } = useCoreAdminStats();
  const [notifiedPending, setNotifiedPending] = useState(false);

  useEffect(() => {
    if (!notifiedPending && stats && stats.totalNakesPending > 0) {
      pushToast(
        t("admin.toast_pending_title"),
        "info",
        t("admin.toast_pending_body", { count: stats.totalNakesPending }),
      );
      setNotifiedPending(true);
    }
  }, [stats, notifiedPending, pushToast, t]);

  type NavItem = {
    key: AdminTabKey;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
    group: "operations" | "analytics" | "system";
  };

  const navItems: NavItem[] = [
    { key: "overview", label: t("admin.tab.overview"), icon: LayoutDashboard, group: "operations" },
    {
      key: "nakes",
      label: t("admin.tab.nakes"),
      icon: ShieldCheck,
      badge: stats?.totalNakesPending,
      group: "operations",
    },
    { key: "users", label: t("admin.tab.users"), icon: Users, group: "operations" },
    {
      key: "assignments",
      label: t("admin.tab.assignments"),
      icon: ArrowRightLeft,
      group: "operations",
    },
    {
      key: "followups",
      label: t("admin.tab.followups"),
      icon: AlertTriangle,
      badge: stats?.outcomeDeviation,
      group: "analytics",
    },
    { key: "analytics", label: t("admin.tab.analytics"), icon: BarChart3, group: "analytics" },
    { key: "reports", label: t("admin.tab.reports"), icon: FileBarChart2, group: "analytics" },
    { key: "rusdi", label: t("admin.tab.rusdi"), icon: Bot, group: "system" },
    { key: "system", label: t("admin.tab.system"), icon: Server, group: "system" },
    {
      key: "announcements",
      label: t("admin.tab.announcements"),
      icon: Megaphone,
      group: "system",
    },
    {
      key: "governance",
      label: t("admin.tab.governance"),
      icon: Scale,
      badge: (stats?.openTickets || 0) + (stats?.pendingDataRequests || 0),
      group: "system",
    },
    { key: "logs", label: t("admin.tab.logs"), icon: FileText, group: "system" },
  ];

  const activeNav = navItems.find((item) => item.key === activeTab) || navItems[0];
  const ActiveIcon = activeNav.icon;
  const totalAlertBadges = navItems.reduce(
    (sum, item) => sum + (typeof item.badge === "number" ? item.badge : 0),
    0,
  );

  const groupedSections: Array<{ id: NavItem["group"]; title: string }> = [
    { id: "operations", title: isEn ? "Operations & Care Team" : "Operasional & Pengguna" },
    { id: "analytics", title: isEn ? "Clinical Monitoring & Reports" : "Pemantauan Klinis & Laporan" },
    { id: "system", title: isEn ? "AI, System & Governance" : "AI, Sistem & Tata Kelola" },
  ];

  const tabFallback = (
    <div role="status" aria-live="polite" className="flex flex-col items-center justify-center gap-2 p-16 bg-white dark:bg-slate-900 rounded-[28px] border border-slate-100 dark:border-slate-800">
      <Activity className="w-7 h-7 text-[#0F766E] animate-spin" aria-hidden="true" />
      <span className="text-sm text-slate-500 dark:text-slate-400">
        {isEn ? "Loading panel…" : "Memuat panel…"}
      </span>
    </div>
  );

  return (
    <div className="space-y-5 sm:space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500 relative pb-12">
      <AdminToastContainer toasts={toasts} onDismiss={dismissToast} />

      {/* Hero Header */}
      <div className="bg-[#263c32] rounded-[28px] sm:rounded-[32px] p-5 sm:p-6 md:p-8 relative overflow-hidden flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xl shadow-[#263c32]/20">
        <div className="absolute inset-0 overflow-hidden rounded-[28px] sm:rounded-[32px] pointer-events-none">
          <div className="absolute top-0 right-0 -mr-16 -mt-16 w-64 h-64 rounded-full bg-white/5 blur-3xl" />
        </div>
        <div className="relative z-10">
          <h1 className="text-2xl md:text-3xl font-bold text-white tracking-tight leading-tight flex flex-wrap items-center gap-3">
            <span>{t("admin.dashboard")}</span>
            {stats && stats.totalNakesPending > 0 && (
              <button
                type="button"
                onClick={() => setActiveTab("nakes")}
                className="min-h-11 bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-bold px-3.5 py-2 rounded-full inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <Bell className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{t("admin.pending_badge", { count: stats.totalNakesPending })}</span>
              </button>
            )}
          </h1>
          <p className="text-white/85 text-sm font-medium mt-1.5 leading-relaxed">
            {t("admin.subtitle")}
          </p>
        </div>
      </div>

      {/* Mobile & Tablet (< lg): Grouped Section Picker Button (KD-5) */}
      <div className="lg:hidden">
        <button
          type="button"
          onClick={() => setMobileNavOpen(true)}
          aria-expanded={mobileNavOpen}
          aria-haspopup="dialog"
          className="w-full min-h-14 px-4 py-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between gap-3 text-left cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#263c32] text-white flex items-center justify-center shrink-0">
              <ActiveIcon className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {isEn ? "Admin Section (12 Panels)" : "Menu Admin (12 Panel)"}
              </span>
              <span className="block text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                {activeNav.label}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {totalAlertBadges > 0 && (
              <span className="px-2.5 py-1 rounded-full bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200 text-xs font-extrabold tabular-nums">
                {totalAlertBadges}
                <span className="sr-only">
                  {isEn ? " pending alerts" : " item perlu tindakan"}
                </span>
              </span>
            )}
            <ChevronDown className="w-5 h-5 text-slate-500" aria-hidden="true" />
          </div>
        </button>

        <ModalSheet
          open={mobileNavOpen}
          onClose={() => setMobileNavOpen(false)}
          mobileVariant="sheet"
          maxWidthClass="sm:max-w-lg"
          title={isEn ? "Select Admin Panel" : "Pilih Panel Administrasi"}
          description={
            isEn
              ? "All 12 administration modules grouped by function."
              : "Seluruh 12 modul administrasi dikelompokkan berdasarkan fungsi."
          }
        >
          <div className="space-y-5">
            {groupedSections.map((group) => (
              <div key={group.id} className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 px-1">
                  {group.title}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {navItems
                    .filter((item) => item.group === group.id)
                    .map((item) => {
                      const Icon = item.icon;
                      const active = activeTab === item.key;
                      return (
                        <button
                          key={item.key}
                          type="button"
                          aria-current={active ? "page" : undefined}
                          onClick={() => {
                            setActiveTab(item.key);
                            setMobileNavOpen(false);
                          }}
                          className={cn(
                            "w-full min-h-12 px-3.5 py-2.5 rounded-xl text-sm font-bold flex items-center justify-between gap-2 text-left transition-colors cursor-pointer border",
                            active
                              ? "bg-[#263c32] text-white border-[#263c32] shadow-xs"
                              : "bg-slate-50 dark:bg-slate-800/70 text-slate-800 dark:text-slate-100 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800",
                          )}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                            <span className="truncate">{item.label}</span>
                          </span>
                          {typeof item.badge === "number" && item.badge > 0 && (
                            <span
                              className={cn(
                                "px-2 py-0.5 rounded-full text-xs font-extrabold tabular-nums shrink-0",
                                active
                                  ? "bg-white/20 text-white"
                                  : "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200",
                              )}
                            >
                              {item.badge}
                            </span>
                          )}
                        </button>
                      );
                    })}
                </div>
              </div>
            ))}
          </div>
        </ModalSheet>
      </div>

      {/* Desktop (lg+): Preserved Horizontal Tab Bar with min-h-11 & aria-current */}
      <div className="hidden lg:block bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-[24px] p-2 shadow-sm overflow-x-auto">
        <nav
          className="flex items-center gap-1.5 min-w-max"
          aria-label="Admin Navigation"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => setActiveTab(item.key)}
                className={cn(
                  "min-h-11 px-3.5 py-2 rounded-2xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer",
                  active
                    ? "bg-[#263c32] text-white shadow-sm"
                    : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800",
                )}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
                {typeof item.badge === "number" && item.badge > 0 && (
                  <span
                    className={cn(
                      "px-1.5 py-0.5 rounded-full text-[11px] font-extrabold tabular-nums",
                      active
                        ? "bg-white/20 text-white"
                        : "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300",
                    )}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Active Tab Content */}
      <div>
        {activeTab === "overview" && (
          <OverviewTab
            userProfile={userProfile}
            stats={stats}
            loading={loading}
            onRefresh={refresh}
            onNavigateTab={setActiveTab}
          />
        )}
        <Suspense fallback={tabFallback}>
          {activeTab === "nakes" && (
            <NakesVerificationTab
              userProfile={userProfile}
              pushToast={pushToast}
              onStatsChanged={refresh}
            />
          )}
          {activeTab === "users" && (
            <UsersTab
              userProfile={userProfile}
              pushToast={pushToast}
              onStatsChanged={refresh}
            />
          )}
          {activeTab === "assignments" && (
            <AssignmentsTab userProfile={userProfile} pushToast={pushToast} />
          )}
          {activeTab === "analytics" && (
            <AnalyticsTab userProfile={userProfile} pushToast={pushToast} />
          )}
          {activeTab === "followups" && (
            <FollowUpTab userProfile={userProfile} pushToast={pushToast} />
          )}
          {activeTab === "rusdi" && (
            <RusdiTab userProfile={userProfile} pushToast={pushToast} />
          )}
          {activeTab === "system" && <SystemTab userProfile={userProfile} />}
          {activeTab === "announcements" && (
            <AnnouncementsTab userProfile={userProfile} pushToast={pushToast} />
          )}
          {activeTab === "reports" && (
            <ReportsTab userProfile={userProfile} pushToast={pushToast} />
          )}
          {activeTab === "governance" && (
            <GovernanceTab
              userProfile={userProfile}
              pushToast={pushToast}
              onStatsChanged={refresh}
            />
          )}
          {activeTab === "logs" && (
            <AuditLogTab userProfile={userProfile} pushToast={pushToast} />
          )}
        </Suspense>
      </div>
    </div>
  );
}
