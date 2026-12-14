import {
  lazy,
  Suspense,
  useCallback,
  useLayoutEffect,
  useState,
  useEffect,
  useRef,
} from "react";
import { motion, AnimatePresence, MotionConfig } from "motion/react";
import {
  Routes,
  Route,
  Navigate,
  useNavigate,
  useLocation,
} from "react-router-dom";
import type { AgeCategory, ChildProfile, UserProfile } from "./types";
import { cn, formatIndonesianName } from "./lib/utils";
import {
  CheckCircle2,
  Activity,
  Smile,
  ArrowLeft,
  LogOut,
  Moon,
  Sun,
  MessageSquare,
  Languages,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
  BookOpen,
  BookMarked,
  LifeBuoy,
  Ban,
  Link2,
  Loader2,
  Bot,
  ShieldCheck,
  Search,
  Settings,
  Bell,
  Download,
  WifiOff,
  Info,
} from "lucide-react";
import { onAuthStateChanged, signOut, type User } from "firebase/auth";
import {
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
  collection,
  query,
  where,
  getDocs,
  onSnapshot,
  runTransaction,
} from "firebase/firestore";
import { auth, db } from "./lib/firebase";
import {
  consumeGoogleRedirectResult,
  getGoogleAuthErrorMessage,
  isGoogleLinked,
  linkGoogleAccount,
} from "./lib/googleAuth";
import { buildNakesDirectoryPayload } from "./lib/nakesDirectory";
import { authorizedFetch } from "./lib/api";
import {
  clearScreeningDraft,
  loadScreeningDraft,
  saveScreeningDraft,
} from "./lib/screeningDraft";
import { computeChildAgeInMonths } from "./lib/childAge";
import type { BeforeInstallPromptEvent } from "./lib/pwa";
import BottomNav from "./components/domain/BottomNav";
import {
  KindoTransitionCurtain,
  PageMotionWrapper,
  KINDO_LOGO_URL,
} from "./components/PageTransition";
import { useLanguage } from "./contexts/LanguageContext";
import { applySEO, PAGE_SEO } from "./lib/seo";
import DeferredPuskesmasMapModal from "./components/DeferredPuskesmasMapModal";
import AnnouncementBanner from "./components/AnnouncementBanner";
import SupportModal from "./components/SupportModal";
import AccountSettingsModal from "./components/AccountSettingsModal";
import GlobalSearchModal, {
  type SearchAction,
} from "./components/GlobalSearchModal";
import NotificationCenterModal from "./components/NotificationCenterModal";
import type { RusdiAction } from "./components/RusdiDock";
import type { GuideAction } from "./data/guideData";

import LandingView from "./components/LandingView";
const AuthView = lazy(() => import("./components/AuthView"));
const ChildOnboardingView = lazy(
  () => import("./components/ChildOnboardingView"),
);
const DashboardView = lazy(() => import("./components/DashboardView"));
const NakesDashboardView = lazy(
  () => import("./components/NakesDashboardView"),
);
const AdminDashboardView = lazy(
  () => import("./components/AdminDashboardView"),
);
const KonsultasiNakesView = lazy(
  () => import("./components/KonsultasiNakesView"),
);
const QuestionnaireView = lazy(() => import("./components/QuestionnaireView"));
const ResultView = lazy(() => import("./components/ResultView"));
const EdukasiTumbuhKembang = lazy(
  () => import("./components/EdukasiTumbuhKembang"),
);
const TasksView = lazy(() => import("./components/TasksView"));
const ImmunizationView = lazy(() => import("./components/ImmunizationView"));
const PrivacyPolicyView = lazy(() => import("./components/PrivacyPolicyView"));
const TermsOfServiceView = lazy(
  () => import("./components/TermsOfServiceView"),
);
const RusdiDock = lazy(() => import("./components/RusdiDock"));
const KinarChatView = lazy(() => import("./components/KinarChatView"));
const UserGuideView = lazy(() => import("./components/UserGuideView"));

type ViewState =
  | "HOME"
  | "ONBOARDING"
  | "DASHBOARD"
  | "TASKS"
  | "IMMUNIZATION"
  | "KINAR"
  | "QUESTIONNAIRE"
  | "RESULT"
  | "HISTORY_DETAIL"
  | "EDUKASI"
  | "NAKES_DASHBOARD"
  | "NAKES_CHAT"
  | "PARENT_CHAT_LIST"
  | "PARENT_CHAT"
  | "ADMIN_DASHBOARD";

