import React from "react";
import { useScroll, useSpring, useReducedMotion } from "motion/react";
import {
  ShieldCheck,
  Sparkles,
  ArrowRight,
  LineChart,
  ChevronRight,
  CheckCircle2,
  Menu,
  Languages,
  BookOpen,
  Stethoscope,
  Pause,
  Play,
} from "lucide-react";
import { Link } from "react-router-dom";
import { cn } from "../lib/utils";
import { applySEO, PAGE_SEO } from "../lib/seo";
import { DEFAULT_OG_IMAGE } from "../lib/seoConfig";
import { KINDO_LOGO_URL } from "./PageTransition";
import LandingScrollProgress, {
  LandingSectionItem,
} from "./LandingScrollProgress";
import { useLanguage } from "../contexts/LanguageContext";
import PwaInstallButton from "./PwaInstallButton";
import ModalSheet from "./ui/ModalSheet";
import { useLandingAnimations } from "../hooks/useLandingAnimations";

/** Renders words inside overflow-hidden masks for smooth GSAP editorial reveals. */
function MaskedWords({ text }: { text: string }) {
  const words = text.split(" ");
  return (
    <>
      {words.map((word, idx) => (
        <React.Fragment key={`${word}-${idx}`}>
          <span className="inline-block overflow-hidden align-bottom pb-[0.08em] -mb-[0.08em]">
            <span
              data-gsap="hero-word"
              className="inline-block will-change-transform"
            >
              {word}
            </span>
          </span>
          {idx < words.length - 1 ? " " : null}
        </React.Fragment>
      ))}
    </>
  );
}

