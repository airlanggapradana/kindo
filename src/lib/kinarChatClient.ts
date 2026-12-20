import { authorizedFetch } from "./api";

export interface KinarThinkingStep {
  step: string;
  label: string;
  status: "done" | "active";
}

export interface KinarChatSource {
  id: string;
  title: string;
}

export interface KinarChatAction<TAction extends string = string> {
  id: TAction;
  label: string;
}

export interface KinarChatResponse<TAction extends string = string> {
  requestId?: string;
  answer: string;
  mode?: string;
  sources?: KinarChatSource[];
  actions?: KinarChatAction<TAction>[];
}

const STEP_LABELS: Record<string, { id: string; en: string }> = {
  analyzing_question: {
    id: "Memahami pertanyaan & topik KINDO…",
    en: "Understanding your question & KINDO topic…",
  },
  loading_child_profile: {
    id: "Membaca profil anak & riwayat skrining KPSP…",
    en: "Reading child profile & KPSP screening history…",
  },
  analyzing_child_screening: {
    id: "Memeriksa jadwal, skor skrining & panduan terkait…",
    en: "Checking screening schedule, scores & related guides…",
  },
  loading_nakes_patients: {
    id: "Membaca daftar pasien dampingan & skor KPSP…",
    en: "Reading assigned patients & KPSP scores…",
  },
  analyzing_nakes_patients: {
    id: "Menganalisis prioritas kasus & jadwal skrining pasien…",
    en: "Analyzing priority cases & patient screening schedules…",
  },
  checking_equipment: {
    id: "Memeriksa daftar alat peraga skrining KPSP…",
    en: "Checking KPSP screening equipment list…",
  },
  checking_kpsp_stats: {
    id: "Memeriksa data formulir & jumlah soal KPSP…",
    en: "Checking KPSP forms & question statistics…",
  },
  matching_child_profile: {
    id: "Mencocokkan nama profil anak di akun Anda…",
    en: "Matching child profile on your account…",
  },
  searching_knowledge_base: {
    id: "Mencari topik di basis pengetahuan KINDO…",
    en: "Searching topics in KINDO knowledge base…",
  },
  semantic_search: {
    id: "Melakukan pencarian semantik panduan resmi KINDO…",
    en: "Running semantic search on official KINDO guides…",
  },
  generating_answer: {
    id: "Menyusun jawaban dari data & panduan terverifikasi…",
    en: "Composing answer from verified data & guides…",
  },
  live_child_data: {
    id: "Mengakses profil anak & riwayat skrining KPSP…",
    en: "Accessing child profile & KPSP screening history…",
  },
  live_nakes_patients: {
    id: "Mengakses ringkasan pasien dampingan & prioritas KPSP…",
    en: "Accessing assigned patients & KPSP priorities…",
  },
  live_kpsp_info: {
    id: "Memeriksa data formulir & alat skrining KPSP…",
    en: "Checking KPSP forms & screening equipment…",
  },
  live_knowledge_lookup: {
    id: "Mencari jawaban di basis pengetahuan KINDO…",
    en: "Searching answers in KINDO knowledge base…",
  },
};

export function getThinkingStepLabel(
  step: string,
  fallbackLabel: string,
  isEn: boolean,
): string {
  const entry = STEP_LABELS[step];
  if (entry) {
    return isEn ? entry.en : entry.id;
  }
  return fallbackLabel || (isEn ? "Preparing answer…" : "Menyiapkan jawaban…");
}

export function createInitialThinkingSteps(isEn: boolean): KinarThinkingStep[] {
  return [
    {
      step: "analyzing_question",
      label: getThinkingStepLabel("analyzing_question", "", isEn),
      status: "active",
    },
  ];
}

