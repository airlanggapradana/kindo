import { GoogleGenAI, Modality } from '@google/genai';
import type { LiveServerMessage, Session } from '@google/genai';
import { authorizedFetch } from './api';
import type { RusdiAction } from '../components/RusdiDock';

export type LiveConnectionState =
  | 'idle'
  | 'connecting'
  | 'listening'
  | 'searching'
  | 'speaking'
  | 'reconnecting'
  | 'error';

export interface LiveSource {
  id: string;
  title: string;
}

export interface LiveActionItem {
  id: RusdiAction;
  label: string;
}

export interface CommittedLiveTurn {
  userText: string;
  assistantText: string;
  sources: LiveSource[];
  actions: LiveActionItem[];
  requestId?: string;
}

export interface LiveToolActivity {
  step: 'live_child_data' | 'live_nakes_patients' | 'live_kpsp_info' | 'live_knowledge_lookup';
  label: string;
}

export interface RusdiLiveCallbacks {
  getCurrentView: () => string;
  getActiveProfileId?: () => string | null | undefined;
  getRecentHistory: () => { role: 'user' | 'assistant'; content: string }[];
  onStateChange: (state: LiveConnectionState) => void;
  onToolActivity?: (activity: LiveToolActivity | null) => void;
  onInputLevel: (level: number) => void;
  onOutputLevel: (level: number) => void;
  onUserTranscript: (text: string) => void;
  onAssistantTranscript: (text: string) => void;
  onTurnCommitted: (turn: CommittedLiveTurn) => void;
  onNotice: (message: string) => void;
  onError: (message: string) => void;
  onClosed: () => void;
}

interface LiveTokenResponse {
  token: string;
  model: string;
  apiVersion: 'v1alpha' | 'v1beta';
  voiceName: string;
  expiresAt: string;
  knowledgeVersion: string;
}

interface LiveToolResponsePayload {
  requestId?: string;
  mode?: string;
  answer?: string;
  documents?: { id: string; title: string; content: string }[];
  sources?: LiveSource[];
  actions?: LiveActionItem[];
  ruleGuidance?: string;
}

const TARGET_INPUT_RATE = 16000;
const OUTPUT_SAMPLE_RATE = 24000;
const CHUNK_SAMPLES = 1600; // 100ms at 16kHz

const PCM_CAPTURE_WORKLET_CODE = `
class RusdiPcmCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.targetRate = ${TARGET_INPUT_RATE};
    this.chunkSamples = ${CHUNK_SAMPLES};
    this.ratio = sampleRate / this.targetRate;
    this.phase = 0;
    this.prevSample = 0;
    this.outBuffer = new Int16Array(this.chunkSamples);
    this.outOffset = 0;
    this.energySum = 0;
  }

  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (!channel || channel.length === 0) return true;

    if (Math.abs(this.ratio - 1) < 0.001) {
      for (let i = 0; i < channel.length; i++) {
        this.pushSample(channel[i]);
      }
      return true;
    }

    const len = channel.length;
    while (this.phase < len) {
      const idx = Math.floor(this.phase);
      const frac = this.phase - idx;
      const s0 = idx === 0 ? this.prevSample : channel[idx - 1];
      const s1 = channel[idx];
      const sample = s0 + (s1 - s0) * frac;
      this.pushSample(sample);
      this.phase += this.ratio;
    }
    this.phase -= len;
    this.prevSample = channel[len - 1];
    return true;
  }

  pushSample(sample) {
    const clamped = Math.max(-1, Math.min(1, sample));
    this.energySum += clamped * clamped;
    this.outBuffer[this.outOffset++] = clamped < 0 ? Math.round(clamped * 32768) : Math.round(clamped * 32767);
    if (this.outOffset >= this.chunkSamples) {
      const rms = Math.sqrt(this.energySum / this.chunkSamples);
      const payload = this.outBuffer;
      this.outBuffer = new Int16Array(this.chunkSamples);
      this.outOffset = 0;
      this.energySum = 0;
      this.port.postMessage({ pcm: payload.buffer, rms }, [payload.buffer]);
    }
  }
}
registerProcessor('rusdi-pcm-capture', RusdiPcmCaptureProcessor);
`;

function bytesToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToFloat32Pcm16(base64: string): Float32Array<ArrayBuffer> {
  const binary = atob(base64);
  const byteLength = binary.length;
  const bytes = new Uint8Array(byteLength);
  for (let i = 0; i < byteLength; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const sampleCount = Math.floor(byteLength / 2);
  const view = new DataView(bytes.buffer, bytes.byteOffset, sampleCount * 2);
  const float32 = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    float32[i] = view.getInt16(i * 2, true) / 32768;
  }
  return float32;
}

function appendTranscriptChunk(current: string, incoming: string): string {
  if (!incoming) return current;
  if (!current) return incoming;
  if (incoming.startsWith(current)) return incoming;
  const needsSpace =
    !/[\s\n]$/.test(current) &&
    !/^[\s\n.,!?;:)\]}]/.test(incoming);
  return needsSpace ? `${current} ${incoming}` : `${current}${incoming}`;
}

function describeMicError(error: unknown): string {
  const name = (error as { name?: string })?.name || '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return 'Izin mikrofon ditolak. Aktifkan izin mikrofon di browser untuk berbicara langsung dengan Kinar.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'Mikrofon tidak ditemukan di perangkat ini. Pastikan mikrofon terhubung lalu coba lagi.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Mikrofon sedang digunakan oleh aplikasi lain. Tutup aplikasi tersebut lalu coba kembali.';
  }
  if (name === 'SecurityError') {
    return 'Akses mikrofon memerlukan koneksi HTTPS yang aman atau localhost.';
  }
  return error instanceof Error
    ? error.message
    : 'Gagal mengakses mikrofon perangkat. Silakan coba lagi.';
}

function describeLiveToolActivity(name: string): LiveToolActivity {
  switch (name) {
    case 'get_nakes_patients_data':
      return {
        step: 'live_nakes_patients',
        label: 'Mengakses ringkasan pasien dampingan & prioritas KPSP…',
      };
    case 'get_my_child_screening_data':
      return {
        step: 'live_child_data',
        label: 'Mengakses profil anak & riwayat skrining KPSP…',
      };
    case 'get_kpsp_questionnaire_info':
      return {
        step: 'live_kpsp_info',
        label: 'Memeriksa data formulir & alat skrining KPSP…',
      };
    case 'lookup_rusdi_knowledge':
    default:
      return {
        step: 'live_knowledge_lookup',
        label: 'Mencari jawaban di basis pengetahuan KINDO…',
      };
  }
}

export class RusdiLiveSession {
  private readonly callbacks: RusdiLiveCallbacks;
  private state: LiveConnectionState = 'idle';
  private closed = false;
  private micMuted = false;
  private speakerMuted = false;
  private sessionReady = false;
  private reconnecting = false;
  private goAwayPending = false;
  private reconnectAttempts = 0;

  private session: Session | null = null;
  private resumptionHandle: string | null = null;
  private connectAbort: AbortController | null = null;
  private activeToolControllers = new Map<string, AbortController>();
  private cancelledToolIds = new Set<string>();

  private mediaStream: MediaStream | null = null;
  private inputCtx: AudioContext | null = null;
  private inputSource: MediaStreamAudioSourceNode | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private fallbackProcessor: ScriptProcessorNode | null = null;
  private silentSink: GainNode | null = null;

  private outputCtx: AudioContext | null = null;
  private outputGain: GainNode | null = null;
  private outputAnalyser: AnalyserNode | null = null;
  private activeSources = new Set<AudioBufferSourceNode>();
  private nextPlayTime = 0;
  private meterRafId: number | null = null;

  private pendingUserText = '';
  private pendingInterimUserText = '';
  private pendingAssistantText = '';
  private turnSources: LiveSource[] = [];
  private turnActions: LiveActionItem[] = [];
  private turnRequestId: string | undefined;

