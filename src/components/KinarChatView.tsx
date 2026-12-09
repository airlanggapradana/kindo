import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  ArrowRight,
  AudioLines,
  BookOpen,
  Bot,
  Building2,
  Check,
  ClipboardCheck,
  Copy,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  RotateCcw,
  Send,
  Smile,
  Sparkles,
  Square,
  ThumbsDown,
  ThumbsUp,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { authorizedFetch } from "../lib/api";
import { cn, formatIndonesianName } from "../lib/utils";
import { useLanguage } from "../contexts/LanguageContext";
import ChatRichText from "./ChatRichText";
import type { RusdiAction } from "./RusdiDock";
import type { UserProfile } from "../types";
import type {
  CommittedLiveTurn,
  LiveConnectionState,
  RusdiLiveSession,
} from "../lib/rusdiLive";

type KinarMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  viaVoice?: boolean;
  sources?: { id: string; title: string }[];
  actions?: { id: RusdiAction; label: string }[];
  requestId?: string;
  feedback?: string;
};

type LiveModule = typeof import("../lib/rusdiLive");

type WaveMode = "ai" | "user" | "both" | "processing" | "idle";

const SUGGESTED_ID = [
  "Kapan jadwal skrining anak saya?",
  "Hasil skrining terakhir anak saya?",
  "Jumlah kuesionernya berapa?",
  "Cara mulai skrining?",
];