export function advanceThinkingSteps(
  prev: KinarThinkingStep[],
  next: { step: string; label: string },
  isEn: boolean,
): KinarThinkingStep[] {
  const localizedLabel = getThinkingStepLabel(next.step, next.label, isEn);
  const last = prev[prev.length - 1];
  if (last && last.step === next.step) {
    if (last.label === localizedLabel && last.status === "active") {
      return prev;
    }
    return [
      ...prev.slice(0, -1).map((item) => ({ ...item, status: "done" as const })),
      { step: next.step, label: localizedLabel, status: "active" },
    ];
  }
  return [
    ...prev.map((item) => ({ ...item, status: "done" as const })),
    { step: next.step, label: localizedLabel, status: "active" },
  ];
}

export interface SendKinarChatParams {
  message: string;
  currentView: string;
  activeProfileId?: string | null;
  userRole?: "orang_tua" | "nakes" | "admin";
  history: { role: "user" | "assistant"; content: string }[];
  signal: AbortSignal;
  isEn: boolean;
  onProgress: (step: { step: string; label: string }) => void;
}

export async function sendKinarChatMessage<TAction extends string = string>({
  message,
  currentView,
  activeProfileId,
  userRole,
  history,
  signal,
  isEn,
  onProgress,
}: SendKinarChatParams): Promise<KinarChatResponse<TAction>> {
  const response = await authorizedFetch("/api/rusdi/chat", {
    method: "POST",
    signal,
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream, application/json",
    },
    body: JSON.stringify({
      message,
      locale: "id",
      currentView,
      ...(activeProfileId ? { activeProfileId } : {}),
      ...(userRole ? { userRole } : {}),
      history,
    }),
  });

  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("text/event-stream") && response.body) {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let finalResult: KinarChatResponse<TAction> | null = null;

    const processFrame = (frame: string) => {
      const dataLines = frame
        .split(/\r?\n/)
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).trimStart());
      if (!dataLines.length) return;

      const raw = dataLines.join("\n");
      let event: Record<string, unknown>;
      try {
        event = JSON.parse(raw) as Record<string, unknown>;
      } catch {
        return;
      }

      if (event.type === "progress" && typeof event.step === "string") {
        onProgress({
          step: event.step,
          label: typeof event.label === "string" ? event.label : "",
        });
        return;
      }

      if (event.type === "error") {
        throw new Error(
          typeof event.error === "string" && event.error
            ? event.error
            : isEn
              ? "Kinar could not respond yet. Please try again."
              : "Kinar belum bisa menjawab. Silakan coba lagi.",
        );
      }

      if (event.type === "result") {
        const status = typeof event.status === "number" ? event.status : 200;
        const payload = (event.data ?? {}) as KinarChatResponse<TAction> & {
          error?: string;
        };
        if (status >= 400) {
          throw new Error(
            payload.error ||
              payload.answer ||
              (isEn
                ? "Kinar could not respond yet. Please try again."
                : "Kinar belum bisa menjawab. Silakan coba lagi."),
          );
        }
        finalResult = payload;
      }
    };

    try {
      while (true) {
        const { value, done } = await reader.read();
        if (value) {
          buffer += decoder.decode(value, { stream: !done });
          const frames = buffer.split(/\r?\n\r?\n/);
          buffer = frames.pop() ?? "";
          for (const frame of frames) {
            processFrame(frame);
          }
        }
        if (done) {
          buffer += decoder.decode();
          if (buffer.trim()) {
            processFrame(buffer);
          }
          break;
        }
      }
    } finally {
      reader.releaseLock();
    }

    if (!finalResult) {
      throw new Error(
        isEn
          ? "Kinar could not respond yet. Please try again."
          : "Kinar belum bisa menjawab. Silakan coba lagi.",
      );
    }
    return finalResult;
  }

  const data = (await response.json()) as KinarChatResponse<TAction> & {
    error?: string;
  };
  if (!response.ok) {
    throw new Error(
      data.error ||
        data.answer ||
        (isEn
          ? "Kinar could not respond yet. Please try again."
          : "Kinar belum bisa menjawab. Silakan coba lagi."),
    );
  }
  return data;
}
