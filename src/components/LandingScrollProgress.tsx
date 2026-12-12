import React, {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  motion,
  MotionValue,
  useMotionValueEvent,
  useReducedMotion,
  AnimatePresence,
} from "motion/react";
import { ArrowUp } from "lucide-react";
import { cn } from "../lib/utils";

export interface LandingSectionItem {
  id: string;
  label: string;
  depth?: number;
}

interface LandingScrollProgressProps {
  progress: MotionValue<number>;
  rawProgress: MotionValue<number>;
  sections: LandingSectionItem[];
  activeSection: string;
  onNavigateSection: (id: string) => void;
  title?: string;
}

interface ItemMeasurement {
  top: number;
  bottom: number;
  depth: number;
}

const OFFSET_DEPTH_0 = 2;
const OFFSET_DEPTH_1 = 12;
const SVG_WIDTH = 16;

function getDepthX(depth: number): number {
  return depth > 0 ? OFFSET_DEPTH_1 : OFFSET_DEPTH_0;
}

/**
 * Builds a continuous SVG path with smooth G1-continuous 45deg S-bends
 * whenever consecutive items change nesting depth.
 */
function buildCurvedTocPath(items: ItemMeasurement[]): {
  d: string;
  height: number;
} {
  if (items.length === 0) return { d: "", height: 0 };

  const parts: string[] = [];
  let maxBottom = 0;

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const x = getDepthX(item.depth);
    const segTop = item.top + 4;
    const segBottom = item.bottom - 4;
    if (segBottom > maxBottom) maxBottom = segBottom;

    if (i === 0) {
      parts.push(`M ${x} ${segTop}`);
      parts.push(`L ${x} ${segBottom}`);
      continue;
    }

    const prev = items[i - 1];
    const prevX = getDepthX(prev.depth);

    if (x === prevX) {
      parts.push(`L ${x} ${segBottom}`);
      continue;
    }

    const prevSegBottom = prev.bottom - 4;
    const midY = (prevSegBottom + segTop) / 2;
    const dx = Math.abs(x - prevX);
    const sign = x > prevX ? 1 : -1;

    // Corner radius for smooth transition from vertical -> 45deg -> vertical
    const corner = Math.min(2.5, dx * 0.25);
    const diagSpan = Math.max(0, dx - corner * 2);
    const totalDy = corner * 2 + diagSpan + corner * 2;
    const tStart = midY - totalDy / 2;
    const tEnd = midY + totalDy / 2;

    parts.push(`L ${prevX} ${tStart}`);
    parts.push(
      `Q ${prevX} ${tStart + corner}, ${prevX + sign * corner} ${tStart + corner * 2}`,
    );
    if (diagSpan > 0) {
      parts.push(`L ${x - sign * corner} ${tEnd - corner * 2}`);
    }
    parts.push(`Q ${x} ${tEnd - corner}, ${x} ${tEnd}`);
    parts.push(`L ${x} ${segBottom}`);
  }

  return { d: parts.join(" "), height: Math.ceil(maxBottom + 4) };
}