  constructor(callbacks: RusdiLiveCallbacks) {
    this.callbacks = callbacks;
  }

  private setState(next: LiveConnectionState) {
    if (this.closed && next !== 'idle') return;
    if (this.state !== next) {
      this.state = next;
      this.callbacks.onStateChange(next);
    }
  }

  async start(): Promise<void> {
    if (this.closed) return;
    if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      this.fail('Browser ini belum mendukung fitur suara live. Gunakan Chrome, Edge, atau Safari terbaru.');
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      this.fail('AudioContext tidak tersedia pada browser ini.');
      return;
    }

    this.setState('connecting');

    try {
      // Create and resume audio contexts synchronously inside the user gesture stack.
      this.inputCtx = new AudioCtx({ sampleRate: TARGET_INPUT_RATE });
      this.outputCtx = new AudioCtx({ sampleRate: OUTPUT_SAMPLE_RATE });
      this.outputGain = this.outputCtx.createGain();
      this.outputGain.gain.value = this.speakerMuted ? 0 : 1;
      this.outputAnalyser = this.outputCtx.createAnalyser();
      this.outputAnalyser.fftSize = 256;
      this.outputGain.connect(this.outputAnalyser);
      this.outputAnalyser.connect(this.outputCtx.destination);

      await Promise.all([
        this.inputCtx.state === 'suspended' ? this.inputCtx.resume() : Promise.resolve(),
        this.outputCtx.state === 'suspended' ? this.outputCtx.resume() : Promise.resolve(),
      ]);
    } catch {
      this.fail('Gagal menginisialisasi sistem audio browser.');
      return;
    }

    try {
      this.mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch (error) {
      this.fail(describeMicError(error));
      return;
    }

    if (this.closed) {
      this.cleanup();
      return;
    }

    try {
      await this.setupMicPipeline();
      await this.connectToGemini(false);
    } catch (error) {
      if (!this.closed) {
        this.fail(
          error instanceof Error
            ? error.message
            : 'Gagal memulai sesi suara live Kinar. Silakan coba lagi.',
        );
      }
    }
  }

  private async setupMicPipeline(): Promise<void> {
    if (!this.inputCtx || !this.mediaStream) return;
    this.inputSource = this.inputCtx.createMediaStreamSource(this.mediaStream);
    this.silentSink = this.inputCtx.createGain();
    this.silentSink.gain.value = 0;
    this.silentSink.connect(this.inputCtx.destination);

    if (this.inputCtx.audioWorklet) {
      const blob = new Blob([PCM_CAPTURE_WORKLET_CODE], { type: 'application/javascript' });
      const workletUrl = URL.createObjectURL(blob);
      try {
        await this.inputCtx.audioWorklet.addModule(workletUrl);
      } finally {
        URL.revokeObjectURL(workletUrl);
      }
      if (this.closed || !this.inputCtx || !this.inputSource || !this.silentSink) return;

      this.workletNode = new AudioWorkletNode(this.inputCtx, 'rusdi-pcm-capture', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        channelCount: 1,
      });
      this.workletNode.port.onmessage = (event: MessageEvent<{ pcm: ArrayBuffer; rms: number }>) => {
        if (this.closed || this.micMuted) {
          this.callbacks.onInputLevel(0);
          return;
        }
        const level = Math.min(1, event.data.rms * 4.5);
        this.callbacks.onInputLevel(level);
        this.sendAudioChunk(event.data.pcm);
      };
      this.inputSource.connect(this.workletNode);
      this.workletNode.connect(this.silentSink);
      return;
    }

    // Fallback for browsers without AudioWorklet
    const processor = this.inputCtx.createScriptProcessor(2048, 1, 1);
    const ratio = this.inputCtx.sampleRate / TARGET_INPUT_RATE;
    let phase = 0;
    let prevSample = 0;
    let accum = new Int16Array(CHUNK_SAMPLES);
    let offset = 0;
    let energySum = 0;