export default function LandingView() {
  const { language, setLanguage } = useLanguage();
  const isEn = language === "en";
  const prefersReducedMotion = useReducedMotion();
  const rootRef = React.useRef<HTMLDivElement>(null);

  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 130,
    damping: 26,
    mass: 0.25,
    restDelta: 0.0005,
  });

  const [activeSection, setActiveSection] = React.useState("beranda");
  const [activeTocId, setActiveTocId] = React.useState("beranda");
  const [activeStepIdx, setActiveStepIdx] = React.useState(0);
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const manualNavLockUntilRef = React.useRef<number>(0);

  const heroVideoRef = React.useRef<HTMLVideoElement>(null);
  const [isVideoPlaying, setIsVideoPlaying] = React.useState(
    () => !prefersReducedMotion,
  );
  const [activeChapterIdx, setActiveChapterIdx] = React.useState(0);

  useLandingAnimations({
    rootRef,
    prefersReducedMotion,
    language,
    onActiveStepChange: setActiveStepIdx,
  });

  const showcaseChapters = React.useMemo(
    () => [
      {
        id: "01",
        label: isEn
          ? "Showcase: Questionnaire 0–6 Yrs"
          : "Showcase: Kuisioner 0–6 Thn",
        ratio: 0,
      },
      {
        id: "02",
        label: isEn
          ? "Showcase: Medical AI Analysis"
          : "Showcase: Analisis AI Medis",
        ratio: 0.33,
      },
      {
        id: "03",
        label: isEn
          ? "Showcase: Health Consultation"
          : "Showcase: Konsultasi Nakes",
        ratio: 0.66,
      },
    ],
    [isEn],
  );

  const handleToggleVideo = React.useCallback(() => {
    const video = heroVideoRef.current;
    if (!video) return;
    if (video.paused) {
      void video.play().catch(() => {});
      setIsVideoPlaying(true);
    } else {
      video.pause();
      setIsVideoPlaying(false);
    }
  }, []);

  const handleSelectChapter = React.useCallback(
    (idx: number) => {
      setActiveChapterIdx(idx);
      const video = heroVideoRef.current;
      const chapter = showcaseChapters[idx];
      if (
        video &&
        chapter &&
        Number.isFinite(video.duration) &&
        video.duration > 0
      ) {
        video.currentTime = video.duration * chapter.ratio;
      }
    },
    [showcaseChapters],
  );

  const landingSections: LandingSectionItem[] = React.useMemo(
    () => [
      { id: "beranda", label: isEn ? "Home" : "Beranda" },
      { id: "fitur", label: isEn ? "Features" : "Fitur" },
      { id: "cara-kerja", label: isEn ? "How It Works" : "Cara Kerja" },
      { id: "tim-kami", label: isEn ? "Our Team" : "Tim Kami" },
    ],
    [isEn],
  );

  const tocSections: LandingSectionItem[] = React.useMemo(
    () => [
      { id: "beranda", label: isEn ? "Home" : "Beranda", depth: 0 },
      { id: "fitur", label: isEn ? "Core Features" : "Fitur Utama", depth: 0 },
      {
        id: "fitur-kuisioner",
        label: isEn ? "Accurate Questionnaire" : "Kuisioner Akurat",
        depth: 1,
      },
      {
        id: "fitur-analisis",
        label: isEn ? "Smart Analysis" : "Analisis Cerdas",
        depth: 1,
      },
      {
        id: "fitur-konsultasi",
        label: isEn ? "Health Consultation" : "Konsultasi Nakes",
        depth: 1,
      },
      {
        id: "cara-kerja",
        label: isEn ? "How It Works" : "Cara Kerja",
        depth: 0,
      },
      {
        id: "langkah-1",
        label: isEn ? "Create Child Profile" : "Buat Profil Anak",
        depth: 1,
      },
      {
        id: "langkah-2",
        label: isEn ? "Answer Questionnaire" : "Jawab Kuisioner",
        depth: 1,
      },
      {
        id: "langkah-3",
        label: isEn ? "Get Report" : "Dapatkan Laporan",
        depth: 1,
      },
      {
        id: "langkah-4",
        label: isEn ? "Medical Action" : "Tindakan Medis",
        depth: 1,
      },
      { id: "tim-kami", label: isEn ? "Our Team" : "Tim Kami", depth: 0 },
      {
        id: "didukung-oleh",
        label: isEn ? "Supported By" : "Institusi Pendukung",
        depth: 0,
      },
    ],
    [isEn],
  );

  // Apply landing page SEO metadata
  React.useEffect(() => {
    applySEO(PAGE_SEO.landing());
  }, []);

  const resolveTopSection = React.useCallback((tocId: string) => {
    if (tocId.startsWith("fitur")) return "fitur";
    if (tocId.startsWith("langkah-")) return "cara-kerja";
    if (tocId === "didukung-oleh") return "tim-kami";
    return tocId;
  }, []);

  // Scroll-spy for both top nav section & hierarchical TOC rail (rAF-throttled)
  React.useEffect(() => {
    let rafId = 0;

    const updateActiveFromScroll = () => {
      rafId = 0;
      if (Date.now() < manualNavLockUntilRef.current) return;

      const docEl = document.documentElement;
      const atBottom =
        window.innerHeight + window.scrollY >= docEl.scrollHeight - 60;
      if (atBottom && document.getElementById("didukung-oleh")) {
        setActiveTocId((prev) =>
          prev !== "didukung-oleh" ? "didukung-oleh" : prev,
        );
        setActiveSection((prev) => (prev !== "tim-kami" ? "tim-kami" : prev));
        return;
      }

      const triggerY = window.innerHeight * 0.34;
      const kuisionerEl = document.getElementById("fitur-kuisioner");
      const analisisEl = document.getElementById("fitur-analisis");
      const kuisionerRect = kuisionerEl?.getBoundingClientRect();
      const analisisRect = analisisEl?.getBoundingClientRect();
      const isSideBySideBento =
        Boolean(kuisionerRect && analisisRect) &&
        Math.abs((kuisionerRect?.top ?? 0) - (analisisRect?.top ?? 0)) < 40;

      let nextTocId = tocSections[0]?.id ?? "beranda";
      for (const item of tocSections) {
        const el = document.getElementById(item.id);
        if (!el) continue;

        let effectiveTop = el.getBoundingClientRect().top;
        if (item.id === "fitur-kuisioner") {
          effectiveTop += 48;
        } else if (
          item.id === "fitur-analisis" &&
          isSideBySideBento &&
          kuisionerRect
        ) {
          effectiveTop = kuisionerRect.top + kuisionerRect.height * 0.42;
        }

        if (effectiveTop <= triggerY) {
          nextTocId = item.id;
        }
      }

      const nextTopSection = resolveTopSection(nextTocId);
      setActiveTocId((prev) => (prev !== nextTocId ? nextTocId : prev));
      setActiveSection((prev) =>
        prev !== nextTopSection ? nextTopSection : prev,
      );
    };

    const onScroll = () => {
      if (rafId !== 0) return;
      rafId = requestAnimationFrame(updateActiveFromScroll);
    };

    updateActiveFromScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });

    return () => {
      if (rafId !== 0) cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [tocSections, resolveTopSection]);

  const scrollToSection = (id: string) => {
    setMobileMenuOpen(false);
    manualNavLockUntilRef.current = Date.now() + 700;
    setActiveTocId(id);
    setActiveSection(resolveTopSection(id));

    const element = document.getElementById(id);
    if (element) {
      element.scrollIntoView({
        behavior: prefersReducedMotion ? "auto" : "smooth",
        block: "start",
      });
    }
  };

  const stepsData = isEn
    ? [
        {
          step: "01",
          title: "Create Child Profile",
          desc: "Enter your child’s gender and birth date to register.",
        },
        {
          step: "02",
          title: "Answer Questionnaire",
          desc: "Questions match your child’s exact developmental age.",
        },
        {
          step: "03",
          title: "Get Report",
          desc: "Evaluation report accompanied by medical AI assistant analysis.",
        },
        {
          step: "04",
          title: "Medical Action",
          desc: "Virtual consultation with certified health professionals.",
        },
      ]
    : [
        {
          step: "01",
          title: "Buat Profil Anak",
          desc: "Isi data jenis kelamin dan tanggal lahir anak untuk mendaftar.",
        },
        {
          step: "02",
          title: "Jawab Kuisioner",
          desc: "Pertanyaan disesuaikan dengan usia persis anak.",
        },
        {
          step: "03",
          title: "Dapatkan Laporan",
          desc: "Laporan evaluasi beserta analisis asisten AI medis.",
        },
        {
          step: "04",
          title: "Tindakan Medis",
          desc: "Konsultasi virtual dengan nakes tersertifikasi.",
        },
      ];

  return (
    <div
      ref={rootRef}
      className="min-h-screen bg-[#050A07] text-[#E8EEEA] relative overflow-x-clip antialiased selection:bg-[#C3F266] selection:text-[#141F00]"
      style={{
        fontFamily: '"Instrument Sans", "Plus Jakarta Sans", sans-serif',
      }}
    >
      <a href="#landing-main" className="skip-link">
        {isEn ? "Skip to main content" : "Langsung ke konten utama"}
      </a>

      {/* Lightweight Radial Ambient Glows (supports Team & Footer sections) */}
      <div
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none z-0"
        style={{
          contain: "strict",
          backgroundImage:
            "radial-gradient(620px 620px at 5% 95%, rgba(6, 78, 59, 0.22), transparent 70%), radial-gradient(520px 520px at 96% 52%, rgba(140, 198, 63, 0.06), transparent 70%)",
        }}
      />

      {/* Scroll Progress System */}
      <LandingScrollProgress
        progress={smoothProgress}
        rawProgress={scrollYProgress}
        sections={tocSections}
        activeSection={activeTocId}
        onNavigateSection={scrollToSection}
        title={isEn ? "On this page" : "Di halaman ini"}
      />

      {/* Navigation (Floating Pill) */}
      <div
        data-gsap="nav-pill"
        className="fixed top-4 sm:top-6 inset-x-0 z-50 flex justify-center px-3 sm:px-4 will-change-transform"
      >
        <nav
          data-gsap="nav-surface"
          aria-label={
            isEn ? "KINDO primary navigation" : "Navigasi utama Kindo"
          }
          className="bg-[#0B1410]/85 backdrop-blur-md border border-white/15 rounded-full w-full max-w-5xl px-3 sm:px-4 py-2 flex items-center justify-between gap-2 shadow-2xl shadow-black/50 transform-gpu"
        >
          <a
            href="#beranda"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection("beranda");
            }}
            className="flex items-center gap-2.5 pl-1.5 min-h-11 rounded-full shrink-0"
          >
            <div className="w-8 h-8 rounded-lg bg-white p-0.5 shadow-sm flex items-center justify-center shrink-0">
              <img
                src={KINDO_LOGO_URL}
                alt="Logo Kindo"
                width={32}
                height={32}
                decoding="async"
                className="w-full h-full object-contain"
                referrerPolicy="no-referrer"
              />
            </div>
            <span className="font-bold tracking-widest text-sm text-white/95 hidden min-[360px]:block">
              KINDO
            </span>
          </a>

          <div className="hidden md:flex items-center gap-5 lg:gap-7 text-sm font-medium">
            {landingSections.map((section) => (
              <a
                key={section.id}
                href={`#${section.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  scrollToSection(section.id);
                }}
                className={cn(
                  "min-h-11 inline-flex items-center cursor-pointer transition-colors relative",
                  activeSection === section.id
                    ? "text-[#bef264] after:absolute after:bottom-1.5 after:left-1/2 after:-translate-x-1/2 after:w-1.5 after:h-1.5 after:bg-[#bef264] after:rounded-full"
                    : "text-white/80 hover:text-white",
                )}
              >
                {section.label}
              </a>
            ))}
            <Link
              to="/panduan"
              className="min-h-11 inline-flex items-center text-white/85 hover:text-white transition-colors"
            >
              {isEn ? "User Guide" : "Buku Panduan"}
            </Link>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setLanguage(isEn ? "id" : "en")}
              aria-label={
                isEn ? "Ganti ke Bahasa Indonesia" : "Switch to English"
              }
              className="hidden sm:inline-flex min-h-11 px-3 items-center gap-1.5 rounded-full text-xs font-bold text-white/85 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <Languages className="w-4 h-4" aria-hidden="true" />
              <span>{isEn ? "EN" : "ID"}</span>
            </button>

            <Link
              to="/auth/login"
              className="hidden sm:inline-flex min-h-11 items-center text-sm font-medium px-3.5 text-white/85 hover:text-white transition-colors rounded-full"
            >
              {isEn ? "Sign In" : "Masuk"}
            </Link>
            <Link
              to="/auth/register"
              data-gsap="magnetic-cta"
              className="min-h-11 bg-gradient-to-b from-[#d9f99d] to-[#bef264] hover:to-[#a3e635] text-[#050A07] px-4 sm:px-6 rounded-full text-xs sm:text-sm font-bold transition-colors shadow-[0_0_20px_rgba(217,249,157,0.35)] inline-flex items-center gap-1.5 whitespace-nowrap will-change-transform"
            >
              <span>{isEn ? "Get Started" : "Mulai"}</span>
              <span className="hidden sm:inline">{isEn ? "" : "Sekarang"}</span>
              <ArrowRight
                data-gsap="magnetic-arrow"
                className="w-4 h-4 shrink-0"
                aria-hidden="true"
              />
            </Link>

            {/* Mobile Navigation Menu Button (< md) per KD-8 */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label={isEn ? "Open navigation menu" : "Buka menu navigasi"}
              aria-expanded={mobileMenuOpen}
              className="md:hidden w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </nav>
      </div>

      {/* Mobile Navigation Sheet (KD-8: exposes Fitur, Cara Kerja, Tim Kami, Buku Panduan < 768px) */}
      <ModalSheet
        open={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        mobileVariant="sheet"
        maxWidthClass="sm:max-w-sm"
        title={isEn ? "KINDO Navigation" : "Menu Navigasi KINDO"}
      >
        <div className="space-y-2">
          {landingSections.map((section) => (
            <button
              key={section.id}
              type="button"
              onClick={() => scrollToSection(section.id)}
              className={cn(
                "w-full min-h-12 px-4 rounded-xl text-left text-base font-semibold flex items-center justify-between transition-colors cursor-pointer",
                activeSection === section.id
                  ? "bg-teal-50 dark:bg-teal-950/50 text-[#0F766E] dark:text-[#5EEAD4]"
                  : "text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800",
              )}
            >
              <span>{section.label}</span>
              <ChevronRight className="w-4 h-4 opacity-60" aria-hidden="true" />
            </button>
          ))}

          <Link
            to="/panduan"
            onClick={() => setMobileMenuOpen(false)}
            className="w-full min-h-12 px-4 rounded-xl text-base font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between transition-colors"
          >
            <span className="inline-flex items-center gap-2">
              <BookOpen
                className="w-4 h-4 text-[#0F766E] dark:text-[#5EEAD4]"
                aria-hidden="true"
              />
              {isEn ? "User Guide" : "Buku Panduan"}
            </span>
            <ChevronRight className="w-4 h-4 opacity-60" aria-hidden="true" />
          </Link>

          <div className="pt-3 mt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
            <button
              type="button"
              onClick={() => setLanguage(isEn ? "id" : "en")}
              className="w-full min-h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-800 dark:text-slate-200 flex items-center justify-center gap-2 cursor-pointer"
            >
              <Languages className="w-4 h-4" aria-hidden="true" />
              <span>
                {isEn ? "Switch to Bahasa Indonesia" : "Ganti ke English"}
              </span>
            </button>

            <div className="grid grid-cols-2 gap-2.5">
              <Link
                to="/auth/login"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-11 px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center justify-center"
              >
                {isEn ? "Sign In" : "Masuk"}
              </Link>
              <Link
                to="/auth/register"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-11 px-4 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-sm font-bold flex items-center justify-center gap-1.5"
              >
                <span>{isEn ? "Register" : "Daftar"}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </ModalSheet>

      <main
        id="landing-main"
        tabIndex={-1}
        className="outline-none relative z-10"
      >
        {/* HERO SECTION: Full-bleed App Video Showcase Background + Editorial Split Layout */}
        <section
          id="beranda"
          aria-label={isEn ? "KINDO Home" : "Beranda Kindo"}
          className="relative overflow-hidden min-h-screen min-h-dvh pt-24 sm:pt-28 flex flex-col justify-between border-b border-[#223029] bg-[#060A08]"
        >
          {/* Background Video Showcase Layer with GSAP Parallax */}
          <div
            data-gsap="hero-video-parallax"
            className="absolute inset-0 z-0 overflow-hidden will-change-transform"
            aria-hidden="true"
          >
            <video
              ref={heroVideoRef}
              src="https://res.cloudinary.com/airlanggapradana/video/upload/v1796907984/KINDO_Showcase_1080p60_tanpa_audio_j0r18k.mp4"
              poster={DEFAULT_OG_IMAGE}
              autoPlay={!prefersReducedMotion}
              loop
              muted
              playsInline
              preload="metadata"
              onPlay={() => setIsVideoPlaying(true)}
              onPause={() => setIsVideoPlaying(false)}
              onTimeUpdate={(e) => {
                const vid = e.currentTarget;
                if (!Number.isFinite(vid.duration) || vid.duration <= 0) return;
                const ratio = vid.currentTime / vid.duration;
                const nextIdx = ratio < 0.33 ? 0 : ratio < 0.66 ? 1 : 2;
                setActiveChapterIdx((prev) =>
                  prev !== nextIdx ? nextIdx : prev,
                );
              }}
              className="w-full h-full object-cover object-center lg:object-right"
            />
            {/* Directional Dark Scrims for Effortless Text Contrast */}
            <div className="absolute inset-0 bg-gradient-to-r from-[#080D0B] via-[#080D0B]/70 to-[#080D0B]/10" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#080D0B] via-transparent to-[#080D0B]/50" />
          </div>

          {/* Organic Breathing Aura Orbs */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-[1] overflow-hidden"
          >
            <div
              data-gsap="hero-orb-1"
              className="absolute -left-24 top-1/4 w-[380px] h-[380px] rounded-full bg-[#C3F266]/10 blur-[110px] will-change-transform"
            />
            <div
              data-gsap="hero-orb-2"
              className="absolute right-[15%] bottom-[12%] w-[340px] h-[340px] rounded-full bg-[#14B8A6]/12 blur-[120px] will-change-transform"
            />
          </div>

          {/* Hero Content Grid */}
          <div className="relative z-10 max-w-[1200px] w-full mx-auto px-6 pt-10 sm:pt-14 pb-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center flex-1">
            {/* Left 7 Columns: Editorial Headline & Actions */}
            <div
              data-gsap="hero-editorial"
              className="lg:col-span-7 flex flex-col items-start gap-6 will-change-transform"
            >
              {/* Status Badge */}
              <div
                data-gsap="hero-badge"
                role="status"
                className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-[#18241E]/90 border border-[#223029] text-[#E8EEEA] shadow-lg shadow-black/25"
              >
                <span
                  className="relative flex items-center justify-center w-2 h-2"
                  aria-hidden="true"
                >
                  <span
                    data-gsap="hero-badge-ring"
                    className="absolute inset-0 rounded-full bg-[#C3F266]/70"
                  />
                  <span className="relative w-2 h-2 rounded-full bg-[#C3F266]" />
                </span>
                <span className="text-[12px] leading-[16px] tracking-[0.4px] font-medium">
                  {isEn ? "Integrated with AI " : "Terintegrasi dengan AI"}
                </span>
                <ChevronRight
                  className="w-3.5 h-3.5 text-[#9BA8A1]"
                  aria-hidden="true"
                />
              </div>

              {/* Display Headline with Masked Word Reveal & SVG Growth Arc */}
              <h1
                className="text-[32px] leading-[38px] tracking-[-0.5px] md:text-[80px] md:leading-[90px] md:tracking-[-1.1px] font-normal text-[#E8EEEA] text-balance max-w-[650px]"
                style={{ fontFamily: '"Alata", sans-serif' }}
              >
                {isEn ? (
                  <>
                    <MaskedWords text="Health care that" />{" "}
                    <span className="relative inline-block">
                      <span className="inline-block overflow-hidden align-bottom pb-[0.08em] -mb-[0.08em]">
                        <em
                          data-gsap="hero-word"
                          className="inline-block italic text-[#C3F266] will-change-transform"
                          style={{ fontFamily: '"Instrument Serif", serif' }}
                        >
                          grows
                        </em>
                      </span>
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 180 18"
                        fill="none"
                        className="pointer-events-none absolute -bottom-1 left-0 w-full h-3 overflow-visible"
                      >
                        <path
                          data-gsap="hero-growth-arc"
                          d="M3 13 C 48 2, 124 2, 177 10"
                          stroke="#C3F266"
                          strokeWidth="2.5"
                          strokeLinecap="round"
                        />
                      </svg>
                    </span>{" "}
                    <MaskedWords text="with your child." />
                  </>
                ) : (
                  <>
                    <MaskedWords text="Kesehatan yang" />{" "}
                    <span className="relative inline-block">
                      <span className="inline-block overflow-hidden align-bottom pb-[0.08em] -mb-[0.08em]">
                        <em
                          data-gsap="hero-word"
                          className="inline-block italic text-[#C3F266] will-change-transform"
                          style={{ fontFamily: '"Instrument Serif", serif' }}
                        >
                          tumbuh
                        </em>
                      </span>
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 180 18"
                        fill="none"
                        className="pointer-events-none absolute -bottom-1 left-0 w-full h-3 overflow-visible"
                      >
                        <path
                          data-gsap="hero-growth-arc"
                          d="M3 13 C 48 2, 124 2, 177 10"
                          stroke="#C3F266"
                          strokeWidth="2.5"
                          strokeLinecap="round"
                        />
                      </svg>
                    </span>{" "}
                    <MaskedWords text="bersama anak Anda." />
                  </>
                )}
              </h1>

              {/* Body Copy */}
              <p
                data-gsap="hero-copy"
                className="text-[16px] leading-[26px] text-[#9BA8A1] max-w-prose text-pretty"
              >
                {isEn
                  ? "A comprehensive platform for parents seeking clarity, speed, and continuous growth in monitoring their child’s development."
                  : "Platform komprehensif bagi orang tua yang mendambakan kejelasan, kecepatan, dan pertumbuhan berkelanjutan dalam memantau perkembangan buah hati."}
              </p>

              {/* Primary CTA */}
              <div
                data-gsap="hero-cta-wrap"
                className="flex flex-wrap items-center gap-4 pt-1"
              >
                <Link
                  to="/auth/register"
                  data-gsap="magnetic-cta"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-full bg-[#C3F266] text-[#141F00] font-semibold text-[14px] leading-[20px] hover:bg-[#D6FF86] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C3F266] transition-colors duration-150 ease-out shadow-[0_0_28px_rgba(195,242,102,0.28)] will-change-transform"
                >
                  <span>
                    {isEn ? "Start Free Screening" : "Mulai Evaluasi Gratis"}
                  </span>
                  <ArrowRight
                    data-gsap="magnetic-arrow"
                    className="w-4 h-4"
                    aria-hidden="true"
                  />
                </Link>
              </div>
            </div>

            {/* Right 5 Columns: Open Visual Breathing Room for the App Video Showcase */}
            <div className="lg:col-span-5 hidden lg:flex flex-col items-end justify-end h-full min-h-[360px]" />
          </div>

          {/* Bottom Hero Bar: Trust Indicators (Left) + Video Showcase Controls (Right) */}
          <div className="relative z-10 max-w-[1200px] w-full mx-auto px-6 pb-8 pt-4 border-t border-[#223029]/60 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            {/* Trust Indicators */}
            <div className="flex flex-wrap items-center gap-6">
              <div
                data-gsap="hero-trust-item"
                className="flex items-center gap-1.5 text-[#9BA8A1]"
              >
                <CheckCircle2
                  className="w-4 h-4 text-[#C3F266]"
                  aria-hidden="true"
                />
                <span className="text-[12px] leading-[16px] tracking-[0.4px] font-medium text-[#E8EEEA]">
                  {isEn ? "Free to use" : "Gratis digunakan"}
                </span>
              </div>
              <div
                data-gsap="hero-trust-item"
                className="flex items-center gap-1.5 text-[#9BA8A1]"
              >
                <CheckCircle2
                  className="w-4 h-4 text-[#C3F266]"
                  aria-hidden="true"
                />
                <span className="text-[12px] leading-[16px] tracking-[0.4px] font-medium text-[#E8EEEA]">
                  {isEn ? "Fast consultation" : "Konsultasi cepat"}
                </span>
              </div>
              <div
                data-gsap="hero-trust-item"
                className="flex items-center gap-1.5 text-[#9BA8A1]"
              >
                <CheckCircle2
                  className="w-4 h-4 text-[#C3F266]"
                  aria-hidden="true"
                />
                <span className="text-[12px] leading-[16px] tracking-[0.4px] font-medium text-[#E8EEEA]">
                  {isEn ? "Accurate results" : "Hasil akurat"}
                </span>
              </div>
            </div>

            {/* Video Showcase Chapter & Playback Bar */}
            <div
              data-gsap="hero-chapter-bar"
              className="flex flex-wrap items-center gap-2 px-3 py-2 rounded-full bg-[#0E1612]/95 border border-[#223029] shadow-lg shadow-black/40"
            >
              <button
                type="button"
                onClick={handleToggleVideo}
                aria-label={
                  isVideoPlaying
                    ? isEn
                      ? "Pause showcase video"
                      : "Jeda video showcase"
                    : isEn
                      ? "Play showcase video"
                      : "Putar video showcase"
                }
                className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-[#18241E] text-[#C3F266] hover:bg-[#202E27] transition-colors cursor-pointer"
              >
                {isVideoPlaying ? (
                  <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <Play className="w-3.5 h-3.5 ml-0.5" aria-hidden="true" />
                )}
              </button>
              <span className="inline-flex items-center gap-1.5 px-1.5">
                <span
                  className={cn(
                    "w-2 h-2 rounded-full bg-[#C3F266]",
                    isVideoPlaying && !prefersReducedMotion && "animate-pulse",
                  )}
                  aria-hidden="true"
                />
                <span className="text-[12px] leading-[16px] tracking-[0.4px] font-medium text-[#E8EEEA] tabular-nums">
                  {showcaseChapters[activeChapterIdx]?.label}
                </span>
              </span>
              <div className="h-4 w-px bg-[#223029]" aria-hidden="true" />
              <div
                className="flex items-center gap-1"
                role="tablist"
                aria-label={
                  isEn
                    ? "App showcase video chapters"
                    : "Bab video showcase aplikasi"
                }
              >
                {showcaseChapters.map((chapter, idx) => {
                  const isActive = activeChapterIdx === idx;
                  return (
                    <button
                      key={chapter.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => handleSelectChapter(idx)}
                      className={cn(
                        "px-2.5 py-1 rounded-full text-[12px] leading-[16px] tracking-[0.4px] font-medium transition-all duration-150 cursor-pointer",
                        isActive
                          ? "bg-[#C3F266] text-[#141F00] shadow-[0_0_12px_rgba(195,242,102,0.4)]"
                          : "bg-[#18241E] text-[#9BA8A1] hover:text-[#E8EEEA]",
                      )}
                    >
                      {chapter.id}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 2: Fitur Unggulan (Asymmetric Bento Grid Layout) */}
        <section
          id="fitur"
          aria-label={isEn ? "KINDO Features" : "Fitur Kindo"}
          className="py-16 sm:py-20 border-b border-[#223029] bg-[#080D0B]"
        >
          <div className="max-w-[1200px] mx-auto px-6 flex flex-col gap-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div
                data-gsap="fitur-header"
                className="flex flex-col gap-2 max-w-[540px]"
              >
                <div className="flex items-center gap-3">
                  <span className="text-[12px] leading-[16px] font-medium uppercase tracking-widest text-[#C3F266]">
                    {isEn ? "Core Features" : "Fitur Utama KINDO"}
                  </span>
                  <span
                    data-gsap="fitur-line"
                    aria-hidden="true"
                    className="h-px w-12 bg-gradient-to-r from-[#C3F266] to-transparent"
                  />
                </div>
                <h2
                  className="text-[26px] leading-[32px] tracking-[-0.25px] md:text-[36px] md:leading-[44px] md:tracking-[-0.5px] font-normal text-[#E8EEEA] text-balance"
                  style={{ fontFamily: '"Alata", sans-serif' }}
                >
                  {isEn
                    ? "Measurable child growth monitoring."
                    : "Pemantauan tumbuh kembang yang terukur."}
                </h2>
              </div>
              <p
                data-gsap="fitur-header"
                className="text-[14px] leading-[22px] text-[#9BA8A1] max-w-[380px] text-pretty"
              >
                {isEn
                  ? "Designed so parents can detect signs of developmental delay earlier and take calm, informed medical steps."
                  : "Dirancang agar orang tua dapat mendeteksi tanda penyimpangan lebih awal dan mengambil langkah medis dengan tenang."}
              </p>
            </div>

            {/* Bento Grid: 7 Cols Primary Feature + 5 Cols Stacked Features */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              {/* Featured Card 1: Kuisioner Akurat */}
              <article
                id="fitur-kuisioner"
                data-gsap="bento-card"
                className="group relative overflow-hidden lg:col-span-7 flex flex-col justify-between gap-6 p-8 rounded-3xl bg-[#0E1612] border border-[#223029] hover:border-[#3A5245] transition-colors duration-300 scroll-mt-24"
              >
                {/* Cursor-follow radial spotlight */}
                <div
                  data-gsap="bento-spotlight"
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 opacity-0 transition-opacity"
                  style={{
                    background:
                      "radial-gradient(420px circle at var(--spot-x, 50%) var(--spot-y, 50%), rgba(195, 242, 102, 0.08), transparent 70%)",
                  }}
                />

                <div className="relative z-10 flex flex-col gap-4">
                  <header className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-2">
                      <div className="w-10 h-10 rounded-full bg-[#18241E] border border-[#223029] flex items-center justify-center text-[#C3F266] group-hover:scale-105 transition-transform duration-300">
                        <LineChart className="w-5 h-5" aria-hidden="true" />
                      </div>
                      <h3 className="text-[18px] leading-[26px] font-semibold text-[#E8EEEA]">
                        {isEn ? "Accurate Questionnaire" : "Kuisioner Akurat"}
                      </h3>
                    </div>
                    <span className="px-3 py-1 rounded-full bg-[#18241E] border border-[#223029] text-[12px] leading-[16px] tracking-[0.4px] font-medium text-[#9BA8A1] tabular-nums">
                      0–<span data-gsap="age-counter">6</span>{" "}
                      {isEn ? "Years" : "Tahun"}
                    </span>
                  </header>
                  <p className="text-[14px] leading-[22px] text-[#9BA8A1] max-w-prose text-pretty">
                    {isEn
                      ? "Questions tailored to specific age ranges from 0 months to 6 years to detect growth and developmental deviations early."
                      : "Pertanyaan disesuaikan dengan rentang usia spesifik dari 0 bulan hingga 6 tahun untuk mendeteksi penyimpangan pertumbuhan dan perkembangan sejak dini."}
                  </p>
                </div>

                <div className="relative z-10 rounded-[20px] overflow-hidden border border-[#223029] bg-[#121C17]">
                  <div
                    data-gsap="bento-shimmer"
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 w-1/3 z-20 -skew-x-12 bg-gradient-to-r from-transparent via-[#C3F266]/15 to-transparent opacity-0"
                  />
                  <img
                    data-gsap="bento-preview-img"
                    src="/illustrations/feature-kuisioner.webp"
                    alt={
                      isEn
                        ? "KINDO KPSP questionnaire interface preview"
                        : "Pratinjau antarmuka kuisioner KPSP KINDO"
                    }
                    width={1024}
                    height={640}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-auto block will-change-transform group-hover:scale-[1.02] transition-transform duration-500"
                  />
                </div>
              </article>

              {/* Right Column: Analisis Cerdas + Konsultasi Nakes */}
              <div className="lg:col-span-5 flex flex-col gap-6">
                {/* Card 2: Analisis Cerdas */}
                <article
                  id="fitur-analisis"
                  data-gsap="bento-card"
                  className="group relative overflow-hidden flex-1 flex flex-col justify-between gap-4 p-6 rounded-3xl bg-[#0E1612] border border-[#223029] hover:border-[#3A5245] transition-colors duration-300 scroll-mt-24"
                >
                  <div
                    data-gsap="bento-spotlight"
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 opacity-0 transition-opacity"
                    style={{
                      background:
                        "radial-gradient(360px circle at var(--spot-x, 50%) var(--spot-y, 50%), rgba(195, 242, 102, 0.08), transparent 70%)",
                    }}
                  />

                  <div className="relative z-10 flex flex-col gap-2">
                    <header className="flex items-center gap-2">
                      <div className="w-10 h-10 rounded-full bg-[#18241E] border border-[#223029] flex items-center justify-center text-[#C3F266] group-hover:rotate-12 transition-transform duration-300">
                        <Sparkles className="w-5 h-5" aria-hidden="true" />
                      </div>
                      <h3 className="text-[18px] leading-[26px] font-semibold text-[#E8EEEA]">
                        {isEn ? "Smart Analysis" : "Analisis Cerdas"}
                      </h3>
                    </header>
                    <p className="text-[14px] leading-[22px] text-[#9BA8A1] text-pretty">
                      {isEn
                        ? "AI guidance that cuts through confusion and highlights key insights for corrective action."
                        : "Bantuan AI yang memotong kebingungan dan menyoroti wawasan penting untuk tindakan perbaikan."}
                    </p>
                  </div>

                  {/* Optimal Gauge Indicator + Sparkline */}
                  <div className="relative z-10 p-4 rounded-[20px] bg-[#121C17] border border-[#223029] flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] leading-[16px] tracking-[0.4px] font-medium text-[#9BA8A1]">
                        {isEn ? "Development Index" : "Indeks Perkembangan"}
                      </span>
                      <div className="flex items-center gap-2">
                        <span
                          data-gsap="gauge-value"
                          className="text-[12px] font-mono tabular-nums font-semibold text-[#E8EEEA]"
                        >
                          86%
                        </span>
                        <span
                          data-gsap="gauge-badge"
                          role="status"
                          className="inline-flex items-center justify-center px-2.5 py-0.5 rounded-full bg-[#C3F266] text-[#141F00] text-[12px] leading-[16px] tracking-[0.4px] font-medium"
                        >
                          Optimal
                        </span>
                      </div>
                    </div>

                    {/* Living SVG Growth Trend Line */}
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 260 32"
                      fill="none"
                      className="w-full h-7 overflow-visible"
                    >
                      <path
                        d="M2 27 C 46 25, 76 18, 120 19 C 164 20, 200 7, 256 4"
                        stroke="rgba(195, 242, 102, 0.14)"
                        strokeWidth="2"
                        strokeLinecap="round"
                      />
                      <path
                        data-gsap="sparkline-path"
                        d="M2 27 C 46 25, 76 18, 120 19 C 164 20, 200 7, 256 4"
                        stroke="#C3F266"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                      />
                      <circle cx="256" cy="4" r="3.5" fill="#C3F266" />
                    </svg>

                    <div className="relative w-full h-2 rounded-full bg-[#202E27] overflow-hidden">
                      <div
                        data-gsap="gauge-fill"
                        className="w-full h-full rounded-full bg-gradient-to-r from-[#14B8A6] to-[#C3F266] origin-left"
                        style={{ transform: "scaleX(0.86)" }}
                      />
                    </div>
                  </div>
                </article>

                {/* Card 3: Konsultasi Nakes */}
                <article
                  id="fitur-konsultasi"
                  data-gsap="bento-card"
                  className="group relative overflow-hidden flex-1 flex flex-col justify-between gap-4 p-6 rounded-3xl bg-[#0E1612] border border-[#223029] hover:border-[#3A5245] transition-colors duration-300 scroll-mt-24"
                >
                  <div
                    data-gsap="bento-spotlight"
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 opacity-0 transition-opacity"
                    style={{
                      background:
                        "radial-gradient(360px circle at var(--spot-x, 50%) var(--spot-y, 50%), rgba(195, 242, 102, 0.08), transparent 70%)",
                    }}
                  />

                  <div className="relative z-10 flex flex-col gap-2">
                    <header className="flex items-center gap-2">
                      <div className="w-10 h-10 rounded-full bg-[#18241E] border border-[#223029] flex items-center justify-center text-[#C3F266]">
                        <ShieldCheck className="w-5 h-5" aria-hidden="true" />
                      </div>
                      <h3 className="text-[18px] leading-[26px] font-semibold text-[#E8EEEA]">
                        {isEn ? "Health Consultation" : "Konsultasi Nakes"}
                      </h3>
                    </header>
                    <p className="text-[14px] leading-[22px] text-[#9BA8A1] text-pretty">
                      {isEn
                        ? "Connect with midwives and doctors so you can act quickly without hesitation."
                        : "Terhubung dengan bidan dan dokter sehingga Anda dapat bergerak cepat, tanpa risiko keraguan."}
                    </p>
                  </div>

                  <div className="relative z-10 p-4 rounded-[20px] bg-[#121C17] border border-[#223029] group-hover:border-[#3A5245] flex items-center justify-between transition-colors duration-300">
                    <div className="flex items-center gap-2.5">
                      <span data-gsap="nakes-pulse" className="inline-flex">
                        <Stethoscope
                          className="w-4 h-4 text-[#C3F266] shrink-0"
                          aria-hidden="true"
                        />
                      </span>
                      <span className="text-[12px] leading-[16px] tracking-[0.4px] font-medium text-[#E8EEEA]">
                        {isEn
                          ? "Certified Midwives & Pediatricians"
                          : "Bidan & Dokter Anak Tersertifikasi"}
                      </span>
                    </div>
                    <ArrowRight
                      className="w-4 h-4 text-[#9BA8A1] group-hover:text-[#C3F266] group-hover:translate-x-1 transition-all duration-200 shrink-0"
                      aria-hidden="true"
                    />
                  </div>
                </article>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 3: Cara Kerja (2-Column Editorial Split + Scroll-Driven Growth Spine) */}
        <section
          id="cara-kerja"
          aria-label={isEn ? "How KINDO Works" : "Cara Kerja Kindo"}
          className="py-16 sm:py-20 border-b border-[#223029] bg-[#060A08]"
        >
          <div className="max-w-[1200px] mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left 5 Cols */}
            <div
              data-gsap="steps-intro"
              className="lg:col-span-5 flex flex-col gap-4 lg:sticky lg:top-28"
            >
              <h2
                className="text-[26px] leading-[32px] tracking-[-0.25px] md:text-[36px] md:leading-[44px] md:tracking-[-0.5px] font-normal text-[#E8EEEA] text-balance"
                style={{ fontFamily: '"Alata", sans-serif' }}
              >
                {isEn
                  ? "Simple, Safe & Fast Process."
                  : "Proses yang Mudah, Aman & Cepat."}
              </h2>
              <p className="text-[16px] leading-[26px] text-[#9BA8A1] text-pretty">
                {isEn
                  ? "Our platform helps reduce parent confusion when reading the Maternal and Child Health (KIA) handbook by digitizing checks so every evaluation can be done right from home."
                  : "Platform kami ditujukan mereduksi kebingungan orang tua saat membaca buku KIA (Kesehatan Ibu dan Anak). Kami mendigitalisasikan proses tersebut agar setiap pengecekan bisa dilakukan langsung dari rumah."}
              </p>

              {/* Live Scroll-Synced Step Indicator */}
              <div
                aria-hidden="true"
                className="hidden lg:flex items-center gap-3 pt-2"
              >
                <span className="text-xs font-mono tabular-nums text-[#C3F266] font-semibold">
                  0{activeStepIdx + 1} / 0{stepsData.length}
                </span>
                <div className="flex items-center gap-1.5">
                  {stepsData.map((item, idx) => (
                    <span
                      key={item.step}
                      className={cn(
                        "h-1.5 rounded-full transition-all duration-300",
                        idx === activeStepIdx
                          ? "w-7 bg-[#C3F266] shadow-[0_0_10px_rgba(195,242,102,0.55)]"
                          : idx < activeStepIdx
                            ? "w-3 bg-[#14B8A6]"
                            : "w-3 bg-[#223029]",
                      )}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Right 7 Cols: 4 Steps with Vertical GSAP Timeline Spine */}
            <div
              data-gsap="steps-list"
              className="lg:col-span-7 relative sm:pl-9 flex flex-col gap-4"
            >
              {/* Vertical Timeline Track + Scrubbed Lime Fill */}
              <div
                aria-hidden="true"
                className="hidden sm:block absolute left-[11px] top-6 bottom-6 w-[2px] rounded-full bg-[#223029] overflow-hidden"
              >
                <div
                  data-gsap="timeline-fill"
                  className="w-full h-full bg-gradient-to-b from-[#14B8A6] via-[#C3F266] to-[#d9f99d] origin-top"
                />
              </div>

              {stepsData.map((item, idx) => {
                const isActive = activeStepIdx === idx;
                const isPassed = activeStepIdx > idx;
                return (
                  <div
                    key={item.step}
                    id={`langkah-${idx + 1}`}
                    data-gsap="step-card"
                    className={cn(
                      "relative flex items-start gap-6 p-6 rounded-[20px] bg-[#0E1612] border transition-[background-color,border-color,box-shadow] duration-300 ease-out scroll-mt-28",
                      isActive
                        ? "bg-[#121C17] border-[#C3F266]/45 shadow-[0_12px_36px_rgba(0,0,0,0.45)]"
                        : "border-[#223029] hover:bg-[#121C17] hover:border-[#5E6E66]",
                    )}
                  >
                    {/* Milestone Node Dot on Timeline */}
                    <span
                      aria-hidden="true"
                      className={cn(
                        "hidden sm:flex absolute -left-[33px] top-7 w-4 h-4 rounded-full border-2 items-center justify-center transition-all duration-300",
                        isActive
                          ? "border-[#C3F266] bg-[#050A07] scale-110 shadow-[0_0_14px_rgba(195,242,102,0.7)]"
                          : isPassed
                            ? "border-[#14B8A6] bg-[#14B8A6]/30"
                            : "border-[#223029] bg-[#060A08]",
                      )}
                    >
                      <span
                        className={cn(
                          "w-1.5 h-1.5 rounded-full transition-transform duration-300",
                          isActive
                            ? "bg-[#C3F266] scale-100"
                            : isPassed
                              ? "bg-[#14B8A6] scale-90"
                              : "bg-[#5E6E66] scale-50",
                        )}
                      />
                    </span>

                    <span
                      className={cn(
                        "text-[22px] leading-[28px] tracking-[-0.2px] tabular-nums pt-0.5 transition-colors duration-300",
                        isActive ? "text-[#C3F266]" : "text-[#C3F266]/70",
                      )}
                      style={{ fontFamily: '"Alata", sans-serif' }}
                    >
                      {item.step}
                    </span>
                    <div className="flex flex-col gap-1">
                      <h3 className="text-[16px] leading-[24px] font-semibold text-[#E8EEEA]">
                        {item.title}
                      </h3>
                      <p className="text-[14px] leading-[22px] text-[#9BA8A1]">
                        {item.desc}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Our Team */}
        <section
          id="tim-kami"
          aria-label={isEn ? "KINDO Development Team" : "Tim Pengembang Kindo"}
          className="py-20 sm:py-32 relative z-10 border-t border-white/10"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 text-center">
            <div
              data-gsap="team-header"
              className="max-w-2xl mx-auto mb-12 sm:mb-16"
            >
              <h2 className="text-3xl sm:text-4xl font-medium tracking-tight mb-4 text-white">
                {isEn
                  ? "Built by Our Dedicated Team"
                  : "Dikembangkan Oleh Tim Kindo UMS"}
              </h2>
              <p className="text-base text-white/80 leading-relaxed">
                {isEn
                  ? "Students of Universitas Muhammadiyah Surakarta (UMS) dedicated to advancing early childhood health monitoring."
                  : "Mahasiswa Universitas Muhammadiyah Surakarta (UMS) mendedikasikan platform ini demi kesehatan dan deteksi dini tumbuh kembang anak Indonesia."}
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-3.5 sm:gap-6 max-w-4xl mx-auto">
              {[
                {
                  name: "ASROFI NOOR MASITHOH",
                  role: "Project Leader",
                  photo: "/team/asrofi.webp",
                },
                {
                  name: "PUTRI AZZAHRA NAMORA",
                  role: "Project Assistant",
                  photo: "/team/putri.webp",
                },
                {
                  name: "REJA ARRAFI",
                  role: "Project Assistant",
                  photo: "/team/reja.webp",
                },
                {
                  name: "AIRLANGGA PRADANA PRAKUSA",
                  role: "Fullstack Developer",
                  photo: "/team/rangga.webp",
                },
                {
                  name: "SHAFWAN AULIA RAHMAN",
                  role: "UI/UX Developer",
                  photo: "/team/shafwan.webp",
                },
                {
                  name: "ALFIN ANDHIKA MARDANNI",
                  role: "Backend Developer",
                  photo: "/team/alfin.webp",
                },
              ].map((member) => (
                <figure
                  key={member.name}
                  data-gsap="team-card"
                  className="w-[calc(50%-8px)] sm:w-[calc(33.333%-16px)] max-w-[220px] shrink-0 group m-0"
                >
                  <div
                    data-gsap="team-card-inner"
                    className="aspect-[3/4] w-full rounded-[24px] sm:rounded-[28px] overflow-hidden mb-3 bg-white/5 border border-white/15 group-hover:border-[#d9f99d]/60 transition-colors duration-300 relative shadow-lg shadow-black/40 will-change-transform"
                  >
                    <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent z-10 pointer-events-none" />
                    <img
                      src={member.photo}
                      alt={`${member.name}, ${member.role} Kindo UMS`}
                      width={640}
                      height={640}
                      decoding="async"
                      className="w-full h-full object-cover object-top grayscale opacity-80 group-hover:grayscale-0 group-hover:opacity-100 group-hover:scale-105 transition-all duration-500"
                      loading="lazy"
                    />
                    <figcaption
                      className="absolute bottom-3.5 inset-x-3.5 z-20 text-left"
                      style={{ transform: "translateZ(24px)" }}
                    >
                      <h3 className="text-xs sm:text-sm font-semibold text-white tracking-tight leading-snug mb-1">
                        {member.name}
                      </h3>
                      <p className="text-xs font-medium text-[#d9f99d] tracking-wide">
                        {member.role}
                      </p>
                    </figcaption>
                  </div>
                </figure>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer
        id="didukung-oleh"
        data-gsap="landing-footer"
        className="py-12 pb-[calc(3rem+env(safe-area-inset-bottom,0px))] border-t border-white/10 relative z-10 bg-black/30 text-center flex flex-col items-center scroll-mt-24"
        aria-label={isEn ? "KINDO Footer" : "Footer Kindo"}
      >
        <p
          data-gsap="footer-reveal"
          className="text-xs tracking-widest uppercase text-white/70 font-semibold mb-8"
        >
          {isEn
            ? "Supported by Academic Institution"
            : "Didukung oleh Institusi Besar"}
        </p>
        <div
          data-gsap="footer-reveal"
          className="flex flex-wrap justify-center items-center gap-8 sm:gap-16 opacity-80 hover:opacity-100 transition-all duration-500 mb-14 px-6"
        >
          <a
            href="https://www.ums.ac.id/"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Situs resmi Universitas Muhammadiyah Surakarta (UMS)"
            className="min-h-11 inline-flex flex-col items-center gap-2.5 px-2 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#d9f99d] rounded-lg"
          >
            <img
              src="https://res.cloudinary.com/airlanggapradana/image/upload/v1779886057/Resmi_Logo_UMS_White_FullText_1_pygmt0.webp"
              alt="Logo Universitas Muhammadiyah Surakarta (UMS)"
              width={160}
              height={40}
              loading="lazy"
              decoding="async"
              className="h-10 w-auto object-contain brightness-0 invert"
            />
            <span className="text-xs font-medium text-white/80">
              Universitas Muhammadiyah Surakarta (UMS)
            </span>
          </a>
        </div>

        <div
          data-gsap="footer-reveal"
          className="w-full max-w-5xl border-t border-white/15 pt-8 flex flex-col sm:flex-row justify-between items-center gap-4 px-6 text-xs sm:text-sm text-white/75"
        >
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-md bg-white/95 p-0.5 flex items-center justify-center shrink-0">
              <img
                src={KINDO_LOGO_URL}
                alt="Logo Kindo UMS"
                width={24}
                height={24}
                loading="lazy"
                decoding="async"
                className="w-full h-full object-contain"
                referrerPolicy="no-referrer"
              />
            </div>
            <span>
              © {new Date().getFullYear()} Kindo UMS — Universitas Muhammadiyah
              Surakarta.
            </span>
          </div>
          <nav
            aria-label={isEn ? "Footer links" : "Tautan footer"}
            className="flex flex-wrap justify-center items-center gap-x-5 gap-y-1"
          >
            <PwaInstallButton />
            <Link
              to="/panduan"
              className="min-h-11 inline-flex items-center text-sm font-semibold text-white/90 hover:text-white transition-colors"
            >
              {isEn ? "User Guide" : "Buku Panduan"}
            </Link>
            <Link
              to="/auth/login"
              className="min-h-11 inline-flex items-center text-white/80 hover:text-white transition-colors"
            >
              {isEn ? "Sign In" : "Masuk"}
            </Link>
            <Link
              to="/auth/register"
              className="min-h-11 inline-flex items-center text-white/80 hover:text-white transition-colors"
            >
              {isEn ? "Register" : "Daftar Akun"}
            </Link>
            <Link
              to="/privacy-policy"
              className="min-h-11 inline-flex items-center text-white/80 hover:text-white transition-colors"
            >
              {isEn ? "Privacy Policy" : "Kebijakan Privasi"}
            </Link>
            <Link
              to="/terms-of-service"
              className="min-h-11 inline-flex items-center text-white/80 hover:text-white transition-colors"
            >
              {isEn ? "Terms of Service" : "Syarat dan Ketentuan"}
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
