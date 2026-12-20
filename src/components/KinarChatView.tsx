import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertCircle,
  ArrowRight,
  AudioLines,
  BookOpen,
  Bot,
  Building2,
  Calendar,
  Check,
  ChevronRight,
  ClipboardCheck,
  Copy,
  HelpCircle,
  MessageSquare,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  PlayCircle,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Smile,
  Sparkles,
  Square,
  Syringe,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { authorizedFetch } from "../lib/api";
import { cn, formatIndonesianName } from "../lib/utils";
import { useLanguage } from "../contexts/LanguageContext";
import ChatRichText from "./ChatRichText";
import KinarThinkingIndicator from "./KinarThinkingIndicator";
import type { RusdiAction } from "./RusdiDock";
import type { UserProfile } from "../types";
import type {
  CommittedLiveTurn,
  LiveConnectionState,
  LiveToolActivity,
  RusdiLiveSession,
} from "../lib/rusdiLive";
import {
  advanceThinkingSteps,
  createInitialThinkingSteps,
  getThinkingStepLabel,
  sendKinarChatMessage,
  type KinarThinkingStep,
} from "../lib/kinarChatClient";
import {
  deleteKinarSession,
  filterKinarSessions,
  formatSessionMetaTime,
  groupKinarSessions,
  loadKinarHistory,
  saveKinarHistory,
  upsertKinarSession,
  type KinarChatSession,
  type KinarStoredMessage,
  type KinarTopic,
} from "../lib/kinarHistory";

type KinarMessage = KinarStoredMessage;

type LiveModule = typeof import("../lib/rusdiLive");

type WaveMode = "ai" | "user" | "both" | "processing" | "idle";

const SUGGESTED_CARDS_ID = [
  {
    prompt: "Kapan jadwal skrining anak saya?",
    icon: Calendar,
  },
  {
    prompt: "Hasil skrining terakhir anak saya?",
    icon: Activity,
  },
  {
    prompt: "Jumlah kuesionernya berapa?",
    icon: HelpCircle,
  },
  {
    prompt: "Cara mulai skrining?",
    icon: PlayCircle,
  },
];

const SUGGESTED_CARDS_EN = [
  {
    prompt: "When is my child’s next screening?",
    icon: Calendar,
  },
  {
    prompt: "What was my child’s latest screening result?",
    icon: Activity,
  },
  {
    prompt: "How many questions are in KPSP?",
    icon: HelpCircle,
  },
  {
    prompt: "How do I start a screening?",
    icon: PlayCircle,
  },
];

const SUGGESTED_CARDS_NAKES_ID = [
  {
    prompt: "Pasien mana yang butuh perhatian khusus?",
    icon: AlertCircle,
  },
  {
    prompt: "Ringkasan pasien dampingan saya?",
    icon: Users,
  },
  {
    prompt: "Bagaimana cara memulai konsultasi pasien?",
    icon: MessageSquare,
  },
  {
    prompt: "Aturan interpretasi skor KPSP & rujukan?",
    icon: ClipboardCheck,
  },
];

const SUGGESTED_CARDS_NAKES_EN = [
  {
    prompt: "Which patients need priority attention?",
    icon: AlertCircle,
  },
  {
    prompt: "Summary of my assigned patients?",
    icon: Users,
  },
  {
    prompt: "How do I start a patient consultation?",
    icon: MessageSquare,
  },
  {
    prompt: "KPSP score interpretation & referral rules?",
    icon: ClipboardCheck,
  },
];

function formatTimeNow(): string {
  const now = new Date();
  const h = String(now.getHours()).padStart(2, "0");
  const m = String(now.getMinutes()).padStart(2, "0");
  return `${h}:${m}`;
}

function formatDuration(totalSeconds: number): string {
  const m = String(Math.floor(totalSeconds / 60)).padStart(2, "0");
  const s = String(totalSeconds % 60).padStart(2, "0");
  return `${m}:${s}`;
}

