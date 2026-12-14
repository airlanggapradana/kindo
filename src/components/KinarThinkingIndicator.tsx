import { Check, Loader2 } from "lucide-react";
import { cn } from "../lib/utils";
import type { KinarThinkingStep } from "../lib/kinarChatClient";

interface KinarThinkingIndicatorProps {
  steps: KinarThinkingStep[];
  isEn: boolean;
  compact?: boolean;
}

export default function KinarThinkingIndicator({
  steps,
  isEn,
  compact = false,
}: KinarThinkingIndicatorProps) {
  const activeStep = steps.find((item) => item.status === "active") ?? steps[steps.length - 1];
  const completedSteps = steps.filter((item) => item.status === "done");
  const activeLabel =
    activeStep?.label ||
    (isEn ? "Understanding your question…" : "Memahami pertanyaan Anda…");

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "flex flex-col gap-2 border border-slate-200/80 dark:border-slate-700/80 text-sm",
        compact
          ? "mr-8 rounded-2xl rounded-tl-sm bg-white px-3.5 py-3 shadow-2xs dark:bg-slate-800/90"
          : "max-w-md rounded-[20px] rounded-tl-sm bg-slate-50 px-4 py-3 dark:bg-slate-800/75",
      )}
    >
      <div className="flex items-center gap-2.5 text-[#0F766E] dark:text-[#5EEAD4]">
        <Loader2
          className="h-4 w-4 animate-spin shrink-0"
          aria-hidden="true"
        />
        <span className="font-medium leading-snug">{activeLabel}</span>
      </div>

      {completedSteps.length > 0 && (
        <ul
          aria-label={isEn ? "Completed steps" : "Langkah yang telah dilakukan"}
          className="flex flex-col gap-1 border-t border-slate-200/70 pt-2 dark:border-slate-700/70"
        >
          {completedSteps.map((item) => (
            <li
              key={item.step}
              className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400"
            >
              <Check
                className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
                aria-hidden="true"
              />
              <span className="leading-snug">{item.label}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