export default function App() {
  const navigate = useNavigate();
  const location = useLocation();
  const { language, setLanguage, t } = useLanguage();
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [targetChatUser, setTargetChatUser] = useState<any>(null);
  const [loadingUser, setLoadingUser] = useState(true);
  const [loadingAccount, setLoadingAccount] = useState(false);
  const [linkingGoogle, setLinkingGoogle] = useState(false);
  const [googleLinked, setGoogleLinked] = useState(false);
  const [googleLinkMessage, setGoogleLinkMessage] = useState("");
  const [redirectAuthError, setRedirectAuthError] = useState("");
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    if (typeof window !== "undefined") {
      return (localStorage.getItem("theme") as "light" | "dark") || "light";
    }
    return "light";
  });

  useEffect(() => {
    if (theme === "dark") {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
    localStorage.setItem("theme", theme);
  }, [theme]);

  const [childProfiles, setChildProfiles] = useState<ChildProfile[]>([]);
  const [activeProfileId, setActiveProfileId] = useState<string | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);

  const [view, setView] = useState<ViewState>("HOME");
  const [age, setAge] = useState<AgeCategory | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [draftMeta, setDraftMeta] = useState<{
    currentIndex: number;
    isPrepared: boolean;
    restoredCount: number;
  }>({
    currentIndex: 0,
    isPrepared: false,
    restoredCount: 0,
  });
  const [selectedHistory, setSelectedHistory] = useState<any>(null);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [unreadCountsBySender, setUnreadCountsBySender] = useState<
    Record<string, number>
  >({});
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [rusdiMapOpen, setRusdiMapOpen] = useState(false);
  const [supportModalOpen, setSupportModalOpen] = useState(false);
  const [accountSettingsOpen, setAccountSettingsOpen] = useState(false);
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== "undefined" ? !navigator.onLine : false,
  );
  const [pwaInstallPrompt, setPwaInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [verifyBannerDismissed, setVerifyBannerDismissed] = useState(false);
  const [rusdiOpenSignal, setRusdiOpenSignal] = useState(0);
  const mobileMenuBtnRef = useRef<HTMLButtonElement>(null);
  const mobileDrawerRef = useRef<HTMLDivElement>(null);
  const mobileDrawerCloseRef = useRef<HTMLButtonElement>(null);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("sidebar_collapsed") === "true";
    }
    return false;
  });

  useEffect(() => {
    localStorage.setItem("sidebar_collapsed", String(isSidebarCollapsed));
  }, [isSidebarCollapsed]);

  // Shared guide metadata stays public; authenticated application views use noindex.
  useEffect(() => {
    if (location.pathname === "/panduan") {
      applySEO(PAGE_SEO.guide(language));
      return;
    }
    if (
      location.pathname === "/privacy-policy" ||
      location.pathname === "/terms-of-service"
    )
      return;
    if (!user) return; // Public routes handle their own SEO (LandingView, AuthView)
    switch (view) {
      case "DASHBOARD":
      case "HISTORY_DETAIL":
        applySEO(PAGE_SEO.dashboard());
        break;
      case "QUESTIONNAIRE":
        applySEO(
          PAGE_SEO.questionnaire(age ? age.replace(/_/g, " ") : undefined),
        );
        break;
      case "RESULT":
        applySEO(PAGE_SEO.result());
        break;
      case "NAKES_DASHBOARD":
      case "NAKES_CHAT":
        applySEO(PAGE_SEO.nakesDashboard());
        break;
      case "ADMIN_DASHBOARD":
        applySEO(PAGE_SEO.adminDashboard());
        break;
      default:
        // ONBOARDING, PARENT_CHAT_LIST, PARENT_CHAT — keep dashboard noindex
        applySEO(PAGE_SEO.dashboard());
    }
  }, [view, age, user, location.pathname, language]);

  const effectiveUid = user?.uid;
  const accountActive = Boolean(
    userProfile && (userProfile.status ?? "active") === "active",
  );

  useEffect(() => {
    if (!accountActive || !effectiveUid) {
      setUnreadCount(0);
      setUnreadCountsBySender({});
      return;
    }
    const qUnread = query(
      collection(db, "messages"),
      where("receiverId", "==", effectiveUid),
      where("read", "==", false),
    );
    const unsubscribeUnread = onSnapshot(
      qUnread,
      (snap) => {
        setUnreadCount(snap.docs.length);
        const counts: Record<string, number> = {};
        snap.docs.forEach((doc) => {
          const senderId = doc.data().senderId;
          counts[senderId] = (counts[senderId] || 0) + 1;
        });
        setUnreadCountsBySender(counts);
      },
      () => {
        setUnreadCount(0);
        setUnreadCountsBySender({});
      },
    );
    return () => unsubscribeUnread();
  }, [accountActive, effectiveUid]);

  // Live user presence tracking in Firestore (with heartbeat & visibility sync)
  useEffect(() => {
    if (!accountActive || !effectiveUid) return;
    const userRef = doc(db, "users", effectiveUid);
    const syncNakesDirectoryPresence = (online: boolean) => {
      if (userProfile?.role !== "nakes" || !userProfile.isVerified) return;
      setDoc(
        doc(db, "nakesDirectory", effectiveUid),
        buildNakesDirectoryPayload(
          { ...userProfile, uid: effectiveUid },
          { isVerified: true, isOnline: online, lastActive: serverTimestamp() },
        ),
        { merge: true },
      ).catch(() => {});
    };

    const markOnline = () => {
      if (!auth.currentUser) return;
      updateDoc(userRef, {
        isOnline: true,
        lastActive: serverTimestamp(),
      }).catch(() => {});
      syncNakesDirectoryPresence(true);
    };

    const markOffline = () => {
      if (!auth.currentUser) return;
      updateDoc(userRef, {
        isOnline: false,
        lastActive: serverTimestamp(),
      }).catch(() => {});
      syncNakesDirectoryPresence(false);
    };

    if (document.visibilityState !== "hidden") {
      markOnline();
    } else {
      markOffline();
    }

    const heartbeatInterval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        markOnline();
      }
    }, 45000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        markOnline();
      } else {
        markOffline();
      }
    };

    const handleFocus = () => {
      markOnline();
    };

    const handlePageHide = () => {
      markOffline();
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", handleFocus);
    window.addEventListener("beforeunload", handlePageHide);
    window.addEventListener("pagehide", handlePageHide);

    return () => {
      window.clearInterval(heartbeatInterval);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener("beforeunload", handlePageHide);
      window.removeEventListener("pagehide", handlePageHide);
      if (auth.currentUser) {
        markOffline();
      }
    };
  }, [accountActive, effectiveUid]);

  useEffect(() => {
    let active = true;
    void consumeGoogleRedirectResult(auth)
      .then((result) => {
        if (!active || !result) return;
        if (result.operationType === "link" || isGoogleLinked(result.user)) {
          setGoogleLinked(true);
          if (result.operationType === "link") {
            setGoogleLinkMessage(
              language === "en"
                ? "Google account linked."
                : "Akun Google berhasil dihubungkan.",
            );
          }
        }
      })
      .catch((error) => {
        if (!active) return;
        if (auth.currentUser) {
          setGoogleLinkMessage(
            getGoogleAuthErrorMessage(
              error,
              "link",
              language === "en" ? "en" : "id",
            ),
          );
        } else {
          setRedirectAuthError(
            getGoogleAuthErrorMessage(
              error,
              "signin",
              language === "en" ? "en" : "id",
            ),
          );
        }
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setUserProfile(null);
      setChildProfiles([]);
      setActiveProfileId(null);
      setTargetChatUser(null);
      setLoadingAccount(Boolean(currentUser));
      setGoogleLinked(isGoogleLinked(currentUser));
      setGoogleLinkMessage("");
      if (currentUser) setRedirectAuthError("");
      setLoadingUser(false);
    });
  }, []);

  useEffect(() => {
    if (!user) return;
    const profileRef = doc(db, "users", user.uid);
    const isGoogleUser = user.emailVerified && isGoogleLinked(user);
    let active = true;
    let creatingProfile = false;
    const unsubscribe = onSnapshot(
      profileRef,
      { includeMetadataChanges: true },
      (snapshot) => {
        if (
          auth.currentUser?.uid !== user.uid ||
          snapshot.metadata.fromCache ||
          snapshot.metadata.hasPendingWrites
        )
          return;
        if (snapshot.exists()) {
          setUserProfile({ ...snapshot.data(), uid: user.uid } as UserProfile);
          setLoadingAccount(false);
          return;
        }

        setUserProfile(null);
        if (isGoogleUser && !creatingProfile) {
          creatingProfile = true;
          void runTransaction(db, async (transaction) => {
            const existing = await transaction.get(profileRef);
            if (!existing.exists()) {
              transaction.set(profileRef, {
                uid: user.uid,
                email: user.email ?? "",
                name: user.displayName || user.email?.split("@")[0] || "",
                role: "orang_tua",
                status: "active",
                createdAt: new Date().toISOString(),
              });
            }
          }).catch(() => {
            if (active) setLoadingAccount(false);
          });
          return;
        }
        if (!creatingProfile) setLoadingAccount(false);
      },
      () => {
        setUserProfile(null);
        setLoadingAccount(false);
      },
    );
    return () => {
      active = false;
      unsubscribe();
    };
  }, [user]);

  const accountRole = userProfile?.role;
  useEffect(() => {
    if (!effectiveUid || !accountActive) {
      setChildProfiles([]);
      setActiveProfileId(null);
      setLoadingProfile(false);
      return;
    }
    if (window.location.pathname.startsWith("/auth/")) navigate("/");
    if (accountRole === "admin" || accountRole === "nakes") {
      setView(accountRole === "admin" ? "ADMIN_DASHBOARD" : "NAKES_DASHBOARD");
      return;
    }

    let active = true;
    setLoadingProfile(true);
    const profilesQuery = query(
      collection(db, "childProfiles"),
      where("userId", "==", effectiveUid),
    );
    void getDocs(profilesQuery)
      .then((snapshot) => {
        if (!active) return;
        const profiles = snapshot.docs.map(
          (record) => ({ id: record.id, ...record.data() }) as ChildProfile,
        );
        setChildProfiles(profiles);
        setActiveProfileId(profiles[0]?.id ?? null);
        setView(profiles.length ? "DASHBOARD" : "ONBOARDING");
      })
      .catch((error) => {
        if (active) console.error("Error fetching child profiles", error);
      })
      .finally(() => {
        if (active) setLoadingProfile(false);
      });
    return () => {
      active = false;
    };
  }, [accountActive, accountRole, effectiveUid, navigate]);

  const activeProfile = childProfiles.find((p) => p.id === activeProfileId);

  const handleStartQuestionnaire = (selectedAge: AgeCategory) => {
    const saved =
      effectiveUid && activeProfileId
        ? loadScreeningDraft(effectiveUid, activeProfileId, selectedAge)
        : null;
    setAge(selectedAge);
    if (saved) {
      setAnswers(saved.answers);
      setDraftMeta({
        currentIndex: saved.currentIndex,
        isPrepared: saved.isPrepared,
        restoredCount: Object.keys(saved.answers).length,
      });
    } else {
      setAnswers({});
      setDraftMeta({ currentIndex: 0, isPrepared: false, restoredCount: 0 });
    }
    setView("QUESTIONNAIRE");
  };

  const handleAnswer = (questionId: string, score: number) => {
    setAnswers((prev) => {
      const next = { ...prev, [questionId]: score };
      if (effectiveUid && activeProfileId && age) {
        saveScreeningDraft({
          uid: effectiveUid,
          profileId: activeProfileId,
          ageCategory: age,
          answers: next,
          currentIndex: draftMeta.currentIndex,
          isPrepared: true,
        });
      }
      return next;
    });
  };

  const handleDraftMetaChange = useCallback(
    (meta: { currentIndex: number; isPrepared: boolean }) => {
      setDraftMeta((prev) => {
        if (
          prev.currentIndex === meta.currentIndex &&
          prev.isPrepared === meta.isPrepared
        )
          return prev;
        return {
          ...prev,
          currentIndex: meta.currentIndex,
          isPrepared: meta.isPrepared,
        };
      });
      if (
        effectiveUid &&
        activeProfileId &&
        age &&
        Object.keys(answers).length > 0
      ) {
        saveScreeningDraft({
          uid: effectiveUid,
          profileId: activeProfileId,
          ageCategory: age,
          answers,
          currentIndex: meta.currentIndex,
          isPrepared: meta.isPrepared,
        });
      }
    },
    [effectiveUid, activeProfileId, age, answers],
  );

  const handleDiscardCurrentDraft = useCallback(() => {
    if (effectiveUid && activeProfileId && age) {
      clearScreeningDraft(effectiveUid, activeProfileId, age);
    }
    setAnswers({});
    setDraftMeta({ currentIndex: 0, isPrepared: true, restoredCount: 0 });
  }, [effectiveUid, activeProfileId, age]);

  const handleSubmit = () => {
    setView("RESULT");
  };

  const handleResetToDashboard = (clearDraft = false) => {
    if (clearDraft && effectiveUid && activeProfileId && age) {
      clearScreeningDraft(effectiveUid, activeProfileId, age);
    }
    setAge(null);
    setAnswers({});
    setDraftMeta({ currentIndex: 0, isPrepared: false, restoredCount: 0 });
    setView("DASHBOARD");
  };

  const handleLogout = async () => {
    try {
      if (effectiveUid && accountActive && auth.currentUser) {
        void updateDoc(doc(db, "users", effectiveUid), {
          isOnline: false,
          lastActive: serverTimestamp(),
        }).catch(() => {});
      }
      await signOut(auth);
      setUser(null);
      setUserProfile(null);
      setTargetChatUser(null);
      setAge(null);
      setAnswers({});
      setView("HOME");
      navigate("/");
    } catch (err) {
      console.error("Error signing out", err);
    }
  };

  const handleLinkGoogle = async () => {
    if (!user || !accountActive || linkingGoogle) return;
    setLinkingGoogle(true);
    setGoogleLinkMessage("");
    try {
      const outcome = await linkGoogleAccount(user);
      if (outcome.status === "redirected" || outcome.status === "cancelled")
        return;
      setGoogleLinked(true);
      setGoogleLinkMessage(
        outcome.status === "already_linked"
          ? language === "en"
            ? "Google account is already linked."
            : "Akun Google sudah terhubung."
          : language === "en"
            ? "Google account linked."
            : "Akun Google berhasil dihubungkan.",
      );
    } catch (error: unknown) {
      setGoogleLinkMessage(
        getGoogleAuthErrorMessage(
          error,
          "link",
          language === "en" ? "en" : "id",
        ),
      );
    } finally {
      setLinkingGoogle(false);
    }
  };

  const handleProfileComplete = (profile: ChildProfile) => {
    setChildProfiles((prev) => [...prev, profile]);
    setActiveProfileId(profile.id || null);
    setView("DASHBOARD");
  };

  const handleUpdateProfile = (updatedProfile: ChildProfile) => {
    setChildProfiles((prev) =>
      prev.map((p) => (p.id === updatedProfile.id ? updatedProfile : p)),
    );
  };

  const handleDeleteProfile = (deletedProfileId: string) => {
    setChildProfiles((prev) => {
      const remaining = prev.filter((p) => p.id !== deletedProfileId);
      if (activeProfileId === deletedProfileId) {
        const nextId = remaining[0]?.id || null;
        setActiveProfileId(nextId);
        if (!nextId) {
          setView("ONBOARDING");
        }
      }
      return remaining;
    });

    if (effectiveUid) {
      // Clean up related local caches and Firestore sub-records for this child best-effort
      try {
        localStorage.removeItem(`kindo_growth_${deletedProfileId}`);
        localStorage.removeItem(
          `kindo_tasks_${effectiveUid}_${deletedProfileId}`,
        );
        localStorage.removeItem(
          `kindo_immunizations_${effectiveUid}_${deletedProfileId}`,
        );
      } catch {
        // ignore storage errors
      }
      const cleanup = async () => {
        for (const colName of ["childTasks", "childImmunizations"]) {
          const snap = await getDocs(
            query(
              collection(db, colName),
              where("userId", "==", effectiveUid),
              where("profileId", "==", deletedProfileId),
            ),
          ).catch(() => null);
          if (snap && snap.docs.length > 0) {
            await Promise.allSettled(
              snap.docs.map((d) => deleteDoc(doc(db, colName, d.id))),
            );
          }
        }
      };
      void cleanup();
    }
  };

  // Global Ctrl+K / Cmd+K shortcut for Command Palette Search
  useEffect(() => {
    if (!user || !accountActive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setGlobalSearchOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [user, accountActive]);

  // Offline/Online & PWA Install Prompt listeners (#18)
  useEffect(() => {
    const goOffline = () => setIsOffline(true);
    const goOnline = () => setIsOffline(false);
    const onInstallPrompt = (e: Event) => {
      e.preventDefault();
      setPwaInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("offline", goOffline);
    window.addEventListener("online", goOnline);
    window.addEventListener("beforeinstallprompt", onInstallPrompt);
    return () => {
      window.removeEventListener("offline", goOffline);
      window.removeEventListener("online", goOnline);
      window.removeEventListener("beforeinstallprompt", onInstallPrompt);
    };
  }, []);

  const handleInstallPwa = async () => {
    if (!pwaInstallPrompt) return;
    await pwaInstallPrompt.prompt();
    await pwaInstallPrompt.userChoice.catch(() => {});
    setPwaInstallPrompt(null);
  };

  const isLoadingState = loadingUser || loadingAccount || loadingProfile;
  const currentPageKey = isLoadingState
    ? "__boot__"
    : location.pathname === "/panduan"
      ? "guide:/panduan"
      : location.pathname === "/privacy-policy" ||
          location.pathname === "/terms-of-service"
        ? `legal:${location.pathname}`
        : !user
          ? `public:${location.pathname}`
          : `app:${view}`;

  const [curtainActive, setCurtainActive] = useState(true);
  const [curtainVariant, setCurtainVariant] = useState<"boot" | "navigate">(
    "boot",
  );
  const prevPageKeyRef = useRef<string | null>(null);
  const curtainTimerRef = useRef<number | null>(null);

  useLayoutEffect(() => {
    if (curtainTimerRef.current) {
      window.clearTimeout(curtainTimerRef.current);
      curtainTimerRef.current = null;
    }

    if (isLoadingState) {
      setCurtainVariant("boot");
      setCurtainActive(true);
      prevPageKeyRef.current = "__boot__";
      return;
    }

    const prev = prevPageKeyRef.current;
    prevPageKeyRef.current = currentPageKey;

    if (prev === null || prev === "__boot__") {
      setCurtainVariant("boot");
      setCurtainActive(true);
      curtainTimerRef.current = window.setTimeout(() => {
        setCurtainActive(false);
      }, 1150);
    } else if (prev !== currentPageKey) {
      setCurtainVariant("navigate");
      setCurtainActive(true);
      curtainTimerRef.current = window.setTimeout(() => {
        setCurtainActive(false);
      }, 1250);
    }

    return () => {
      if (curtainTimerRef.current) {
        window.clearTimeout(curtainTimerRef.current);
      }
    };
  }, [currentPageKey, isLoadingState]);

  // Accessible focus trap & Escape handler for Mobile Navigation Drawer
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusTimer = window.requestAnimationFrame(() => {
      mobileDrawerCloseRef.current?.focus();
    });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setMobileMenuOpen(false);
        mobileMenuBtnRef.current?.focus();
        return;
      }
      if (event.key === "Tab" && mobileDrawerRef.current) {
        const focusables =
          mobileDrawerRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
          );
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      window.cancelAnimationFrame(focusTimer);
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [mobileMenuOpen]);

  const closeMobileMenu = (restoreFocus = false) => {
    setMobileMenuOpen(false);
    if (restoreFocus) {
      window.requestAnimationFrame(() => mobileMenuBtnRef.current?.focus());
    }
  };

  const confirmLeaveScreening = () => {
    if (view === "QUESTIONNAIRE" && Object.keys(answers).length > 0) {
      return window.confirm(t("common.confirm_leave_screening"));
    }
    return true;
  };

  const renderWithCurtain = (content: React.ReactNode) => (
    <MotionConfig reducedMotion="user">
      <KindoTransitionCurtain active={curtainActive} variant={curtainVariant} />
      {content}
    </MotionConfig>
  );

  if (isLoadingState) {
    return renderWithCurtain(
      <div className="min-h-screen min-h-dvh bg-[#064E3B]" />,
    );
  }

  if (location.pathname === "/panduan") {
    const handleGuideAction = (action: GuideAction) => {
      if (!user) {
        navigate("/auth/login");
        return;
      }
      if (!confirmLeaveScreening()) return;
      if (action === "onboarding" && userProfile?.role === "orang_tua") {
        setView("ONBOARDING");
      } else if (action === "education" && userProfile?.role === "orang_tua") {
        setView("EDUKASI");
      } else if (action === "consultation" && userProfile?.role !== "admin") {
        setTargetChatUser(null);
        setView(
          userProfile?.role === "nakes" ? "NAKES_CHAT" : "PARENT_CHAT_LIST",
        );
      } else {
        setView(
          userProfile?.role === "admin"
            ? "ADMIN_DASHBOARD"
            : userProfile?.role === "nakes"
              ? "NAKES_DASHBOARD"
              : childProfiles.length
                ? "DASHBOARD"
                : "ONBOARDING",
        );
      }
      navigate("/");
    };
    return renderWithCurtain(
      <PageMotionWrapper pageKey="guide:/panduan" disableTransform>
        <UserGuideView
          userRole={userProfile?.role}
          isSignedIn={Boolean(user)}
          theme={theme}
          onToggleTheme={() => setTheme(theme === "dark" ? "light" : "dark")}
          onAction={handleGuideAction}
        />
      </PageMotionWrapper>,
    );
  }

  if (location.pathname === "/privacy-policy") {
    return renderWithCurtain(
      <AnimatePresence mode="wait">
        <PageMotionWrapper pageKey="legal:/privacy-policy" disableTransform>
          <PrivacyPolicyView />
        </PageMotionWrapper>
      </AnimatePresence>,
    );
  }
  if (location.pathname === "/terms-of-service") {
    return renderWithCurtain(
      <AnimatePresence mode="wait">
        <PageMotionWrapper pageKey="legal:/terms-of-service" disableTransform>
          <TermsOfServiceView />
        </PageMotionWrapper>
      </AnimatePresence>,
    );
  }

  if (!user) {
    return renderWithCurtain(
      <AnimatePresence mode="wait">
        <PageMotionWrapper
          key={location.pathname}
          pageKey={location.pathname}
          disableTransform
        >
          <Routes location={location}>
            <Route path="/" element={<LandingView />} />
            <Route
              path="/auth/login"
              element={
                <AuthView
                  initialMode="login"
                  initialError={redirectAuthError}
                  onClearInitialError={() => setRedirectAuthError("")}
                  onBack={() => navigate("/")}
                />
              }
            />
            <Route
              path="/auth/register"
              element={
                <AuthView
                  initialMode="register"
                  initialError={redirectAuthError}
                  onClearInitialError={() => setRedirectAuthError("")}
                  onBack={() => navigate("/")}
                />
              }
            />
            <Route path="*" element={<Navigate to="/" />} />
          </Routes>
        </PageMotionWrapper>
      </AnimatePresence>,
    );
  }

  if (!userProfile) {
    return renderWithCurtain(
      <div className="min-h-screen grid place-items-center bg-slate-50 dark:bg-slate-950 p-6">
        <div className="max-w-sm text-center space-y-4 text-slate-900 dark:text-slate-100">
          <p>
            {language === "en"
              ? "Your account profile is unavailable."
              : "Profil akun Anda belum dapat dibuka."}
          </p>
          <button
            type="button"
            onClick={handleLogout}
            className="rounded-xl bg-teal-800 px-4 py-2 text-white"
          >
            {t("sidebar.logout")}
          </button>
        </div>
      </div>,
    );
  }

  // Enforce suspended user status cleanly on client (EF-02)
  if (userProfile?.status === "suspended") {
    return renderWithCurtain(
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-6">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900 rounded-[28px] p-8 shadow-xl text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-100 dark:bg-rose-950 text-rose-600 dark:text-rose-400 flex items-center justify-center">
            <Ban className="w-7 h-7" />
          </div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            {language === "en" ? "Account Suspended" : "Akun Dinonaktifkan"}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {userProfile.suspendedReason
              ? `${language === "en" ? "Reason:" : "Alasan:"} ${userProfile.suspendedReason}`
              : language === "en"
                ? "Your account has been suspended by the administrator."
                : "Akun Anda sedang dinonaktifkan oleh Administrator. Hubungi pengelola untuk informasi lebih lanjut."}
          </p>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full py-3 rounded-2xl bg-[#263c32] hover:bg-[#1b2c24] text-white text-sm font-bold cursor-pointer"
          >
            {t("sidebar.logout")}
          </button>
        </div>
      </div>,
    );
  }

  // Wrapped content component goes here...
  const googleLinkButton = (compact = false) =>
    !googleLinked && (
      <button
        type="button"
        onClick={handleLinkGoogle}
        disabled={linkingGoogle}
        aria-label={
          language === "en" ? "Link Google account" : "Hubungkan Google"
        }
        title={language === "en" ? "Link Google account" : "Hubungkan Google"}
        className={cn(
          "flex min-h-11 items-center gap-3 rounded-xl text-white/80 hover:bg-white/10 hover:text-white transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed",
          compact
            ? "mx-auto w-11 h-11 justify-center"
            : "w-full px-4 py-3 text-sm font-semibold",
        )}
      >
        {linkingGoogle ? (
          <Loader2 className="w-5 h-5 animate-spin shrink-0" />
        ) : (
          <Link2 className="w-5 h-5 shrink-0" />
        )}
        {!compact &&
          (language === "en" ? "Link Google account" : "Hubungkan Google")}
      </button>
    );

  const isOverlayInert =
    mobileMenuOpen ||
    supportModalOpen ||
    rusdiMapOpen ||
    accountSettingsOpen ||
    globalSearchOpen ||
    notificationsOpen;
  const hideRusdiFab =
    view === "QUESTIONNAIRE" ||
    view === "PARENT_CHAT" ||
    view === "PARENT_CHAT_LIST" ||
    view === "NAKES_CHAT" ||
    view === "KINAR";
  const showMobileBack =
    view === "QUESTIONNAIRE" ||
    view === "RESULT" ||
    view === "HISTORY_DETAIL" ||
    view === "EDUKASI" ||
    view === "TASKS" ||
    view === "IMMUNIZATION" ||
    view === "KINAR" ||
    (view === "ONBOARDING" && childProfiles.length > 0);

  const handleRusdiAction = (action: RusdiAction) => {
    if (action === "open_puskesmas") {
      setRusdiMapOpen(true);
      return;
    }
    if (!confirmLeaveScreening()) return;
    if (action === "open_consultation") {
      setTargetChatUser(null);
      setView(
        userProfile?.role === "nakes" ? "NAKES_CHAT" : "PARENT_CHAT_LIST",
      );
    } else if (action === "open_education") {
      setView("EDUKASI");
    } else if (
      action === "open_onboarding" &&
      userProfile?.role === "orang_tua"
    ) {
      setView("ONBOARDING");
    } else if (
      action === "open_screening" &&
      userProfile?.role === "orang_tua"
    ) {
      if (activeProfile) {
        const months = computeChildAgeInMonths(activeProfile);
        const available = [
          3, 6, 9, 12, 15, 18, 21, 24, 30, 36, 42, 48, 54, 60, 66, 72,
        ];
        const nearest = available.sort(
          (a, b) => Math.abs(a - months) - Math.abs(b - months),
        )[0];
        handleStartQuestionnaire(`${nearest}_bulan` as AgeCategory);
      } else {
        setView("ONBOARDING");
      }
    } else {
      setView(
        userProfile?.role === "admin"
          ? "ADMIN_DASHBOARD"
          : userProfile?.role === "nakes"
            ? "NAKES_DASHBOARD"
            : "DASHBOARD",
      );
    }
  };

  const handleSearchExecute = (action: SearchAction) => {
    if (action.type === "open_puskesmas") {
      setRusdiMapOpen(true);
      return;
    }
    if (action.type === "open_account_settings") {
      setAccountSettingsOpen(true);
      return;
    }
    if (action.type === "open_rusdi") {
      if (!confirmLeaveScreening()) return;
      setView("KINAR");
      return;
    }
    if (!confirmLeaveScreening()) return;
    if (action.type === "open_guide") {
      navigate("/panduan");
      return;
    }
    if (action.type === "select_child") {
      setActiveProfileId(action.profileId);
      setView("DASHBOARD");
      return;
    }
    if (action.type === "open_history") {
      setSelectedHistory(action.history);
      setView("HISTORY_DETAIL");
      return;
    }
    if (action.type === "open_nakes_chat") {
      setTargetChatUser(action.targetParent);
      setView("NAKES_CHAT");
      return;
    }
    if (action.type === "navigate_view") {
      setView(action.view as ViewState);
    }
  };

  const handleMobileBack = () => {
    if (!confirmLeaveScreening()) return;
    if (view === "HISTORY_DETAIL") {
      setSelectedHistory(null);
      setView("DASHBOARD");
    } else if (view === "QUESTIONNAIRE" || view === "RESULT") {
      handleResetToDashboard();
    } else {
      setView("DASHBOARD");
    }
  };

  return renderWithCurtain(
    <>
      <a href="#main-content" className="skip-link">
        {t("common.skip_to_content")}
      </a>
      <div className="flex min-h-screen h-dvh bg-[#0F766E] dark:bg-slate-950 font-sans text-slate-900 dark:text-slate-50 overflow-hidden">
        {/* Mobile Navigation Drawer */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <div className="lg:hidden fixed inset-0 z-[100] flex">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                aria-hidden="true"
                onClick={() => closeMobileMenu(true)}
                className="fixed inset-0 bg-black/60 backdrop-blur-sm cursor-pointer"
              />
              <motion.div
                ref={mobileDrawerRef}
                role="dialog"
                aria-modal="true"
                aria-label={t("sidebar.menu")}
                initial={{ x: "-100%" }}
                animate={{ x: 0 }}
                exit={{ x: "-100%" }}
                transition={{ type: "spring", damping: 25, stiffness: 250 }}
                className="relative w-4/5 max-w-xs bg-[#0F766E] text-white flex flex-col p-5 pt-[max(1.25rem,env(safe-area-inset-top,0px))] pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] shadow-2xl h-full overflow-y-auto z-10"
              >
                <div className="flex items-center justify-between mb-6 pb-4 border-b border-white/15">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-white p-1 shadow-sm flex items-center justify-center shrink-0">
                      <img
                        src={KINDO_LOGO_URL}
                        alt="KINDO"
                        className="w-full h-full object-contain"
                        referrerPolicy="no-referrer"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="text-base font-extrabold tracking-wider text-white leading-tight">
                        KINDO
                      </div>
                      <div className="text-xs font-medium text-emerald-100/90 truncate">
                        {t("common.tagline")}
                      </div>
                    </div>
                  </div>
                  <button
                    ref={mobileDrawerCloseRef}
                    type="button"
                    aria-label={t("common.menu_close")}
                    onClick={() => closeMobileMenu(true)}
                    className="w-11 h-11 flex items-center justify-center rounded-xl text-white/85 hover:text-white hover:bg-white/15 transition-colors shrink-0 cursor-pointer"
                  >
                    <X className="w-5 h-5" aria-hidden="true" />
                  </button>
                </div>

                <div className="text-xs font-bold text-emerald-100/90 uppercase tracking-widest px-2 mb-2.5">
                  {t("sidebar.menu")}
                </div>
                <nav
                  aria-label={t("sidebar.menu")}
                  className="space-y-1.5 mb-6"
                >
                  <button
                    type="button"
                    aria-current={
                      view === "ADMIN_DASHBOARD" ||
                      view === "DASHBOARD" ||
                      view === "HISTORY_DETAIL" ||
                      view === "QUESTIONNAIRE" ||
                      view === "RESULT" ||
                      view === "NAKES_DASHBOARD"
                        ? "page"
                        : undefined
                    }
                    onClick={() => {
                      if (!confirmLeaveScreening()) return;
                      setView(
                        userProfile?.role === "admin"
                          ? "ADMIN_DASHBOARD"
                          : userProfile?.role === "nakes"
                            ? "NAKES_DASHBOARD"
                            : "DASHBOARD",
                      );
                      closeMobileMenu();
                    }}
                    className={cn(
                      "flex min-h-11 items-center justify-between w-full px-4 py-3 rounded-xl text-base font-semibold transition-colors cursor-pointer",
                      view === "ADMIN_DASHBOARD" ||
                        view === "DASHBOARD" ||
                        view === "HISTORY_DETAIL" ||
                        view === "QUESTIONNAIRE" ||
                        view === "RESULT" ||
                        view === "NAKES_DASHBOARD"
                        ? "bg-white/20 text-white font-bold shadow-sm ring-1 ring-white/25"
                        : "text-white/85 hover:bg-white/10 hover:text-white",
                    )}
                  >
                    <div className="flex items-center gap-3">
                      <Activity
                        aria-hidden="true"
                        className={cn(
                          "w-5 h-5 shrink-0",
                          view === "ADMIN_DASHBOARD" ||
                            view === "DASHBOARD" ||
                            view === "HISTORY_DETAIL" ||
                            view === "QUESTIONNAIRE" ||
                            view === "RESULT" ||
                            view === "NAKES_DASHBOARD"
                            ? "text-white"
                            : "opacity-80",
                        )}
                      />
                      <span>{t("Dashboard")}</span>
                    </div>
                  </button>
                  {userProfile?.role === "orang_tua" && (
                    <button
                      type="button"
                      aria-current={view === "TASKS" ? "page" : undefined}
                      onClick={() => {
                        if (!confirmLeaveScreening()) return;
                        setView("TASKS");
                        closeMobileMenu();
                      }}
                      className={cn(
                        "flex min-h-11 items-center gap-3 w-full px-4 py-3 rounded-xl text-base font-semibold transition-colors cursor-pointer",
                        view === "TASKS"
                          ? "bg-white/20 text-white font-bold shadow-sm ring-1 ring-white/25"
                          : "text-white/85 hover:bg-white/10 hover:text-white",
                      )}
                    >
                      <CheckCircle2
                        aria-hidden="true"
                        className={cn(
                          "w-5 h-5 shrink-0",
                          view === "TASKS" ? "text-white" : "opacity-80",
                        )}
                      />
                      <span>{t("sidebar.tasks")}</span>
                    </button>
                  )}
                  {userProfile?.role === "orang_tua" && (
                    <button
                      type="button"
                      aria-current={
                        view === "IMMUNIZATION" ? "page" : undefined
                      }
                      onClick={() => {
                        if (!confirmLeaveScreening()) return;
                        setView("IMMUNIZATION");
                        closeMobileMenu();
                      }}
                      className={cn(
                        "flex min-h-11 items-center gap-3 w-full px-4 py-3 rounded-xl text-base font-semibold transition-colors cursor-pointer",
                        view === "IMMUNIZATION"
                          ? "bg-white/20 text-white font-bold shadow-sm ring-1 ring-white/25"
                          : "text-white/85 hover:bg-white/10 hover:text-white",
                      )}
                    >
                      <ShieldCheck
                        aria-hidden="true"
                        className={cn(
                          "w-5 h-5 shrink-0",
                          view === "IMMUNIZATION" ? "text-white" : "opacity-80",
                        )}
                      />
                      <span>
                        {language === "en"
                          ? "Immunization"
                          : "Imunisasi & Vit A"}
                      </span>
                    </button>
                  )}
                  {userProfile?.role === "orang_tua" && (
                    <button
                      type="button"
                      aria-current={view === "ONBOARDING" ? "page" : undefined}
                      onClick={() => {
                        if (!confirmLeaveScreening()) return;
                        setView("ONBOARDING");
                        closeMobileMenu();
                      }}
                      className={cn(
                        "flex min-h-11 items-center gap-3 w-full px-4 py-3 rounded-xl text-base font-semibold transition-colors cursor-pointer",
                        view === "ONBOARDING"
                          ? "bg-white/20 text-white font-bold shadow-sm ring-1 ring-white/25"
                          : "text-white/85 hover:bg-white/10 hover:text-white",
                      )}
                    >
                      <Smile
                        aria-hidden="true"
                        className={cn(
                          "w-5 h-5 shrink-0",
                          view === "ONBOARDING" ? "text-white" : "opacity-80",
                        )}
                      />
                      <span>{t("Tambah Anak")}</span>
                    </button>
                  )}
                  {userProfile?.role === "orang_tua" && (
                    <button
                      type="button"
                      aria-current={view === "EDUKASI" ? "page" : undefined}
                      onClick={() => {
                        if (!confirmLeaveScreening()) return;
                        setView("EDUKASI");
                        closeMobileMenu();
                      }}
                      className={cn(
                        "flex min-h-11 items-center gap-3 w-full px-4 py-3 rounded-xl text-base font-semibold transition-colors cursor-pointer",
                        view === "EDUKASI"
                          ? "bg-white/20 text-white font-bold shadow-sm ring-1 ring-white/25"
                          : "text-white/85 hover:bg-white/10 hover:text-white",
                      )}
                    >
                      <BookOpen
                        aria-hidden="true"
                        className={cn(
                          "w-5 h-5 shrink-0",
                          view === "EDUKASI" ? "text-white" : "opacity-80",
                        )}
                      />
                      <span>{t("Edukasi")}</span>
                    </button>
                  )}
                  {userProfile?.role === "orang_tua" && (
                    <button
                      type="button"
                      aria-current={
                        view === "PARENT_CHAT_LIST" || view === "PARENT_CHAT"
                          ? "page"
                          : undefined
                      }
                      onClick={() => {
                        if (!confirmLeaveScreening()) return;
                        setTargetChatUser(null);
                        setView("PARENT_CHAT_LIST");
                        closeMobileMenu();
                      }}
                      className={cn(
                        "flex min-h-11 items-center justify-between w-full px-4 py-3 rounded-xl text-base font-semibold transition-colors cursor-pointer",
                        view === "PARENT_CHAT_LIST" || view === "PARENT_CHAT"
                          ? "bg-white/20 text-white font-bold shadow-sm ring-1 ring-white/25"
                          : "text-white/85 hover:bg-white/10 hover:text-white",
                      )}
                    >
                      <div className="flex items-center gap-3">
                        <MessageSquare
                          aria-hidden="true"
                          className={cn(
                            "w-5 h-5 shrink-0",
                            view === "PARENT_CHAT_LIST" ||
                              view === "PARENT_CHAT"
                              ? "text-white"
                              : "opacity-80",
                          )}
                        />
                        <span>{t("sidebar.chat")}</span>
                      </div>
                      {unreadCount > 0 && (
                        <span className="bg-rose-600 text-white text-xs font-bold px-2 py-0.5 rounded-full shadow-sm tabular-nums">
                          {unreadCount > 99 ? "99+" : unreadCount}
                        </span>
                      )}
                    </button>
                  )}
                  {userProfile?.role === "nakes" && (
                    <button
                      type="button"
                      aria-current={view === "NAKES_CHAT" ? "page" : undefined}
                      onClick={() => {
                        setTargetChatUser(null);
                        setView("NAKES_CHAT");
                        closeMobileMenu();
                      }}
                      className={cn(
                        "flex min-h-11 items-center justify-between w-full px-4 py-3 rounded-xl text-base font-semibold transition-colors cursor-pointer",
                        view === "NAKES_CHAT"
                          ? "bg-white/20 text-white font-bold shadow-sm ring-1 ring-white/25"
                          : "text-white/85 hover:bg-white/10 hover:text-white",
                      )}
                    >
                      <div className="flex items-center gap-3">
                        <MessageSquare
                          aria-hidden="true"
                          className={cn(
                            "w-5 h-5 shrink-0",
                            view === "NAKES_CHAT" ? "text-white" : "opacity-80",
                          )}
                        />
                        <span>
                          {language === "en"
                            ? "Patient Chat"
                            : "Konsultasi Pasien"}
                        </span>
                      </div>
                      {unreadCount > 0 && (
                        <span className="bg-rose-600 text-white text-xs font-bold px-2 py-0.5 rounded-full shadow-sm tabular-nums">
                          {unreadCount > 99 ? "99+" : unreadCount}
                        </span>
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    aria-current={view === "KINAR" ? "page" : undefined}
                    onClick={() => {
                      if (!confirmLeaveScreening()) return;
                      setView("KINAR");
                      closeMobileMenu();
                    }}
                    className={cn(
                      "flex min-h-11 items-center gap-3 w-full px-4 py-3 rounded-xl text-base font-semibold transition-colors cursor-pointer",
                      view === "KINAR"
                        ? "bg-white/20 text-white font-bold shadow-sm ring-1 ring-white/25"
                        : "text-white/85 hover:bg-white/10 hover:text-white",
                    )}
                  >
                    <Bot
                      className={cn(
                        "w-5 h-5 shrink-0",
                        view === "KINAR" ? "text-white" : "opacity-85",
                      )}
                      aria-hidden="true"
                    />
                    <span>{t("common.ask_rusdi")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!confirmLeaveScreening()) return;
                      closeMobileMenu();
                      navigate("/panduan");
                    }}
                    className="flex min-h-11 items-center gap-3 w-full px-4 py-3 rounded-xl text-base font-semibold text-white/85 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                  >
                    <BookMarked
                      className="w-5 h-5 shrink-0 opacity-85"
                      aria-hidden="true"
                    />
                    <span>
                      {language === "en" ? "User Guide" : "Buku Panduan"}
                    </span>
                  </button>
                  {userProfile && userProfile.role !== "admin" && (
                    <button
                      type="button"
                      onClick={() => {
                        closeMobileMenu();
                        setSupportModalOpen(true);
                      }}
                      className="flex min-h-11 items-center gap-3 w-full px-4 py-3 rounded-xl text-base font-semibold text-white/85 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                    >
                      <LifeBuoy
                        className="w-5 h-5 shrink-0 opacity-85"
                        aria-hidden="true"
                      />
                      <span>{t("admin.support.menu")}</span>
                    </button>
                  )}
                </nav>

                <div className="mt-auto pt-4 border-t border-white/15 space-y-1.5">
                  <div className="text-xs font-bold text-emerald-100/90 uppercase tracking-widest px-2 mb-2">
                    {t("Pengaturan")}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      closeMobileMenu();
                      setAccountSettingsOpen(true);
                    }}
                    className="flex min-h-11 items-center gap-3 w-full px-4 py-2.5 text-white/85 hover:bg-white/10 hover:text-white rounded-xl transition-colors text-base font-semibold cursor-pointer"
                  >
                    <Settings
                      className="w-5 h-5 shrink-0 opacity-85"
                      aria-hidden="true"
                    />
                    <span>
                      {language === "en"
                        ? "Account Settings"
                        : "Pengaturan Akun"}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setLanguage(language === "id" ? "en" : "id")}
                    className="flex min-h-11 items-center justify-between w-full px-4 py-2.5 text-white/85 hover:bg-white/10 hover:text-white rounded-xl transition-colors text-base font-semibold cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <Languages
                        className="w-5 h-5 shrink-0 opacity-85"
                        aria-hidden="true"
                      />
                      <span>{t("Bahasa")}</span>
                    </div>
                    <span className="text-xs font-bold bg-white/15 px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                      {language}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setTheme(theme === "dark" ? "light" : "dark")
                    }
                    className="flex min-h-11 items-center gap-3 w-full px-4 py-2.5 text-white/85 hover:bg-white/10 hover:text-white rounded-xl transition-colors text-base font-semibold cursor-pointer"
                  >
                    {theme === "dark" ? (
                      <Sun
                        className="w-5 h-5 shrink-0 opacity-85"
                        aria-hidden="true"
                      />
                    ) : (
                      <Moon
                        className="w-5 h-5 shrink-0 opacity-85"
                        aria-hidden="true"
                      />
                    )}
                    <span>
                      {theme === "dark" ? t("Mode Terang") : t("Mode Gelap")}
                    </span>
                  </button>
                  {googleLinkButton()}
                  {googleLinkMessage && (
                    <p role="status" className="px-4 text-xs text-white/95">
                      {googleLinkMessage}
                    </p>
                  )}
                  <div className="pt-2 mt-2 border-t border-white/15">
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(t("common.confirm_logout"))) {
                          closeMobileMenu();
                          void handleLogout();
                        }
                      }}
                      className="flex min-h-11 items-center gap-3 w-full px-4 py-2.5 text-rose-100 hover:text-white hover:bg-rose-500/25 rounded-xl transition-colors text-base font-semibold cursor-pointer"
                    >
                      <LogOut
                        className="w-5 h-5 shrink-0 opacity-90"
                        aria-hidden="true"
                      />
                      <span>{t("sidebar.logout")}</span>
                    </button>
                  </div>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Sidebar (Collapsible on Desktop) */}
        <aside
          inert={isOverlayInert || undefined}
          className={cn(
            "hidden lg:flex flex-col pt-7 pb-6 shrink-0 transition-all duration-300 ease-in-out relative z-40 select-none overflow-y-auto overflow-x-hidden",
            isSidebarCollapsed
              ? "w-[80px] px-3 items-center"
              : "w-[260px] px-5",
          )}
        >
          {/* Top Logo Header */}
          <div
            className={cn(
              "w-full flex items-center mb-6",
              isSidebarCollapsed ? "justify-center px-1" : "justify-start px-2",
            )}
          >
            {!isSidebarCollapsed ? (
              <div className="flex items-center gap-3 w-full overflow-hidden">
                <div className="w-11 h-11 rounded-2xl bg-white p-1.5 shadow-sm flex items-center justify-center shrink-0">
                  <img
                    src={KINDO_LOGO_URL}
                    alt="Kindo Logo"
                    className="w-full h-full object-contain"
                    referrerPolicy="no-referrer"
                  />
                </div>
                <div className="min-w-0">
                  <div className="text-lg font-extrabold tracking-wider text-white leading-tight">
                    KINDO
                  </div>
                  <div className="text-[11px] font-medium text-emerald-100/85 truncate">
                    Tumbuh Kembang Anak
                  </div>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setIsSidebarCollapsed(false)}
                className="w-11 h-11 rounded-2xl bg-white shadow-sm flex items-center justify-center p-1.5 transition-transform hover:scale-105 cursor-pointer"
                title="Perluas Navbar"
                aria-label="Perluas Navbar"
              >
                <img
                  src={KINDO_LOGO_URL}
                  alt="Kindo Logo"
                  className="w-full h-full object-contain"
                  referrerPolicy="no-referrer"
                />
              </button>
            )}
          </div>

          {/* Navigation Menu Section */}
          {!isSidebarCollapsed ? (
            <div className="text-[11px] font-bold text-slate-300 uppercase tracking-widest px-4 mb-3 w-full">
              {t("sidebar.menu")}
            </div>
          ) : (
            <div className="w-8 h-px bg-white/15 my-2 mx-auto shrink-0" />
          )}

          <nav
            className={cn(
              "space-y-1.5 mb-8 w-full",
              isSidebarCollapsed && "flex flex-col items-center",
            )}
          >
            {/* Dashboard Item */}
            {!isSidebarCollapsed ? (
              <button
                onClick={() =>
                  setView(
                    userProfile?.role === "admin"
                      ? "ADMIN_DASHBOARD"
                      : userProfile?.role === "nakes"
                        ? "NAKES_DASHBOARD"
                        : "DASHBOARD",
                  )
                }
                className={cn(
                  "flex items-center justify-between w-full px-4 py-3 rounded-xl text-sm font-semibold transition-colors",
                  view === "ADMIN_DASHBOARD" ||
                    view === "DASHBOARD" ||
                    view === "HISTORY_DETAIL" ||
                    view === "QUESTIONNAIRE" ||
                    view === "RESULT" ||
                    view === "NAKES_DASHBOARD"
                    ? "bg-white/20 text-white font-bold shadow-sm ring-1 ring-white/20"
                    : "text-white/70 hover:bg-white/10 hover:text-white",
                )}
              >
                <div className="flex items-center gap-3">
                  <Activity
                    className={cn(
                      "w-5 h-5",
                      view === "ADMIN_DASHBOARD" ||
                        view === "DASHBOARD" ||
                        view === "HISTORY_DETAIL" ||
                        view === "QUESTIONNAIRE" ||
                        view === "RESULT" ||
                        view === "NAKES_DASHBOARD"
                        ? "text-white"
                        : "opacity-70",
                    )}
                  />
                  <span>{t("Dashboard")}</span>
                </div>
              </button>
            ) : (
              <div className="relative group w-full flex justify-center">
                <button
                  onClick={() =>
                    setView(
                      userProfile?.role === "admin"
                        ? "ADMIN_DASHBOARD"
                        : userProfile?.role === "nakes"
                          ? "NAKES_DASHBOARD"
                          : "DASHBOARD",
                    )
                  }
                  className={cn(
                    "w-11 h-11 flex items-center justify-center rounded-xl transition-all relative",
                    view === "ADMIN_DASHBOARD" ||
                      view === "DASHBOARD" ||
                      view === "HISTORY_DETAIL" ||
                      view === "QUESTIONNAIRE" ||
                      view === "RESULT" ||
                      view === "NAKES_DASHBOARD"
                      ? "bg-white/20 text-white font-bold shadow-sm ring-1 ring-white/20"
                      : "text-white/70 hover:bg-white/10 hover:text-white",
                  )}
                  title={t("Dashboard")}
                  aria-label="Dashboard"
                >
                  <Activity
                    className={cn(
                      "w-5 h-5",
                      view === "ADMIN_DASHBOARD" ||
                        view === "DASHBOARD" ||
                        view === "HISTORY_DETAIL" ||
                        view === "QUESTIONNAIRE" ||
                        view === "RESULT" ||
                        view === "NAKES_DASHBOARD"
                        ? "text-white"
                        : "opacity-80",
                    )}
                  />
                </button>
                <div className="absolute left-full ml-3 top-1/2 -translate-y-1/2 hidden group-hover:flex items-center px-2.5 py-1 bg-slate-900 text-white text-xs font-semibold rounded-lg shadow-xl whitespace-nowrap z-50 pointer-events-none border border-white/10">
                  {t("Dashboard")}
                </div>
              </div>
            )}

            {/* Tasks (Daily Stimulation & Schedule Checklist) */}
            {userProfile?.role === "orang_tua" &&
              (!isSidebarCollapsed ? (
                <button
                  type="button"
                  aria-current={view === "TASKS" ? "page" : undefined}
                  onClick={() => {
                    if (!confirmLeaveScreening()) return;
                    setView("TASKS");
                  }}
                  className={cn(
                    "flex items-center gap-3 w-full px-4 py-3 rounded-xl text-sm font-semibold transition-colors cursor-pointer",
                    view === "TASKS"
                      ? "bg-white/20 text-white font-bold shadow-sm ring-1 ring-white/20"
                      : "text-white/70 hover:bg-white/10 hover:text-white",
                  )}
                >
                  <CheckCircle2
                    className={cn(
                      "w-5 h-5",
                      view === "TASKS" ? "text-white" : "opacity-70",
                    )}
                  />
                  <span>{t("sidebar.tasks")}</span>
                </button>
              ) : (
                <div className="relative group w-full flex justify-center">
                  <button
                    type="button"
                    aria-current={view === "TASKS" ? "page" : undefined}
                    onClick={() => {
                      if (!confirmLeaveScreening()) return;
                      setView("TASKS");
                    }}
                    className={cn(
                      "w-11 h-11 flex items-center justify-center rounded-xl transition-all cursor-pointer",
                      view === "TASKS"
                        ? "bg-white/20 text-white font-bold shadow-sm ring-1 ring-white/20"
                        : "text-white/70 hover:bg-white/10 hover:text-white",
                    )}
                    title={t("sidebar.tasks")}
                    aria-label={t("sidebar.tasks")}
                  >
                    <CheckCircle2
                      className={cn(
                        "w-5 h-5",
                        view === "TASKS" ? "text-white" : "opacity-80",
                      )}
                    />
                  </button>
                  <div className="absolute left-full ml-3 top-1/2 -translate-y-1/2 hidden group-hover:flex items-center px-2.5 py-1 bg-slate-900 text-white text-xs font-semibold rounded-lg shadow-xl whitespace-nowrap z-50 pointer-events-none border border-white/10">
                    {t("sidebar.tasks")}
                  </div>
                </div>
              ))}

            {/* Immunization & Vitamin A Tracker */}
            {userProfile?.role === "orang_tua" &&
              (!isSidebarCollapsed ? (
                <button
                  type="button"
                  aria-current={view === "IMMUNIZATION" ? "page" : undefined}
                  onClick={() => {
                    if (!confirmLeaveScreening()) return;
                    setView("IMMUNIZATION");
                  }}
                  className={cn(
                    "flex items-center gap-3 w-full px-4 py-3 rounded-xl text-sm font-semibold transition-colors cursor-pointer",
                    view === "IMMUNIZATION"
                      ? "bg-white/20 text-white font-bold shadow-sm ring-1 ring-white/20"
                      : "text-white/70 hover:bg-white/10 hover:text-white",
                  )}
                >
                  <ShieldCheck
                    className={cn(
                      "w-5 h-5",
                      view === "IMMUNIZATION" ? "text-white" : "opacity-70",
                    )}
                  />
                  <span>
                    {language === "en"
                      ? "Immunization Status"
                      : "Status Imunisasi"}
                  </span>
                </button>
              ) : (
                <div className="relative group w-full flex justify-center">
                  <button
                    type="button"
                    aria-current={view === "IMMUNIZATION" ? "page" : undefined}
                    onClick={() => {
                      if (!confirmLeaveScreening()) return;
                      setView("IMMUNIZATION");
                    }}
                    className={cn(
                      "w-11 h-11 flex items-center justify-center rounded-xl transition-all cursor-pointer",
                      view === "IMMUNIZATION"
                        ? "bg-white/20 text-white font-bold shadow-sm ring-1 ring-white/20"
                        : "text-white/70 hover:bg-white/10 hover:text-white",
                    )}
                    title={
                      language === "en"
                        ? "Immunization & Vitamin A"
                        : "Imunisasi & Vit A"
                    }
                    aria-label={
                      language === "en"
                        ? "Immunization & Vitamin A"
                        : "Imunisasi & Vit A"
                    }
                  >
                    <ShieldCheck
                      className={cn(
                        "w-5 h-5",
                        view === "IMMUNIZATION" ? "text-white" : "opacity-80",
                      )}
                    />
                  </button>
                  <div className="absolute left-full ml-3 top-1/2 -translate-y-1/2 hidden group-hover:flex items-center px-2.5 py-1 bg-slate-900 text-white text-xs font-semibold rounded-lg shadow-xl whitespace-nowrap z-50 pointer-events-none border border-white/10">
                    {language === "en" ? "Immunization" : "Imunisasi & Vit A"}
                  </div>
                </div>
              ))}

            {/* Tambah Anak */}
            {userProfile?.role === "orang_tua" &&
              (!isSidebarCollapsed ? (
                <button
                  onClick={() => setView("ONBOARDING")}
                  className={cn(
                    "flex items-center gap-3 w-full px-4 py-3 rounded-xl text-sm font-semibold transition-colors",
                    view === "ONBOARDING"
                      ? "bg-white/20 text-white font-bold shadow-sm ring-1 ring-white/20"
                      : "text-white/70 hover:bg-white/10 hover:text-white",
                  )}
                >
                  <Smile
                    className={cn(
                      "w-5 h-5",
                      view === "ONBOARDING" ? "text-white" : "opacity-70",
                    )}
                  />
                  <span>{t("Tambah Anak")}</span>
                </button>
              ) : (
                <div className="relative group w-full flex justify-center">
                  <button
                    onClick={() => setView("ONBOARDING")}
                    className={cn(
                      "w-11 h-11 flex items-center justify-center rounded-xl transition-all",
                      view === "ONBOARDING"
                        ? "bg-white/20 text-white font-bold shadow-sm ring-1 ring-white/20"
                        : "text-white/70 hover:bg-white/10 hover:text-white",
                    )}
                    title={t("Tambah Anak")}
                    aria-label="Tambah Anak"
                  >
                    <Smile
                      className={cn(
                        "w-5 h-5",
                        view === "ONBOARDING" ? "text-white" : "opacity-80",
                      )}
                    />
                  </button>
                  <div className="absolute left-full ml-3 top-1/2 -translate-y-1/2 hidden group-hover:flex items-center px-2.5 py-1 bg-slate-900 text-white text-xs font-semibold rounded-lg shadow-xl whitespace-nowrap z-50 pointer-events-none border border-white/10">
                    {t("Tambah Anak")}
                  </div>
                </div>
              ))}

            {/* Edukasi Tumbuh Kembang */}
            {userProfile?.role === "orang_tua" &&
              (!isSidebarCollapsed ? (
                <button
                  onClick={() => setView("EDUKASI")}
                  className={cn(
                    "flex items-center gap-3 w-full px-4 py-3 rounded-xl text-sm font-semibold transition-colors",
                    view === "EDUKASI"
                      ? "bg-white/20 text-white font-bold shadow-sm ring-1 ring-white/20"
                      : "text-white/70 hover:bg-white/10 hover:text-white",
                  )}
                >
                  <BookOpen
                    className={cn(
                      "w-5 h-5",
                      view === "EDUKASI" ? "text-white" : "opacity-70",
                    )}
                  />
                  <span>{t("Edukasi")}</span>
                </button>
              ) : (
                <div className="relative group w-full flex justify-center">
                  <button
                    onClick={() => setView("EDUKASI")}
                    className={cn(
                      "w-11 h-11 flex items-center justify-center rounded-xl transition-all",
                      view === "EDUKASI"
                        ? "bg-white/20 text-white font-bold shadow-sm ring-1 ring-white/20"
                        : "text-white/70 hover:bg-white/10 hover:text-white",
                    )}
                    title={t("sidebar.education")}
                    aria-label="Edukasi Tumbuh Kembang"
                  >
                    <BookOpen
                      className={cn(
                        "w-5 h-5",
                        view === "EDUKASI" ? "text-white" : "opacity-80",
                      )}
                    />
                  </button>
                  <div className="absolute left-full ml-3 top-1/2 -translate-y-1/2 hidden group-hover:flex items-center px-2.5 py-1 bg-slate-900 text-white text-xs font-semibold rounded-lg shadow-xl whitespace-nowrap z-50 pointer-events-none border border-white/10">
                    {t("sidebar.education")}
                  </div>
                </div>
              ))}

            {/* Chat / Konsultasi */}
            {userProfile?.role === "orang_tua" &&
              (!isSidebarCollapsed ? (
                <button
                  onClick={() => setView("PARENT_CHAT_LIST")}
                  className={cn(
                    "flex items-center justify-between w-full px-4 py-3 rounded-xl text-sm font-semibold transition-colors",
                    view === "PARENT_CHAT_LIST" || view === "PARENT_CHAT"
                      ? "bg-white/20 text-white font-bold shadow-sm ring-1 ring-white/20"
                      : "text-white/70 hover:bg-white/10 hover:text-white",
                  )}
                >
                  <div className="flex items-center gap-3">
                    <MessageSquare
                      className={cn(
                        "w-5 h-5",
                        view === "PARENT_CHAT_LIST" || view === "PARENT_CHAT"
                          ? "text-white"
                          : "opacity-70",
                      )}
                    />
                    <span>{t("sidebar.chat")}</span>
                  </div>
                  {unreadCount > 0 && (
                    <span className="bg-rose-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full shadow-sm">
                      {unreadCount > 99 ? "99+" : unreadCount}
                    </span>
                  )}
                </button>
              ) : (
                <div className="relative group w-full flex justify-center">
                  <button
                    onClick={() => setView("PARENT_CHAT_LIST")}
                    className={cn(
                      "w-11 h-11 flex items-center justify-center rounded-xl transition-all relative",
                      view === "PARENT_CHAT_LIST" || view === "PARENT_CHAT"
                        ? "bg-white/20 text-white font-bold shadow-sm ring-1 ring-white/20"
                        : "text-white/70 hover:bg-white/10 hover:text-white",
                    )}
                    title={t("sidebar.chat")}
                    aria-label="Konsultasi Chat"
                  >
                    <MessageSquare
                      className={cn(
                        "w-5 h-5",
                        view === "PARENT_CHAT_LIST" || view === "PARENT_CHAT"
                          ? "text-white"
                          : "opacity-80",
                      )}
                    />
                    {unreadCount > 0 && (
                      <span className="absolute -top-1 -right-1 bg-rose-500 text-white text-[9px] font-bold px-1.5 py-0.2 rounded-full ring-2 ring-[#0F766E]">
                        {unreadCount > 99 ? "99+" : unreadCount}
                      </span>
                    )}
                  </button>
                  <div className="absolute left-full ml-3 top-1/2 -translate-y-1/2 hidden group-hover:flex items-center px-2.5 py-1 bg-slate-900 text-white text-xs font-semibold rounded-lg shadow-xl whitespace-nowrap z-50 pointer-events-none border border-white/10">
                    {t("sidebar.chat")}
                  </div>
                </div>
              ))}

            {/* Chat Pasien untuk Nakes */}
            {userProfile?.role === "nakes" &&
              (!isSidebarCollapsed ? (
                <button
                  onClick={() => setView("NAKES_CHAT")}
                  className={cn(
                    "flex items-center justify-between w-full px-4 py-3 rounded-xl text-sm font-semibold transition-colors",
                    view === "NAKES_CHAT"
                      ? "bg-white/20 text-white font-bold shadow-sm ring-1 ring-white/20"
                      : "text-white/70 hover:bg-white/10 hover:text-white",
                  )}
                >
                  <div className="flex items-center gap-3">
                    <MessageSquare
                      className={cn(
                        "w-5 h-5",
                        view === "NAKES_CHAT" ? "text-white" : "opacity-70",
                      )}
                    />
                    <span>
                      {language === "en" ? "Patient Chat" : "Konsultasi Pasien"}
                    </span>
                  </div>
                  {unreadCount > 0 && (
                    <span className="bg-rose-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full shadow-sm">
                      {unreadCount > 99 ? "99+" : unreadCount}
                    </span>
                  )}
                </button>
              ) : (
                <div className="relative group w-full flex justify-center">
                  <button
                    onClick={() => setView("NAKES_CHAT")}
                    className={cn(
                      "w-11 h-11 flex items-center justify-center rounded-xl transition-all relative",
                      view === "NAKES_CHAT"
                        ? "bg-white/20 text-white font-bold shadow-sm ring-1 ring-white/20"
                        : "text-white/70 hover:bg-white/10 hover:text-white",
                    )}
                    title={
                      language === "en" ? "Patient Chat" : "Konsultasi Pasien"
                    }
                    aria-label="Konsultasi Pasien"
                  >
                    <MessageSquare
                      className={cn(
                        "w-5 h-5",
                        view === "NAKES_CHAT" ? "text-white" : "opacity-80",
                      )}
                    />
                    {unreadCount > 0 && (
                      <span className="absolute -top-1 -right-1 bg-rose-500 text-white text-[9px] font-bold px-1.5 py-0.2 rounded-full ring-2 ring-[#0F766E]">
                        {unreadCount > 99 ? "99+" : unreadCount}
                      </span>
                    )}
                  </button>
                  <div className="absolute left-full ml-3 top-1/2 -translate-y-1/2 hidden group-hover:flex items-center px-2.5 py-1 bg-slate-900 text-white text-xs font-semibold rounded-lg shadow-xl whitespace-nowrap z-50 pointer-events-none border border-white/10">
                    {language === "en" ? "Patient Chat" : "Konsultasi Pasien"}
                  </div>
                </div>
              ))}
            {/* Tanya Kinar (Dedicated AI Live Voice & Chat Page) */}
            {!isSidebarCollapsed ? (
              <button
                type="button"
                aria-current={view === "KINAR" ? "page" : undefined}
                onClick={() => {
                  if (!confirmLeaveScreening()) return;
                  setView("KINAR");
                }}
                className={cn(
                  "flex items-center justify-between w-full px-4 py-3 rounded-xl text-sm font-semibold transition-colors cursor-pointer",
                  view === "KINAR"
                    ? "bg-white/20 text-white font-bold shadow-sm ring-1 ring-white/20"
                    : "text-white/70 hover:bg-white/10 hover:text-white",
                )}
              >
                <div className="flex items-center gap-3">
                  <Bot
                    className={cn(
                      "w-5 h-5 shrink-0",
                      view === "KINAR" ? "text-white" : "opacity-70",
                    )}
                    aria-hidden="true"
                  />
                  <span>{t("common.ask_rusdi")}</span>
                </div>
                {view === "KINAR" && (
                  <span
                    className="w-2 h-2 rounded-full bg-emerald-300 shrink-0"
                    aria-hidden="true"
                  />
                )}
              </button>
            ) : (
              <div className="relative group w-full flex justify-center">
                <button
                  type="button"
                  aria-current={view === "KINAR" ? "page" : undefined}
                  onClick={() => {
                    if (!confirmLeaveScreening()) return;
                    setView("KINAR");
                  }}
                  className={cn(
                    "w-11 h-11 flex items-center justify-center rounded-xl transition-all cursor-pointer",
                    view === "KINAR"
                      ? "bg-white/20 text-white font-bold shadow-sm ring-1 ring-white/20"
                      : "text-white/70 hover:bg-white/10 hover:text-white",
                  )}
                  title={t("common.ask_rusdi")}
                  aria-label={t("common.ask_rusdi")}
                >
                  <Bot
                    className={cn(
                      "w-5 h-5",
                      view === "KINAR" ? "text-white" : "opacity-80",
                    )}
                    aria-hidden="true"
                  />
                </button>
                <div className="absolute left-full ml-3 top-1/2 -translate-y-1/2 hidden group-hover:flex items-center px-2.5 py-1 bg-slate-900 text-white text-xs font-semibold rounded-lg shadow-xl whitespace-nowrap z-50 pointer-events-none border border-white/10">
                  {t("common.ask_rusdi")}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => navigate("/panduan")}
              title={language === "en" ? "User Guide" : "Buku Panduan"}
              aria-label={language === "en" ? "User Guide" : "Buku Panduan"}
              className={cn(
                "flex min-h-11 items-center rounded-xl text-sm font-semibold text-white/80 hover:bg-white/10 hover:text-white transition-colors",
                isSidebarCollapsed
                  ? "h-11 w-11 justify-center"
                  : "w-full gap-3 px-4 py-3",
              )}
            >
              <BookMarked
                className="h-5 w-5 shrink-0 opacity-80"
                aria-hidden="true"
              />
              {!isSidebarCollapsed && (
                <span>{language === "en" ? "User Guide" : "Buku Panduan"}</span>
              )}
            </button>
            {userProfile && userProfile.role !== "admin" && (
              <button
                type="button"
                onClick={() => setSupportModalOpen(true)}
                title={t("admin.support.menu")}
                aria-label={t("admin.support.menu")}
                className={cn(
                  "flex min-h-11 items-center rounded-xl text-sm font-semibold text-white/80 hover:bg-white/10 hover:text-white transition-colors cursor-pointer",
                  isSidebarCollapsed
                    ? "h-11 w-11 justify-center"
                    : "w-full gap-3 px-4 py-3",
                )}
              >
                <LifeBuoy
                  className="h-5 w-5 shrink-0 opacity-80"
                  aria-hidden="true"
                />
                {!isSidebarCollapsed && <span>{t("admin.support.menu")}</span>}
              </button>
            )}
          </nav>

          {/* Settings Area */}
          <div
            className={cn(
              "mt-auto w-full",
              isSidebarCollapsed ? "flex flex-col items-center space-y-2" : "",
            )}
          >
            {!isSidebarCollapsed ? (
              <div className="text-[11px] font-bold text-slate-300 uppercase tracking-widest px-4 mb-3">
                {t("Pengaturan")}
              </div>
            ) : (
              <div className="w-8 h-px bg-white/15 my-2 mx-auto shrink-0" />
            )}

            {/* Account Settings */}
            {!isSidebarCollapsed ? (
              <button
                type="button"
                onClick={() => setAccountSettingsOpen(true)}
                className="flex items-center gap-3 w-full px-4 py-2.5 text-white/70 hover:bg-white/10 hover:text-white rounded-xl transition-colors text-sm font-semibold cursor-pointer"
              >
                <Settings className="w-5 h-5 opacity-70" aria-hidden="true" />
                <span>
                  {language === "en" ? "Account Settings" : "Pengaturan Akun"}
                </span>
              </button>
            ) : (
              <div className="relative group w-full flex justify-center">
                <button
                  type="button"
                  onClick={() => setAccountSettingsOpen(true)}
                  className="w-11 h-11 flex items-center justify-center text-white/70 hover:bg-white/10 hover:text-white rounded-xl transition-colors cursor-pointer"
                  title={
                    language === "en" ? "Account Settings" : "Pengaturan Akun"
                  }
                  aria-label={
                    language === "en" ? "Account Settings" : "Pengaturan Akun"
                  }
                >
                  <Settings className="w-5 h-5 opacity-80" aria-hidden="true" />
                </button>
                <div className="absolute left-full ml-3 top-1/2 -translate-y-1/2 hidden group-hover:flex items-center px-2.5 py-1 bg-slate-900 text-white text-xs font-semibold rounded-lg shadow-xl whitespace-nowrap z-50 pointer-events-none border border-white/10">
                  {language === "en" ? "Account Settings" : "Pengaturan Akun"}
                </div>
              </div>
            )}

            {/* Bahasa */}
            {!isSidebarCollapsed ? (
              <button
                onClick={() => setLanguage(language === "id" ? "en" : "id")}
                className="flex items-center justify-between w-full px-4 py-2.5 text-white/70 hover:bg-white/10 hover:text-white rounded-xl transition-colors text-sm font-semibold"
              >
                <div className="flex items-center gap-3">
                  <Languages className="w-5 h-5 opacity-70" />
                  <span>{t("Bahasa")}</span>
                </div>
                <span className="text-[10px] font-bold bg-white/10 px-2 py-0.5 rounded-full uppercase tracking-widest">
                  {language}
                </span>
              </button>
            ) : (
              <div className="relative group w-full flex justify-center">
                <button
                  onClick={() => setLanguage(language === "id" ? "en" : "id")}
                  className="w-11 h-11 flex flex-col items-center justify-center text-white/70 hover:bg-white/10 hover:text-white rounded-xl transition-colors"
                  title={`${t("Bahasa")} (${language.toUpperCase()})`}
                  aria-label="Ganti Bahasa"
                >
                  <Languages className="w-4 h-4 opacity-80" />
                  <span className="text-[8px] font-extrabold uppercase mt-0.5 tracking-tight">
                    {language}
                  </span>
                </button>
                <div className="absolute left-full ml-3 top-1/2 -translate-y-1/2 hidden group-hover:flex items-center px-2.5 py-1 bg-slate-900 text-white text-xs font-semibold rounded-lg shadow-xl whitespace-nowrap z-50 pointer-events-none border border-white/10">
                  {t("Bahasa")}: {language === "id" ? "Indonesia" : "English"}
                </div>
              </div>
            )}

            {/* Theme */}
            {!isSidebarCollapsed ? (
              <button
                onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
                className="flex items-center gap-3 w-full px-4 py-2.5 text-white/70 hover:bg-white/10 hover:text-white rounded-xl transition-colors text-sm font-semibold"
              >
                {theme === "dark" ? (
                  <Sun className="w-5 h-5 opacity-70 text-amber-300" />
                ) : (
                  <Moon className="w-5 h-5 opacity-70" />
                )}
                <span>
                  {theme === "dark" ? t("Mode Terang") : t("Mode Gelap")}
                </span>
              </button>
            ) : (
              <div className="relative group w-full flex justify-center">
                <button
                  onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
                  className="w-11 h-11 flex items-center justify-center text-white/70 hover:bg-white/10 hover:text-white rounded-xl transition-colors"
                  title={theme === "dark" ? t("Mode Terang") : t("Mode Gelap")}
                  aria-label="Toggle Theme"
                >
                  {theme === "dark" ? (
                    <Sun className="w-5 h-5 opacity-80 text-amber-300" />
                  ) : (
                    <Moon className="w-5 h-5 opacity-80" />
                  )}
                </button>
                <div className="absolute left-full ml-3 top-1/2 -translate-y-1/2 hidden group-hover:flex items-center px-2.5 py-1 bg-slate-900 text-white text-xs font-semibold rounded-lg shadow-xl whitespace-nowrap z-50 pointer-events-none border border-white/10">
                  {theme === "dark" ? t("Mode Terang") : t("Mode Gelap")}
                </div>
              </div>
            )}

            {googleLinkButton(isSidebarCollapsed)}
            {googleLinkMessage && (
              <p
                role="status"
                className="text-xs text-white/90 px-2 break-words"
              >
                {googleLinkMessage}
              </p>
            )}
            {/* Logout */}
            {!isSidebarCollapsed ? (
              <button
                onClick={handleLogout}
                className="flex items-center gap-3 w-full px-4 py-2.5 text-white/70 hover:text-rose-400 hover:bg-rose-500/10 rounded-xl transition-colors text-sm font-semibold"
              >
                <LogOut className="w-5 h-5 opacity-70" />
                <span>{t("sidebar.logout")}</span>
              </button>
            ) : (
              <div className="relative group w-full flex justify-center">
                <button
                  onClick={handleLogout}
                  className="w-11 h-11 flex items-center justify-center text-white/70 hover:text-rose-400 hover:bg-rose-500/10 rounded-xl transition-colors"
                  title={t("sidebar.logout")}
                  aria-label="Logout"
                >
                  <LogOut className="w-5 h-5 opacity-80" />
                </button>
                <div className="absolute left-full ml-3 top-1/2 -translate-y-1/2 hidden group-hover:flex items-center px-2.5 py-1 bg-rose-950 text-rose-200 text-xs font-semibold rounded-lg shadow-xl whitespace-nowrap z-50 pointer-events-none border border-rose-500/20">
                  {t("sidebar.logout")}
                </div>
              </div>
            )}
          </div>
        </aside>

        {/* Main Wrapper */}
        <main
          id="main-content"
          tabIndex={-1}
          inert={isOverlayInert || undefined}
          className="flex-1 lg:my-3 lg:mr-3 bg-white dark:bg-slate-900 lg:rounded-[32px] shadow-[0_2px_24px_-8px_rgba(0,0,0,0.05)] border border-slate-200 dark:border-slate-700/50 flex flex-col overflow-hidden relative w-full h-full lg:h-[calc(100dvh-24px)] outline-none"
        >
          {/* Mobile Header */}
          <header className="lg:hidden min-h-16 pt-safe flex items-center justify-between gap-2 px-3 sm:px-6 border-b border-slate-100 dark:border-slate-800 shrink-0 bg-white dark:bg-slate-900 shadow-xs z-30">
            <div className="flex items-center gap-1.5 min-w-0">
              <button
                ref={mobileMenuBtnRef}
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-expanded={mobileMenuOpen}
                aria-haspopup="dialog"
                aria-label={t("common.menu_open")}
                className="w-11 h-11 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors shrink-0 cursor-pointer"
              >
                <Menu className="w-5 h-5" aria-hidden="true" />
              </button>
              {showMobileBack ? (
                <button
                  type="button"
                  onClick={handleMobileBack}
                  className="min-h-11 px-3 inline-flex items-center gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 text-sm font-bold transition-colors cursor-pointer truncate"
                >
                  <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    {view === "QUESTIONNAIRE"
                      ? t("app.cancel")
                      : t("common.back")}
                  </span>
                </button>
              ) : (
                <div className="flex items-center gap-2 min-w-0">
                  <img
                    src={KINDO_LOGO_URL}
                    alt="KINDO"
                    className="h-8 w-8 object-contain shrink-0"
                    referrerPolicy="no-referrer"
                  />
                  <span className="font-extrabold tracking-wider text-sm text-slate-900 dark:text-white hidden min-[360px]:inline">
                    KINDO
                  </span>
                </div>
              )}
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setGlobalSearchOpen(true)}
                aria-label={
                  language === "en" ? "Search KINDO" : "Cari di KINDO"
                }
                title={
                  language === "en" ? "Search (Ctrl+K)" : "Cari cepat (Ctrl+K)"
                }
                className="w-11 h-11 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-xl transition-colors cursor-pointer"
              >
                <Search className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setNotificationsOpen(true)}
                aria-label={
                  language === "en"
                    ? "Reminders & Notifications"
                    : "Pengingat & Notifikasi"
                }
                title={
                  language === "en"
                    ? "Reminders & Notifications"
                    : "Pengingat & Notifikasi"
                }
                className="relative w-11 h-11 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-xl transition-colors cursor-pointer"
              >
                <Bell className="w-4 h-4" aria-hidden="true" />
                {unreadCount > 0 && (
                  <span
                    className="absolute top-2 right-2 w-2 h-2 rounded-full bg-rose-600"
                    aria-hidden="true"
                  />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!confirmLeaveScreening()) return;
                  setView("KINAR");
                }}
                aria-label={t("common.ask_rusdi")}
                title={t("common.ask_rusdi")}
                className={cn(
                  "w-11 h-11 flex items-center justify-center rounded-xl transition-colors cursor-pointer",
                  view === "KINAR"
                    ? "bg-[#0F766E] text-white border border-[#0F766E]"
                    : "text-[#0F766E] dark:text-[#5EEAD4] bg-[#F0FDFA] dark:bg-teal-950/50 hover:bg-[#CCFBF1] dark:hover:bg-teal-900/60 border border-[#99F6E4]/70 dark:border-teal-800/70",
                )}
              >
                <Bot className="w-5 h-5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setLanguage(language === "id" ? "en" : "id")}
                aria-label={
                  language === "id"
                    ? t("common.switch_to_en")
                    : t("common.switch_to_id")
                }
                className="w-11 h-11 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-xl text-xs font-extrabold uppercase tracking-wider transition-colors cursor-pointer"
              >
                {language}
              </button>
              <button
                type="button"
                onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
                aria-label={
                  theme === "dark"
                    ? t("common.switch_light")
                    : t("common.switch_dark")
                }
                className="w-11 h-11 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-xl transition-colors cursor-pointer"
              >
                {theme === "dark" ? (
                  <Sun className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Moon className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </header>

          {/* Desktop Topbar */}
          <header className="hidden lg:flex h-[88px] items-center justify-between px-8 xl:px-10 shrink-0 bg-white dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800/50 z-30">
            {/* Sidebar Toggle & Search */}
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setIsSidebarCollapsed((prev) => !prev)}
                className="p-2.5 rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-all border border-slate-200/80 dark:border-slate-800"
                title={
                  isSidebarCollapsed ? "Perluas Sidebar" : "Perkecil Sidebar"
                }
                aria-label="Toggle Sidebar"
              >
                {isSidebarCollapsed ? (
                  <PanelLeftOpen className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <PanelLeftClose className="w-5 h-5" />
                )}
              </button>

              {/* Interactive Global Search Trigger (Ctrl+K) */}
              <button
                type="button"
                onClick={() => setGlobalSearchOpen(true)}
                aria-label={
                  language === "en"
                    ? "Open global search (Ctrl+K)"
                    : "Buka pencarian cepat (Ctrl+K)"
                }
                className="flex items-center justify-between gap-3 bg-slate-50 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 rounded-full px-4 py-2.5 w-[300px] xl:w-[380px] text-slate-500 dark:text-slate-400 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-700/80 hover:border-[#0F766E]/40 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Search
                    className="w-4 h-4 text-[#0F766E] dark:text-[#5EEAD4] shrink-0"
                    aria-hidden="true"
                  />
                  <span className="truncate">
                    {language === "en"
                      ? "Search children, KPSP, vaccines..."
                      : "Cari anak, riwayat KPSP, vaksin..."}
                  </span>
                </span>
                <kbd className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-bold text-slate-500 dark:text-slate-400 shrink-0">
                  Ctrl K
                </kbd>
              </button>
            </div>

            <div className="flex items-center gap-8">
              {view === "QUESTIONNAIRE" && (
                <button
                  type="button"
                  onClick={() => handleResetToDashboard(false)}
                  className="text-sm font-semibold text-slate-500 dark:text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                >
                  {t("app.cancel_screening")}
                </button>
              )}
              {view === "ONBOARDING" && activeProfile && (
                <button
                  onClick={() => setView("DASHBOARD")}
                  className="text-sm font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:text-slate-50 transition-colors"
                >
                  {t("app.back_to_dashboard")}
                </button>
              )}

              {pwaInstallPrompt && (
                <button
                  type="button"
                  onClick={() => void handleInstallPwa()}
                  className="min-h-10 px-3.5 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 text-[#0F766E] dark:text-[#5EEAD4] text-xs font-bold inline-flex items-center gap-1.5 hover:bg-teal-100 transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {language === "en" ? "Install App" : "Pasang Aplikasi"}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setNotificationsOpen(true)}
                aria-label={
                  language === "en"
                    ? "Reminders & Notifications"
                    : "Pengingat & Notifikasi"
                }
                title={
                  language === "en"
                    ? "Reminders & Notifications"
                    : "Pengingat & Notifikasi"
                }
                className="relative w-11 h-11 rounded-full bg-slate-50 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 hover:border-[#0F766E]/50 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-[#0F766E] dark:hover:text-[#5EEAD4] transition-colors cursor-pointer"
              >
                <Bell className="w-5 h-5" aria-hidden="true" />
                {unreadCount > 0 && (
                  <span
                    className="absolute top-2 right-2 w-2.5 h-2.5 rounded-full bg-rose-600 ring-2 ring-white dark:ring-slate-900"
                    aria-hidden="true"
                  />
                )}
              </button>

              {/* Profile Display Box (Opens Account Settings) */}
              <button
                type="button"
                onClick={() => setAccountSettingsOpen(true)}
                title={
                  language === "en"
                    ? "Open Account Settings"
                    : "Buka Pengaturan Akun"
                }
                className="flex items-center gap-3 bg-slate-50 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 hover:border-[#0F766E]/50 rounded-full pl-2 pr-5 py-1.5 shadow-sm transition-colors cursor-pointer text-left"
              >
                <div className="w-10 h-10 bg-emerald-100 text-emerald-700 rounded-full flex items-center justify-center text-sm shadow-inner uppercase font-bold shrink-0">
                  {userProfile?.name?.charAt(0) || user.email?.charAt(0) || "U"}
                </div>
                <div className="flex flex-col">
                  <span className="text-sm font-bold text-slate-900 dark:text-slate-50 leading-none mb-1 flex items-center gap-2">
                    {formatIndonesianName(userProfile?.name, user.email)}
                    {userProfile?.role === "nakes" && (
                      <span className="bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 text-[9px] px-1.5 py-0.5 rounded-md uppercase tracking-wider">
                        Nakes
                      </span>
                    )}
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium leading-none">
                    {user.email}
                  </span>
                </div>
              </button>
            </div>
          </header>

          <div
            className={cn(
              "flex-1 overflow-y-auto overflow-x-clip",
              view === "PARENT_CHAT_LIST" ||
                view === "PARENT_CHAT" ||
                view === "NAKES_CHAT" ||
                view === "KINAR"
                ? "p-3 sm:p-5 lg:p-6 pb-[calc(6rem+env(safe-area-inset-bottom,0px))] lg:pb-6 bg-slate-50 dark:bg-slate-950 flex flex-col h-full"
                : view === "QUESTIONNAIRE"
                  ? "p-4 sm:p-6 lg:p-8 pb-[calc(2rem+env(safe-area-inset-bottom,0px))] lg:pb-24 bg-slate-50 dark:bg-slate-950 w-full"
                  : "px-4 sm:px-6 py-6 sm:py-8 lg:px-10 lg:py-10 pb-[calc(7rem+env(safe-area-inset-bottom,0px))] lg:pb-12 bg-white dark:bg-slate-900",
            )}
          >
            {isOffline && (
              <div
                role="status"
                className={cn(
                  "mb-4 px-4 py-3 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/70 text-xs sm:text-sm text-amber-900 dark:text-amber-200 flex items-center gap-2.5 font-semibold",
                  view === "KINAR" && "max-w-[1200px] w-full mx-auto",
                )}
              >
                <WifiOff
                  className="w-4 h-4 text-amber-600 shrink-0"
                  aria-hidden="true"
                />
                <span>
                  {language === "en"
                    ? "Offline Mode — Cached records stay readable and changes will sync automatically once reconnected."
                    : "Mode Offline — Data tersimpan tetap dapat diakses dan perubahan akan tersinkronisasi otomatis saat kembali online."}
                </span>
              </div>
            )}
            {user &&
              !user.emailVerified &&
              !verifyBannerDismissed &&
              userProfile?.role !== "admin" &&
              (view === "KINAR" ? (
                <div
                  role="status"
                  className="mb-4 max-w-[1200px] w-full mx-auto px-4 py-2.5 rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 shadow-2xs dark:shadow-none shrink-0"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Info
                      className="w-4 h-4 text-[#0F766E] dark:text-[#5EEAD4] shrink-0"
                      aria-hidden="true"
                    />
                    <p className="text-[13px] sm:text-[14px] leading-[22px] text-slate-600 dark:text-slate-300">
                      {language === "en" ? (
                        <>
                          Your email (
                          <span className="font-medium text-slate-900 dark:text-slate-100">
                            {user.email}
                          </span>
                          ) is not yet verified. Verify it to strengthen account
                          recovery.
                        </>
                      ) : (
                        <>
                          Email Anda (
                          <span className="font-medium text-slate-900 dark:text-slate-100">
                            {user.email}
                          </span>
                          ) belum terverifikasi. Verifikasi email untuk keamanan
                          pemulihan akun.
                        </>
                      )}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setAccountSettingsOpen(true)}
                      className="px-3.5 py-1.5 rounded-full bg-[#0F766E] hover:bg-[#0D9488] text-white dark:bg-[#0F766E] dark:hover:bg-[#115E59] dark:text-white text-[12px] leading-[16px] font-semibold transition-colors cursor-pointer"
                    >
                      {language === "en" ? "Verify" : "Verifikasi"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setVerifyBannerDismissed(true)}
                      aria-label={language === "en" ? "Dismiss" : "Tutup"}
                      className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  role="status"
                  className="mb-4 px-4 py-3 rounded-2xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800/70 text-xs sm:text-sm text-sky-900 dark:text-sky-200 flex flex-wrap items-center justify-between gap-2"
                >
                  <span>
                    {language === "en"
                      ? `Your email (${user.email}) is not yet verified. Verify it to strengthen account recovery.`
                      : `Email Anda (${user.email}) belum terverifikasi. Verifikasi email untuk keamanan pemulihan akun.`}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setAccountSettingsOpen(true)}
                      className="px-3 py-1 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold cursor-pointer"
                    >
                      {language === "en" ? "Verify Now" : "Verifikasi"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setVerifyBannerDismissed(true)}
                      aria-label="Tutup"
                      className="p-1 rounded-lg hover:bg-black/5 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            {userProfile &&
              userProfile.role !== "admin" &&
              (view === "DASHBOARD" || view === "NAKES_DASHBOARD") && (
                <AnnouncementBanner userProfile={userProfile} />
              )}
            <AnimatePresence mode="wait">
              {view === "ONBOARDING" && (
                <PageMotionWrapper key="onboarding" pageKey="onboarding">
                  <ChildOnboardingView
                    user={user}
                    onComplete={handleProfileComplete}
                  />
                </PageMotionWrapper>
              )}
              {view === "DASHBOARD" && activeProfile && (
                <PageMotionWrapper key="dashboard" pageKey="dashboard">
                  <DashboardView
                    profiles={childProfiles}
                    activeProfileId={activeProfileId}
                    userProfile={userProfile}
                    onSelectProfile={setActiveProfileId}
                    onAddProfile={() => setView("ONBOARDING")}
                    onStartQuestionnaire={handleStartQuestionnaire}
                    onViewHistoryDetail={(history) => {
                      setSelectedHistory(history);
                      setView("HISTORY_DETAIL");
                    }}
                    onUpdateProfile={handleUpdateProfile}
                    onDeleteProfile={handleDeleteProfile}
                    onOpenEdukasi={() => setView("EDUKASI")}
                    onOpenImmunization={() => setView("IMMUNIZATION")}
                  />
                </PageMotionWrapper>
              )}
              {view === "TASKS" && userProfile?.role === "orang_tua" && (
                <PageMotionWrapper key="tasks" pageKey="tasks">
                  <TasksView
                    uid={user.uid}
                    profiles={childProfiles}
                    activeProfileId={activeProfileId}
                    onSelectProfile={(id) => setActiveProfileId(id)}
                    onStartScreening={() => {
                      if (activeProfile) {
                        const months = computeChildAgeInMonths(activeProfile);
                        const available = [
                          3, 6, 9, 12, 15, 18, 21, 24, 30, 36, 42, 48, 54, 60,
                          66, 72,
                        ];
                        const nearest = available.sort(
                          (a, b) => Math.abs(a - months) - Math.abs(b - months),
                        )[0];
                        handleStartQuestionnaire(
                          `${nearest}_bulan` as AgeCategory,
                        );
                      } else {
                        setView("ONBOARDING");
                      }
                    }}
                    onGoToChat={() => setView("PARENT_CHAT_LIST")}
                  />
                </PageMotionWrapper>
              )}
              {view === "IMMUNIZATION" && userProfile?.role === "orang_tua" && (
                <PageMotionWrapper key="immunization" pageKey="immunization">
                  <ImmunizationView
                    uid={user.uid}
                    profiles={childProfiles}
                    activeProfileId={activeProfileId}
                    onSelectProfile={(id) => setActiveProfileId(id)}
                    onOpenPuskesmasMap={() => setRusdiMapOpen(true)}
                  />
                </PageMotionWrapper>
              )}
              {view === "QUESTIONNAIRE" && age && (
                <PageMotionWrapper key="questionnaire" pageKey="questionnaire">
                  <QuestionnaireView
                    key={`${activeProfileId}_${age}`}
                    age={age}
                    answers={answers}
                    initialIndex={draftMeta.currentIndex}
                    initialPrepared={draftMeta.isPrepared || undefined}
                    restoredDraftCount={draftMeta.restoredCount}
                    onDraftMetaChange={handleDraftMetaChange}
                    onDiscardDraft={handleDiscardCurrentDraft}
                    onAnswer={handleAnswer}
                    onSubmit={handleSubmit}
                  />
                </PageMotionWrapper>
              )}
              {view === "RESULT" && age && (
                <PageMotionWrapper key="result" pageKey="result">
                  <ResultView
                    age={age}
                    answers={answers}
                    profile={activeProfile}
                    onClose={() => handleResetToDashboard(false)}
                    isHistoryMode={false}
                    onSaveResult={async (analysis, analysisEn) => {
                      if (user && activeProfileId && age) {
                        const totalScore = Object.values(answers).reduce(
                          (acc: number, score: number) => acc + score,
                          0,
                        );
                        const resultId = user.uid + "_" + Date.now().toString();
                        try {
                          await setDoc(
                            doc(db, "questionnaireResults", resultId),
                            {
                              userId: user.uid,
                              profileId: activeProfileId,
                              ageCategory: age,
                              answers: answers,
                              totalScore: totalScore,
                              aiAnalysis: analysis,
                              aiAnalysisEn: analysisEn || "",
                              createdAt: serverTimestamp(),
                            },
                          );

                          // Auto-enqueue high-risk screening (<7) into followUps queue
                          if (totalScore < 7) {
                            let fallbackToClient = false;
                            try {
                              const syncRes = await authorizedFetch(
                                "/api/follow-ups/sync",
                                {
                                  method: "POST",
                                  headers: {
                                    "Content-Type": "application/json",
                                  },
                                  body: JSON.stringify({
                                    resultId,
                                    profileId: activeProfileId,
                                    totalScore,
                                  }),
                                },
                              );
                              if (!syncRes.ok) {
                                fallbackToClient = true;
                              } else {
                                const syncBody = await syncRes
                                  .json()
                                  .catch(() => ({}));
                                fallbackToClient = Boolean(
                                  syncBody?.fallbackToClient,
                                );
                              }
                            } catch {
                              fallbackToClient = true;
                            }
                            if (fallbackToClient) {
                              const assignedNakesId =
                                userProfile?.approvedNakesId ?? null;
                              await setDoc(doc(db, "followUps", resultId), {
                                resultId,
                                userId: user.uid,
                                profileId: activeProfileId,
                                assignedNakesId,
                                status: assignedNakesId
                                  ? "assigned_pending"
                                  : "unassigned",
                                lastActionAt: serverTimestamp(),
                                updatedBy: "system",
                              }).catch(() => {});
                            }
                          }

                          handleResetToDashboard(true);
                        } catch (e) {
                          console.error("Failed to save AI analysis", e);
                          alert(t("app.save_error"));
                        }
                      }
                    }}
                    onGoToChat={() => setView("PARENT_CHAT_LIST")}
                  />
                </PageMotionWrapper>
              )}
              {view === "HISTORY_DETAIL" && selectedHistory && (
                <PageMotionWrapper
                  key="history_detail"
                  pageKey="history_detail"
                >
                  <ResultView
                    age={selectedHistory.ageCategory as AgeCategory}
                    answers={selectedHistory.answers}
                    profile={
                      childProfiles.find(
                        (p) => p.id === selectedHistory.profileId,
                      ) || activeProfile
                    }
                    existingAnalysis={selectedHistory.aiAnalysis}
                    existingAnalysisEn={selectedHistory.aiAnalysisEn}
                    onClose={() => {
                      setSelectedHistory(null);
                      setView("DASHBOARD");
                    }}
                    isHistoryMode={true}
                  />
                </PageMotionWrapper>
              )}
              {view === "EDUKASI" && (
                <PageMotionWrapper
                  key="edukasi"
                  pageKey="edukasi"
                  className="w-full pb-16 space-y-6"
                >
                  <div className="hidden lg:flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setView("DASHBOARD")}
                      className="inline-flex min-h-11 items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                      <span>{t("app.back_to_dashboard")}</span>
                    </button>
                  </div>

                  <EdukasiTumbuhKembang
                    initialCategory="sesuai"
                    isEmbeddedInResult={false}
                    onGoToChat={() => setView("PARENT_CHAT_LIST")}
                  />
                </PageMotionWrapper>
              )}
              {view === "ADMIN_DASHBOARD" && userProfile && (
                <PageMotionWrapper
                  key="admin_dashboard"
                  pageKey="admin_dashboard"
                >
                  <AdminDashboardView userProfile={userProfile} />
                </PageMotionWrapper>
              )}
              {view === "NAKES_DASHBOARD" && userProfile && (
                <PageMotionWrapper
                  key="nakes_dashboard"
                  pageKey="nakes_dashboard"
                >
                  <NakesDashboardView
                    userProfile={userProfile}
                    unreadCountsBySender={unreadCountsBySender}
                    onOpenChat={(targetParent) => {
                      setTargetChatUser(targetParent);
                      setView("NAKES_CHAT");
                    }}
                  />
                </PageMotionWrapper>
              )}
              {view === "NAKES_CHAT" && userProfile && (
                <PageMotionWrapper
                  key="nakes_chat"
                  pageKey="nakes_chat"
                  className="h-full w-full flex flex-col"
                >
                  <KonsultasiNakesView
                    currentUser={userProfile}
                    initialTargetUser={targetChatUser}
                    unreadCount={unreadCount}
                    onBackToDashboard={() => setView("NAKES_DASHBOARD")}
                  />
                </PageMotionWrapper>
              )}
              {view === "PARENT_CHAT_LIST" && userProfile && (
                <PageMotionWrapper
                  key="parent_chat_list"
                  pageKey="parent_chat_list"
                  className="h-full w-full flex flex-col"
                >
                  <KonsultasiNakesView
                    currentUser={userProfile}
                    initialTargetUser={targetChatUser}
                    unreadCount={unreadCount}
                    onBackToDashboard={() => setView("DASHBOARD")}
                  />
                </PageMotionWrapper>
              )}
              {view === "KINAR" && (
                <PageMotionWrapper
                  key="kinar"
                  pageKey="kinar"
                  className="h-full w-full flex flex-col min-h-0"
                >
                  <KinarChatView
                    uid={user.uid}
                    userProfile={userProfile}
                    userEmail={user.email}
                    activeProfileId={activeProfileId}
                    onAction={handleRusdiAction}
                  />
                </PageMotionWrapper>
              )}
              {view === "PARENT_CHAT" && userProfile && (
                <PageMotionWrapper
                  key="parent_chat"
                  pageKey="parent_chat"
                  className="h-full w-full flex flex-col"
                >
                  <KonsultasiNakesView
                    currentUser={userProfile}
                    initialTargetUser={targetChatUser}
                    unreadCount={unreadCount}
                    onBackToDashboard={() => setView("DASHBOARD")}
                  />
                </PageMotionWrapper>
              )}
            </AnimatePresence>
          </div>
        </main>

        <Suspense fallback={null}>
          <RusdiDock
            key={user.uid}
            currentView={view}
            activeProfileId={activeProfileId}
            hideFloatingTrigger={hideRusdiFab}
            openSignal={rusdiOpenSignal}
            onAction={handleRusdiAction}
          />
        </Suspense>
        <DeferredPuskesmasMapModal
          isOpen={rusdiMapOpen}
          onClose={() => setRusdiMapOpen(false)}
        />
        {userProfile && userProfile.role !== "admin" && (
          <SupportModal
            open={supportModalOpen}
            userProfile={userProfile}
            onClose={() => setSupportModalOpen(false)}
          />
        )}
        {userProfile && (
          <AccountSettingsModal
            open={accountSettingsOpen}
            onClose={() => setAccountSettingsOpen(false)}
            user={user}
            userProfile={userProfile}
            googleLinked={googleLinked}
            linkingGoogle={linkingGoogle}
            googleLinkMessage={googleLinkMessage}
            onLinkGoogle={() => void handleLinkGoogle()}
          />
        )}
        {userProfile && (
          <GlobalSearchModal
            open={globalSearchOpen}
            onClose={() => setGlobalSearchOpen(false)}
            userProfile={userProfile}
            childProfiles={childProfiles}
            onExecute={handleSearchExecute}
          />
        )}
        {userProfile && (
          <NotificationCenterModal
            open={notificationsOpen}
            onClose={() => setNotificationsOpen(false)}
            userProfile={userProfile}
            childProfiles={childProfiles}
            unreadCount={unreadCount}
            onNavigateTarget={(target, childId) => {
              if (!confirmLeaveScreening()) return;
              if (childId) setActiveProfileId(childId);
              if (target === "immunization") {
                setView("IMMUNIZATION");
              } else if (target === "chat") {
                setView(
                  userProfile.role === "nakes"
                    ? "NAKES_CHAT"
                    : "PARENT_CHAT_LIST",
                );
              } else {
                setView(
                  userProfile.role === "admin"
                    ? "ADMIN_DASHBOARD"
                    : userProfile.role === "nakes"
                      ? "NAKES_DASHBOARD"
                      : "DASHBOARD",
                );
              }
            }}
          />
        )}

        {/* Mobile Bottom Navigation (< lg) — hidden during active KPSP Questionnaire per KD-1 */}
        {userProfile && view !== "QUESTIONNAIRE" && (
          <BottomNav
            inert={isOverlayInert}
            currentTab={
              view === "RESULT"
                ? "screening"
                : view === "EDUKASI"
                  ? "education"
                  : view === "PARENT_CHAT" ||
                      view === "PARENT_CHAT_LIST" ||
                      view === "NAKES_CHAT"
                    ? "chat"
                    : "dashboard"
            }
            unreadCount={unreadCount}
            userRole={userProfile.role}
            onSelectTab={(tab) => {
              if (tab === "menu") {
                setMobileMenuOpen(true);
                return;
              }
              if (!confirmLeaveScreening()) return;
              if (tab === "dashboard") {
                setView(
                  userProfile?.role === "admin"
                    ? "ADMIN_DASHBOARD"
                    : userProfile?.role === "nakes"
                      ? "NAKES_DASHBOARD"
                      : "DASHBOARD",
                );
              } else if (tab === "screening") {
                if (activeProfile) {
                  const months = computeChildAgeInMonths(activeProfile);
                  const available = [
                    3, 6, 9, 12, 15, 18, 21, 24, 30, 36, 42, 48, 54, 60, 66, 72,
                  ];
                  const nearest = available.sort(
                    (a, b) => Math.abs(a - months) - Math.abs(b - months),
                  )[0];
                  handleStartQuestionnaire(`${nearest}_bulan` as AgeCategory);
                } else {
                  setView("ONBOARDING");
                }
              } else if (tab === "education") {
                setView("EDUKASI");
              } else if (tab === "growth") {
                setView(
                  userProfile?.role === "orang_tua"
                    ? "DASHBOARD"
                    : "NAKES_DASHBOARD",
                );
              } else if (tab === "chat") {
                setTargetChatUser(null);
                setView(
                  userProfile?.role === "nakes"
                    ? "NAKES_CHAT"
                    : "PARENT_CHAT_LIST",
                );
              } else if (tab === "profile") {
                setMobileMenuOpen(true);
              }
            }}
          />
        )}
      </div>
    </>,
  );
}