export default function LandingScrollProgress({
  progress,
  rawProgress,
  sections,
  activeSection,
  onNavigateSection,
  title = "Di halaman ini",
}: LandingScrollProgressProps) {
  const prefersReducedMotion = useReducedMotion();
  const activeProgress = prefersReducedMotion ? rawProgress : progress;
  const rawMaskId = useId();
  const maskId = `toc-mask-${rawMaskId.replace(/:/g, "")}`;

  const [percent, setPercent] = useState(0);
  const [showFloatingRing, setShowFloatingRing] = useState(false);

  const listRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const [measurements, setMeasurements] = useState<ItemMeasurement[]>([]);

  useMotionValueEvent(activeProgress, "change", (latest) => {
    const clamped = Math.max(0, Math.min(1, latest));
    const nextPercent = Math.round(clamped * 100);
    setPercent((prev) => (prev !== nextPercent ? nextPercent : prev));
    const shouldShow = clamped > 0.08;
    setShowFloatingRing((prev) => (prev !== shouldShow ? shouldShow : prev));
  });

  const measureItems = useCallback(() => {
    const container = listRef.current;
    if (!container) return;

    const next: ItemMeasurement[] = [];
    for (const section of sections) {
      const el = itemRefs.current.get(section.id);
      if (!el) continue;
      next.push({
        top: el.offsetTop,
        bottom: el.offsetTop + el.offsetHeight,
        depth: section.depth ?? 0,
      });
    }

    setMeasurements((prev) => {
      if (
        prev.length === next.length &&
        prev.every(
          (p, i) =>
            p.top === next[i].top &&
            p.bottom === next[i].bottom &&
            p.depth === next[i].depth,
        )
      ) {
        return prev;
      }
      return next;
    });
  }, [sections]);

  useLayoutEffect(() => {
    measureItems();
  }, [measureItems]);

  useEffect(() => {
    const container = listRef.current;
    if (!container || typeof ResizeObserver === "undefined") return;

    const ro = new ResizeObserver(() => {
      measureItems();
    });
    ro.observe(container);

    if (typeof document !== "undefined" && document.fonts?.ready) {
      void document.fonts.ready.then(() => measureItems());
    }

    return () => ro.disconnect();
  }, [measureItems]);

  const { d: svgPath, height: svgHeight } = useMemo(
    () => buildCurvedTocPath(measurements),
    [measurements],
  );

  const activeIndex = useMemo(() => {
    const idx = sections.findIndex((s) => s.id === activeSection);
    return idx >= 0 ? idx : 0;
  }, [sections, activeSection]);

  const activeThumb = useMemo(() => {
    const m = measurements[activeIndex];
    if (!m) return { top: 0, height: 0 };
    return {
      top: m.top + 3,
      height: Math.max(16, m.bottom - m.top - 6),
    };
  }, [measurements, activeIndex]);

  const handleScrollToTop = () => {
    window.scrollTo({
      top: 0,
      behavior: prefersReducedMotion ? "auto" : "smooth",
    });
  };

  return (
    <>
      {/* 1. Top Edge-to-Edge Luminous Progress Rail (Mobile & Desktop) */}
      <div
        role="progressbar"
        aria-label="Progres gulir halaman"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="fixed top-0 inset-x-0 z-[60] h-[3px] bg-[#C3F266]/10 pointer-events-none"
        style={{ contain: "strict" }}
      >
        <motion.div
          className="h-full w-full origin-left bg-gradient-to-r from-[#22C55E] via-[#A3E635] to-[#C3F266] shadow-[0_0_14px_rgba(195,242,102,0.75)] will-change-transform"
          style={{ scaleX: activeProgress }}
        />
      </div>

      {/* 2. Curved-Path "On this page" Vertical Progress Navigation (Desktop Wide) */}
      <aside
        aria-label={title}
        className="hidden xl:flex fixed right-4 2xl:right-7 top-1/2 -translate-y-1/2 z-40 w-[216px] 2xl:w-[204px] max-h-[calc(100vh-11rem)] flex-col select-none rounded-2xl p-3 bg-[#050A07]/85 backdrop-blur-md border border-[#C3F266]/15 shadow-[0_16px_40px_rgba(0,0,0,0.45)] 2xl:bg-transparent 2xl:backdrop-blur-none 2xl:border-transparent 2xl:shadow-none 2xl:p-0"
      >
        <h2 className="text-[13px] leading-[18px] font-semibold text-[#E8EEEA] tracking-[-0.01em] mb-2.5 px-0.5">
          {title}
        </h2>

        <nav
          aria-label={`Navigasi ${title}`}
          className="relative overflow-y-auto overflow-x-hidden pr-1"
        >
          <div ref={listRef} className="relative flex flex-col">
            {/* Continuous Curved SVG Track + Masked Active Thumb */}
            {svgPath && svgHeight > 0 && (
              <svg
                aria-hidden="true"
                width={SVG_WIDTH}
                height={svgHeight}
                viewBox={`0 0 ${SVG_WIDTH} ${svgHeight}`}
                fill="none"
                className="pointer-events-none absolute left-0 top-0 overflow-visible"
              >
                <defs>
                  <mask id={maskId} maskUnits="userSpaceOnUse">
                    <motion.rect
                      x={0}
                      width={SVG_WIDTH}
                      fill="white"
                      rx={1}
                      initial={false}
                      animate={{
                        y: activeThumb.top,
                        height: activeThumb.height,
                      }}
                      transition={
                        prefersReducedMotion
                          ? { duration: 0 }
                          : {
                              type: "spring",
                              stiffness: 380,
                              damping: 34,
                              mass: 0.6,
                            }
                      }
                    />
                  </mask>
                </defs>

                {/* Muted Neon-Tinted Base Track */}
                <path
                  d={svgPath}
                  stroke="rgba(195, 242, 102, 0.22)"
                  strokeWidth={1.25}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />

                {/* Neon Green Active Segment Masked Along the Same Curved Path */}
                <path
                  d={svgPath}
                  stroke="#C3F266"
                  strokeWidth={2.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  mask={`url(#${maskId})`}
                  style={{
                    filter: "drop-shadow(0 0 6px rgba(195, 242, 102, 0.7))",
                  }}
                />
              </svg>
            )}

            {sections.map((section) => {
              const isActive = activeSection === section.id;
              const isNested = (section.depth ?? 0) > 0;

              return (
                <button
                  key={section.id}
                  ref={(el) => {
                    if (el) {
                      itemRefs.current.set(section.id, el);
                    } else {
                      itemRefs.current.delete(section.id);
                    }
                  }}
                  type="button"
                  onClick={() => onNavigateSection(section.id)}
                  aria-current={isActive ? "location" : undefined}
                  className={cn(
                    "relative w-full text-left py-1.5 pr-1 text-[13px] leading-[18px] tracking-[-0.005em] transition-colors duration-200 cursor-pointer rounded-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C3F266]/75",
                    isNested ? "pl-7" : "pl-4",
                    isActive
                      ? "text-[#C3F266] font-medium"
                      : "text-[#9BA8A1]/85 hover:text-[#d9f99d] font-normal",
                  )}
                >
                  <span className="block truncate">{section.label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      </aside>

      {/* 3. Floating Circular Progress Ring & Back-to-Top Action */}
      <AnimatePresence>
        {showFloatingRing && (
          <motion.button
            key="landing-scroll-top-ring"
            type="button"
            onClick={handleScrollToTop}
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.85, y: 12 }
            }
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.85, y: 12 }
            }
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            aria-label={`Kembali ke atas (${percent}% halaman digulir)`}
            title="Kembali ke atas"
            className="fixed bottom-[calc(1.25rem+env(safe-area-inset-bottom,0px))] right-4 sm:right-6 z-40 group w-12 h-12 rounded-full bg-[#0B1410]/90 hover:bg-[#102019] border border-[#C3F266]/25 shadow-[0_10px_30px_rgba(0,0,0,0.55),0_0_20px_rgba(195,242,102,0.12)] flex items-center justify-center cursor-pointer transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C3F266] transform-gpu"
          >
            {/* Circular SVG Progress Ring */}
            <svg
              aria-hidden="true"
              viewBox="0 0 48 48"
              className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none"
            >
              <defs>
                <linearGradient
                  id="kindoScrollRingGrad"
                  x1="0%"
                  y1="0%"
                  x2="100%"
                  y2="100%"
                >
                  <stop offset="0%" stopColor="#22C55E" />
                  <stop offset="100%" stopColor="#C3F266" />
                </linearGradient>
              </defs>
              <circle
                cx="24"
                cy="24"
                r="20"
                fill="none"
                stroke="rgba(195,242,102,0.14)"
                strokeWidth="2.5"
              />
              <motion.circle
                cx="24"
                cy="24"
                r="20"
                fill="none"
                stroke="url(#kindoScrollRingGrad)"
                strokeWidth="2.5"
                strokeLinecap="round"
                style={{ pathLength: activeProgress }}
              />
            </svg>

            {/* Center Label: Tabular % while scrolling, ArrowUp on hover or near bottom */}
            <span
              className={cn(
                "relative z-10 text-[11px] font-mono tabular-nums font-semibold text-[#C3F266] transition-all duration-200",
                percent >= 98
                  ? "opacity-0 scale-75"
                  : "opacity-100 scale-100 group-hover:opacity-0 group-hover:scale-75",
              )}
            >
              {percent}%
            </span>
            <ArrowUp
              aria-hidden="true"
              className={cn(
                "w-4 h-4 text-[#C3F266] absolute transition-all duration-200",
                percent >= 98
                  ? "opacity-100 scale-100 translate-y-0"
                  : "opacity-0 scale-75 translate-y-1 group-hover:opacity-100 group-hover:scale-100 group-hover:translate-y-0",
              )}
            />
          </motion.button>
        )}
      </AnimatePresence>
    </>
  );
}