function stripMarkdownForSpeech(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^>\s?/gm, "")
    .replace(/[*_~]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function getActionIcon(actionId: RusdiAction) {
  switch (actionId) {
    case "open_puskesmas":
      return Building2;
    case "open_education":
      return BookOpen;
    case "open_consultation":
      return MessageSquare;
    case "open_screening":
      return ClipboardCheck;
    case "open_onboarding":
      return Smile;
    case "open_dashboard":
    default:
      return Activity;
  }
}

function getTopicIcon(topic: KinarTopic) {
  switch (topic) {
    case "schedule":
      return Calendar;
    case "growth":
      return Activity;
    case "immunization":
      return Syringe;
    case "voice":
      return AudioLines;
    case "general":
    default:
      return MessageSquare;
  }
}

function HistorySessionRow({
  session,
  isActive,
  isEarlier,
  isEn,
  onSelect,
  onDelete,
}: {
  session: KinarChatSession;
  isActive: boolean;
  isEarlier?: boolean;
  isEn: boolean;
  onSelect: (session: KinarChatSession) => void;
  onDelete: (event: React.MouseEvent, sessionId: string) => void;
}) {
  const TopicIcon = getTopicIcon(session.topic);
  return (
    <div
      className={cn(
        "group flex items-center justify-between gap-2 p-3.5 rounded-[16px] border transition-colors duration-150 ease-out",
        isActive
          ? "bg-teal-50/70 border-[#0F766E]/60 dark:bg-teal-950/45 dark:border-[#5EEAD4]/60"
          : "bg-slate-50 border-slate-200/80 hover:border-[#0F766E]/45 dark:bg-slate-800/70 dark:border-slate-700/80 dark:hover:bg-slate-800 dark:hover:border-[#5EEAD4]/50",
      )}
    >
      <button
        type="button"
        onClick={() => onSelect(session)}
        className="flex-1 min-w-0 flex items-center gap-2.5 text-left cursor-pointer"
      >
        <span
          className={cn(
            "w-8 h-8 rounded-[12px] flex items-center justify-center shrink-0",
            isActive
              ? "bg-[#0F766E] text-white dark:bg-[#5EEAD4] dark:text-slate-950"
              : isEarlier
                ? "bg-slate-200/70 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                : "bg-teal-50 text-[#0F766E] dark:bg-teal-950/70 dark:text-[#5EEAD4]",
          )}
        >
          <TopicIcon className="w-4 h-4" aria-hidden="true" />
        </span>
        <span className="flex flex-col min-w-0">
          <span className="text-[12px] leading-[16px] tracking-[0.4px] font-semibold text-slate-900 dark:text-slate-100 truncate">
            {session.title}
          </span>
          <span className="text-[12px] leading-[16px] tracking-[0.4px] text-slate-500 dark:text-slate-400 tabular-nums">
            {formatSessionMetaTime(session.updatedAt, isEn ? "en" : "id")}
          </span>
        </span>
      </button>

      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={(e) => onDelete(e, session.id)}
          aria-label={
            isEn ? `Delete ${session.title}` : `Hapus ${session.title}`
          }
          title={isEn ? "Delete" : "Hapus"}
          className="opacity-70 lg:opacity-0 lg:group-hover:opacity-100 focus:opacity-100 p-1.5 rounded-full text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:text-slate-400 dark:hover:text-rose-300 dark:hover:bg-slate-700/70 transition-all cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
        <ChevronRight
          className="w-4 h-4 text-slate-400 dark:text-slate-500 pointer-events-none"
          aria-hidden="true"
        />
      </div>
    </div>
  );
}

interface KinarChatViewProps {
  uid?: string;
  userProfile: UserProfile | null;
  userEmail?: string | null;
  activeProfileId?: string | null;
  onAction: (action: RusdiAction) => void;
}

export default function KinarChatView({
  uid,
  userProfile,
  userEmail,
  activeProfileId,
  onAction,
}: KinarChatViewProps) {
  const { language } = useLanguage();
  const isEn = language === "en";
  const isNakes = userProfile?.role === "nakes";
  const suggestedCards = isNakes
    ? isEn
      ? SUGGESTED_CARDS_NAKES_EN
      : SUGGESTED_CARDS_NAKES_ID
    : isEn
      ? SUGGESTED_CARDS_EN
      : SUGGESTED_CARDS_ID;

  const storageUserKey = useMemo(
    () => uid || userProfile?.uid || userEmail || "local_user",
    [uid, userProfile?.uid, userEmail],
  );

  const displayName = useMemo(
    () => formatIndonesianName(userProfile?.name, userEmail || undefined),
    [userProfile?.name, userEmail],
  );
  const firstName = useMemo(() => {
    const trimmed = displayName.trim();
    if (!trimmed) return isEn ? "You" : "Anda";
    return trimmed.split(/\s+/)[0];
  }, [displayName, isEn]);

  // Config & text chat state
  const [configLoading, setConfigLoading] = useState(true);
  const [enabled, setEnabled] = useState(true);
  const [liveVoiceReady, setLiveVoiceReady] = useState(false);

  // History & active conversation state
  const [historySessions, setHistorySessions] = useState<KinarChatSession[]>(
    () => loadKinarHistory(storageUserKey),
  );
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [historySearch, setHistorySearch] = useState("");
  const [messages, setMessages] = useState<KinarMessage[]>([]);
  const [input, setInput] = useState("");
  const [waiting, setWaiting] = useState(false);
  const [thinkingSteps, setThinkingSteps] = useState<KinarThinkingStep[]>([]);
  const [error, setError] = useState("");
  const [lastPrompt, setLastPrompt] = useState("");
  const [source, setSource] = useState<{
    title: string;
    content: string;
  } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Live voice state
  const [liveState, setLiveState] = useState<LiveConnectionState>("idle");
  const [liveToolActivity, setLiveToolActivity] =
    useState<LiveToolActivity | null>(null);
  const [micMuted, setMicMuted] = useState(false);
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [inputLevel, setInputLevel] = useState(0);
  const [outputLevel, setOutputLevel] = useState(0);
  const [liveUserTranscript, setLiveUserTranscript] = useState("");
  const [liveAssistantTranscript, setLiveAssistantTranscript] = useState("");
  const [liveNotice, setLiveNotice] = useState("");
  const [liveError, setLiveError] = useState("");
  const [sessionSeconds, setSessionSeconds] = useState(0);

  // Optional browser TTS replay for assistant messages ("Putar Ulang Suara")
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const ttsSupported =
    typeof window !== "undefined" &&
    typeof window.speechSynthesis !== "undefined";

  // Refs
  const controllerRef = useRef<AbortController | null>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const liveSessionRef = useRef<RusdiLiveSession | null>(null);
  const liveModuleRef = useRef<LiveModule | null>(null);
  const activeProfileIdRef = useRef(activeProfileId ?? null);
  const messagesRef = useRef<KinarMessage[]>(messages);
  const activeSessionIdRef = useRef<string | null>(activeSessionId);
  const waveCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Animation refs (updated without triggering per-frame React re-renders)
  const waveStateRef = useRef<{
    mode: WaveMode;
    inputLevel: number;
    outputLevel: number;
    micMuted: boolean;
    speakerMuted: boolean;
  }>({
    mode: "idle",
    inputLevel: 0,
    outputLevel: 0,
    micMuted: false,
    speakerMuted: false,
  });

  activeProfileIdRef.current = activeProfileId ?? null;
  messagesRef.current = messages;
  activeSessionIdRef.current = activeSessionId;

  // Reload history if user changes
  useEffect(() => {
    setHistorySessions(loadKinarHistory(storageUserKey));
    setActiveSessionId(null);
    setMessages([]);
  }, [storageUserKey]);

  // Persist current conversation messages into history automatically
  const persistConversation = useCallback(
    (nextMessages: KinarMessage[], preferredSessionId?: string | null) => {
      if (!nextMessages.length) return;
      const targetId =
        preferredSessionId ?? activeSessionIdRef.current ?? crypto.randomUUID();
      if (activeSessionIdRef.current !== targetId) {
        activeSessionIdRef.current = targetId;
        setActiveSessionId(targetId);
      }
      setHistorySessions((prev) => {
        const updated = upsertKinarSession(
          prev,
          targetId,
          nextMessages,
          Date.now(),
          isEn ? "New Chat" : "Percakapan Baru",
        );
        saveKinarHistory(storageUserKey, updated);
        return updated;
      });
    },
    [storageUserKey, isEn],
  );

  const isLiveActive = liveState !== "idle" && liveState !== "error";

  const waveMode: WaveMode = useMemo(() => {
    if (
      liveState === "connecting" ||
      liveState === "reconnecting" ||
      liveState === "searching"
    ) {
      return "processing";
    }
    if (liveState === "speaking") {
      if (!micMuted && inputLevel > 0.14) return "both";
      return speakerMuted ? "idle" : "ai";
    }
    if (liveState === "listening") {
      if (micMuted) return "idle";
      return "user";
    }
    if (speakingMsgId) {
      return "ai";
    }
    if (waiting) {
      return "processing";
    }
    return "idle";
  }, [liveState, micMuted, speakerMuted, inputLevel, speakingMsgId, waiting]);

  waveStateRef.current = {
    mode: waveMode,
    inputLevel,
    outputLevel,
    micMuted,
    speakerMuted,
  };

  const stopSpeechReplay = useCallback(() => {
    if (ttsSupported) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore speech synthesis errors on restricted browsers
      }
    }
    setSpeakingMsgId(null);
  }, [ttsSupported]);

  const stopLiveSession = useCallback(() => {
    const active = liveSessionRef.current;
    liveSessionRef.current = null;
    if (active) {
      active.stop();
    }
    setLiveState("idle");
    setLiveToolActivity(null);
    setMicMuted(false);
    setSpeakerMuted(false);
    setInputLevel(0);
    setOutputLevel(0);
    setLiveUserTranscript("");
    setLiveAssistantTranscript("");
    setLiveNotice("");
  }, []);

  // Fetch Kinar config on mount
  useEffect(() => {
    const abort = new AbortController();
    authorizedFetch("/api/rusdi/config", { signal: abort.signal })
      .then((response) =>
        response.ok
          ? response.json()
          : { enabled: false, liveVoiceReady: false },
      )
      .then((data) => {
        if (!abort.signal.aborted) {
          setEnabled(Boolean(data.enabled));
          setLiveVoiceReady(Boolean(data.liveVoiceReady));
          setConfigLoading(false);
        }
      })
      .catch(() => {
        if (!abort.signal.aborted) {
          setConfigLoading(false);
        }
      });

    return () => {
      abort.abort();
      controllerRef.current?.abort();
      liveSessionRef.current?.stop();
      liveSessionRef.current = null;
      if (
        typeof window !== "undefined" &&
        typeof window.speechSynthesis !== "undefined"
      ) {
        try {
          window.speechSynthesis.cancel();
        } catch {}
      }
    };
  }, []);

  // Pre-warm lazy Live Voice module so AudioContext creation stays inside user gesture
  useEffect(() => {
    if (!enabled || !liveVoiceReady || liveModuleRef.current) return;
    let active = true;
    void import("../lib/rusdiLive")
      .then((mod) => {
        if (active) liveModuleRef.current = mod;
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [enabled, liveVoiceReady]);

  // Live session timer (ticks while live voice session is active)
  useEffect(() => {
    if (!isLiveActive) {
      return;
    }
    setSessionSeconds(0);
    const id = window.setInterval(() => {
      setSessionSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [isLiveActive]);

  // Smooth 60fps Canvas Ribbon & Dotted Mesh Wavesound visualizer inside the circular Voice Orb
  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    let rafId = 0;
    let phase = 0;
    let smoothIn = 0;
    let smoothOut = 0;

    const drawRibbonWave = (
      ctx: CanvasRenderingContext2D,
      w: number,
      midY: number,
      amp: number,
      freqPhase: number,
      shift: number,
      primaryRgb: string,
      secondaryRgb: string,
    ) => {
      const steps = 90;
      const points: { x: number; y: number; env: number }[] = [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const envelope = Math.exp(-Math.pow((t - 0.5) * 2.4, 2));
        const wave =
          Math.sin(t * Math.PI * 2.2 + freqPhase + shift) * 0.78 +
          Math.sin(t * Math.PI * 4.4 - freqPhase * 0.7) * 0.22;
        const y = midY - wave * amp * envelope;
        points.push({ x: t * w, y, env: envelope });
      }

      const safeAmp = Math.max(amp, 1);
      const grad = ctx.createLinearGradient(
        0,
        midY - safeAmp,
        0,
        midY + safeAmp,
      );
      grad.addColorStop(0, `rgba(${primaryRgb}, 0.48)`);
      grad.addColorStop(0.5, `rgba(${secondaryRgb}, 0.16)`);
      grad.addColorStop(1, `rgba(${primaryRgb}, 0.48)`);

      ctx.beginPath();
      ctx.moveTo(0, midY);
      for (let i = 0; i < points.length; i++) {
        ctx.lineTo(points[i].x, points[i].y);
      }
      ctx.lineTo(w, midY);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();

      const meshLayers = 4;
      for (let l = 1; l < meshLayers; l++) {
        const ratio = l / meshLayers;
        ctx.fillStyle = `rgba(${primaryRgb}, ${0.24 + ratio * 0.28})`;
        for (let i = 2; i < points.length - 2; i += 2) {
          if (points[i].env < 0.08) continue;
          const dotY = midY + (points[i].y - midY) * ratio;
          ctx.beginPath();
          ctx.arc(points[i].x, dotY, 0.9, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.save();
      ctx.beginPath();
      for (let i = 0; i < points.length; i++) {
        if (i === 0) ctx.moveTo(points[i].x, points[i].y);
        else ctx.lineTo(points[i].x, points[i].y);
      }
      ctx.strokeStyle = `rgba(${primaryRgb}, 0.95)`;
      ctx.lineWidth = 2;
      ctx.shadowColor = `rgba(${primaryRgb}, 0.85)`;
      ctx.shadowBlur = 12;
      ctx.stroke();
      ctx.restore();
    };

    const animate = () => {
      const canvas = waveCanvasRef.current;
      if (!canvas) {
        rafId = window.requestAnimationFrame(animate);
        return;
      }

      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(120, Math.floor(rect.width));
      const h = Math.max(120, Math.floor(rect.height));
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
      }

      const ctx = canvas.getContext("2d");
      if (!ctx) {
        rafId = window.requestAnimationFrame(animate);
        return;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Deep slate-navy ambient orb core gradient matching app dark surfaces
      const bgGrad = ctx.createRadialGradient(
        w * 0.5,
        h * 0.45,
        6,
        w * 0.5,
        h * 0.5,
        w * 0.6,
      );
      bgGrad.addColorStop(0, "#0F293A");
      bgGrad.addColorStop(0.58, "#0B1526");
      bgGrad.addColorStop(1, "#020617");
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      const midY = h / 2;
      const {
        mode,
        inputLevel: rawIn,
        outputLevel: rawOut,
        micMuted: isMicMuted,
        speakerMuted: isSpeakerMuted,
      } = waveStateRef.current;

      smoothIn += (rawIn - smoothIn) * (rawIn > smoothIn ? 0.45 : 0.16);
      smoothOut += (rawOut - smoothOut) * (rawOut > smoothOut ? 0.45 : 0.16);
      phase += prefersReducedMotion ? 0.01 : 0.045;

      // Subtle glowing center ring & horizontal axis inside the orb
      ctx.strokeStyle = "rgba(94, 234, 212, 0.2)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, w * 0.34, 0, Math.PI * 2);
      ctx.stroke();

      const lineGrad = ctx.createLinearGradient(0, midY, w, midY);
      lineGrad.addColorStop(0, "rgba(56, 189, 248, 0.22)");
      lineGrad.addColorStop(0.5, "rgba(45, 212, 191, 0.48)");
      lineGrad.addColorStop(1, "rgba(56, 189, 248, 0.22)");
      ctx.strokeStyle = lineGrad;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(0, midY);
      ctx.lineTo(w, midY);
      ctx.stroke();

      const maxAmp = h * 0.38;
      const aiAmp = isSpeakerMuted
        ? 0.08
        : smoothOut > 0.015
          ? Math.min(1.04, 0.42 + Math.pow(smoothOut, 0.55) * 0.72)
          : 0.88;
      const userAmp = isMicMuted
        ? 0.08
        : Math.min(1.04, 0.32 + Math.pow(Math.max(0, smoothIn), 0.55) * 0.85);

      if (mode === "ai") {
        drawRibbonWave(
          ctx,
          w,
          midY,
          maxAmp * 0.62 * aiAmp,
          phase * 0.8,
          1.4,
          "45, 212, 191",
          "15, 118, 110",
        );
        drawRibbonWave(
          ctx,
          w,
          midY,
          maxAmp * aiAmp,
          phase,
          0,
          "195, 242, 102",
          "45, 212, 191",
        );
      } else if (mode === "user") {
        drawRibbonWave(
          ctx,
          w,
          midY,
          maxAmp * 0.65 * userAmp,
          phase * 1.1,
          1.8,
          "14, 165, 233",
          "56, 189, 248",
        );
        drawRibbonWave(
          ctx,
          w,
          midY,
          maxAmp * userAmp,
          phase * 1.25,
          0.4,
          "56, 189, 248",
          "195, 242, 102",
        );
      } else if (mode === "both") {
        drawRibbonWave(
          ctx,
          w,
          midY,
          maxAmp * 0.92 * aiAmp,
          phase,
          0,
          "195, 242, 102",
          "45, 212, 191",
        );
        drawRibbonWave(
          ctx,
          w,
          midY,
          maxAmp * 0.92 * userAmp,
          -phase * 1.15,
          1.2,
          "56, 189, 248",
          "14, 165, 233",
        );
      } else if (mode === "processing") {
        drawRibbonWave(
          ctx,
          w,
          midY,
          maxAmp * 0.5,
          phase * 0.75,
          0.6,
          "195, 242, 102",
          "45, 212, 191",
        );
      } else {
        drawRibbonWave(
          ctx,
          w,
          midY,
          6,
          phase * 0.45,
          0,
          "45, 212, 191",
          "195, 242, 102",
        );
      }

      rafId = window.requestAnimationFrame(animate);
    };

    rafId = window.requestAnimationFrame(animate);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  // Auto-scroll chat messages when content updates
  useEffect(() => {
    logRef.current?.scrollTo({
      top: logRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [
    messages,
    waiting,
    thinkingSteps,
    source,
    liveUserTranscript,
    liveAssistantTranscript,
    liveState,
  ]);

  const handleTurnCommitted = useCallback(
    (turn: CommittedLiveTurn) => {
      const timestamp = formatTimeNow();
      const additions: KinarMessage[] = [];
      if (turn.userText) {
        additions.push({
          id: crypto.randomUUID(),
          role: "user",
          content: turn.userText,
          timestamp,
          viaVoice: true,
        });
      }
      if (turn.assistantText) {
        additions.push({
          id: crypto.randomUUID(),
          role: "assistant",
          content: turn.assistantText,
          timestamp,
          viaVoice: true,
          sources: turn.sources.length ? turn.sources : undefined,
          actions: turn.actions.length ? turn.actions : undefined,
          requestId: turn.requestId,
        });
      }
      if (additions.length) {
        setMessages((previous) => {
          const next = [...previous, ...additions];
          persistConversation(next);
          return next;
        });
      }
    },
    [persistConversation],
  );

  const startLiveSession = async () => {
    if (liveSessionRef.current || !liveVoiceReady) return;
    stopSpeechReplay();
    controllerRef.current?.abort();
    setWaiting(false);
    setThinkingSteps([]);
    setError("");
    setLiveError("");
    setLiveNotice("");
    setSource(null);
    setMicMuted(false);
    setSpeakerMuted(false);
    setLiveState("connecting");

    try {
      const mod = liveModuleRef.current ?? (await import("../lib/rusdiLive"));
      liveModuleRef.current = mod;

      const session = new mod.RusdiLiveSession({
        getCurrentView: () => "KINAR",
        getActiveProfileId: () => activeProfileIdRef.current,
        getRecentHistory: () =>
          messagesRef.current.slice(-6).map((item) => ({
            role: item.role,
            content: item.content.slice(0, 2000),
          })),
        onStateChange: (next) => setLiveState(next),
        onToolActivity: (activity) => setLiveToolActivity(activity),
        onInputLevel: (level) => setInputLevel(level),
        onOutputLevel: (level) => setOutputLevel(level),
        onUserTranscript: (text) => setLiveUserTranscript(text),
        onAssistantTranscript: (text) => setLiveAssistantTranscript(text),
        onTurnCommitted: handleTurnCommitted,
        onNotice: (msg) => setLiveNotice(msg),
        onError: (msg) => setLiveError(msg),
        onClosed: () => {
          if (liveSessionRef.current === session) {
            liveSessionRef.current = null;
          }
          setMicMuted(false);
          setSpeakerMuted(false);
          setInputLevel(0);
          setOutputLevel(0);
          setLiveUserTranscript("");
          setLiveAssistantTranscript("");
        },
      });

      liveSessionRef.current = session;
      await session.start();
    } catch (failure) {
      liveSessionRef.current = null;
      setLiveState("idle");
      setLiveError(
        failure instanceof Error
          ? failure.message
          : isEn
            ? "Failed to start Kinar live voice service. Please try again."
            : "Gagal memuat layanan suara live Kinar. Silakan coba lagi.",
      );
    }
  };

  const toggleMicMute = () => {
    if (!isLiveActive) {
      if (liveVoiceReady) void startLiveSession();
      return;
    }
    const next = !micMuted;
    setMicMuted(next);
    liveSessionRef.current?.setMicMuted(next);
  };

  const toggleSpeakerMute = () => {
    const next = !speakerMuted;
    setSpeakerMuted(next);
    if (liveSessionRef.current) {
      liveSessionRef.current.setSpeakerMuted(next);
    }
    if (next) {
      stopSpeechReplay();
    }
  };

  const toggleSpeechReplay = (message: KinarMessage) => {
    if (!ttsSupported) return;
    if (speakingMsgId === message.id) {
      stopSpeechReplay();
      return;
    }
    stopSpeechReplay();
    if (speakerMuted) {
      setSpeakerMuted(false);
      liveSessionRef.current?.setSpeakerMuted(false);
    }
    const plain = stripMarkdownForSpeech(message.content);
    if (!plain) return;
    try {
      const utterance = new SpeechSynthesisUtterance(plain);
      utterance.lang = isEn ? "en-US" : "id-ID";
      utterance.rate = 1.0;
      utterance.onend = () => {
        setSpeakingMsgId((current) =>
          current === message.id ? null : current,
        );
      };
      utterance.onerror = () => {
        setSpeakingMsgId((current) =>
          current === message.id ? null : current,
        );
      };
      setSpeakingMsgId(message.id);
      window.speechSynthesis.speak(utterance);
    } catch {
      setSpeakingMsgId(null);
    }
  };

  const send = async (prompt: string, retry = false) => {
    const message = prompt.trim();
    if (!message || waiting) return;

    // If Live Voice session is active, send typed text directly into the live session
    if (liveSessionRef.current && isLiveActive) {
      setError("");
      setLiveError("");
      setInput("");
      const sent = liveSessionRef.current.sendText(message);
      if (!sent) {
        setLiveError(
          isEn
            ? "Live voice session is not ready for text yet. Please wait a moment and try again."
            : "Sesi suara live belum siap menerima teks. Tunggu sebentar lalu coba lagi.",
        );
      }
      return;
    }

    stopSpeechReplay();
    setError("");
    setLiveError("");
    setSource(null);
    setLastPrompt(message);
    setInput("");
    setWaiting(true);
    setThinkingSteps(createInitialThinkingSteps(isEn));
    controllerRef.current?.abort();
    const abort = new AbortController();
    controllerRef.current = abort;

    const targetSessionId = activeSessionIdRef.current ?? crypto.randomUUID();
    if (activeSessionIdRef.current !== targetSessionId) {
      activeSessionIdRef.current = targetSessionId;
      setActiveSessionId(targetSessionId);
    }

    const outgoing: KinarMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: message,
      timestamp: formatTimeNow(),
    };
    const previous =
      retry && messages.at(-1)?.role === "user"
        ? messages.slice(0, -1)
        : messages;
    const next = [...previous, outgoing];
    setMessages(next);
    persistConversation(next, targetSessionId);

    try {
      const data = await sendKinarChatMessage<RusdiAction>({
        message,
        currentView: "KINAR",
        activeProfileId,
        userRole: userProfile?.role,
        history: previous.slice(-6).map((item) => ({
          role: item.role,
          content: item.content.slice(0, 2000),
        })),
        signal: AbortSignal.any([abort.signal, AbortSignal.timeout(15000)]),
        isEn,
        onProgress: (progress) => {
          if (!abort.signal.aborted) {
            setThinkingSteps((prev) =>
              advanceThinkingSteps(prev, progress, isEn),
            );
          }
        },
      });
      if (!abort.signal.aborted) {
        const assistantMsg: KinarMessage = {
          id: crypto.randomUUID(),
          role: "assistant",
          content: data.answer,
          timestamp: formatTimeNow(),
          sources: data.sources,
          actions: data.actions,
          requestId: data.requestId,
        };
        const fullConversation = [...next, assistantMsg];
        setMessages(fullConversation);
        persistConversation(fullConversation, targetSessionId);
      }
    } catch (failure) {
      if (!abort.signal.aborted) {
        setError(
          failure instanceof Error
            ? failure.message
            : isEn
              ? "Connection failed. Please try again."
              : "Koneksi belum berhasil. Silakan coba lagi.",
        );
      }
    } finally {
      if (controllerRef.current === abort) {
        setWaiting(false);
        setThinkingSteps([]);
      }
    }
  };

  const showSource = async (id: string) => {
    try {
      const response = await authorizedFetch(
        `/api/rusdi/sources/${encodeURIComponent(id)}`,
      );
      if (!response.ok) throw new Error();
      setSource(await response.json());
    } catch {
      setError(
        isEn
          ? "Source could not be opened. Please try again."
          : "Sumber belum dapat dibuka. Silakan coba kembali.",
      );
    }
  };

  const copyMessage = async (message: KinarMessage) => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopiedId(message.id);
      window.setTimeout(() => {
        setCopiedId((current) => (current === message.id ? null : current));
      }, 1800);
    } catch {
      /* Clipboard permission unavailable */
    }
  };

  const sendFeedback = async (message: KinarMessage, helpful: boolean) => {
    try {
      const response = await authorizedFetch("/api/rusdi/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestId: message.requestId, helpful }),
      });
      if (!response.ok) throw new Error();
      setMessages((previous) => {
        const next = previous.map((item) =>
          item.id === message.id
            ? {
                ...item,
                feedback: isEn
                  ? "Thanks for your feedback."
                  : "Terima kasih atas penilaianmu.",
              }
            : item,
        );
        persistConversation(next);
        return next;
      });
    } catch {
      setMessages((previous) =>
        previous.map((item) =>
          item.id === message.id
            ? {
                ...item,
                feedback: isEn
                  ? "Feedback could not be saved yet."
                  : "Penilaian belum tersimpan. Coba lagi nanti.",
              }
            : item,
        ),
      );
    }
  };

  const handleNewChat = () => {
    if (waiting || isLiveActive) return;
    stopSpeechReplay();
    setActiveSessionId(null);
    activeSessionIdRef.current = null;
    setMessages([]);
    setSource(null);
    setError("");
    setLiveError("");
    inputRef.current?.focus();
  };

  const handleSelectSession = (session: KinarChatSession) => {
    if (waiting) return;
    if (isLiveActive) {
      stopLiveSession();
    }
    stopSpeechReplay();
    setActiveSessionId(session.id);
    activeSessionIdRef.current = session.id;
    setMessages(session.messages);
    setSource(null);
    setError("");
    setLiveError("");
  };

  const handleDeleteSession = (event: React.MouseEvent, sessionId: string) => {
    event.stopPropagation();
    setHistorySessions((prev) => {
      const next = deleteKinarSession(prev, sessionId);
      saveKinarHistory(storageUserKey, next);
      return next;
    });
    if (activeSessionIdRef.current === sessionId) {
      setActiveSessionId(null);
      activeSessionIdRef.current = null;
      setMessages([]);
      setSource(null);
    }
  };

  // Filtered & grouped history lists
  const filteredSessions = useMemo(
    () => filterKinarSessions(historySessions, historySearch),
    [historySessions, historySearch],
  );
  const groupedHistory = useMemo(
    () => groupKinarSessions(filteredSessions),
    [filteredSessions],
  );

  const activeThinkingLabel = useMemo(() => {
    if (liveState === "searching") {
      if (liveToolActivity) {
        return getThinkingStepLabel(
          liveToolActivity.step,
          liveToolActivity.label,
          isEn,
        );
      }
      return isEn
        ? "Searching verified KINDO data…"
        : "Mencari data terverifikasi KINDO…";
    }
    if (waiting) {
      const current =
        thinkingSteps.find((item) => item.status === "active") ??
        thinkingSteps[thinkingSteps.length - 1];
      if (current) return current.label;
      return isEn
        ? "Understanding your question…"
        : "Memahami pertanyaan Anda…";
    }
    return "";
  }, [liveState, liveToolActivity, waiting, thinkingSteps, isEn]);

  // Derived voice status labels
  const voiceStatusPillText = useMemo(() => {
    if (liveState === "connecting")
      return isEn ? "Connecting…" : "Menghubungkan…";
    if (liveState === "reconnecting")
      return isEn ? "Reconnecting…" : "Menyambung…";
    if (liveState === "searching" || waiting)
      return isEn ? "Processing…" : "Memproses…";
    if (waveMode === "ai") return isEn ? "Kinar Speaking" : "Kinar Berbicara";
    if (waveMode === "user") return isEn ? "Listening" : "Mendengarkan";
    if (waveMode === "both") return isEn ? "Active Dialog" : "Dialog Aktif";
    if (isLiveActive && micMuted) return isEn ? "Mic Muted" : "Mic Dibisukan";
    return isEn ? "Quiet" : "Suara Hening";
  }, [liveState, waiting, waveMode, isLiveActive, micMuted, isEn]);

  const voiceStateLabel = useMemo(() => {
    if (liveNotice) return liveNotice;
    if (liveState === "connecting")
      return isEn
        ? "Connecting to Kinar Live…"
        : "Menghubungkan ke Kinar Live…";
    if (liveState === "reconnecting")
      return isEn
        ? "Reconnecting voice session…"
        : "Menyambung ulang sesi suara…";
    if (liveState === "searching" || waiting) return activeThinkingLabel;
    if (waveMode === "ai")
      return isEn ? "Kinar is speaking…" : "Kinar sedang berbicara...";
    if (waveMode === "user")
      return isEn
        ? `Kinar is listening to ${firstName}…`
        : "Kinar sedang mendengarkan...";
    if (waveMode === "both")
      return isEn
        ? `Active conversation with ${firstName}`
        : `Dialog aktif dengan ${firstName}...`;
    if (isLiveActive && micMuted)
      return isEn ? "Microphone is muted" : "Mikrofon sedang dibisukan";
    return isEn ? "Waiting for your voice..." : "Menunggu suara Anda...";
  }, [
    liveNotice,
    liveState,
    waiting,
    activeThinkingLabel,
    waveMode,
    firstName,
    isLiveActive,
    micMuted,
    isEn,
  ]);

  const chatHeaderBadge = useMemo(() => {
    if (liveState === "connecting" || liveState === "reconnecting") {
      return isEn ? "Connecting Live" : "Menghubungkan Live";
    }
    if (isLiveActive) {
      return isEn ? "Live Active" : "Live Aktif";
    }
    if (waiting) {
      return isEn ? "AI Answering…" : "AI Menjawab…";
    }
    return isEn ? "AI Ready" : "AI Siap";
  }, [liveState, isLiveActive, waiting, isEn]);

  const activeAcousticRatio = useMemo(() => {
    if (waveMode === "ai")
      return Math.max(0.45, Math.min(1, outputLevel * 1.4 || 0.72));
    if (waveMode === "user")
      return Math.max(0.3, Math.min(1, inputLevel * 1.5 || 0.55));
    if (waveMode === "both")
      return Math.max(
        0.55,
        Math.min(1, Math.max(inputLevel, outputLevel) * 1.5 || 0.8),
      );
    if (waveMode === "processing") return 0.48;
    return 0;
  }, [waveMode, inputLevel, outputLevel]);

  if (!configLoading && !enabled) {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-[24px] border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center space-y-4 shadow-xs dark:shadow-none">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-50 dark:bg-teal-950/60 text-[#0F766E] dark:text-[#5EEAD4]">
            <Bot className="h-6 w-6" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h1
              className="text-lg font-semibold text-slate-900 dark:text-slate-100"
              style={{ fontFamily: '"Alata", sans-serif' }}
            >
              {isEn
                ? "Kinar AI Temporarily Unavailable"
                : "Kinar AI Sementara Tidak Tersedia"}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {isNakes
                ? isEn
                  ? "The Kinar AI assistant is currently disabled by the administrator. Please check back later or manage patients directly from your dashboard."
                  : "Asisten AI Kinar sedang dinonaktifkan sementara oleh administrator. Silakan coba lagi nanti atau pantau pasien langsung melalui Dashboard Nakes."
                : isEn
                  ? "The Kinar AI assistant is currently disabled by the administrator. Please check back later or consult a health worker directly."
                  : "Asisten AI Kinar sedang dinonaktifkan sementara oleh administrator. Silakan coba lagi nanti atau hubungi tenaga kesehatan langsung."}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => onAction("open_dashboard")}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#0F766E] hover:bg-[#0D9488] text-white px-4 py-2 text-sm font-semibold transition-colors cursor-pointer"
            >
              {isEn ? "Back to Dashboard" : "Kembali ke Dashboard"}
            </button>
            <button
              type="button"
              onClick={() => onAction("open_consultation")}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              {isNakes
                ? isEn
                  ? "Patient Consultations"
                  : "Konsultasi Pasien"
                : isEn
                  ? "Consult Nakes"
                  : "Konsultasi Nakes"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <section
      aria-label={
        isEn
          ? "Ask Kinar Workspace"
          : "Ruang Kerja Tanya Kinar AI dan Suara Live"
      }
      className="flex-1 min-h-0 flex flex-col gap-4 max-w-full w-full mx-auto"
      style={{
        fontFamily: '"Instrument Sans", "Plus Jakarta Sans", sans-serif',
      }}
    >
      {/* Desktop 2-Column Split: Left = Chat Assistant (7 cols), Right = Live Voice Orb + Riwayat (5 cols) */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* CENTER/LEFT COLUMN: AI Chat Workspace */}
        <section className="lg:col-span-7 flex flex-col justify-between rounded-[24px] bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 overflow-hidden shadow-xs dark:shadow-none min-h-[540px] lg:min-h-0">
          {/* Chat Header */}
          <header className="px-6 py-4 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-4 shrink-0">
            <div className="flex flex-col gap-0.5 min-w-0">
              <h1
                className="text-[22px] leading-[28px] tracking-[-0.2px] font-normal text-slate-900 dark:text-slate-100"
                style={{ fontFamily: '"Alata", sans-serif' }}
              >
                {isEn ? "Ask Kinar Live" : "Tanya Kinar Secara Live"}
              </h1>
              <p className="text-[14px] leading-[22px] text-slate-600 dark:text-slate-400">
                {isNakes
                  ? isEn
                    ? "Real-time voice & text clinical assistant for patient monitoring & KPSP guidelines"
                    : "Asisten suara & teks klinis untuk pemantauan pasien dampingan & panduan KPSP"
                  : isEn
                    ? "Real-time voice & text consultation on child growth and development"
                    : "Konsultasi suara & teks langsung seputar tumbuh kembang anak"}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span
                role="status"
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
              >
                <span
                  className={cn(
                    "w-2 h-2 rounded-full",
                    liveState === "connecting" ||
                      liveState === "reconnecting" ||
                      waiting
                      ? "bg-amber-500 animate-pulse"
                      : "bg-[#0F766E] dark:bg-[#5EEAD4]",
                  )}
                  aria-hidden="true"
                />
                <span className="text-[12px] leading-[16px] tracking-[0.4px] font-medium">
                  {chatHeaderBadge}
                </span>
              </span>

              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={handleNewChat}
                  disabled={waiting || isLiveActive}
                  aria-label={isEn ? "New chat" : "Percakapan baru"}
                  title={isEn ? "New chat" : "Percakapan baru"}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-[12px] leading-[16px] font-medium text-slate-700 dark:text-slate-200 disabled:opacity-45 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">
                    {isEn ? "New" : "Baru"}
                  </span>
                </button>
              )}
            </div>
          </header>

          {/* Chat Messages & Suggested Prompts */}
          <div
            id="chat-thread"
            ref={logRef}
            role="log"
            aria-live="polite"
            aria-label={isEn ? "Kinar conversation" : "Percakapan Kinar"}
            className="flex-1 min-h-0 p-5 sm:p-6 flex flex-col gap-4 overflow-y-auto"
          >
            {/* AI Welcome Bubble */}
            <div className="flex items-start gap-2.5">
              <span className="w-8 h-8 rounded-full bg-teal-50 dark:bg-teal-950/70 border border-teal-200 dark:border-teal-800/70 flex items-center justify-center text-[#0F766E] dark:text-[#5EEAD4] shrink-0 mt-0.5">
                <Sparkles className="w-4 h-4" aria-hidden="true" />
              </span>
              <div className="flex flex-col gap-2 max-w-[560px]">
                <div className="p-4 rounded-[20px] bg-slate-50 dark:bg-slate-800/75 border border-slate-200/80 dark:border-slate-700/80">
                  <p className="text-[14px] leading-[22px] text-slate-800 dark:text-slate-100 text-pretty">
                    {isNakes ? (
                      liveVoiceReady ? (
                        isEn ? (
                          <>
                          Hi {firstName}, I’m <strong>Kinar</strong>, KINDO’s
                          AI assistant for <strong>Healthcare Workers</strong>.
                          Ask via <strong>text</strong> or{" "}
                          <strong>live voice</strong> about assigned patient
                          data &amp; full details (WHO anthropometry, KPSP,
                          immunization, SOAP notes, appointments), priority
                          triage, SIP verification, and SDIDTK/KPSP guidelines.
                        </>
                        ) : (
                          <>
                          Halo {firstName}, aku <strong>Kinar</strong>, asisten
                          AI KINDO untuk <strong>Tenaga Kesehatan</strong>. Kamu
                          bisa bertanya lewat <strong>teks</strong> maupun{" "}
                          <strong>suara live</strong> seputar data &amp; detail
                          pasien dampingan (antropometri WHO, KPSP, imunisasi,
                          catatan SOAP, janji temu), prioritas kasus, panduan
                          verifikasi SIP, hingga protokol SDIDTK/KPSP.
                        </>
                        )
                      ) : isEn ? (
                        <>
                          Hi {firstName}, I’m <strong>Kinar</strong>, KINDO’s AI
                          assistant for <strong>Healthcare Workers</strong>. Ask
                          about assigned patient data &amp; full details (WHO
                          anthropometry, KPSP, immunization, SOAP notes,
                          appointments), priority triage, SIP verification, and
                          SDIDTK/KPSP guidelines.
                        </>
                      ) : (
                        <>
                          Halo {firstName}, aku <strong>Kinar</strong>, asisten
                          AI KINDO untuk <strong>Tenaga Kesehatan</strong>. Kamu
                          bisa bertanya seputar data &amp; detail pasien
                          dampingan (antropometri WHO, KPSP, imunisasi, catatan
                          SOAP, janji temu), prioritas kasus, panduan verifikasi
                          SIP, hingga protokol SDIDTK/KPSP.
                        </>
                      )
                    ) : liveVoiceReady ? (
                      isEn ? (
                        <>
                          Hi {firstName}, I’m <strong>Kinar</strong>, KINDO’s AI
                          assistant. You can ask via <strong>text</strong> or{" "}
                          <strong>live voice</strong> about your child’s
                          screening history &amp; schedule, KPSP results,
                          developmental stimulation, and how to use KINDO.
                        </>
                      ) : (
                        <>
                          Halo {firstName}, aku <strong>Kinar</strong>, asisten
                          AI KINDO. Kamu bisa bertanya lewat{" "}
                          <strong>teks</strong> maupun{" "}
                          <strong>suara live</strong> seputar riwayat &amp;
                          jadwal skrining anakmu, hasil KPSP, stimulasi tumbuh
                          kembang, hingga cara memakai fitur KINDO.
                        </>
                      )
                    ) : isEn ? (
                      <>
                        Hi {firstName}, I’m <strong>Kinar</strong>, KINDO’s AI
                        assistant. Ask about your child’s screening history
                        &amp; schedule, KPSP results, developmental stimulation,
                        and how to use KINDO.
                      </>
                    ) : (
                      <>
                        Halo {firstName}, aku <strong>Kinar</strong>, asisten AI
                        KINDO. Kamu bisa bertanya seputar riwayat &amp; jadwal
                        skrining anakmu, hasil KPSP, stimulasi tumbuh kembang,
                        hingga cara memakai fitur KINDO.
                      </>
                    )}
                  </p>
                </div>

                {/* Security / Verification Notice */}
                {isNakes && !userProfile?.isVerified && (
                  <div className="px-4 py-2.5 rounded-[16px] bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/70 flex items-center gap-2">
                    <AlertCircle
                      className="w-4 h-4 text-amber-700 dark:text-amber-300 shrink-0"
                      aria-hidden="true"
                    />
                    <span className="text-[12px] leading-[16px] tracking-[0.4px] font-medium text-amber-900 dark:text-amber-200">
                      {isEn
                        ? "SIP pending verification: Patient data summaries unlock after Admin approval."
                        : "SIP menunggu verifikasi: Ringkasan data pasien terbuka setelah akun disetujui Admin."}
                    </span>
                  </div>
                )}
                <div className="px-4 py-2.5 rounded-[16px] bg-slate-100/80 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 flex items-center gap-2">
                  <ShieldCheck
                    className="w-4 h-4 text-[#0F766E] dark:text-[#5EEAD4] shrink-0"
                    aria-hidden="true"
                  />
                  <span className="text-[12px] leading-[16px] tracking-[0.4px] font-medium text-slate-600 dark:text-slate-400">
                    {isNakes
                      ? isEn
                        ? "Info: Never share account passwords or external patient identifiers outside assigned cases."
                        : "Info: Demi keamanan & kerahasiaan medis, jangan kirim kata sandi di sini ya."
                      : isEn
                        ? "Info: For account security, please do not share passwords here."
                        : "Info: Demi keamanan akun, jangan kirim kata sandi di sini ya."}
                  </span>
                </div>
              </div>
            </div>

            {/* Quick Prompt Cards (2x2 Grid when chat is fresh) */}
            {!messages.length && !isLiveActive && (
              <div className="sm:pl-10 flex flex-col gap-1.5">
                <span className="text-[12px] leading-[16px] tracking-wider font-medium text-slate-500 dark:text-slate-400 uppercase pb-1">
                  {isEn ? "Popular Questions" : "Pertanyaan Populer"}
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {suggestedCards.map(({ prompt, icon: PromptIcon }) => (
                    <button
                      type="button"
                      key={prompt}
                      onClick={() => void send(prompt)}
                      className="flex items-center justify-between gap-2 p-4 rounded-[16px] bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80 hover:border-[#0F766E]/50 hover:bg-teal-50/50 dark:hover:border-[#5EEAD4]/50 dark:hover:bg-slate-800 text-left transition-colors duration-150 ease-out cursor-pointer"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <PromptIcon
                          className="w-4 h-4 text-[#0F766E] dark:text-[#5EEAD4] shrink-0"
                          aria-hidden="true"
                        />
                        <span className="text-[12px] leading-[16px] tracking-[0.4px] font-medium text-slate-800 dark:text-slate-100 text-pretty">
                          {prompt}
                        </span>
                      </span>
                      <ChevronRight
                        className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0"
                        aria-hidden="true"
                      />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Message Thread */}
            {messages.map((message) =>
              message.role === "user" ? (
                <div key={message.id} className="flex flex-col items-end gap-1">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 px-1">
                    {isEn ? "You" : "Anda"} •{" "}
                    <span className="tabular-nums">{message.timestamp}</span>
                  </span>
                  <div className="max-w-[460px] px-4 py-2.5 rounded-[20px] rounded-tr-sm bg-[#0F766E] text-white text-[14px] leading-[22px] flex flex-col gap-1.5 shadow-2xs">
                    <p className="whitespace-pre-wrap break-words text-pretty">
                      {message.content}
                    </p>
                    {message.viaVoice && (
                      <div className="flex items-center gap-1.5 pt-1 border-t border-white/20 text-[11px] font-semibold text-teal-100">
                        <AudioLines
                          className="w-3.5 h-3.5 shrink-0"
                          aria-hidden="true"
                        />
                        <span>{isEn ? "Voice Message" : "Pesan Suara"}</span>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div key={message.id} className="flex items-start gap-2.5">
                  <span className="w-8 h-8 rounded-full bg-teal-50 dark:bg-teal-950/70 border border-teal-200 dark:border-teal-800/70 flex items-center justify-center text-[#0F766E] dark:text-[#5EEAD4] shrink-0 mt-0.5">
                    <Bot className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <div className="flex flex-col gap-1.5 max-w-[560px] min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Kinar AI •{" "}
                        <span className="tabular-nums">
                          {message.timestamp}
                        </span>
                      </span>
                      {message.viaVoice && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 dark:bg-teal-950/70 px-2 py-0.5 text-[10.5px] font-medium text-[#0F766E] dark:text-[#5EEAD4] border border-teal-200/80 dark:border-teal-800/70">
                          <AudioLines className="w-3 h-3" aria-hidden="true" />
                          <span>{isEn ? "Live Voice" : "Suara Live"}</span>
                        </span>
                      )}
                    </div>

                    <div className="p-4 rounded-[20px] rounded-tl-sm bg-slate-50 dark:bg-slate-800/75 border border-slate-200/80 dark:border-slate-700/80 flex flex-col gap-3">
                      <ChatRichText content={message.content} />

                      {/* Referensi Sumber Panduan */}
                      {!!message.sources?.length && (
                        <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700/70">
                          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            {isEn ? "References" : "Sumber Panduan"}
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {message.sources.map((item) => (
                              <button
                                type="button"
                                key={item.id}
                                onClick={() => void showSource(item.id)}
                                className="inline-flex items-center gap-1.5 rounded-full border border-teal-200/80 dark:border-teal-800/70 bg-white dark:bg-slate-900 px-3 py-1 text-left text-xs font-medium text-[#0F766E] dark:text-[#5EEAD4] hover:bg-teal-50 dark:hover:bg-teal-950/60 transition-colors cursor-pointer"
                              >
                                <BookOpen
                                  className="w-3.5 h-3.5 shrink-0"
                                  aria-hidden="true"
                                />
                                <span className="line-clamp-1">
                                  {item.title}
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Aksi Cepat, Putar Ulang Suara, & Salin */}
                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        {message.actions?.map((action) => {
                          const ActionIcon = getActionIcon(action.id);
                          return (
                            <button
                              type="button"
                              key={action.id}
                              onClick={() => onAction(action.id)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#0F766E] hover:bg-[#0D9488] text-white text-xs font-semibold transition-colors cursor-pointer"
                            >
                              <ActionIcon
                                className="w-3.5 h-3.5 shrink-0"
                                aria-hidden="true"
                              />
                              <span>{action.label}</span>
                              <ArrowRight
                                className="w-3 h-3 shrink-0"
                                aria-hidden="true"
                              />
                            </button>
                          );
                        })}

                        {ttsSupported && (
                          <button
                            type="button"
                            onClick={() => toggleSpeechReplay(message)}
                            className={cn(
                              "inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border text-xs font-semibold transition-colors cursor-pointer",
                              speakingMsgId === message.id
                                ? "border-[#0F766E] bg-teal-50 text-[#0F766E] dark:border-[#5EEAD4] dark:bg-teal-950/60 dark:text-[#5EEAD4]"
                                : "border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800",
                            )}
                          >
                            {speakingMsgId === message.id ? (
                              <Square
                                className="w-3.5 h-3.5 shrink-0 fill-current"
                                aria-hidden="true"
                              />
                            ) : (
                              <Volume2
                                className="w-3.5 h-3.5 shrink-0"
                                aria-hidden="true"
                              />
                            )}
                            <span>
                              {speakingMsgId === message.id
                                ? isEn
                                  ? "Stop Audio"
                                  : "Hentikan Suara"
                                : isEn
                                  ? "Replay Voice"
                                  : "Putar Ulang Suara"}
                            </span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => void copyMessage(message)}
                          aria-label={isEn ? "Copy response" : "Salin jawaban"}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-medium text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 hover:text-slate-800 dark:hover:text-slate-100 transition-colors cursor-pointer"
                        >
                          {copiedId === message.id ? (
                            <>
                              <Check
                                className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400"
                                aria-hidden="true"
                              />
                              <span className="text-emerald-700 dark:text-emerald-300">
                                {isEn ? "Copied" : "Tersalin"}
                              </span>
                            </>
                          ) : (
                            <>
                              <Copy
                                className="w-3.5 h-3.5"
                                aria-hidden="true"
                              />
                              <span>{isEn ? "Copy" : "Salin"}</span>
                            </>
                          )}
                        </button>
                      </div>

                      {/* Penilaian Jawaban */}
                      {message.requestId && (
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 dark:border-slate-700/70 pt-2">
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            {message.feedback ? (
                              <span
                                role="status"
                                className="font-semibold text-[#0F766E] dark:text-[#5EEAD4]"
                              >
                                {message.feedback}
                              </span>
                            ) : isEn ? (
                              "Was this helpful?"
                            ) : (
                              "Jawaban ini membantu?"
                            )}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              aria-label={
                                isEn ? "Helpful response" : "Jawaban membantu"
                              }
                              onClick={() => void sendFeedback(message, true)}
                              className="flex h-8 w-8 items-center justify-center rounded-full text-slate-500 hover:bg-teal-50 hover:text-[#0F766E] dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-[#5EEAD4] transition-colors cursor-pointer"
                            >
                              <ThumbsUp
                                className="w-3.5 h-3.5"
                                aria-hidden="true"
                              />
                            </button>
                            <button
                              type="button"
                              aria-label={
                                isEn
                                  ? "Not helpful response"
                                  : "Jawaban kurang membantu"
                              }
                              onClick={() => void sendFeedback(message, false)}
                              className="flex h-8 w-8 items-center justify-center rounded-full text-slate-500 hover:bg-rose-50 hover:text-rose-700 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-rose-300 transition-colors cursor-pointer"
                            >
                              <ThumbsDown
                                className="w-3.5 h-3.5"
                                aria-hidden="true"
                              />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ),
            )}

            {/* Transkrip Live Streaming (Pengguna) */}
            {liveUserTranscript && (
              <div className="flex flex-col items-end gap-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0369A1] dark:text-sky-400">
                  <Mic
                    className="w-3.5 h-3.5 animate-pulse"
                    aria-hidden="true"
                  />
                  <span>{isEn ? "You (Live)…" : "Anda (Live)…"}</span>
                </div>
                <div className="max-w-[460px] rounded-[20px] rounded-tr-sm border border-teal-500/40 bg-[#0F766E]/90 text-white px-4 py-2.5 text-[14px] leading-[22px]">
                  <p className="whitespace-pre-wrap break-words">
                    {liveUserTranscript}
                  </p>
                </div>
              </div>
            )}

            {/* Transkrip Live Streaming (Kinar AI) */}
            {liveAssistantTranscript && (
              <div className="flex flex-col items-start gap-1.5">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E] dark:text-[#5EEAD4]">
                  <AudioLines
                    className="w-3.5 h-3.5 animate-pulse"
                    aria-hidden="true"
                  />
                  <span>Kinar AI (Live)…</span>
                </div>
                <div className="max-w-[560px] rounded-[20px] rounded-tl-sm border border-teal-300/70 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/40 px-4 py-3.5">
                  <ChatRichText content={liveAssistantTranscript} />
                </div>
              </div>
            )}

            {/* Indikator aktivitas Kinar saat berpikir menyiapkan jawaban */}
            {waiting && (
              <KinarThinkingIndicator steps={thinkingSteps} isEn={isEn} />
            )}

            {/* Kartu Pratinjau Sumber Panduan */}
            {source && (
              <aside className="max-w-[560px] rounded-[20px] border border-teal-300/90 dark:border-teal-800 bg-white dark:bg-slate-800/95 p-4 text-sm shadow-sm">
                <div className="mb-2 flex items-start justify-between gap-2 border-b border-slate-100 dark:border-slate-700/70 pb-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <BookOpen
                      className="w-4 h-4 shrink-0 text-[#0F766E] dark:text-[#5EEAD4]"
                      aria-hidden="true"
                    />
                    <h2 className="font-bold text-slate-900 dark:text-slate-100 leading-snug">
                      {source.title}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSource(null)}
                    aria-label={isEn ? "Close source" : "Tutup sumber"}
                    className="flex h-8 w-8 -mt-1 -mr-1 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-slate-100 cursor-pointer"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
                <ChatRichText content={source.content} compact />
              </aside>
            )}

            {/* Peringatan Error Live Voice */}
            {liveError && (
              <div
                role="alert"
                className="max-w-[560px] rounded-[16px] bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/70 p-3.5 text-sm text-amber-900 dark:text-amber-200 space-y-2"
              >
                <p>{liveError}</p>
                <div className="flex flex-wrap items-center gap-2">
                  {liveVoiceReady && (
                    <button
                      type="button"
                      onClick={() => void startLiveSession()}
                      className="px-3.5 py-1.5 rounded-full bg-amber-100 dark:bg-amber-900/60 font-semibold text-xs cursor-pointer"
                    >
                      {isEn ? "Retry live voice" : "Coba suara live lagi"}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setLiveError("");
                      inputRef.current?.focus();
                    }}
                    className="px-3.5 py-1.5 rounded-full bg-[#0F766E] text-white font-semibold text-xs cursor-pointer"
                  >
                    {isEn ? "Continue with Text" : "Lanjut Ketik Teks"}
                  </button>
                </div>
              </div>
            )}

            {/* Peringatan Error Chat Teks */}
            {error && (
              <div
                role="alert"
                className="max-w-[560px] rounded-[16px] bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/70 p-3.5 text-sm text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2"
              >
                <p>{error}</p>
                {lastPrompt && (
                  <button
                    type="button"
                    onClick={() => void send(lastPrompt, true)}
                    disabled={waiting}
                    className="font-semibold underline cursor-pointer"
                  >
                    {isEn ? "Try again" : "Coba lagi"}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Composer Bar + Disclaimer */}
          <footer className="p-4 border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex flex-col gap-2 shrink-0">
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void send(input);
              }}
              className="flex items-center gap-2 p-1.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 focus-within:border-[#0F766E] dark:focus-within:border-[#5EEAD4] focus-within:ring-2 focus-within:ring-[#0F766E]/25 dark:focus-within:ring-[#5EEAD4]/25 transition-all"
            >
              <button
                type="button"
                onClick={handleNewChat}
                disabled={waiting || isLiveActive}
                aria-label={
                  isEn ? "Start new conversation" : "Mulai percakapan baru"
                }
                title={
                  isEn ? "Start new conversation" : "Mulai percakapan baru"
                }
                className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white flex items-center justify-center shrink-0 transition-colors duration-150 ease-out cursor-pointer disabled:opacity-45"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
              </button>

              <label className="flex-1 min-w-0 flex items-center">
                <span className="sr-only">
                  {isEn
                    ? "Type a message for Kinar AI"
                    : "Ketik pesan untuk Kinar AI"}
                </span>
                <input
                  ref={inputRef}
                  type="text"
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  maxLength={2000}
                  placeholder={
                    isLiveActive
                      ? isEn
                        ? "Speak directly or type a message into the live session…"
                        : "Bicara langsung atau ketik pesan ke sesi live…"
                      : isEn
                        ? "Write a question or tap the microphone icon to speak…"
                        : "Tulis pertanyaan atau tekan ikon mikrofon untuk berbicara..."
                  }
                  className="w-full bg-transparent border-0 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-400 text-base md:text-[14px] md:leading-[22px] py-1.5 px-2 !outline-none focus:outline-none focus-visible:!outline-none focus:ring-0"
                />
              </label>

              <button
                type="button"
                onClick={() => {
                  if (isLiveActive) {
                    toggleMicMute();
                  } else if (liveVoiceReady) {
                    void startLiveSession();
                  }
                }}
                disabled={!liveVoiceReady && !isLiveActive}
                aria-label={
                  isLiveActive
                    ? micMuted
                      ? isEn
                        ? "Unmute microphone"
                        : "Aktifkan mikrofon"
                      : isEn
                        ? "Mute microphone"
                        : "Bisukan mikrofon"
                    : isEn
                      ? "Use live voice"
                      : "Gunakan suara"
                }
                title={
                  isLiveActive
                    ? micMuted
                      ? isEn
                        ? "Unmute microphone"
                        : "Aktifkan mikrofon"
                      : isEn
                        ? "Mute microphone"
                        : "Bisukan mikrofon"
                    : liveVoiceReady
                      ? isEn
                        ? "Start Live Voice with Kinar"
                        : "Mulai Suara Live dengan Kinar"
                      : isEn
                        ? "Live Voice unavailable"
                        : "Suara Live belum aktif"
                }
                className={cn(
                  "w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors duration-150 ease-out cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed",
                  isLiveActive && !micMuted
                    ? "bg-[#0F766E] text-white dark:bg-[#5EEAD4] dark:text-slate-950"
                    : isLiveActive && micMuted
                      ? "bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200"
                      : "text-slate-500 dark:text-slate-400 hover:text-[#0F766E] dark:hover:text-[#5EEAD4]",
                )}
              >
                {isLiveActive && micMuted ? (
                  <MicOff className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Mic className="w-4 h-4" aria-hidden="true" />
                )}
              </button>

              <button
                type="submit"
                disabled={waiting || !input.trim()}
                aria-label={isEn ? "Send message" : "Kirim pesan"}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-[#0F766E] hover:bg-[#0D9488] text-white text-[12px] leading-[16px] tracking-[0.4px] font-semibold disabled:opacity-45 disabled:cursor-not-allowed transition-colors duration-150 ease-out shrink-0 cursor-pointer"
              >
                <span>{isEn ? "Send" : "Kirim"}</span>
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </form>

            <div className="flex flex-wrap items-center justify-between gap-2 px-2">
              <span className="text-[12px] leading-[16px] tracking-[0.4px] text-slate-500 dark:text-slate-400">
                {isNakes
                  ? isLiveActive
                    ? isEn
                      ? "KINDO Live Voice for Health Workers. Use a headset for best audio. Not a substitute for clinical judgment."
                      : "Suara Live KINDO untuk Nakes. Gunakan headset untuk kualitas terbaik. Bukan pengganti penilaian klinis."
                    : isEn
                      ? "KINDO clinical reference assistant — not a substitute for professional clinical judgment."
                      : "Asisten referensi KINDO untuk Nakes — bukan pengganti penilaian klinis profesional."
                  : isLiveActive
                    ? isEn
                      ? "KINDO Live Voice. Use a headset for best audio quality. Not a medical diagnosis."
                      : "Suara Live KINDO. Gunakan headset untuk kualitas terbaik. Bukan diagnosis medis."
                    : isEn
                      ? "KINDO guide — not a medical diagnosis. Always consult health professionals."
                      : "Panduan KINDO — bukan diagnosis medis. Selalu konsultasikan ke tenaga kesehatan."}
              </span>
              <a
                href="tel:119"
                className="inline-flex items-center gap-1 text-[12px] leading-[16px] tracking-[0.4px] font-semibold text-rose-700 dark:text-rose-300 hover:underline shrink-0"
              >
                <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isEn ? "Emergency 119" : "Darurat 119"}</span>
              </a>
            </div>
          </footer>
        </section>

        {/* RIGHT COLUMN: Live Voice Orb + Riwayat */}
        <div className="lg:col-span-5 flex flex-col gap-6 min-h-0">
          {/* Top Panel: Live Voice Orb */}
          <section
            aria-label={isEn ? "Live Voice Control" : "Kontrol Suara Live"}
            className="p-6 rounded-[24px] bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 flex flex-col items-center justify-between gap-4 shadow-xs dark:shadow-none shrink-0"
          >
            <div className="w-full flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2
                  className="text-[18px] leading-[26px] font-normal text-slate-900 dark:text-slate-100"
                  style={{ fontFamily: '"Alata", sans-serif' }}
                >
                  Live Voice
                </h2>
                <span
                  role="status"
                  className={cn(
                    "px-2.5 py-0.5 rounded-full border text-[12px] leading-[16px] tracking-[0.4px] font-medium",
                    isLiveActive || waiting
                      ? "bg-teal-50 border-teal-200 text-[#0F766E] dark:bg-teal-950/60 dark:border-teal-800/70 dark:text-[#5EEAD4]"
                      : "bg-slate-100 border-slate-200 text-slate-600 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300",
                  )}
                >
                  {voiceStatusPillText}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <span
                  aria-label={isEn ? "Session duration" : "Durasi sesi live"}
                  className="text-[12px] leading-[16px] tracking-[0.4px] font-medium text-slate-500 dark:text-slate-400 tabular-nums"
                >
                  {formatDuration(sessionSeconds)}
                </span>
                <button
                  type="button"
                  onClick={toggleSpeakerMute}
                  aria-pressed={speakerMuted}
                  className={cn(
                    "inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[12px] leading-[16px] tracking-[0.4px] font-medium transition-colors cursor-pointer",
                    speakerMuted
                      ? "bg-amber-50 border-amber-200 text-amber-800 dark:bg-amber-950/60 dark:border-amber-700/60 dark:text-amber-200"
                      : "bg-slate-100 border-slate-200 text-slate-800 hover:bg-slate-200/70 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-700",
                  )}
                >
                  {speakerMuted ? (
                    <VolumeX
                      className="w-3.5 h-3.5 shrink-0"
                      aria-hidden="true"
                    />
                  ) : (
                    <Volume2
                      className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#5EEAD4] shrink-0"
                      aria-hidden="true"
                    />
                  )}
                  <span>
                    {speakerMuted
                      ? isEn
                        ? "Muted"
                        : "Audio Mati"
                      : isEn
                        ? "Audio On"
                        : "Audio Aktif"}
                  </span>
                </button>
              </div>
            </div>

            {/* Glowing Circular Voice Orb powered by real-time Canvas Wavesound */}
            <div className="relative py-2 flex flex-col items-center gap-2.5">
              <div
                className={cn(
                  "w-36 h-36 rounded-full overflow-hidden border bg-slate-950 transition-shadow duration-300",
                  waveMode !== "idle"
                    ? "border-[#0F766E]/60 dark:border-[#5EEAD4]/60 shadow-[0_0_28px_rgba(15,118,110,0.28)] dark:shadow-[0_0_28px_rgba(94,234,212,0.22)]"
                    : "border-slate-300 dark:border-slate-700 shadow-inner",
                )}
              >
                <canvas
                  ref={waveCanvasRef}
                  aria-label={
                    isEn
                      ? "Live voice soundwave orb"
                      : "Visualisasi orb gelombang suara Kinar AI"
                  }
                  className="w-full h-full block"
                />
              </div>

              <span className="text-[14px] leading-[20px] font-semibold text-slate-800 dark:text-slate-100 text-center">
                {voiceStateLabel}
              </span>

              {/* Acoustic Bars */}
              <div className="flex items-center gap-1.5 h-5" aria-hidden="true">
                {[0.38, 0.65, 1.0, 0.7, 0.85, 0.42].map((weight, idx) => {
                  const basePx = 6;
                  const activePx = Math.round(
                    6 + 14 * weight * activeAcousticRatio,
                  );
                  const heightPx = waveMode === "idle" ? basePx : activePx;
                  return (
                    <span
                      key={idx}
                      style={{ height: `${heightPx}px` }}
                      className={cn(
                        "w-1 rounded-full transition-all duration-150",
                        waveMode === "idle"
                          ? idx === 0 || idx === 5
                            ? "bg-slate-300 dark:bg-slate-600"
                            : "bg-[#0F766E]/60 dark:bg-[#5EEAD4]/60"
                          : "bg-[#0F766E] dark:bg-[#5EEAD4]",
                      )}
                    />
                  );
                })}
              </div>
            </div>

            {/* 3 Circular Voice Action Controls */}
            <div className="w-full flex items-center justify-center gap-4 pt-1">
              <button
                type="button"
                onClick={() => {
                  if (!isLiveActive) {
                    if (liveVoiceReady) void startLiveSession();
                  } else if (micMuted) {
                    toggleMicMute();
                  }
                }}
                disabled={!liveVoiceReady && !isLiveActive}
                aria-label={
                  isLiveActive
                    ? micMuted
                      ? isEn
                        ? "Activate microphone"
                        : "Aktifkan mikrofon"
                      : isEn
                        ? "Microphone active"
                        : "Mikrofon aktif"
                    : liveVoiceReady
                      ? isEn
                        ? "Start live microphone"
                        : "Aktifkan mikrofon"
                      : isEn
                        ? "Live voice unavailable"
                        : "Mikrofon live belum aktif"
                }
                title={
                  liveVoiceReady
                    ? isEn
                      ? "Activate live microphone"
                      : "Aktifkan mikrofon"
                    : isEn
                      ? "Live voice unavailable"
                      : "Mikrofon live belum aktif"
                }
                className={cn(
                  "w-12 h-12 rounded-full flex items-center justify-center transition-colors duration-150 ease-out cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed",
                  isLiveActive && !micMuted
                    ? "bg-[#0F766E] text-white ring-4 ring-teal-500/20 dark:bg-[#5EEAD4] dark:text-slate-950 dark:ring-[#5EEAD4]/25"
                    : "bg-[#0F766E] text-white hover:bg-[#0D9488] dark:bg-[#5EEAD4] dark:text-slate-950 dark:hover:bg-[#2DD4BF]",
                )}
              >
                <Mic className="w-[18px] h-[18px]" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={toggleMicMute}
                disabled={!isLiveActive}
                aria-pressed={micMuted}
                aria-label={
                  micMuted
                    ? isEn
                      ? "Unmute microphone"
                      : "Nyalakan mikrofon"
                    : isEn
                      ? "Mute microphone"
                      : "Bisukan mikrofon"
                }
                title={
                  micMuted
                    ? isEn
                      ? "Unmute microphone"
                      : "Nyalakan mikrofon"
                    : isEn
                      ? "Mute microphone"
                      : "Bisukan mikrofon"
                }
                className={cn(
                  "w-12 h-12 rounded-full border flex items-center justify-center transition-colors duration-150 ease-out cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed",
                  micMuted && isLiveActive
                    ? "bg-amber-100 border-amber-300 text-amber-800 dark:bg-amber-900/50 dark:border-amber-700 dark:text-amber-200"
                    : "bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200/80 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-700",
                )}
              >
                <MicOff className="w-[18px] h-[18px]" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={stopLiveSession}
                disabled={!isLiveActive}
                aria-label={isEn ? "End voice session" : "Akhiri sesi suara"}
                title={isEn ? "End voice session" : "Akhiri sesi suara"}
                className={cn(
                  "w-12 h-12 rounded-full border flex items-center justify-center transition-colors duration-150 ease-out cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed",
                  isLiveActive
                    ? "bg-rose-600 border-rose-600 text-white hover:bg-rose-700"
                    : "bg-slate-100 border-slate-200 text-slate-500 hover:text-slate-800 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-400 dark:hover:text-slate-100",
                )}
              >
                <PhoneOff className="w-[18px] h-[18px]" aria-hidden="true" />
              </button>
            </div>
          </section>

          {/* Bottom Panel: Riwayat Percakapan */}
          <section
            aria-label={isEn ? "Conversation History" : "Riwayat Percakapan"}
            className="flex-1 min-h-[260px] p-6 rounded-[24px] bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 flex flex-col gap-4 shadow-xs dark:shadow-none"
          >
            <div className="flex items-center justify-between gap-2 shrink-0">
              <h2
                className="text-[18px] leading-[26px] font-normal text-slate-900 dark:text-slate-100"
                style={{ fontFamily: '"Alata", sans-serif' }}
              >
                {isEn ? "History" : "Riwayat"}
              </h2>
              <span className="text-[12px] leading-[16px] tracking-[0.4px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                {isEn
                  ? `${historySessions.length} chats`
                  : `${historySessions.length} percakapan`}
              </span>
            </div>

            {/* Search History */}
            <div className="relative shrink-0">
              <Search
                className="w-4 h-4 text-slate-400 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder={isEn ? "Search history..." : "Cari riwayat..."}
                aria-label={
                  isEn
                    ? "Search conversation history"
                    : "Cari riwayat percakapan"
                }
                className="w-full pl-9 pr-4 py-2 rounded-full bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-400 text-base md:text-[14px] md:leading-[22px] focus:border-[#0F766E] dark:focus:border-[#5EEAD4] focus:ring-2 focus:ring-[#0F766E]/25 dark:focus:ring-[#5EEAD4]/25 !outline-none focus-visible:!outline-none transition-colors"
              />
            </div>

            {/* History Groups */}
            <div className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-2 pr-0.5">
              {filteredSessions.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center py-6 px-3 gap-2">
                  <span className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-400 flex items-center justify-center">
                    <MessageSquare className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <p className="text-[13px] font-medium text-slate-700 dark:text-slate-200">
                    {historySearch.trim()
                      ? isEn
                        ? "No matching conversations"
                        : "Tidak ada riwayat yang cocok"
                      : isEn
                        ? "No conversation history yet"
                        : "Belum ada riwayat percakapan"}
                  </p>
                  <p className="text-[12px] leading-[18px] text-slate-500 dark:text-slate-400 max-w-[260px]">
                    {historySearch.trim()
                      ? isEn
                        ? "Try a different keyword to find past chats."
                        : "Coba kata kunci lain untuk menemukan percakapan."
                      : isEn
                        ? "Ask Kinar a question and your conversations will be saved automatically."
                        : "Mulai bertanya ke Kinar dan percakapan Anda akan tersimpan otomatis."}
                  </p>
                </div>
              ) : (
                <>
                  {groupedHistory.today.length > 0 && (
                    <>
                      <span className="text-[12px] leading-[16px] tracking-[0.4px] font-medium text-slate-500 dark:text-slate-400">
                        {isEn ? "Today" : "Hari Ini"}
                      </span>
                      {groupedHistory.today.map((session) => (
                        <HistorySessionRow
                          key={session.id}
                          session={session}
                          isActive={activeSessionId === session.id}
                          isEn={isEn}
                          onSelect={handleSelectSession}
                          onDelete={handleDeleteSession}
                        />
                      ))}
                    </>
                  )}

                  {groupedHistory.earlier.length > 0 && (
                    <>
                      <span
                        className={cn(
                          "text-[12px] leading-[16px] tracking-[0.4px] font-medium text-slate-500 dark:text-slate-400",
                          groupedHistory.today.length > 0 && "pt-1.5",
                        )}
                      >
                        {isEn ? "Earlier" : "Sebelumnya"}
                      </span>
                      {groupedHistory.earlier.map((session) => (
                        <HistorySessionRow
                          key={session.id}
                          session={session}
                          isActive={activeSessionId === session.id}
                          isEarlier
                          isEn={isEn}
                          onSelect={handleSelectSession}
                          onDelete={handleDeleteSession}
                        />
                      ))}
                    </>
                  )}
                </>
              )}
            </div>
          </section>
        </div>
      </div>
    </section>
  );
}