    processor.onaudioprocess = (event: AudioProcessingEvent) => {
      if (this.closed || this.micMuted) {
        this.callbacks.onInputLevel(0);
        return;
      }
      const channel = event.inputBuffer.getChannelData(0);
      const push = (sample: number) => {
        const clamped = Math.max(-1, Math.min(1, sample));
        energySum += clamped * clamped;
        accum[offset++] = clamped < 0 ? Math.round(clamped * 32768) : Math.round(clamped * 32767);
        if (offset >= CHUNK_SAMPLES) {
          const rms = Math.sqrt(energySum / CHUNK_SAMPLES);
          this.callbacks.onInputLevel(Math.min(1, rms * 4.5));
          const buf = accum.buffer;
          accum = new Int16Array(CHUNK_SAMPLES);
          offset = 0;
          energySum = 0;
          this.sendAudioChunk(buf);
        }
      };

      if (Math.abs(ratio - 1) < 0.001) {
        for (let i = 0; i < channel.length; i++) push(channel[i]);
      } else {
        while (phase < channel.length) {
          const idx = Math.floor(phase);
          const frac = phase - idx;
          const s0 = idx === 0 ? prevSample : channel[idx - 1];
          const s1 = channel[idx];
          push(s0 + (s1 - s0) * frac);
          phase += ratio;
        }
        phase -= channel.length;
        prevSample = channel[channel.length - 1];
      }
    };
    this.fallbackProcessor = processor;
    this.inputSource.connect(processor);
    processor.connect(this.silentSink);
  }

  private async requestEphemeralToken(resumptionHandle?: string): Promise<LiveTokenResponse> {
    this.connectAbort?.abort();
    const abort = new AbortController();
    this.connectAbort = abort;

    const activeProfileId = this.callbacks.getActiveProfileId?.();
    const body: Record<string, string> = {
      currentView: this.callbacks.getCurrentView(),
    };
    if (activeProfileId) {
      body.activeProfileId = activeProfileId;
    }
    if (resumptionHandle) {
      body.resumptionHandle = resumptionHandle;
    }

    const response = await authorizedFetch('/api/rusdi/live/token', {
      method: 'POST',
      signal: AbortSignal.any([abort.signal, AbortSignal.timeout(15000)]),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 429) {
        throw new Error(
          payload.error ||
            'Batas penggunaan suara live tercapai. Silakan coba lagi nanti atau lanjutkan lewat chat teks.',
        );
      }
      throw new Error(
        payload.error || 'Sesi suara live Kinar belum dapat dimulai. Silakan coba lagi.',
      );
    }
    return payload as LiveTokenResponse;
  }

  private async connectToGemini(isReconnect: boolean): Promise<void> {
    if (this.closed) return;
    this.sessionReady = false;
    this.reconnecting = isReconnect;
    this.setState(isReconnect ? 'reconnecting' : 'connecting');

    const tokenData = await this.requestEphemeralToken(
      isReconnect && this.resumptionHandle ? this.resumptionHandle : undefined,
    );
    if (this.closed) return;

    const ai = new GoogleGenAI({
      apiKey: tokenData.token,
      httpOptions: { apiVersion: tokenData.apiVersion },
    });

    const currentSocketRef: { session: Session | null } = { session: null };
    const session = await ai.live.connect({
      model: tokenData.model,
      config: {
        responseModalities: [Modality.AUDIO],
        ...(isReconnect && this.resumptionHandle
          ? { sessionResumption: { handle: this.resumptionHandle } }
          : {}),
      },
      callbacks: {
        onopen: () => {
          // Wait for setupComplete (resolved by ai.live.connect) before streaming audio.
        },
        onmessage: (message: LiveServerMessage) => {
          if (this.closed || this.session !== currentSocketRef.session) return;
          this.handleServerMessage(message);
        },
        onerror: () => {
          if (this.closed || this.session !== currentSocketRef.session) return;
          if (!this.reconnecting) {
            this.callbacks.onNotice('Koneksi suara live mengalami gangguan.');
          }
        },
        onclose: (event: CloseEvent) => {
          if (this.closed || this.session !== currentSocketRef.session) return;
          this.sessionReady = false;
          this.session = null;
          this.handleUnexpectedClose(event);
        },
      },
    });

    currentSocketRef.session = session;
    if (this.closed) {
      try {
        session.close();
      } catch {}
      return;
    }

    this.session = session;
    this.sessionReady = true;
    this.reconnecting = false;
    this.goAwayPending = false;
    this.reconnectAttempts = 0;
    this.callbacks.onNotice('');
    this.setState(this.activeSources.size > 0 ? 'speaking' : 'listening');
  }

  private handleUnexpectedClose(event: CloseEvent) {
    if (this.closed) return;
    this.commitPendingTurn();
    this.stopPlayback();

    const canResume = Boolean(this.resumptionHandle) && this.reconnectAttempts < 2 && event.code !== 1000;
    if (canResume) {
      this.reconnectAttempts += 1;
      this.callbacks.onNotice('Menyambung ulang sesi suara live…');
      void this.connectToGemini(true).catch((error) => {
        if (!this.closed) {
          this.fail(
            error instanceof Error
              ? error.message
              : 'Koneksi suara live terputus. Silakan mulai ulang atau gunakan chat teks.',
          );
        }
      });
      return;
    }

    if (event.code === 1000) {
      this.stop();
      return;
    }

    this.fail('Koneksi suara live terputus. Silakan mulai kembali atau lanjutkan lewat chat teks.');
  }

  private sendAudioChunk(pcmBuffer: ArrayBuffer) {
    if (!this.session || !this.sessionReady || this.micMuted || this.reconnecting || this.closed) {
      return;
    }
    try {
      const base64 = bytesToBase64(new Uint8Array(pcmBuffer));
      this.session.sendRealtimeInput({
        audio: {
          data: base64,
          mimeType: `audio/pcm;rate=${TARGET_INPUT_RATE}`,
        },
      });
    } catch {
      // Ignore transient send errors when socket is closing; onclose handles recovery.
    }
  }

  sendText(text: string): boolean {
    const trimmed = text.trim();
    if (!trimmed || !this.session || !this.sessionReady || this.closed) return false;
    try {
      this.pendingUserText = appendTranscriptChunk(this.pendingUserText, trimmed);
      this.pendingInterimUserText = '';
      this.callbacks.onUserTranscript(this.pendingUserText.trim());
      this.session.sendRealtimeInput({ text: trimmed });
      return true;
    } catch {
      return false;
    }
  }

  setMicMuted(muted: boolean) {
    if (this.closed || this.micMuted === muted) return;
    this.micMuted = muted;
    if (this.mediaStream) {
      for (const track of this.mediaStream.getAudioTracks()) {
        track.enabled = !muted;
      }
    }
    if (muted) {
      this.callbacks.onInputLevel(0);
      if (this.session && this.sessionReady) {
        try {
          this.session.sendRealtimeInput({ audioStreamEnd: true });
        } catch {}
      }
    }
  }

  setSpeakerMuted(muted: boolean) {
    this.speakerMuted = muted;
    if (this.outputGain && this.outputCtx) {
      this.outputGain.gain.setValueAtTime(muted ? 0 : 1, this.outputCtx.currentTime);
    }
    if (muted) {
      this.callbacks.onOutputLevel(0);
    }
  }

  private handleServerMessage(message: LiveServerMessage) {
    // 1. Session resumption handle update
    if (message.sessionResumptionUpdate?.resumable && message.sessionResumptionUpdate.newHandle) {
      this.resumptionHandle = message.sessionResumptionUpdate.newHandle;
    }

    // 2. GoAway notice — schedule seamless reconnect with resumption handle
    if (message.goAway) {
      this.goAwayPending = true;
      this.callbacks.onNotice('Memperpanjang sesi suara live secara otomatis…');
      if (this.activeSources.size === 0 && !this.pendingAssistantText) {
        void this.performGracefulReconnect();
      }
    }

    // 3. Tool call cancellation (e.g. user barge-in during lookup)
    if (message.toolCallCancellation?.ids?.length) {
      for (const id of message.toolCallCancellation.ids) {
        this.cancelledToolIds.add(id);
        const controller = this.activeToolControllers.get(id);
        if (controller) {
          controller.abort();
          this.activeToolControllers.delete(id);
        }
      }
      if (this.activeToolControllers.size === 0 && this.state === 'searching') {
        this.callbacks.onToolActivity?.(null);
        this.setState(this.activeSources.size > 0 ? 'speaking' : 'listening');
      }
    }

    // 4. Function calling — execute verified Rusdi backend knowledge/rules lookup
    if (message.toolCall?.functionCalls?.length) {
      void this.handleToolCalls(message.toolCall.functionCalls);
    }

    // 5. Server content — process ALL parts and transcriptions in each event
    const content = message.serverContent;
    if (!content) return;

    if (content.interrupted) {
      this.stopPlayback();
      this.commitPendingTurn();
      this.setState('listening');
    }

    if (content.inputTranscription?.text) {
      this.pendingUserText = appendTranscriptChunk(
        this.pendingUserText,
        content.inputTranscription.text,
      );
      this.pendingInterimUserText = '';
      this.callbacks.onUserTranscript(this.pendingUserText.trim());
    } else if (content.interimInputTranscription?.text) {
      this.pendingInterimUserText = content.interimInputTranscription.text;
      const preview = appendTranscriptChunk(this.pendingUserText, this.pendingInterimUserText);
      this.callbacks.onUserTranscript(preview.trim());
    }

    if (content.outputTranscription?.text) {
      this.pendingAssistantText = appendTranscriptChunk(
        this.pendingAssistantText,
        content.outputTranscription.text,
      );
      this.callbacks.onAssistantTranscript(this.pendingAssistantText.trim());
    }

    if (content.modelTurn?.parts?.length) {
      for (const part of content.modelTurn.parts) {
        const inline = part.inlineData;
        if (inline?.data && (!inline.mimeType || inline.mimeType.startsWith('audio/'))) {
          this.enqueueAudioChunk(inline.data);
        }
      }
    }

    if (content.turnComplete) {
      this.commitPendingTurn();
      if (this.goAwayPending && this.activeSources.size === 0) {
        void this.performGracefulReconnect();
      }
    }
  }

  private async handleToolCalls(functionCalls: NonNullable<NonNullable<LiveServerMessage['toolCall']>['functionCalls']>) {
    if (this.closed) return;
    this.setState('searching');

    const responses: { id: string; name: string; response: Record<string, unknown> }[] = [];

    for (const call of functionCalls) {
      const id = call.id || crypto.randomUUID();
      const name = call.name || '';
      if (this.cancelledToolIds.has(id)) continue;

      this.callbacks.onToolActivity?.(describeLiveToolActivity(name));
      const controller = new AbortController();
      this.activeToolControllers.set(id, controller);

      try {
        const activeProfileId = this.callbacks.getActiveProfileId?.();
        const res = await authorizedFetch('/api/rusdi/live/tool', {
          method: 'POST',
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name,
            args: call.args ?? {},
            currentView: this.callbacks.getCurrentView(),
            ...(activeProfileId ? { activeProfileId } : {}),
            history: this.callbacks.getRecentHistory(),
          }),
        });

        const data = (await res.json().catch(() => ({}))) as LiveToolResponsePayload & { error?: string };

        if (this.cancelledToolIds.has(id) || this.closed) continue;

        if (!res.ok) {
          responses.push({
            id,
            name,
            response: {
              mode: 'unavailable',
              answer: data.error || 'Panduan KINDO sementara tidak dapat diakses. Silakan coba lagi.',
              ruleGuidance: 'Sampaikan kepada pengguna bahwa panduan sedang tidak dapat diakses dan sarankan mencoba lagi.',
            },
          });
          continue;
        }

        if (data.requestId && data.requestId !== 'invalid-query') {
          this.turnRequestId = data.requestId;
        }
        if (Array.isArray(data.sources)) {
          for (const source of data.sources) {
            if (!this.turnSources.some((item) => item.id === source.id)) {
              this.turnSources.push(source);
            }
          }
        }
        if (Array.isArray(data.actions)) {
          for (const action of data.actions) {
            if (!this.turnActions.some((item) => item.id === action.id)) {
              this.turnActions.push(action);
            }
          }
        }

        responses.push({
          id,
          name,
          response: {
            mode: data.mode ?? 'faq',
            answer: data.answer ?? '',
            documents: data.documents ?? [],
            actions: data.actions ?? [],
            ruleGuidance: data.ruleGuidance ?? '',
          },
        });
      } catch {
        if (this.cancelledToolIds.has(id) || this.closed) continue;
        responses.push({
          id,
          name,
          response: {
            mode: 'unavailable',
            answer: 'Panduan KINDO sementara tidak dapat diakses. Silakan coba beberapa saat lagi.',
            ruleGuidance: 'Jangan mengarang jawaban. Sampaikan kepada pengguna untuk mencoba kembali.',
          },
        });
      } finally {
        this.activeToolControllers.delete(id);
      }
    }

    if (this.closed || !this.session || !this.sessionReady || responses.length === 0) {
      if (!this.closed && this.activeToolControllers.size === 0 && this.state === 'searching') {
        this.callbacks.onToolActivity?.(null);
        this.setState(this.activeSources.size > 0 ? 'speaking' : 'listening');
      }
      return;
    }

    try {
      this.session.sendToolResponse({ functionResponses: responses });
    } catch {
      // Ignore if socket closed concurrently
    }

    if (this.activeToolControllers.size === 0 && this.state === 'searching') {
      this.callbacks.onToolActivity?.(null);
      this.setState(this.activeSources.size > 0 ? 'speaking' : 'listening');
    }
  }

  private enqueueAudioChunk(base64Pcm: string) {
    if (this.closed || !this.outputCtx || !this.outputGain) return;
    if (this.outputCtx.state === 'suspended') {
      void this.outputCtx.resume();
    }

    const samples = base64ToFloat32Pcm16(base64Pcm);
    if (samples.length === 0) return;

    const buffer = this.outputCtx.createBuffer(1, samples.length, OUTPUT_SAMPLE_RATE);
    buffer.copyToChannel(samples, 0);

    const source = this.outputCtx.createBufferSource();
    source.buffer = buffer;
    source.connect(this.outputGain);

    const now = this.outputCtx.currentTime;
    const startTime = Math.max(now + 0.015, this.nextPlayTime);
    this.nextPlayTime = startTime + buffer.duration;

    this.activeSources.add(source);
    this.setState('speaking');
    this.startOutputMeter();

    source.onended = () => {
      this.activeSources.delete(source);
      if (this.activeSources.size === 0 && !this.closed) {
        this.nextPlayTime = 0;
        this.callbacks.onOutputLevel(0);
        if (this.goAwayPending) {
          void this.performGracefulReconnect();
        } else if (this.state === 'speaking') {
          this.setState('listening');
        }
      }
    };

    source.start(startTime);
  }

  private startOutputMeter() {
    if (this.meterRafId !== null || !this.outputAnalyser) return;
    const data = new Uint8Array(this.outputAnalyser.fftSize);
    const tick = () => {
      if (this.closed || this.activeSources.size === 0 || !this.outputAnalyser) {
        this.meterRafId = null;
        this.callbacks.onOutputLevel(0);
        return;
      }
      if (!this.speakerMuted) {
        this.outputAnalyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) {
          const norm = (data[i] - 128) / 128;
          sum += norm * norm;
        }
        const rms = Math.sqrt(sum / data.length);
        this.callbacks.onOutputLevel(Math.min(1, rms * 4.5));
      } else {
        this.callbacks.onOutputLevel(0);
      }
      this.meterRafId = requestAnimationFrame(tick);
    };
    this.meterRafId = requestAnimationFrame(tick);
  }

  private stopPlayback() {
    for (const source of this.activeSources) {
      source.onended = null;
      try {
        source.stop();
      } catch {}
      try {
        source.disconnect();
      } catch {}
    }
    this.activeSources.clear();
    this.nextPlayTime = 0;
    if (this.meterRafId !== null) {
      cancelAnimationFrame(this.meterRafId);
      this.meterRafId = null;
    }
    this.callbacks.onOutputLevel(0);
  }

  private commitPendingTurn() {
    const userText = (this.pendingUserText || this.pendingInterimUserText).trim();
    const assistantText = this.pendingAssistantText.trim();

    if (userText || assistantText) {
      this.callbacks.onTurnCommitted({
        userText,
        assistantText,
        sources: [...this.turnSources],
        actions: [...this.turnActions],
        requestId: this.turnRequestId,
      });
    }

    this.pendingUserText = '';
    this.pendingInterimUserText = '';
    this.pendingAssistantText = '';
    this.turnSources = [];
    this.turnActions = [];
    this.turnRequestId = undefined;
    this.callbacks.onUserTranscript('');
    this.callbacks.onAssistantTranscript('');
  }

  private async performGracefulReconnect() {
    if (this.closed || this.reconnecting) return;
    this.goAwayPending = false;
    const oldSession = this.session;
    this.session = null;
    this.sessionReady = false;
    try {
      oldSession?.close();
    } catch {}

    try {
      await this.connectToGemini(true);
    } catch (error) {
      if (!this.closed) {
        this.fail(
          error instanceof Error
            ? error.message
            : 'Gagal memperpanjang sesi suara live. Silakan mulai ulang.',
        );
      }
    }
  }

  private fail(message: string) {
    if (this.closed) return;
    this.setState('error');
    this.callbacks.onError(message);
    this.stop();
  }

  stop() {
    if (this.closed) return;
    this.closed = true;
    this.commitPendingTurn();
    this.cleanup();
    this.state = 'idle';
    this.callbacks.onStateChange('idle');
    this.callbacks.onClosed();
  }

  private cleanup() {
    this.sessionReady = false;
    this.connectAbort?.abort();
    this.connectAbort = null;

    for (const controller of this.activeToolControllers.values()) {
      controller.abort();
    }
    this.activeToolControllers.clear();
    this.cancelledToolIds.clear();

    const currentSession = this.session;
    this.session = null;
    if (currentSession) {
      try {
        currentSession.close();
      } catch {}
    }

    this.stopPlayback();

    try {
      this.workletNode?.port.close();
      this.workletNode?.disconnect();
    } catch {}
    this.workletNode = null;

    try {
      this.fallbackProcessor?.disconnect();
    } catch {}
    this.fallbackProcessor = null;

    try {
      this.inputSource?.disconnect();
    } catch {}
    this.inputSource = null;

    try {
      this.silentSink?.disconnect();
    } catch {}
    this.silentSink = null;

    if (this.mediaStream) {
      for (const track of this.mediaStream.getTracks()) {
        try {
          track.stop();
        } catch {}
      }
      this.mediaStream = null;
    }

    if (this.inputCtx) {
      void this.inputCtx.close().catch(() => {});
      this.inputCtx = null;
    }

    try {
      this.outputGain?.disconnect();
      this.outputAnalyser?.disconnect();
    } catch {}
    this.outputGain = null;
    this.outputAnalyser = null;

    if (this.outputCtx) {
      void this.outputCtx.close().catch(() => {});
      this.outputCtx = null;
    }

    this.callbacks.onToolActivity?.(null);
    this.callbacks.onInputLevel(0);
    this.callbacks.onOutputLevel(0);
    this.callbacks.onNotice('');
  }
}
