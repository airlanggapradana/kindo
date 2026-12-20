import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  AudioLines,
  BookOpen,
  Bot,
  Check,
  Copy,
  Loader2,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  RotateCcw,
  Send,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { authorizedFetch } from '../lib/api';
import { useLanguage } from '../contexts/LanguageContext';
import ChatRichText from './ChatRichText';
import KinarThinkingIndicator from './KinarThinkingIndicator';
import type {
  CommittedLiveTurn,
  LiveConnectionState,
  LiveToolActivity,
  RusdiLiveSession,
} from '../lib/rusdiLive';
import {
  advanceThinkingSteps,
  createInitialThinkingSteps,
  getThinkingStepLabel,
  sendKinarChatMessage,
  type KinarThinkingStep,
} from '../lib/kinarChatClient';

export type RusdiAction =
  | 'open_screening'
  | 'open_education'
  | 'open_consultation'
  | 'open_puskesmas'
  | 'open_onboarding'
  | 'open_dashboard';

type Message = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  viaVoice?: boolean;
  sources?: { id: string; title: string }[];
  actions?: { id: RusdiAction; label: string }[];
  requestId?: string;
  feedback?: string;
};

type LiveModule = typeof import('../lib/rusdiLive');

const suggestedId = [
  'Kapan jadwal skrining anak saya?',
  'Hasil skrining terakhir anak saya?',
  'Jumlah kuesionernya berapa?',
  'Cara mulai skrining?',
];

const suggestedEn = [
  'When is my child’s next screening?',
  'What was my child’s latest screening result?',
  'How many questions are in KPSP?',
  'How do I start a screening?',
];

const suggestedNakesId = [
  'Pasien mana yang butuh perhatian khusus?',
  'Ringkasan pasien dampingan saya?',
  'Bagaimana cara memulai konsultasi pasien?',
  'Aturan interpretasi skor KPSP & rujukan?',
];

const suggestedNakesEn = [
  'Which patients need priority attention?',
  'Summary of my assigned patients?',
  'How do I start a patient consultation?',
  'KPSP score interpretation & referral rules?',
];

const VISUALIZER_WEIGHTS = [0.45, 0.8, 1, 0.78, 0.5];