const SUGGESTED_EN = [
  "When is my child’s next screening?",
  "What was my child’s latest screening result?",
  "How many questions are in KPSP?",
  "How do I start a screening?",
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

interface KinarChatViewProps {
  userProfile: UserProfile | null;
  userEmail?: string | null;
  activeProfileId?: string | null;
  onAction: (action: RusdiAction) => void;
}

export default function KinarChatView({
  userProfile,
  userEmail,
  activeProfileId,
  onAction,
}: KinarChatViewProps) {
  const { language } = useLanguage();
  const isEn = language === "en";
  const suggested = isEn ? SUGGESTED_EN : SUGGESTED_ID;

  const displayName = useMemo(
    () => formatIndonesianName(userProfile?.name, userEmail || undefined),
    [userProfile?.name, userEmail],
  );
  const firstName = useMemo(() => {
    const trimmed = displayName.trim();
    if (!trimmed) return isEn ? "You" : "Anda";
    return trimmed.split(/\s+/)[0];
  }, [displayName, isEn]);
  const userInitial = useMemo(
    () =>
      (
        userProfile?.name?.trim()?.charAt(0) ||
        userEmail?.charAt(0) ||
        "U"
      ).toUpperCase(),
    [userProfile?.name, userEmail],
  );

  // Config & text chat state
  const [configLoading, setConfigLoading] = useState(true);
  const [enabled, setEnabled] = useState(true);
  const [liveVoiceReady, setLiveVoiceReady] = useState(false);
  const [messages, setMessages] = useState<KinarMessage[]>([]);
  const [input, setInput] = useState("");
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState("");
  const [lastPrompt, setLastPrompt] = useState("");
  const [source, setSource] = useState<{
    title: string;
    content: string;
  } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Live voice state
  const [liveState, setLiveState] = useState<LiveConnectionState>("idle");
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

  // Smooth 60fps Canvas Ribbon & Dotted Mesh Wavesound visualizer driven by live audio levels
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
      const steps = 140;
      const points: { x: number; y: number; env: number }[] = [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const envelope = Math.exp(-Math.pow((t - 0.5) * 2.5, 2));
        const wave =
          Math.sin(t * Math.PI * 2.2 + freqPhase + shift) * 0.78 +
          Math.sin(t * Math.PI * 4.4 - freqPhase * 0.7) * 0.22;
        const y = midY - wave * amp * envelope;
        points.push({ x: t * w, y, env: envelope });
      }

      // Translucent ribbon gradient fill
      const safeAmp = Math.max(amp, 1);
      const grad = ctx.createLinearGradient(
        0,
        midY - safeAmp,
        0,
        midY + safeAmp,
      );
      grad.addColorStop(0, `rgba(${primaryRgb}, 0.42)`);
      grad.addColorStop(0.5, `rgba(${secondaryRgb}, 0.14)`);
      grad.addColorStop(1, `rgba(${primaryRgb}, 0.42)`);

      ctx.beginPath();
      ctx.moveTo(0, midY);
      for (let i = 0; i < points.length; i++) {
        ctx.lineTo(points[i].x, points[i].y);
      }
      ctx.lineTo(w, midY);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();

      // Fine dotted mesh lines inside the wave
      const meshLayers = 5;
      for (let l = 1; l < meshLayers; l++) {
        const ratio = l / meshLayers;
        ctx.fillStyle = `rgba(${primaryRgb}, ${0.22 + ratio * 0.25})`;
        for (let i = 2; i < points.length - 2; i += 2) {
          if (points[i].env < 0.08) continue;
          const dotY = midY + (points[i].y - midY) * ratio;
          ctx.beginPath();
          ctx.arc(points[i].x, dotY, 0.9, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Glowing outer crest line
      ctx.save();
      ctx.beginPath();
      for (let i = 0; i < points.length; i++) {
        if (i === 0) ctx.moveTo(points[i].x, points[i].y);
        else ctx.lineTo(points[i].x, points[i].y);
      }
      ctx.strokeStyle = `rgba(${primaryRgb}, 0.95)`;
      ctx.lineWidth = 2;
      ctx.shadowColor = `rgba(${primaryRgb}, 0.9)`;
      ctx.shadowBlur = 14;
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
      const w = Math.max(300, Math.floor(rect.width));
      const h = Math.max(80, Math.floor(rect.height));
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

      // Deep dark ambient backdrop
      const bgGrad = ctx.createRadialGradient(
        w * 0.5,
        h * 0.5,
        10,
        w * 0.5,
        h * 0.5,
        w * 0.55,
      );
      bgGrad.addColorStop(0, "#071D2E");
      bgGrad.addColorStop(1, "#040B16");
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

      // Fast attack so voice peaks rise immediately, smoother release so waves glide naturally
      smoothIn += (rawIn - smoothIn) * (rawIn > smoothIn ? 0.45 : 0.16);
      smoothOut += (rawOut - smoothOut) * (rawOut > smoothOut ? 0.45 : 0.16);
      phase += prefersReducedMotion ? 0.01 : 0.045;

      // Glowing horizontal baseline
      const lineGrad = ctx.createLinearGradient(0, midY, w, midY);
      lineGrad.addColorStop(0, "rgba(56, 189, 248, 0.55)");
      lineGrad.addColorStop(0.5, "rgba(45, 212, 191, 0.35)");
      lineGrad.addColorStop(1, "rgba(56, 189, 248, 0.55)");
      ctx.strokeStyle = lineGrad;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(0, midY);
      ctx.lineTo(w, midY);
      ctx.stroke();

      const maxAmp = h * 0.45;
      const aiAmp = isSpeakerMuted
        ? 0.08
        : smoothOut > 0.015
          ? Math.min(1.04, 0.42 + Math.pow(smoothOut, 0.55) * 0.72)
          : 0.92;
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
          "14, 165, 233",
          "15, 94, 85",
        );
        drawRibbonWave(
          ctx,
          w,
          midY,
          maxAmp * aiAmp,
          phase,
          0,
          "45, 212, 191",
          "56, 189, 248",
        );
      } else if (mode === "user") {
        drawRibbonWave(
          ctx,
          w,
          midY,
          maxAmp * 0.65 * userAmp,
          phase * 1.1,
          1.8,
          "3, 105, 161",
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
          "14, 165, 233",
        );
      } else if (mode === "both") {
        drawRibbonWave(
          ctx,
          w,
          midY,
          maxAmp * 0.92 * aiAmp,
          phase,
          0,
          "45, 212, 191",
          "15, 94, 85",
        );
        drawRibbonWave(
          ctx,
          w,
          midY,
          maxAmp * 0.92 * userAmp,
          -phase * 1.15,
          1.2,
          "56, 189, 248",
          "3, 105, 161",
        );
      } else if (mode === "processing") {
        drawRibbonWave(
          ctx,
          w,
          midY,
          maxAmp * 0.52,
          phase * 0.75,
          0.6,
          "45, 212, 191",
          "56, 189, 248",
        );
      } else {
        drawRibbonWave(
          ctx,
          w,
          midY,
          4,
          phase * 0.4,
          0,
          "56, 189, 248",
          "45, 212, 191",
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
    source,
    liveUserTranscript,
    liveAssistantTranscript,
    liveState,
  ]);

  const handleTurnCommitted = useCallback((turn: CommittedLiveTurn) => {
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
      setMessages((previous) => [...previous, ...additions]);
    }
  }, []);

  const startLiveSession = async () => {
    if (liveSessionRef.current || !liveVoiceReady) return;
    stopSpeechReplay();
    controllerRef.current?.abort();
    setWaiting(false);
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
    controllerRef.current?.abort();
    const abort = new AbortController();
    controllerRef.current = abort;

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

    try {
      const response = await authorizedFetch("/api/rusdi/chat", {
        method: "POST",
        signal: AbortSignal.any([abort.signal, AbortSignal.timeout(15000)]),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message,
          locale: "id",
          currentView: "KINAR",
          ...(activeProfileId ? { activeProfileId } : {}),
          history: previous.slice(-6).map((item) => ({
            role: item.role,
            content: item.content.slice(0, 2000),
          })),
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(
          data.error ||
            data.answer ||
            (isEn
              ? "Kinar could not respond yet. Please try again."
              : "Kinar belum bisa menjawab. Silakan coba lagi."),
        );
      }
      if (!abort.signal.aborted) {
        setMessages([
          ...next,
          {
            id: crypto.randomUUID(),
            role: "assistant",
            content: data.answer,
            timestamp: formatTimeNow(),
            sources: data.sources,
            actions: data.actions,
            requestId: data.requestId,
          },
        ]);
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
      if (controllerRef.current === abort) setWaiting(false);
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
      setMessages((previous) =>
        previous.map((item) =>
          item.id === message.id
            ? {
                ...item,
                feedback: isEn
                  ? "Thanks for your feedback."
                  : "Terima kasih atas penilaianmu.",
              }
            : item,
        ),
      );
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

  const handleClearChat = () => {
    stopSpeechReplay();
    setMessages([]);
    setSource(null);
    setError("");
    setLiveError("");
  };

  // Derived status strings for Wavesound panel
  const connectionBadge = useMemo(() => {
    if (liveState === "connecting") {
      return {
        label: isEn ? "Connecting Live…" : "Menghubungkan…",
        dotClass: "bg-amber-500 animate-pulse",
        pillClass:
          "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800/70",
      };
    }
    if (liveState === "reconnecting") {
      return {
        label: isEn ? "Reconnecting…" : "Menyambung Ulang…",
        dotClass: "bg-amber-500 animate-pulse",
        pillClass:
          "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800/70",
      };
    }
    if (isLiveActive) {
      return {
        label: isEn ? "Connected Real-time" : "Terhubung Real-time",
        dotClass: "bg-emerald-600 dark:bg-emerald-400",
        pillClass:
          "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800/70",
      };
    }
    return {
      label: isEn ? "Ready Real-time" : "Siap Real-time",
      dotClass: "bg-emerald-600 dark:bg-emerald-400",
      pillClass:
        "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800/70",
    };
  }, [liveState, isLiveActive, isEn]);

  const kinarActive =
    waveMode === "ai" || waveMode === "both" || waveMode === "processing";
  const userActive = waveMode === "user" || waveMode === "both";

  const kinarStatusLabel =
    liveState === "connecting"
      ? isEn
        ? "Connecting…"
        : "Menghubungkan…"
      : liveState === "reconnecting"
        ? isEn
          ? "Reconnecting…"
          : "Menyambung Ulang…"
        : liveState === "searching" || waiting
          ? isEn
            ? "Checking Guides…"
            : "Memeriksa Panduan…"
          : liveState === "speaking" || speakingMsgId
            ? isEn
              ? "Speaking"
              : "Sedang Berbicara"
            : isLiveActive
              ? isEn
                ? "Listening"
                : "Mendengarkan"
              : isEn
                ? "Standby"
                : "Menunggu";

  const userStatusLabel = !isLiveActive
    ? isEn
      ? "Listening"
      : "Mendengarkan"
    : micMuted
      ? isEn
        ? "Mic Muted"
        : "Mikrofon Dibisukan"
      : userActive
        ? isEn
          ? "Speaking"
          : "Sedang Berbicara"
        : isEn
          ? "Listening"
          : "Mendengarkan";

  const activeSpeakerBadgeText = useMemo(() => {
    if (liveNotice) return liveNotice;
    if (liveState === "connecting")
      return isEn
        ? "Connecting to Kinar Live…"
        : "Menghubungkan ke Kinar Live…";
    if (liveState === "reconnecting")
      return isEn
        ? "Reconnecting Voice Session…"
        : "Menyambung Ulang Sesi Suara…";
    if (liveState === "searching" || waiting)
      return isEn
        ? "Kinar AI: Searching KINDO Guides…"
        : "Kinar AI: Memeriksa Panduan KINDO…";
    if (waveMode === "ai")
      return isEn ? "Sound Wave: Kinar AI" : "Gelombang Suara: Kinar AI";
    if (waveMode === "user")
      return isEn
        ? `Sound Wave: ${firstName} (You)`
        : `Gelombang Suara: ${firstName} (Anda)`;
    if (waveMode === "both")
      return isEn
        ? `Active Dialog: Kinar AI & ${firstName}`
        : `Dialog Aktif: Kinar AI & ${firstName}`;
    return isEn ? "Quiet — Tap Microphone to Speak" : "Suara Hening";
  }, [liveNotice, liveState, waiting, waveMode, firstName, isEn]);

  if (!configLoading && !enabled) {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center space-y-4 shadow-xs">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-50 dark:bg-teal-950/60 text-[#0F766E] dark:text-[#5EEAD4]">
            <Bot className="h-6 w-6" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-bold text-slate-900 dark:text-white">
              {isEn
                ? "Kinar AI Temporarily Unavailable"
                : "Kinar AI Sementara Tidak Tersedia"}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {isEn
                ? "The Kinar AI assistant is currently disabled by the administrator. Please check back later or consult a health worker directly."
                : "Asisten AI Kinar sedang dinonaktifkan sementara oleh administrator. Silakan coba lagi nanti atau hubungi tenaga kesehatan langsung."}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => onAction("open_dashboard")}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#0F766E] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0D9488] transition-colors cursor-pointer"
            >
              {isEn ? "Back to Dashboard" : "Kembali ke Dashboard"}
            </button>
            <button
              type="button"
              onClick={() => onAction("open_consultation")}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              {isEn ? "Consult Nakes" : "Konsultasi Nakes"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <section
      aria-label={
        isEn ? "Live Voice & Chat Workspace" : "Ruang Percakapan Suara Langsung"
      }
      className="flex-1 min-h-0 flex flex-col gap-4 max-w-full w-full mx-auto"
    >
      {/* Header Sesi Konsultasi */}
      <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl sm:text-[22px] font-bold tracking-tight text-slate-900 dark:text-white leading-snug">
              {isEn ? "Ask Kinar Live" : "Tanya Kinar Secara Live"}
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            {isEn
              ? "Real-time voice & text consultation on child growth and development"
              : "Konsultasi suara & teks langsung seputar tumbuh kembang anak"}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span
            aria-label={isEn ? "Session duration" : "Durasi sesi live"}
            className="font-mono text-xs font-medium tabular-nums px-3 py-1.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
          >
            {formatDuration(sessionSeconds)}
          </span>

          <button
            type="button"
            onClick={toggleSpeakerMute}
            aria-pressed={speakerMuted}
            className={cn(
              "inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border text-xs font-semibold transition-colors cursor-pointer",
              speakerMuted
                ? "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-700/80 dark:bg-amber-950/50 dark:text-amber-200"
                : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800",
            )}
          >
            {speakerMuted ? (
              <VolumeX className="w-4 h-4 shrink-0" aria-hidden="true" />
            ) : (
              <Volume2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span>
              {speakerMuted
                ? isEn
                  ? "Audio Muted"
                  : "Audio Dibisukan"
                : isEn
                  ? "Audio Active"
                  : "Audio Aktif"}
            </span>
          </button>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={handleClearChat}
              disabled={waiting || isLiveActive}
              aria-label={isEn ? "Clear conversation" : "Bersihkan percakapan"}
              title={isEn ? "Clear conversation" : "Bersihkan percakapan"}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Panel Wavesound Terpadu Real-time (Kinar AI & Pengguna) */}
      <section
        aria-label={
          isEn
            ? "Unified Sound Wave Visualization"
            : "Visualisasi Gelombang Suara Terpadu"
        }
        className="shrink-0 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-4 lg:p-5 flex flex-col gap-4 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Identitas Kinar AI */}
          <div className="flex items-center gap-2.5">
            <div
              className={cn(
                "w-9 h-9 rounded-full bg-[#0F766E] text-white flex items-center justify-center shrink-0 transition-opacity duration-150",
                kinarActive
                  ? "opacity-100 ring-2 ring-teal-300/70 dark:ring-teal-500/50"
                  : "opacity-50",
              )}
            >
              <Bot className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="flex flex-col">
              <span className="text-sm font-semibold text-slate-900 dark:text-white leading-tight">
                Kinar AI
              </span>
              <span className="text-[11px] font-semibold text-[#0F766E] dark:text-[#5EEAD4]">
                {kinarStatusLabel}
              </span>
            </div>
          </div>

          {/* Indikator Sumber Suara Aktif */}
          <span
            role="status"
            className="text-xs font-semibold px-3.5 py-1 rounded-full bg-teal-50 dark:bg-teal-950/60 text-[#0F766E] dark:text-[#5EEAD4] border border-teal-200/70 dark:border-teal-800/70 text-center"
          >
            {activeSpeakerBadgeText}
          </span>

          {/* Identitas Pengguna */}
          <div className="flex items-center gap-2.5">
            <div className="flex flex-col items-end">
              <span className="text-sm font-semibold text-slate-900 dark:text-white leading-tight">
                {firstName} ({isEn ? "You" : "Anda"})
              </span>
              <span
                className={cn(
                  "text-[11px] font-semibold",
                  userActive
                    ? "text-[#0369A1] dark:text-sky-400"
                    : "text-slate-500 dark:text-slate-400",
                )}
              >
                {userStatusLabel}
              </span>
            </div>
            <div
              aria-hidden="true"
              className={cn(
                "w-9 h-9 rounded-full bg-teal-100 dark:bg-teal-900/60 text-teal-900 dark:text-teal-200 font-bold text-sm flex items-center justify-center shrink-0 transition-opacity duration-150",
                userActive
                  ? "opacity-100 ring-2 ring-sky-300/80 dark:ring-sky-500/50"
                  : "opacity-55",
              )}
            >
              {userInitial}
            </div>
          </div>
        </div>

        {/* Kontainer Canvas Wavesound Terpadu (Gaya Gelombang Halus & Mesh Titik) */}
        <div
          aria-label={
            isEn
              ? "Unified sound wave between Kinar AI and user"
              : "Gelombang suara terpadu antara Kinar AI dan pengguna"
          }
          className="relative h-32 rounded-xl bg-[#0B0F0E] border border-[#3F4947] overflow-hidden"
        >
          <canvas ref={waveCanvasRef} className="w-full h-full block" />
        </div>

        {/* Kontrol Status Suara & Mikrofon Real-time */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2.5 border-t border-slate-200/80 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mr-0.5">
              {isEn ? "Voice Status:" : "Status Suara:"}
            </span>

            <span
              className={cn(
                "px-3 py-1 rounded-full text-[11px] font-semibold transition-colors",
                waveMode === "ai" || waveMode === "processing"
                  ? "bg-[#0F766E] text-white"
                  : "bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-slate-600 dark:text-slate-400",
              )}
            >
              {isEn ? "AI Speaking" : "AI Berbicara"}
            </span>

            <button
              type="button"
              onClick={toggleMicMute}
              disabled={!liveVoiceReady && !isLiveActive}
              className={cn(
                "px-3 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed",
                waveMode === "user"
                  ? "bg-[#0369A1] text-white"
                  : "bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700",
              )}
            >
              {micMuted && isLiveActive
                ? isEn
                  ? "Mic Muted"
                  : "Mic Dibisukan"
                : isEn
                  ? "You Speaking"
                  : "Anda Berbicara"}
            </button>

            <span
              className={cn(
                "px-3 py-1 rounded-full text-[11px] font-semibold transition-colors",
                waveMode === "both"
                  ? "bg-[#0F766E] text-white"
                  : "bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-slate-600 dark:text-slate-400",
              )}
            >
              {isEn ? "Active Dialog" : "Dialog Aktif"}
            </span>

            <button
              type="button"
              onClick={() => {
                if (isLiveActive) stopLiveSession();
                stopSpeechReplay();
              }}
              className={cn(
                "px-3 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer",
                waveMode === "idle"
                  ? "bg-[#0F766E] text-white"
                  : "bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700",
              )}
            >
              {isEn ? "Quiet" : "Hening"}
            </button>
          </div>

          <div className="flex items-center gap-2">
            {isLiveActive ? (
              <>
                <button
                  type="button"
                  onClick={toggleMicMute}
                  aria-pressed={micMuted}
                  className={cn(
                    "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer",
                    micMuted
                      ? "bg-amber-100 text-amber-800 hover:bg-amber-200 dark:bg-amber-900/50 dark:text-amber-200"
                      : "bg-teal-50 text-[#0F766E] hover:bg-teal-100 dark:bg-teal-950/70 dark:text-[#5EEAD4] dark:hover:bg-teal-900/70",
                  )}
                >
                  {micMuted ? (
                    <MicOff
                      className="w-3.5 h-3.5 shrink-0"
                      aria-hidden="true"
                    />
                  ) : (
                    <Mic className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span>
                    {micMuted
                      ? isEn
                        ? "Unmute Mic"
                        : "Aktifkan Mic"
                      : isEn
                        ? "Mic Connected"
                        : "Mikrofon Terhubung"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={stopLiveSession}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 transition-colors cursor-pointer"
                >
                  <PhoneOff
                    className="w-3.5 h-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{isEn ? "End Live" : "Akhiri Live"}</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => void startLiveSession()}
                disabled={!liveVoiceReady || waiting}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-teal-50 dark:bg-teal-950/70 text-[#0F766E] dark:text-[#5EEAD4] border border-teal-200/80 dark:border-teal-800/70 text-xs font-semibold hover:bg-teal-100 dark:hover:bg-teal-900/70 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <Mic className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {liveVoiceReady
                    ? isEn
                      ? "Activate Live Microphone"
                      : "Aktifkan Mikrofon Asli"
                    : isEn
                      ? "Live Voice Unavailable"
                      : "Mikrofon Live Belum Aktif"}
                </span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Area Transkrip & Chat Real-time */}
      <section
        aria-label={isEn ? "Conversation History" : "Riwayat Percakapan"}
        className="flex-1 min-h-[320px] bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl flex flex-col overflow-hidden shadow-xs"
      >
        <div
          ref={logRef}
          role="log"
          aria-live="polite"
          aria-label={isEn ? "Kinar conversation" : "Percakapan Kinar"}
          className="flex-1 min-h-0 p-4 lg:p-5 flex flex-col gap-4 overflow-y-auto"
        >
          {/* Sambutan Kinar AI */}
          <div className="flex flex-col items-start gap-1.5">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-[#0F766E] text-white flex items-center justify-center shrink-0">
                <Bot className="w-3.5 h-3.5" aria-hidden="true" />
              </span>
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Kinar AI • {isEn ? "Assistant" : "Asisten KINDO"}
              </span>
            </div>
            <div className="max-w-2xl rounded-2xl rounded-tl-sm bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 px-4 py-3.5 flex flex-col gap-3">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#0F766E] dark:text-[#5EEAD4]">
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {isEn ? `Hello ${firstName}!` : `Halo ${firstName}!`}
                </span>
              </div>
              <ChatRichText
                content={
                  liveVoiceReady
                    ? isEn
                      ? "I am **Kinar**, KINDO’s AI assistant. Ask via **text** or **live voice** about your child’s screening history, next KPSP schedule, developmental stimulation, or how to use KINDO.\n\n> **Info:** Please do not share account passwords here."
                      : "Aku **Kinar**, asisten AI KINDO. Kamu bisa bertanya lewat **teks** maupun **suara live** seputar riwayat & jadwal skrining anakmu, hasil KPSP, stimulasi tumbuh kembang, hingga cara memakai fitur KINDO.\n\n> **Info:** Demi keamanan akun, jangan kirim kata sandi di sini ya."
                    : isEn
                      ? "I am **Kinar**, KINDO’s AI assistant. Ask about your child’s screening history, next KPSP schedule, developmental stimulation, or how to use KINDO.\n\n> **Info:** Please do not share account passwords here."
                      : "Aku **Kinar**, asisten AI KINDO. Kamu bisa bertanya seputar riwayat & jadwal skrining anakmu, hasil KPSP, stimulasi tumbuh kembang, hingga cara memakai fitur KINDO.\n\n> **Info:** Demi keamanan akun, jangan kirim kata sandi di sini ya."
                }
              />

              {!messages.length && !isLiveActive && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {suggested.map((prompt) => (
                    <button
                      type="button"
                      key={prompt}
                      onClick={() => void send(prompt)}
                      className="rounded-full border border-teal-200/90 dark:border-teal-800 bg-white dark:bg-slate-900 px-3.5 py-1.5 text-left text-xs font-semibold text-[#0F766E] dark:text-[#5EEAD4] hover:bg-teal-50 dark:hover:bg-teal-950/60 transition-colors cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Daftar Pesan */}
          {messages.map((message) =>
            message.role === "user" ? (
              <div key={message.id} className="flex flex-col items-end gap-1.5">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {isEn ? "You" : "Anda"} •{" "}
                    <span className="tabular-nums">{message.timestamp}</span>
                  </span>
                </div>
                <div className="max-w-xl rounded-2xl rounded-tr-sm bg-[#0F766E] text-white px-4 py-3 flex flex-col gap-2 shadow-2xs">
                  <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-pretty">
                    {message.content}
                  </p>
                  {message.viaVoice && (
                    <div className="flex items-center gap-2 pt-1.5 border-t border-white/20">
                      <AudioLines
                        className="w-4 h-4 text-teal-200 shrink-0"
                        aria-hidden="true"
                      />
                      <span className="text-[11px] font-semibold text-teal-200">
                        {isEn ? "Voice Message" : "Pesan Suara"}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div
                key={message.id}
                className="flex flex-col items-start gap-1.5"
              >
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-[#0F766E] text-white flex items-center justify-center shrink-0">
                    <Bot className="w-3.5 h-3.5" aria-hidden="true" />
                  </span>
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Kinar AI •{" "}
                    <span className="tabular-nums">{message.timestamp}</span>
                  </span>
                  {message.viaVoice && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 dark:bg-teal-950/70 px-2 py-0.5 text-[10.5px] font-semibold text-[#0F766E] dark:text-[#5EEAD4] border border-teal-200/70 dark:border-teal-800/70">
                      <AudioLines className="w-3 h-3" aria-hidden="true" />
                      <span>{isEn ? "Live Voice" : "Suara Live"}</span>
                    </span>
                  )}
                </div>

                <div className="max-w-2xl rounded-2xl rounded-tl-sm bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 px-4 py-3.5 flex flex-col gap-3">
                  <ChatRichText content={message.content} />

                  {/* Referensi Sumber Panduan */}
                  {!!message.sources?.length && (
                    <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700/70">
                      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                        {isEn ? "References" : "Sumber Panduan"}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {message.sources.map((item) => (
                          <button
                            type="button"
                            key={item.id}
                            onClick={() => void showSource(item.id)}
                            className="inline-flex items-center gap-1.5 rounded-full border border-teal-200/80 dark:border-teal-800/70 bg-teal-50/70 dark:bg-teal-950/50 px-3 py-1 text-left text-xs font-medium text-[#0F766E] dark:text-[#5EEAD4] hover:bg-teal-100/80 dark:hover:bg-teal-900/60 transition-colors cursor-pointer"
                          >
                            <BookOpen
                              className="w-3.5 h-3.5 shrink-0"
                              aria-hidden="true"
                            />
                            <span className="line-clamp-1">{item.title}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Aksi Cepat & Putar Ulang Suara */}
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
                            ? "border-teal-500 bg-teal-50 text-[#0F766E] dark:border-teal-500 dark:bg-teal-950/60 dark:text-[#5EEAD4]"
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
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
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
            ),
          )}

          {/* Transkrip Live Streaming (Pengguna) */}
          {liveUserTranscript && (
            <div className="flex flex-col items-end gap-1.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0369A1] dark:text-sky-400">
                <Mic className="w-3.5 h-3.5 animate-pulse" aria-hidden="true" />
                <span>{isEn ? "You (Live)…" : "Anda (Live)…"}</span>
              </div>
              <div className="max-w-xl rounded-2xl rounded-tr-sm border border-teal-500/40 bg-[#0F766E]/90 text-white px-4 py-3">
                <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">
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
              <div className="max-w-2xl rounded-2xl rounded-tl-sm border border-teal-300/70 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/40 px-4 py-3.5">
                <ChatRichText content={liveAssistantTranscript} />
              </div>
            </div>
          )}

          {/* Indikator Kinar sedang menyiapkan jawaban */}
          {waiting && (
            <div
              role="status"
              className="max-w-md flex items-center gap-2.5 rounded-2xl rounded-tl-sm border border-slate-200/80 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/80 px-4 py-3 text-sm text-[#0F766E] dark:text-[#5EEAD4]"
            >
              <Loader2
                className="w-4 h-4 animate-spin shrink-0"
                aria-hidden="true"
              />
              <span className="font-medium">
                {isEn
                  ? "Kinar is preparing a guide…"
                  : "Kinar sedang menyiapkan panduan…"}
              </span>
            </div>
          )}

          {/* Kartu Pratinjau Sumber Panduan */}
          {source && (
            <aside className="max-w-2xl rounded-2xl border border-teal-300/90 dark:border-teal-800 bg-white dark:bg-slate-800/95 p-4 text-sm shadow-sm">
              <div className="mb-2 flex items-start justify-between gap-2 border-b border-slate-100 dark:border-slate-700/70 pb-2">
                <div className="flex items-center gap-2 min-w-0">
                  <BookOpen
                    className="w-4 h-4 shrink-0 text-[#0F766E] dark:text-[#5EEAD4]"
                    aria-hidden="true"
                  />
                  <h2 className="font-bold text-slate-900 dark:text-white leading-snug">
                    {source.title}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSource(null)}
                  aria-label={isEn ? "Close source" : "Tutup sumber"}
                  className="flex h-8 w-8 -mt-1 -mr-1 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-700 cursor-pointer"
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
              className="max-w-2xl rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800/70 p-3.5 text-sm text-amber-900 dark:text-amber-200 space-y-2"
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
              className="max-w-2xl rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800/70 p-3.5 text-sm text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2"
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

        {/* Bar Input Pesan & Kontrol Bicara */}
        <div className="shrink-0 border-t border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 lg:px-4 pt-3 pb-2.5">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void send(input);
            }}
            className="flex items-center gap-2.5"
          >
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
                    ? "Tap to speak with Kinar"
                    : "Tekan untuk berbicara dengan Kinar"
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
                  : isEn
                    ? "Start Live Voice with Kinar"
                    : "Mulai Suara Live dengan Kinar"
              }
              className={cn(
                "inline-flex items-center justify-center w-10 h-10 sm:w-11 sm:h-11 rounded-full transition-colors shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed",
                isLiveActive && !micMuted
                  ? "bg-[#0369A1] text-white ring-2 ring-sky-300/70 dark:ring-sky-500/40"
                  : isLiveActive && micMuted
                    ? "bg-amber-100 text-amber-800 hover:bg-amber-200 dark:bg-amber-900/50 dark:text-amber-200"
                    : "bg-teal-50 dark:bg-teal-950/70 text-[#0F766E] dark:text-[#5EEAD4] border border-teal-200/80 dark:border-teal-800/70 hover:bg-teal-100 dark:hover:bg-teal-900/70",
              )}
            >
              {isLiveActive && micMuted ? (
                <MicOff className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Mic className="w-5 h-5" aria-hidden="true" />
              )}
            </button>

            <label className="flex-1 min-w-0">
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
                      : "Tulis pertanyaan atau tekan ikon mikrofon untuk berbicara…"
                }
                className="w-full px-4 py-2.5 rounded-full bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-sm placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-800 focus:border-[#0F766E] dark:focus:border-[#5EEAD4] focus:ring-2 focus:ring-teal-500/20 outline-none transition-colors"
              />
            </label>

            <button
              type="submit"
              disabled={waiting || !input.trim()}
              aria-label={isEn ? "Send message" : "Kirim pesan"}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-[#0F766E] hover:bg-[#0D9488] text-white text-sm font-semibold disabled:opacity-45 disabled:cursor-not-allowed transition-colors shrink-0 cursor-pointer"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline">
                {isEn ? "Send" : "Kirim"}
              </span>
            </button>
          </form>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-slate-500 dark:text-slate-400">
            <span>
              {isLiveActive
                ? isEn
                  ? "KINDO Live Voice. Use a headset for best audio quality. Not a medical diagnosis."
                  : "Suara Live KINDO. Gunakan headset untuk kualitas terbaik. Bukan diagnosis medis."
                : isEn
                  ? "KINDO assistant — not a medical diagnosis. Always consult health professionals."
                  : "Panduan KINDO — bukan diagnosis medis. Selalu konsultasikan ke tenaga kesehatan."}
            </span>
            <a
              href="tel:119"
              className="inline-flex items-center gap-1 font-bold text-rose-700 dark:text-rose-300 hover:underline shrink-0"
            >
              <Phone className="w-3 h-3" aria-hidden="true" />
              <span>{isEn ? "Emergency 119" : "Darurat 119"}</span>
            </a>
          </div>
        </div>
      </section>
    </section>
  );
}
