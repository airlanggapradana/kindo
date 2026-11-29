import React, { lazy, Suspense, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRightLeft,
  BarChart3,
  Bell,
  Bot,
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
  const { t } = useLanguage();
  const [activeTab, setActiveTab] = useState<AdminTabKey>("overview");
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

  const navItems: Array<{
    key: AdminTabKey;
    label: string;
    icon: React.ComponentType<any>;
    badge?: number;
  }> = [
    { key: "overview", label: t("admin.tab.overview"), icon: LayoutDashboard },
    {
      key: "nakes",
      label: t("admin.tab.nakes"),
      icon: ShieldCheck,
      badge: stats?.totalNakesPending,
    },
    { key: "users", label: t("admin.tab.users"), icon: Users },
    {
      key: "assignments",
      label: t("admin.tab.assignments"),
      icon: ArrowRightLeft,
    },
    { key: "analytics", label: t("admin.tab.analytics"), icon: BarChart3 },
    {
      key: "followups",
      label: t("admin.tab.followups"),
      icon: AlertTriangle,
      badge: stats?.outcomeDeviation,
    },
    { key: "rusdi", label: t("admin.tab.rusdi"), icon: Bot },
    { key: "system", label: t("admin.tab.system"), icon: Server },
    {
      key: "announcements",
      label: t("admin.tab.announcements"),
      icon: Megaphone,
    },
    { key: "reports", label: t("admin.tab.reports"), icon: FileBarChart2 },
    {
      key: "governance",
      label: t("admin.tab.governance"),
      icon: Scale,
      badge: (stats?.openTickets || 0) + (stats?.pendingDataRequests || 0),
    },
    { key: "logs", label: t("admin.tab.logs"), icon: FileText },
  ];

  const tabFallback = (
    <div className="flex items-center justify-center p-16 bg-white dark:bg-slate-900 rounded-[28px] border border-slate-100 dark:border-slate-800">
      <Activity className="w-7 h-7 text-[#0F766E] animate-spin" />
    </div>
  );

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500 relative pb-12">
      <AdminToastContainer toasts={toasts} onDismiss={dismissToast} />

      {/* Hero Header */}
      <div className="bg-[#263c32] rounded-[32px] p-6 md:p-8 relative overflow-hidden flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xl shadow-[#263c32]/20">
        <div className="absolute inset-0 overflow-hidden rounded-[32px] pointer-events-none">
          <div className="absolute top-0 right-0 -mr-16 -mt-16 w-64 h-64 rounded-full bg-white/5 blur-3xl" />
        </div>
        <div className="relative z-10">
          <h1 className="text-2xl md:text-3xl font-bold text-white tracking-tight leading-tight flex flex-wrap items-center gap-3">
            {t("admin.dashboard")}
            {stats && stats.totalNakesPending > 0 && (
              <button
                type="button"
                onClick={() => setActiveTab("nakes")}
                className="bg-rose-500 hover:bg-rose-600 text-white text-xs px-3 py-1 rounded-full flex items-center gap-1.5 animate-pulse cursor-pointer"
              >
                <Bell className="w-3.5 h-3.5" />{" "}
                {t("admin.pending_badge", { count: stats.totalNakesPending })}
              </button>
            )}
          </h1>
          <p className="text-white/75 text-sm font-medium mt-1.5">
            {t("admin.subtitle")}
          </p>
        </div>
      </div>

      {/* Horizontal Scrollable Tab Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-[24px] p-2 shadow-sm overflow-x-auto">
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
                onClick={() => setActiveTab(item.key)}
                className={cn(
                  "px-3.5 py-2 rounded-2xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer",
                  active
                    ? "bg-[#263c32] text-white shadow-sm"
                    : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800",
                )}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
                {typeof item.badge === "number" && item.badge > 0 && (
                  <span
                    className={cn(
                      "px-1.5 py-0.5 rounded-full text-[10px] font-extrabold",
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