export default function RusdiDock({
  currentView,
  activeProfileId,
  userRole,
  onAction,
  hideFloatingTrigger = false,
  openSignal = 0,
}: {
  currentView: string;
  activeProfileId?: string | null;
  userRole?: 'orang_tua' | 'nakes' | 'admin';
  onAction: (action: RusdiAction) => void;
  hideFloatingTrigger?: boolean;
  openSignal?: number;
}) {
  const { language } = useLanguage();
  const isEn = language === 'en';
  const isNakes = userRole === 'nakes';
  const suggested = isNakes
    ? isEn
      ? suggestedNakesEn
      : suggestedNakesId
    : isEn
      ? suggestedEn
      : suggestedId;
  const [enabled, setEnabled] = useState(false);
  const [liveVoiceReady, setLiveVoiceReady] = useState(false);
  const [open, setOpen] = useState(false);
  const [viewportHeight, setViewportHeight] = useState<number | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [waiting, setWaiting] = useState(false);
  const [thinkingSteps, setThinkingSteps] = useState<KinarThinkingStep[]>([]);
  const [error, setError] = useState('');
  const [lastPrompt, setLastPrompt] = useState('');
  const [source, setSource] = useState<{ title: string; content: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Live voice state
  const [liveState, setLiveState] = useState<LiveConnectionState>('idle');
  const [liveToolActivity, setLiveToolActivity] = useState<LiveToolActivity | null>(null);
  const [micMuted, setMicMuted] = useState(false);
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [inputLevel, setInputLevel] = useState(0);
  const [outputLevel, setOutputLevel] = useState(0);
  const [liveUserTranscript, setLiveUserTranscript] = useState('');
  const [liveAssistantTranscript, setLiveAssistantTranscript] = useState('');
  const [liveNotice, setLiveNotice] = useState('');
  const [liveError, setLiveError] = useState('');

  const controller = useRef<AbortController | null>(null);
  const log = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const configController = useRef<AbortController | null>(null);
  const liveSessionRef = useRef<RusdiLiveSession | null>(null);
  const liveModuleRef = useRef<LiveModule | null>(null);
  const currentViewRef = useRef(currentView);
  const activeProfileIdRef = useRef(activeProfileId ?? null);
  const messagesRef = useRef<Message[]>(messages);

  currentViewRef.current = currentView;
  activeProfileIdRef.current = activeProfileId ?? null;
  messagesRef.current = messages;

  const isLiveActive = liveState !== 'idle' && liveState !== 'error';

  const stopLiveSession = useCallback(() => {
    const active = liveSessionRef.current;
    liveSessionRef.current = null;
    if (active) {
      active.stop();
    }
    setLiveState('idle');
    setLiveToolActivity(null);
    setMicMuted(false);
    setSpeakerMuted(false);
    setInputLevel(0);
    setOutputLevel(0);
    setLiveUserTranscript('');
    setLiveAssistantTranscript('');
    setLiveNotice('');
  }, []);

  useEffect(() => {
    const abort = new AbortController();
    configController.current = abort;
    authorizedFetch('/api/rusdi/config', { signal: abort.signal })
      .then((response) => (response.ok ? response.json() : { enabled: false, liveVoiceReady: false }))
      .then((data) => {
        if (!abort.signal.aborted) {
          setEnabled(Boolean(data.enabled));
          setLiveVoiceReady(Boolean(data.liveVoiceReady));
        }
      })
      .catch(() => {});
    return () => {
      abort.abort();
      controller.current?.abort();
      liveSessionRef.current?.stop();
      liveSessionRef.current = null;
    };
  }, []);

  // Pre-warm the lazy Live Voice module when the dock opens so AudioContext stays inside user gesture.
  useEffect(() => {
    if (!open || !liveVoiceReady || liveModuleRef.current) return;
    let active = true;
    void import('../lib/rusdiLive')
      .then((mod) => {
        if (active) liveModuleRef.current = mod;
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open, liveVoiceReady]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (openSignal > 0 && enabled && currentView !== 'KINAR') {
      setOpen(true);
    }
  }, [openSignal, enabled, currentView]);

  // Automatically close the floating dock if user navigates to the dedicated Kinar page
  useEffect(() => {
    if (currentView === 'KINAR' && open) {
      stopLiveSession();
      setOpen(false);
      controller.current?.abort();
      setWaiting(false);
      setThinkingSteps([]);
    }
  }, [currentView, open, stopLiveSession]);

  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight, behavior: 'smooth' });
  }, [messages, waiting, thinkingSteps, source, liveUserTranscript, liveAssistantTranscript, liveState]);

  const close = useCallback(() => {
    stopLiveSession();
    setOpen(false);
    controller.current?.abort();
    setWaiting(false);
    setThinkingSteps([]);
    triggerRef.current?.focus();
  }, [stopLiveSession]);

  useEffect(() => {
    if (!open) return;
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    document.addEventListener('keydown', keydown);
    return () => document.removeEventListener('keydown', keydown);
  }, [open, close]);

  // Track visualViewport height so mobile virtual keyboard & short landscape screens never clip the header/close X
  useEffect(() => {
    if (!open || typeof window === 'undefined' || !window.visualViewport) return;
    const vv = window.visualViewport;
    const update = () => setViewportHeight(Math.round(vv.height));
    update();
    vv.addEventListener('resize', update);
    return () => {
      vv.removeEventListener('resize', update);
      setViewportHeight(null);
    };
  }, [open]);

  const handleTurnCommitted = useCallback((turn: CommittedLiveTurn) => {
    const additions: Message[] = [];
    if (turn.userText) {
      additions.push({
        id: crypto.randomUUID(),
        role: 'user',
        content: turn.userText,
        viaVoice: true,
      });
    }
    if (turn.assistantText) {
      additions.push({
        id: crypto.randomUUID(),
        role: 'assistant',
        content: turn.assistantText,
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
    controller.current?.abort();
    setWaiting(false);
    setThinkingSteps([]);
    setError('');
    setLiveError('');
    setLiveNotice('');
    setSource(null);
    setMicMuted(false);
    setSpeakerMuted(false);
    setLiveState('connecting');

    try {
      const mod = liveModuleRef.current ?? (await import('../lib/rusdiLive'));
      liveModuleRef.current = mod;

      const session = new mod.RusdiLiveSession({
        getCurrentView: () => currentViewRef.current,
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
          setLiveUserTranscript('');
          setLiveAssistantTranscript('');
        },
      });

      liveSessionRef.current = session;
      await session.start();
    } catch (failure) {
      liveSessionRef.current = null;
      setLiveState('idle');
      setLiveError(
        failure instanceof Error
          ? failure.message
          : 'Gagal memuat layanan suara live Kinar. Silakan coba lagi.',
      );
    }
  };

  const toggleMicMute = () => {
    const next = !micMuted;
    setMicMuted(next);
    liveSessionRef.current?.setMicMuted(next);
  };

  const toggleSpeakerMute = () => {
    const next = !speakerMuted;
    setSpeakerMuted(next);
    liveSessionRef.current?.setSpeakerMuted(next);
  };

  const send = async (prompt: string, retry = false) => {
    const message = prompt.trim();
    if (!message || waiting) return;

    // If Live Voice session is active, send typed text directly into the live session
    if (liveSessionRef.current && isLiveActive) {
      setError('');
      setLiveError('');
      setInput('');
      const sent = liveSessionRef.current.sendText(message);
      if (!sent) {
        setLiveError('Sesi suara live belum siap menerima teks. Tunggu sebentar lalu coba lagi.');
      }
      return;
    }

    setError('');
    setLiveError('');
    setSource(null);
    setLastPrompt(message);
    setInput('');
    setWaiting(true);
    setThinkingSteps(createInitialThinkingSteps(isEn));
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    const outgoing: Message = { id: crypto.randomUUID(), role: 'user', content: message };
    const previous = retry && messages.at(-1)?.role === 'user' ? messages.slice(0, -1) : messages;
    const next = [...previous, outgoing];
    setMessages(next);
    try {
      const data = await sendKinarChatMessage<RusdiAction>({
        message,
        currentView,
        activeProfileId,
        history: previous.slice(-6).map((item) => ({
          role: item.role,
          content: item.content.slice(0, 2000),
        })),
        signal: AbortSignal.any([abort.signal, AbortSignal.timeout(15000)]),
        isEn,
        onProgress: (progress) => {
          if (!abort.signal.aborted) {
            setThinkingSteps((prev) => advanceThinkingSteps(prev, progress, isEn));
          }
        },
      });
      if (!abort.signal.aborted) {
        setMessages([
          ...next,
          {
            id: crypto.randomUUID(),
            role: 'assistant',
            content: data.answer,
            sources: data.sources,
            actions: data.actions,
            requestId: data.requestId,
          },
        ]);
      }
    } catch (failure) {
      if (!abort.signal.aborted) {
        setError(failure instanceof Error ? failure.message : 'Koneksi belum berhasil. Silakan coba lagi.');
      }
    } finally {
      if (controller.current === abort) {
        setWaiting(false);
        setThinkingSteps([]);
      }
    }
  };

  const showSource = async (id: string) => {
    try {
      const response = await authorizedFetch(`/api/rusdi/sources/${encodeURIComponent(id)}`);
      if (!response.ok) throw new Error();
      setSource(await response.json());
    } catch {
      setError('Sumber belum dapat dibuka. Silakan coba kembali.');
    }
  };

  const copyMessage = async (message: Message) => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopiedId(message.id);
      window.setTimeout(() => {
        setCopiedId((current) => (current === message.id ? null : current));
      }, 1800);
    } catch {
      /* Clipboard permission unavailable in this browser context. */
    }
  };

  const feedback = async (message: Message, helpful: boolean) => {
    try {
      const response = await authorizedFetch('/api/rusdi/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestId: message.requestId, helpful }),
      });
      if (!response.ok) throw new Error();
      setMessages((previous) =>
        previous.map((item) =>
          item.id === message.id ? { ...item, feedback: 'Terima kasih atas penilaianmu.' } : item,
        ),
      );
    } catch {
      setMessages((previous) =>
        previous.map((item) =>
          item.id === message.id ? { ...item, feedback: 'Penilaian belum tersimpan. Coba lagi nanti.' } : item,
        ),
      );
    }
  };

  const activeLevel =
    liveState === 'speaking' ? outputLevel : micMuted ? 0 : inputLevel;

  const liveStatusTitle =
    liveState === 'connecting'
      ? isEn ? 'Connecting live voice…' : 'Menghubungkan suara live…'
      : liveState === 'reconnecting'
        ? isEn ? 'Reconnecting session…' : 'Menyambung ulang sesi…'
        : liveState === 'searching'
          ? liveToolActivity
            ? getThinkingStepLabel(liveToolActivity.step, liveToolActivity.label, isEn)
            : isEn ? 'Searching verified KINDO data…' : 'Mencari data terverifikasi KINDO…'
          : liveState === 'speaking'
            ? isEn ? 'Kinar is speaking' : 'Kinar sedang berbicara'
            : micMuted
              ? isEn ? 'Microphone muted' : 'Mikrofon dibisukan'
              : isEn ? 'Listening… please speak' : 'Mendengarkan… silakan bicara';

  const liveStatusSub =
    liveState === 'connecting'
      ? isEn ? 'Preparing secure voice connection' : 'Menyiapkan koneksi suara aman'
      : liveState === 'reconnecting'
        ? isEn ? 'Resuming previous conversation' : 'Melanjutkan percakapan sebelumnya'
        : liveState === 'searching'
          ? isEn ? 'Fetching verified guidance' : 'Mengambil jawaban terverifikasi'
          : liveState === 'speaking'
            ? isEn ? 'Speak anytime to interrupt' : 'Bicara kapan saja untuk menyela'
            : micMuted
              ? isEn ? 'Tap mic icon to speak again' : 'Ketuk ikon mikrofon untuk bicara lagi'
              : isEn ? 'Ask about KINDO features & guides' : 'Tanya fitur & panduan KINDO';

  if (!enabled) return null;

  const panelMaxHeightStyle = viewportHeight
    ? { maxHeight: `${Math.max(260, Math.min(640, viewportHeight - 16))}px` }
    : undefined;

  return createPortal(
    <>
      {!hideFloatingTrigger && (
        <button
          ref={triggerRef}
          type="button"
          onClick={() => setOpen(true)}
          aria-label={isEn ? 'Ask Kinar' : 'Tanya Kinar'}
          aria-expanded={open}
          className="fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom,0px))] right-4 z-40 flex min-h-12 items-center gap-2 rounded-full bg-teal-700 px-4 py-3 text-sm font-bold text-white shadow-lg ring-1 ring-white/30 hover:bg-teal-800 lg:bottom-6 lg:right-6 cursor-pointer"
        >
          <Bot className="h-5 w-5" aria-hidden="true" />
          <span>{isEn ? 'Ask Kinar' : 'Tanya Kinar'}</span>
        </button>
      )}

      {open && (
        <>
          {/* Mobile backdrop for bottom sheet UX (KD-2) */}
          <div
            aria-hidden="true"
            onClick={close}
            className="fixed inset-0 z-[105] bg-slate-950/45 backdrop-blur-[1px] sm:hidden"
          />

          <section
            role="dialog"
            aria-modal="false"
            aria-labelledby="rusdi-title"
            style={panelMaxHeightStyle}
            className="fixed inset-x-0 bottom-0 z-[110] flex h-[min(660px,88dvh)] flex-col overflow-hidden rounded-t-3xl border border-teal-800/20 bg-white text-slate-900 shadow-2xl pb-safe dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-[440px] sm:rounded-2xl sm:pb-0"
          >
          <header className="flex items-center justify-between bg-teal-800 px-4 py-3.5 text-white shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="relative rounded-xl bg-white/15 p-2 shrink-0">
                <Bot className="h-6 w-6" aria-hidden="true" />
                {isLiveActive && (
                  <span
                    aria-hidden="true"
                    className="absolute -right-1 -top-1 flex h-3 w-3"
                  >
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-300 opacity-75" />
                    <span className="relative inline-flex h-3 w-3 rounded-full bg-emerald-400 ring-2 ring-teal-800" />
                  </span>
                )}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 id="rusdi-title" className="font-bold truncate">
                    Kinar
                  </h2>
                  {isLiveActive && (
                    <span className="rounded-full bg-emerald-400/20 px-2 py-0.5 text-[11px] font-semibold text-emerald-100 ring-1 ring-emerald-300/40 shrink-0">
                      LIVE
                    </span>
                  )}
                </div>
                <p className="text-xs sm:text-sm text-teal-100 truncate">
                  {isLiveActive
                    ? isNakes
                      ? isEn ? 'Live Voice • Nakes Assistant' : 'Suara Live • Asisten Nakes'
                      : isEn ? 'Live Voice • KINDO Guide' : 'Suara Live • Panduan KINDO'
                    : isNakes
                      ? isEn ? 'KINDO AI Assistant for Nakes' : 'Asisten AI KINDO untuk Nakes'
                      : isEn ? 'KINDO AI Assistant' : 'Asisten AI khusus KINDO'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                aria-label={isEn ? 'Clear conversation' : 'Bersihkan percakapan'}
                disabled={waiting || isLiveActive}
                onClick={() => {
                  setMessages([]);
                  setSource(null);
                  setError('');
                  setLiveError('');
                }}
                className="flex h-11 w-11 items-center justify-center rounded-xl hover:bg-white/10 disabled:opacity-40 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label={isEn ? 'Close Kinar' : 'Tutup Kinar'}
                onClick={close}
                className="flex h-11 w-11 items-center justify-center rounded-xl hover:bg-white/10 cursor-pointer"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          </header>

          <div
            ref={log}
            role="log"
            aria-live="polite"
            aria-label={isEn ? 'Kinar conversation' : 'Percakapan Kinar'}
            className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-slate-50/75 p-4 dark:bg-slate-950/35"
          >
            <div className="rounded-2xl rounded-tl-sm border border-teal-200/80 bg-white p-3.5 shadow-xs dark:border-teal-900/60 dark:bg-slate-800/90">
              <div className="mb-2 flex items-center gap-2">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-teal-50 text-teal-700 ring-1 ring-teal-200/80 dark:bg-teal-950/80 dark:text-teal-300 dark:ring-teal-800/70">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span className="text-xs font-bold tracking-wide text-teal-800 dark:text-teal-200">
                  {isEn ? 'Kinar AI Assistant' : 'Asisten AI Kinar'}
                </span>
              </div>
              <ChatRichText
                content={
                  isNakes
                    ? liveVoiceReady
                      ? isEn
                        ? 'Hi! I am **Kinar**, KINDO’s AI assistant for **Healthcare Workers**. Ask via **text** or **live voice** about assigned patient data & full details (WHO anthropometry, KPSP, immunization, SOAP notes, appointments), priority cases, SIP verification, or SDIDTK guidelines.\n\n> **Info:** Please do not share account passwords here.'
                        : 'Halo! Aku **Kinar**, asisten AI KINDO untuk **Tenaga Kesehatan**. Kamu bisa bertanya lewat **teks** maupun **suara live** seputar data & detail pasien dampingan (antropometri WHO, KPSP, imunisasi, catatan SOAP, janji temu), prioritas kasus, verifikasi SIP, hingga protokol SDIDTK.\n\n> **Info:** Demi keamanan akun, jangan kirim kata sandi di sini ya.'
                      : isEn
                        ? 'Hi! I am **Kinar**, KINDO’s AI assistant for **Healthcare Workers**. Ask about assigned patient data & full details (WHO anthropometry, KPSP, immunization, SOAP notes, appointments), priority cases, SIP verification, or SDIDTK guidelines.\n\n> **Info:** Please do not share account passwords here.'
                        : 'Halo! Aku **Kinar**, asisten AI KINDO untuk **Tenaga Kesehatan**. Kamu bisa bertanya seputar data & detail pasien dampingan (antropometri WHO, KPSP, imunisasi, catatan SOAP, janji temu), prioritas kasus, verifikasi SIP, hingga protokol SDIDTK.\n\n> **Info:** Demi keamanan akun, jangan kirim kata sandi di sini ya.'
                    : liveVoiceReady
                      ? isEn
                        ? 'Hi! I am **Kinar**, KINDO’s AI assistant. Ask via **text** or **live voice** about your child’s screening history, next schedule, KPSP results, or how to use KINDO.\n\n> **Info:** Please do not share account passwords here.'
                        : 'Halo! Aku **Kinar**, asisten AI KINDO. Kamu bisa bertanya lewat **teks** maupun **suara live** seputar riwayat & jadwal skrining anakmu, hasil KPSP, hingga cara memakai fitur KINDO.\n\n> **Info:** Demi keamanan akun, jangan kirim kata sandi di sini ya.'
                      : isEn
                        ? 'Hi! I am **Kinar**, KINDO’s AI assistant. Ask about your child’s screening history, next schedule, KPSP results, or how to use KINDO.\n\n> **Info:** Please do not share account passwords here.'
                        : 'Halo! Aku **Kinar**, asisten AI KINDO. Kamu bisa bertanya seputar riwayat & jadwal skrining anakmu, hasil KPSP, hingga cara memakai fitur KINDO.\n\n> **Info:** Demi keamanan akun, jangan kirim kata sandi di sini ya.'
                }
              />
            </div>

            {!messages.length && !isLiveActive && (
              <div className="space-y-2.5">
                {liveVoiceReady && (
                  <button
                    type="button"
                    onClick={() => void startLiveSession()}
                    className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-3.5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-teal-800 cursor-pointer"
                  >
                    <AudioLines className="h-4 w-4" aria-hidden="true" />
                    <span>{isEn ? 'Start Live Voice with Kinar' : 'Mulai Bicara Live dengan Kinar'}</span>
                  </button>
                )}
                <div className="flex flex-wrap gap-2">
                  {suggested.map((prompt) => (
                    <button
                      type="button"
                      key={prompt}
                      onClick={() => void send(prompt)}
                      className="min-h-11 rounded-xl border border-teal-200 bg-white px-3 py-2 text-left text-xs sm:text-sm font-medium text-teal-800 shadow-2xs transition-colors hover:border-teal-300 hover:bg-teal-50 dark:border-teal-800 dark:bg-slate-800/80 dark:text-teal-200 dark:hover:bg-teal-950 cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((message) => (
              <article
                key={message.id}
                className={
                  message.role === 'user'
                    ? 'ml-10 rounded-2xl rounded-tr-sm bg-teal-700 px-3.5 py-2.5 text-white shadow-xs'
                    : 'mr-1 rounded-2xl rounded-tl-sm border border-slate-200/90 bg-white p-3.5 shadow-xs dark:border-slate-700/80 dark:bg-slate-800/90'
                }
              >
                {message.role === 'user' ? (
                  <>
                    {message.viaVoice && (
                      <div className="mb-1 inline-flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-medium text-teal-50">
                        <AudioLines className="h-3 w-3" aria-hidden="true" />
                        <span>{isEn ? 'Live Voice' : 'Suara Live'}</span>
                      </div>
                    )}
                    <p className="whitespace-pre-wrap break-words text-[14px] sm:text-[14.5px] leading-relaxed">
                      {message.content}
                    </p>
                  </>
                ) : (
                  <>
                    <div className="mb-2 flex items-center justify-between gap-2 border-b border-slate-100 pb-1.5 dark:border-slate-700/70">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-teal-600/10 text-teal-700 dark:bg-teal-400/15 dark:text-teal-300 shrink-0">
                          <Bot className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                          Kinar
                        </span>
                        {message.viaVoice && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2 py-0.5 text-[10.5px] font-semibold text-teal-700 ring-1 ring-teal-200/80 dark:bg-teal-950/70 dark:text-teal-300 dark:ring-teal-800/70">
                            <AudioLines className="h-2.5 w-2.5" aria-hidden="true" />
                            {isEn ? 'Live Voice' : 'Suara Live'}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => void copyMessage(message)}
                        aria-label={isEn ? 'Copy response' : 'Salin jawaban'}
                        title={isEn ? 'Copy response' : 'Salin jawaban'}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-700/70 dark:hover:text-slate-100 cursor-pointer"
                      >
                        {copiedId === message.id ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                            <span className="text-emerald-700 dark:text-emerald-300">
                              {isEn ? 'Copied' : 'Tersalin'}
                            </span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{isEn ? 'Copy' : 'Salin'}</span>
                          </>
                        )}
                      </button>
                    </div>

                    <ChatRichText content={message.content} />

                    {!!message.sources?.length && (
                      <div className="mt-3 border-t border-slate-100 pt-2.5 dark:border-slate-700/70">
                        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                          {isEn ? 'References' : 'Sumber Panduan'}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {message.sources.map((item) => (
                            <button
                              type="button"
                              key={item.id}
                              onClick={() => void showSource(item.id)}
                              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-teal-200/80 bg-teal-50/70 px-2.5 py-1 text-left text-xs font-medium text-teal-800 transition-colors hover:bg-teal-100/80 dark:border-teal-800/70 dark:bg-teal-950/50 dark:text-teal-200 dark:hover:bg-teal-900/60 cursor-pointer"
                            >
                              <BookOpen className="h-3.5 w-3.5 shrink-0 text-teal-600 dark:text-teal-400" aria-hidden="true" />
                              <span className="line-clamp-1">{item.title}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {!!message.actions?.length && (
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        {message.actions.map((action) => (
                          <button
                            type="button"
                            key={action.id}
                            onClick={() => {
                              close();
                              onAction(action.id);
                            }}
                            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white shadow-2xs transition-colors hover:bg-teal-800 cursor-pointer"
                          >
                            <span>{action.label}</span>
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        ))}
                      </div>
                    )}

                    {message.requestId && (
                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-1.5 dark:border-slate-700/70">
                        <span className="text-[11px] text-slate-400 dark:text-slate-500">
                          {message.feedback ? (
                            <span role="status" className="font-medium text-teal-700 dark:text-teal-300">
                              {message.feedback}
                            </span>
                          ) : isEn ? (
                            'Was this helpful?'
                          ) : (
                            'Jawaban ini membantu?'
                          )}
                        </span>
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            aria-label="Jawaban membantu"
                            onClick={() => void feedback(message, true)}
                            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-teal-50 hover:text-teal-700 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-teal-300 cursor-pointer"
                          >
                            <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            aria-label="Jawaban kurang membantu"
                            onClick={() => void feedback(message, false)}
                            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-700 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-rose-300 cursor-pointer"
                          >
                            <ThumbsDown className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </article>
            ))}

            {/* Live streaming transcripts while speaking */}
            {liveUserTranscript && (
              <article className="ml-10 rounded-2xl rounded-tr-sm border border-teal-500/40 bg-teal-700/85 px-3.5 py-2.5 text-white">
                <div className="mb-1 inline-flex items-center gap-1 text-[11px] font-medium text-teal-100">
                  <Mic className="h-3 w-3 animate-pulse" aria-hidden="true" />
                  Kamu (Live)…
                </div>
                <p className="whitespace-pre-wrap break-words text-[14px] sm:text-[14.5px] leading-relaxed">
                  {liveUserTranscript}
                </p>
              </article>
            )}

            {liveAssistantTranscript && (
              <article className="mr-1 rounded-2xl rounded-tl-sm border border-teal-300/70 bg-teal-50/75 p-3.5 shadow-xs dark:border-teal-800 dark:bg-teal-950/40">
                <div className="mb-1.5 inline-flex items-center gap-1.5 text-[11px] font-semibold text-teal-700 dark:text-teal-300">
                  <AudioLines className="h-3.5 w-3.5 animate-pulse" aria-hidden="true" />
                  Kinar (Live)…
                </div>
                <ChatRichText content={liveAssistantTranscript} />
              </article>
            )}

            {waiting && (
              <KinarThinkingIndicator steps={thinkingSteps} isEn={isEn} compact />
            )}

            {source && (
              <aside className="rounded-2xl border border-teal-300/90 bg-white p-3.5 text-sm shadow-sm dark:border-teal-800 dark:bg-slate-800/95">
                <div className="mb-2 flex items-start justify-between gap-2 border-b border-slate-100 pb-2 dark:border-slate-700/70">
                  <div className="flex items-center gap-2 min-w-0">
                    <BookOpen className="h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" aria-hidden="true" />
                    <h3 className="font-bold text-slate-900 dark:text-white leading-snug">
                      {source.title}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSource(null)}
                    aria-label="Tutup sumber"
                    className="flex h-9 w-9 -mt-1 -mr-1 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-700 cursor-pointer"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
                <ChatRichText content={source.content} compact />
              </aside>
            )}

            {liveError && (
              <div
                role="alert"
                className="rounded-xl bg-amber-50 border border-amber-200 dark:border-amber-800/60 p-3.5 text-sm text-amber-900 dark:bg-amber-950/70 dark:text-amber-200 space-y-2"
              >
                <p>{liveError}</p>
                <div className="flex flex-wrap items-center gap-2">
                  {liveVoiceReady && (
                    <button
                      type="button"
                      onClick={() => void startLiveSession()}
                      className="min-h-11 px-3 rounded-lg bg-amber-100 dark:bg-amber-900/60 font-semibold text-xs sm:text-sm cursor-pointer"
                    >
                      {isEn ? 'Retry live voice' : 'Coba suara live lagi'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setLiveError('');
                      inputRef.current?.focus();
                    }}
                    className="min-h-11 px-3 rounded-lg bg-teal-700 text-white font-semibold text-xs sm:text-sm cursor-pointer"
                  >
                    {isEn ? 'Continue with Text' : 'Lanjut Ketik Teks'}
                  </button>
                </div>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200"
              >
                <p>{error}</p>
                {lastPrompt && (
                  <button
                    onClick={() => void send(lastPrompt, true)}
                    disabled={waiting}
                    className="min-h-11 font-semibold underline"
                  >
                    Coba lagi
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Active Gemini Live Voice Control Panel */}
          {isLiveActive && (
            <div
              role="region"
              aria-label="Kontrol suara live Kinar"
              className="border-t border-teal-200/80 bg-gradient-to-b from-teal-50/90 to-white px-3.5 py-3 dark:border-teal-900/60 dark:from-teal-950/60 dark:to-slate-900"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  {/* Real-time Audio Level Equalizer */}
                  <div
                    aria-hidden="true"
                    className="flex h-11 w-11 shrink-0 items-center justify-center gap-0.5 rounded-xl bg-teal-700/10 px-2 dark:bg-teal-400/15"
                  >
                    {liveState === 'connecting' ||
                    liveState === 'reconnecting' ||
                    liveState === 'searching' ? (
                      <Loader2 className="h-5 w-5 animate-spin text-teal-700 dark:text-teal-300" />
                    ) : (
                      VISUALIZER_WEIGHTS.map((weight, idx) => {
                        const heightPx = Math.max(
                          5,
                          Math.round(6 + activeLevel * weight * 24),
                        );
                        return (
                          <span
                            key={idx}
                            style={{ height: `${heightPx}px` }}
                            className={`w-1 rounded-full transition-[height] duration-75 ${
                              liveState === 'speaking'
                                ? 'bg-emerald-600 dark:bg-emerald-400'
                                : micMuted
                                  ? 'bg-slate-400 dark:bg-slate-600'
                                  : 'bg-teal-700 dark:bg-teal-300'
                            }`}
                          />
                        );
                      })
                    )}
                  </div>

                  <div className="min-w-0">
                    <p
                      role="status"
                      className="truncate text-sm font-bold text-slate-900 dark:text-white"
                    >
                      {liveStatusTitle}
                    </p>
                    <p className="truncate text-xs text-slate-600 dark:text-slate-300">
                      {liveNotice || liveStatusSub}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={toggleMicMute}
                    aria-label={micMuted ? 'Aktifkan mikrofon' : 'Bisukan mikrofon'}
                    aria-pressed={micMuted}
                    title={micMuted ? 'Aktifkan mikrofon' : 'Bisukan mikrofon'}
                    className={`flex h-11 w-11 items-center justify-center rounded-xl transition-colors ${
                      micMuted
                        ? 'bg-amber-100 text-amber-800 hover:bg-amber-200 dark:bg-amber-900/50 dark:text-amber-200'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {micMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                  </button>

                  <button
                    type="button"
                    onClick={toggleSpeakerMute}
                    aria-label={speakerMuted ? 'Aktifkan suara Kinar' : 'Bisukan suara Kinar'}
                    aria-pressed={speakerMuted}
                    title={speakerMuted ? 'Aktifkan suara Kinar' : 'Bisukan suara Kinar'}
                    className={`flex h-11 w-11 items-center justify-center rounded-xl transition-colors ${
                      speakerMuted
                        ? 'bg-amber-100 text-amber-800 hover:bg-amber-200 dark:bg-amber-900/50 dark:text-amber-200'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {speakerMuted ? (
                      <VolumeX className="h-4 w-4" />
                    ) : (
                      <Volume2 className="h-4 w-4" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={stopLiveSession}
                    aria-label="Akhiri percakapan suara live"
                    title="Akhiri suara live"
                    className="flex h-11 w-11 items-center justify-center rounded-xl bg-rose-600 text-white hover:bg-rose-700"
                  >
                    <PhoneOff className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          )}

          <form
            onSubmit={(event) => {
              event.preventDefault();
              void send(input);
            }}
            className="border-t border-slate-200 p-3 dark:border-slate-700 shrink-0"
          >
            <div className="flex items-end gap-2">
              <textarea
                ref={inputRef}
                value={input}
                onChange={(event) => setInput(event.target.value)}
                maxLength={2000}
                rows={2}
                aria-label={isEn ? 'Question for Kinar' : 'Pertanyaan untuk Kinar'}
                placeholder={
                  isLiveActive
                    ? isEn ? 'Speak directly or type to live session…' : 'Bicara langsung atau ketik pesan ke sesi live…'
                    : isEn ? 'Ask about KINDO…' : 'Tanya seputar KINDO…'
                }
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault();
                    void send(input);
                  }
                }}
                className="min-h-12 max-h-28 flex-1 resize-none rounded-xl border border-slate-300 bg-transparent p-3 text-base outline-none focus:border-teal-600 dark:border-slate-600"
              />
              {liveVoiceReady && !isLiveActive && (
                <button
                  type="button"
                  onClick={() => void startLiveSession()}
                  disabled={waiting}
                  aria-label={isEn ? 'Start live voice with Kinar' : 'Mulai percakapan suara live dengan Kinar'}
                  title={isEn ? 'Live Voice with Kinar' : 'Bicara Live dengan Kinar'}
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-teal-700 text-teal-700 hover:bg-teal-50 disabled:opacity-40 dark:border-teal-500 dark:text-teal-300 dark:hover:bg-teal-950 cursor-pointer"
                >
                  <AudioLines className="h-5 w-5" aria-hidden="true" />
                </button>
              )}
              <button
                type="submit"
                aria-label={isEn ? 'Send question' : 'Kirim pertanyaan'}
                disabled={waiting || !input.trim()}
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-teal-700 text-white disabled:opacity-40 cursor-pointer"
              >
                <Send className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
              <span>
                {isNakes
                  ? isLiveActive
                    ? isEn
                      ? 'KINDO Live Voice for Nakes. Use headset. Not a substitute for clinical judgment.'
                      : 'Suara Live KINDO untuk Nakes. Gunakan headset. Bukan pengganti penilaian klinis.'
                    : isEn
                      ? 'KINDO reference assistant — not a substitute for clinical judgment.'
                      : 'Asisten referensi KINDO untuk Nakes — bukan pengganti penilaian klinis.'
                  : isLiveActive
                    ? isEn
                      ? 'KINDO Live Voice. Use headset for best quality. Not for medical diagnosis.'
                      : 'Suara Live KINDO. Gunakan headset. Bukan diagnosis medis.'
                    : isEn
                      ? 'KINDO assistant — not a medical diagnosis. Consult health workers.'
                      : 'Panduan KINDO — bukan diagnosis medis. Konsultasi melalui nakes.'}
              </span>
              <a
                href="tel:119"
                className="min-h-11 -my-2 px-2 inline-flex items-center gap-1 font-bold text-rose-700 dark:text-rose-300 hover:underline shrink-0"
              >
                <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isEn ? 'Emergency 119' : 'Darurat 119'}</span>
              </a>
            </div>
          </form>
          </section>
        </>
      )}
    </>,
    document.body,
  );
}
