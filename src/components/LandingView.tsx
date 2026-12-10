import React from 'react';
import { motion, useScroll, useTransform, useSpring, useReducedMotion } from 'motion/react';
import { Shield, Sparkles, ArrowRight, LineChart, ChevronRight, CheckCircle2, Menu, Languages, BookOpen } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '../lib/utils';
import { applySEO, PAGE_SEO } from '../lib/seo';
import { KINDO_LOGO_URL } from './PageTransition';
import LandingScrollProgress, { LandingSectionItem } from './LandingScrollProgress';
import { useLanguage } from '../contexts/LanguageContext';
import ModalSheet from './ui/ModalSheet';

export default function LandingView() {
  const { language, setLanguage } = useLanguage();
  const isEn = language === 'en';
  const prefersReducedMotion = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 130,
    damping: 26,
    mass: 0.25,
    restDelta: 0.0005,
  });
  const backgroundY = useTransform(smoothProgress, [0, 1], [0, -180]);
  const heroY = useTransform(smoothProgress, [0, 0.35], [0, 56]);
  const heroScale = useTransform(smoothProgress, [0, 0.35], [1, 0.96]);
  const heroOpacity = useTransform(smoothProgress, [0, 0.28], [1, 0.2]);

  const [activeSection, setActiveSection] = React.useState('beranda');
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);

  const landingSections: LandingSectionItem[] = React.useMemo(
    () => [
      { id: 'beranda', label: isEn ? 'Home' : 'Beranda' },
      { id: 'fitur', label: isEn ? 'Features' : 'Fitur' },
      { id: 'cara-kerja', label: isEn ? 'How It Works' : 'Cara Kerja' },
      { id: 'tim-kami', label: isEn ? 'Our Team' : 'Tim Kami' },
    ],
    [isEn],
  );

  // Apply landing page SEO metadata
  React.useEffect(() => {
    applySEO(PAGE_SEO.landing());
  }, []);

  // Track active section with IntersectionObserver (zero main-thread reflow on scroll)
  React.useEffect(() => {
    const sections = ['beranda', 'fitur', 'cara-kerja', 'tim-kami'];
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveSection((prev) => (prev !== entry.target.id ? entry.target.id : prev));
          }
        }
      },
      {
        rootMargin: '-35% 0px -35% 0px',
        threshold: 0,
      }
    );

    sections.forEach((id) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, []);

  const scrollToSection = (id: string) => {
    setMobileMenuOpen(false);
    const element = document.getElementById(id);
    if (element) {
      element.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth' });
    }
  };

  return (
    <div className="min-h-screen bg-[#050A07] font-sans text-slate-50 relative overflow-x-clip selection:bg-[#d9f99d] selection:text-[#050A07]">
      <a href="#landing-main" className="skip-link">
        {isEn ? 'Skip to main content' : 'Langsung ke konten utama'}
      </a>

      {/* GPU-Composited Parallax Background Image Layer */}
      <div
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none z-0 overflow-hidden"
        style={{ contain: 'strict' }}
      >
        <motion.div
          className="absolute -top-[5vh] left-0 w-full h-[125vh] will-change-transform"
          style={
            prefersReducedMotion
              ? undefined
              : {
                  y: backgroundY,
                  backfaceVisibility: 'hidden',
                }
          }
        >
          <img
            src="https://res.cloudinary.com/airlanggapradana/image/upload/v1780067014/Gemini_Generated_Image_vsgdkrvsgdkrvsgd_pugw7v.webp"
            alt=""
            width={1920}
            height={1080}
            decoding="async"
            className="w-full h-full object-cover transform-gpu"
          />
        </motion.div>
        <div className="absolute inset-0 bg-gradient-to-b from-[#050A07] via-[#050A07]/25 to-[#050A07] z-10" />
      </div>

      {/* Lightweight Radial Ambient Glows */}
      <div
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none z-0"
        style={{
          contain: 'strict',
          backgroundImage:
            'radial-gradient(680px 380px at 50% 6%, rgba(217, 249, 157, 0.05), transparent 70%), radial-gradient(620px 620px at 5% 95%, rgba(6, 78, 59, 0.22), transparent 70%), radial-gradient(520px 520px at 96% 52%, rgba(140, 198, 63, 0.06), transparent 70%)',
        }}
      />

      {/* Scroll Progress System */}
      <LandingScrollProgress
        progress={smoothProgress}
        rawProgress={scrollYProgress}
        sections={landingSections}
        activeSection={activeSection}
        onNavigateSection={scrollToSection}
      />

      {/* Navigation (Floating Pill) */}
      <motion.div 
        initial={prefersReducedMotion ? false : { y: -40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        className="fixed top-4 sm:top-6 inset-x-0 z-50 flex justify-center px-3 sm:px-4 will-change-transform"
      >
        <nav aria-label={isEn ? 'KINDO primary navigation' : 'Navigasi utama Kindo'} className="bg-[#0B1410]/85 backdrop-blur-md border border-white/15 rounded-full w-full max-w-5xl px-3 sm:px-4 py-2 flex items-center justify-between gap-2 shadow-2xl shadow-black/50 transform-gpu">
          <a
            href="#beranda"
            onClick={(e) => { e.preventDefault(); scrollToSection('beranda'); }}
            className="flex items-center gap-2.5 pl-1.5 min-h-11 rounded-full shrink-0"
          >
             <div className="w-8 h-8 rounded-lg bg-white p-0.5 shadow-sm flex items-center justify-center shrink-0">
               <img src={KINDO_LOGO_URL} alt="Logo Kindo" width={32} height={32} className="w-full h-full object-contain" referrerPolicy="no-referrer" />
             </div>
             <span className="font-bold tracking-widest text-sm text-white/95 hidden min-[360px]:block">KINDO</span>
          </a>
          
          <div className="hidden md:flex items-center gap-5 lg:gap-7 text-sm font-medium">
            {landingSections.map((section) => (
              <a
                key={section.id}
                href={`#${section.id}`}
                onClick={(e) => { e.preventDefault(); scrollToSection(section.id); }}
                className={cn(
                  'min-h-11 inline-flex items-center cursor-pointer transition-colors relative',
                  activeSection === section.id
                    ? 'text-[#bef264] after:absolute after:bottom-1.5 after:left-1/2 after:-translate-x-1/2 after:w-1.5 after:h-1.5 after:bg-[#bef264] after:rounded-full'
                    : 'text-white/80 hover:text-white',
                )}
              >
                {section.label}
              </a>
            ))}
            <Link to="/panduan" className="min-h-11 inline-flex items-center text-white/85 hover:text-white transition-colors">
              {isEn ? 'User Guide' : 'Buku Panduan'}
            </Link>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setLanguage(isEn ? 'id' : 'en')}
              aria-label={isEn ? 'Ganti ke Bahasa Indonesia' : 'Switch to English'}
              className="hidden sm:inline-flex min-h-11 px-3 items-center gap-1.5 rounded-full text-xs font-bold text-white/85 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <Languages className="w-4 h-4" aria-hidden="true" />
              <span>{isEn ? 'EN' : 'ID'}</span>
            </button>

            <Link 
              to="/auth/login"
              className="hidden sm:inline-flex min-h-11 items-center text-sm font-medium px-3.5 text-white/85 hover:text-white transition-colors rounded-full"
            >
              {isEn ? 'Sign In' : 'Masuk'}
            </Link>
            <Link 
              to="/auth/register"
              className="min-h-11 bg-gradient-to-b from-[#d9f99d] to-[#bef264] hover:to-[#a3e635] text-[#050A07] px-4 sm:px-6 rounded-full text-xs sm:text-sm font-bold transition-all shadow-[0_0_20px_rgba(217,249,157,0.35)] inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <span>{isEn ? 'Get Started' : 'Mulai'}</span>
              <span className="hidden sm:inline">{isEn ? '' : 'Sekarang'}</span>
              <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            </Link>

            {/* Mobile Navigation Menu Button (< md) per KD-8 */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label={isEn ? 'Open navigation menu' : 'Buka menu navigasi'}
              aria-expanded={mobileMenuOpen}
              className="md:hidden w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </nav>
      </motion.div>

      {/* Mobile Navigation Sheet (KD-8: exposes Fitur, Cara Kerja, Tim Kami, Buku Panduan < 768px) */}
      <ModalSheet
        open={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        mobileVariant="sheet"
        maxWidthClass="sm:max-w-sm"
        title={isEn ? 'KINDO Navigation' : 'Menu Navigasi KINDO'}
      >
        <div className="space-y-2">
          {landingSections.map((section) => (
            <button
              key={section.id}
              type="button"
              onClick={() => scrollToSection(section.id)}
              className={cn(
                'w-full min-h-12 px-4 rounded-xl text-left text-base font-semibold flex items-center justify-between transition-colors cursor-pointer',
                activeSection === section.id
                  ? 'bg-teal-50 dark:bg-teal-950/50 text-[#0F766E] dark:text-[#5EEAD4]'
                  : 'text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800',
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
              <BookOpen className="w-4 h-4 text-[#0F766E] dark:text-[#5EEAD4]" aria-hidden="true" />
              {isEn ? 'User Guide' : 'Buku Panduan'}
            </span>
            <ChevronRight className="w-4 h-4 opacity-60" aria-hidden="true" />
          </Link>

          <div className="pt-3 mt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
            <button
              type="button"
              onClick={() => setLanguage(isEn ? 'id' : 'en')}
              className="w-full min-h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-800 dark:text-slate-200 flex items-center justify-center gap-2 cursor-pointer"
            >
              <Languages className="w-4 h-4" aria-hidden="true" />
              <span>{isEn ? 'Switch to Bahasa Indonesia' : 'Ganti ke English'}</span>
            </button>

            <div className="grid grid-cols-2 gap-2.5">
              <Link
                to="/auth/login"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-11 px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center justify-center"
              >
                {isEn ? 'Sign In' : 'Masuk'}
              </Link>
              <Link
                to="/auth/register"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-11 px-4 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-sm font-bold flex items-center justify-center gap-1.5"
              >
                <span>{isEn ? 'Register' : 'Daftar'}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </ModalSheet>

      <main id="landing-main" tabIndex={-1} className="outline-none">
      {/* Hero Section (scaled for 320x568 above-the-fold CTA visibility) */}
      <section id="beranda" aria-label={isEn ? 'KINDO Home' : 'Beranda Kindo'} className="pt-28 sm:pt-36 lg:pt-40 pb-16 sm:pb-20 px-4 sm:px-6 min-h-[82vh] flex flex-col items-center justify-center relative z-10 text-center">
        <motion.div
          style={
            prefersReducedMotion
              ? undefined
              : {
                  y: heroY,
                  scale: heroScale,
                  opacity: heroOpacity,
                  willChange: 'transform, opacity',
                }
          }
          className="w-full"
        >
        <motion.div 
          initial={prefersReducedMotion ? false : { opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
          className="flex flex-col items-center max-w-4xl mx-auto space-y-5 sm:space-y-8"
        >
          {/* Top Badge */}
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 backdrop-blur-sm text-xs sm:text-sm text-white/90">
            <span aria-hidden="true" className="w-2 h-2 rounded-full bg-[#d9f99d] shadow-[0_0_10px_#d9f99d]"></span>
            {isEn ? (
              <>Kindo UMS • KPSP &amp; <span className="text-white font-semibold">AI Guidance</span></>
            ) : (
              <>Kindo UMS • Skrining KPSP &amp; <span className="text-white font-semibold">Bantuan AI</span></>
            )}
            <ChevronRight className="w-3.5 h-3.5 text-white/70" aria-hidden="true" />
          </div>

          <h1 className="text-4xl sm:text-6xl lg:text-8xl font-medium leading-[1.1] tracking-tight text-white">
            {isEn ? (
              <>Health care that <span className="italic font-serif text-[#d9f99d] pr-1">grows</span> with your child.</>
            ) : (
              <>Kesehatan yang <span className="italic font-serif text-[#d9f99d] pr-2">tumbuh</span> bersama anak Anda.</>
            )}
          </h1>
          
          <p className="text-base sm:text-xl text-white/80 max-w-2xl leading-relaxed">
            {isEn
              ? 'Kindo UMS is a child growth and development monitoring platform (0–72 months) based on KPSP from Universitas Muhammadiyah Surakarta, featuring AI guidance and free health worker consultation.'
              : 'Kindo UMS adalah platform pemantauan tumbuh kembang anak usia 0–72 bulan berbasis KPSP dari Universitas Muhammadiyah Surakarta (UMS), dilengkapi analisis AI dan konsultasi tenaga kesehatan gratis.'}
          </p>

          <div className="flex flex-col items-center gap-5 pt-2 sm:pt-4 w-full">
            <Link 
              to="/auth/register"
              className="w-full sm:w-auto min-h-12 bg-gradient-to-b from-[#d9f99d] to-[#bef264] hover:to-[#a3e635] text-[#050A07] px-8 py-3.5 sm:py-4 rounded-full text-base font-bold transition-all shadow-[0_0_40px_rgba(217,249,157,0.3)] hover:shadow-[0_0_60px_rgba(217,249,157,0.4)] flex items-center justify-center gap-2 group"
            >
              <span>{isEn ? 'Start Free Screening' : 'Mulai Evaluasi Gratis'}</span>
              <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" aria-hidden="true" />
            </Link>
            <div className="flex flex-wrap justify-center gap-x-5 gap-y-2.5 sm:gap-8 text-sm text-white/80 font-medium">
              <span className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-[#d9f99d]" aria-hidden="true" /> {isEn ? 'Free to use' : 'Gratis digunakan'}</span>
              <span className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-[#d9f99d]" aria-hidden="true" /> {isEn ? 'Fast consultation' : 'Konsultasi cepat'}</span>
              <span className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-[#d9f99d]" aria-hidden="true" /> {isEn ? 'Structured KPSP results' : 'Hasil akurat'}</span>
            </div>
          </div>
        </motion.div>
        </motion.div>
      </section>

      {/* Glowing Cards / Features Section */}
      <section id="fitur" aria-label={isEn ? 'KINDO Features' : 'Fitur Kindo'} className="py-16 sm:py-24 relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-6">
        <motion.div 
          initial={prefersReducedMotion ? false : 'hidden'}
          whileInView="visible"
          viewport={{ once: true, margin: "-80px" }}
          variants={{
            hidden: { opacity: 0 },
            visible: {
              opacity: 1,
              transition: { staggerChildren: 0.16 }
            }
          }}
          className="grid md:grid-cols-3 gap-6"
        >
          {/* Card 1 */}
          <motion.div 
            variants={{
              hidden: { opacity: 0, y: 24 },
              visible: { opacity: 1, y: 0, transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] } }
            }}
            className="bg-[#0B1510]/85 border border-white/15 p-6 sm:p-8 rounded-[28px] sm:rounded-[32px] hover:bg-[#101E17]/90 transition-colors shadow-[0_8px_32px_rgba(0,0,0,0.5)] group relative overflow-hidden transform-gpu"
          >
            <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-[#d9f99d]/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />
            <div className="flex items-center gap-4 mb-4">
              <div className="w-10 h-10 rounded-xl border border-white/20 flex items-center justify-center bg-white/5 text-[#d9f99d]">
                <LineChart className="w-5 h-5" aria-hidden="true" />
              </div>
              <h2 className="font-medium text-lg text-white">{isEn ? 'Accurate Questionnaire' : 'Kuisioner Akurat'}</h2>
            </div>
            <p className="text-white/80 text-sm sm:text-base leading-relaxed mb-10">
              {isEn
                ? 'Questions tailored to specific age milestones from 0 months to 6 years for early developmental screening.'
                : 'Pertanyaan disesuaikan dengan rentang usia spesifik dari 0 bulan hingga 6 tahun untuk mendeteksi penyimpangan.'}
            </p>
            <div className="bg-white/5 border border-white/10 rounded-2xl p-6 relative">
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-16 h-16 bg-[#d9f99d]/20 blur-xl rounded-full" />
              <img src="https://images.unsplash.com/photo-1551288049-bebda4e38f71?auto=format&fit=crop&q=80&w=300" alt={isEn ? 'Child development data visualization' : 'Visualisasi data perkembangan anak'} width={300} height={96} loading="lazy" className="w-full h-24 object-cover rounded-xl opacity-40 mix-blend-screen" />
            </div>
          </motion.div>

          {/* Card 2 */}
          <motion.div 
            variants={{
              hidden: { opacity: 0, y: 30 },
              visible: { opacity: 1, y: 0, transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] } }
            }}
            className="bg-[#0B1510]/85 border border-white/15 p-6 sm:p-8 rounded-[28px] sm:rounded-[32px] hover:bg-[#101E17]/90 transition-colors shadow-[0_8px_32px_rgba(0,0,0,0.5)] group relative overflow-hidden md:-mt-8 transform-gpu"
          >
            <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-[#d9f99d]/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />
            <div className="flex items-center gap-4 mb-4">
              <div className="w-10 h-10 rounded-xl border border-white/20 flex items-center justify-center bg-white/5 text-[#d9f99d]">
                <Sparkles className="w-5 h-5" aria-hidden="true" />
              </div>
              <h2 className="font-medium text-lg text-white">{isEn ? 'Smart Analysis' : 'Analisis Cerdas'}</h2>
            </div>
            <p className="text-white/80 text-sm sm:text-base leading-relaxed mb-10">
              {isEn
                ? 'AI-assisted summaries that cut through confusion and highlight actionable daily stimulation steps.'
                : 'Bantuan AI yang memotong kebingungan dan menyoroti wawasan penting untuk tindakan perbaikan.'}
            </p>
            <div className="bg-white/5 border border-white/10 rounded-2xl p-6 relative flex items-end justify-center h-36" aria-hidden="true">
               <div className="absolute inset-0 bg-gradient-to-t from-[#d9f99d]/20 to-transparent rounded-2xl" />
               <div className="w-full h-1/2 border-t border-[#d9f99d]/50 relative">
                  <div className="absolute top-0 right-1/4 -translate-y-1/2 w-3 h-3 bg-[#d9f99d] rounded-full shadow-[0_0_15px_#d9f99d]" />
                  <span className="absolute -top-8 right-1/4 translate-x-4 text-xs font-bold text-[#d9f99d] bg-white/10 px-2 py-1 rounded-md">Optimal</span>
               </div>
            </div>
          </motion.div>

          {/* Card 3 */}
          <motion.div 
            variants={{
              hidden: { opacity: 0, y: 24 },
              visible: { opacity: 1, y: 0, transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] } }
            }}
            className="bg-[#0B1510]/85 border border-white/15 p-6 sm:p-8 rounded-[28px] sm:rounded-[32px] hover:bg-[#101E17]/90 transition-colors shadow-[0_8px_32px_rgba(0,0,0,0.5)] group relative overflow-hidden transform-gpu"
          >
            <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-[#d9f99d]/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />
            <div className="flex items-center gap-4 mb-4">
              <div className="w-10 h-10 rounded-xl border border-white/20 flex items-center justify-center bg-white/5 text-[#d9f99d]">
                <Shield className="w-5 h-5" aria-hidden="true" />
              </div>
              <h2 className="font-medium text-lg text-white">{isEn ? 'Health Worker Consultation' : 'Konsultasi Nakes'}</h2>
            </div>
            <p className="text-white/80 text-sm sm:text-base leading-relaxed mb-10">
              {isEn
                ? 'Connect with verified midwives and doctors so you can follow up quickly and confidently.'
                : 'Terhubung dengan bidan dan dokter sehingga Anda dapat bergerak cepat, tanpa risiko keraguan.'}
            </p>
            <div className="bg-white/5 border border-white/10 rounded-2xl p-6 relative flex items-center justify-center h-36" aria-hidden="true">
               <div className="w-20 h-20 rounded-full border border-white/20 flex items-center justify-center relative">
                 <div className="w-10 h-10 rounded-full border border-[#d9f99d]/50 flex items-center justify-center bg-[#d9f99d]/10 shadow-[0_0_20px_rgba(217,249,157,0.3)]">
                   <Shield className="w-4 h-4 text-[#d9f99d]" />
                 </div>
                 <div className="absolute -inset-4 border border-white/5 rounded-full" />
               </div>
            </div>
          </motion.div>
        </motion.div>
      </section>

      {/* How It Works Layer */}
      <section id="cara-kerja" aria-label={isEn ? 'How KINDO Works' : 'Cara Kerja Kindo'} className="py-20 sm:py-32 relative z-10 border-t border-white/10 bg-white/[0.02]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid lg:grid-cols-2 gap-12 lg:gap-16 items-center">
            <motion.div 
              initial={prefersReducedMotion ? false : { opacity: 0, x: -30 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, margin: "-80px" }}
              transition={{ duration: 0.7 }}
              className="space-y-6"
            >
              <h2 className="text-3xl sm:text-4xl lg:text-5xl font-medium tracking-tight text-white">
                {isEn ? 'Simple, Safe & Fast Process.' : 'Proses yang Mudah, Aman & Cepat.'}
              </h2>
              <p className="text-base sm:text-lg text-white/80 leading-relaxed">
                {isEn
                  ? 'Our platform helps reduce parent confusion when reading the Maternal and Child Health (KIA) handbook by digitizing KPSP checks for easy screening from home.'
                  : 'Platform kami ditujukan mereduksi kebingungan orang tua saat membaca buku KIA (Kesehatan Ibu dan Anak). Kami mendigitalisasikan proses tersebut agar setiap pengecekan bisa dilakukan langsung dari rumah.'}
              </p>
            </motion.div>
            <motion.div 
              initial={prefersReducedMotion ? false : 'hidden'}
              whileInView="visible"
              viewport={{ once: true, margin: "-80px" }}
              variants={{
                hidden: { opacity: 0 },
                visible: {
                  opacity: 1,
                  transition: { staggerChildren: 0.16 }
                }
              }}
              className="space-y-4"
            >
              {(isEn
                ? [
                    { step: '01', title: 'Create Child Profile', desc: 'Enter your child’s gender and age to personalize screening.' },
                    { step: '02', title: 'Answer KPSP Questions', desc: 'Questions match your child’s exact developmental age bracket.' },
                    { step: '03', title: 'Get Instant Report', desc: 'Structured KPSP evaluation report with AI stimulation guidance.' },
                    { step: '04', title: 'Clinical Follow-Up', desc: 'Virtual consultation with verified health professionals.' },
                  ]
                : [
                    { step: '01', title: 'Buat Profil Anak', desc: 'Isi data jenis kelamin dan tanggal lahir anak untuk mendaftar.' },
                    { step: '02', title: 'Jawab Kuisioner', desc: 'Pertanyaan disesuaikan dengan usia persis anak.' },
                    { step: '03', title: 'Dapatkan Laporan', desc: 'Laporan evaluasi beserta analisis asisten AI medis.' },
                    { step: '04', title: 'Tindakan Medis', desc: 'Konsultasi virtual dengan nakes tersertifikasi.' },
                  ]
              ).map((item) => (
                <motion.div 
                  key={item.step} 
                  variants={{
                    hidden: { opacity: 0, x: 24 },
                    visible: { opacity: 1, x: 0, transition: { duration: 0.5 } }
                  }}
                  className="flex gap-5 p-5 sm:p-6 rounded-[24px] bg-[#0B1510]/85 border border-white/15 hover:bg-[#101E17]/90 transition-colors transform-gpu"
                >
                  <div className="text-xl font-serif italic text-[#d9f99d] pt-0.5 tabular-nums">{item.step}</div>
                  <div>
                    <h3 className="text-lg sm:text-xl font-medium mb-1.5 text-white">{item.title}</h3>
                    <p className="text-white/75 text-sm sm:text-base leading-relaxed">{item.desc}</p>
                  </div>
                </motion.div>
              ))}
            </motion.div>
        </div>
      </section>

      {/* Our Team */}
      <section id="tim-kami" aria-label={isEn ? 'KINDO Development Team' : 'Tim Pengembang Kindo'} className="py-20 sm:py-32 relative z-10 border-t border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 text-center">
          <motion.div 
            initial={prefersReducedMotion ? false : { opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-80px" }}
            transition={{ duration: 0.6 }}
            className="max-w-2xl mx-auto mb-12 sm:mb-16"
          >
             <h2 className="text-3xl sm:text-4xl font-medium tracking-tight mb-4 text-white">
               {isEn ? 'Built by Our Dedicated Team' : 'Dikembangkan Oleh Tim Kindo UMS'}
             </h2>
             <p className="text-base text-white/80 leading-relaxed">
               {isEn
                 ? 'Students of Universitas Muhammadiyah Surakarta (UMS) dedicated to advancing early childhood health monitoring.'
                 : 'Mahasiswa Universitas Muhammadiyah Surakarta (UMS) mendedikasikan platform ini demi kesehatan dan deteksi dini tumbuh kembang anak Indonesia.'}
             </p>
          </motion.div>
          <motion.div 
            initial={prefersReducedMotion ? false : 'hidden'}
            whileInView="visible"
            viewport={{ once: true, margin: "-50px" }}
            variants={{
              hidden: { opacity: 0 },
              visible: {
                opacity: 1,
                transition: { staggerChildren: 0.1 }
              }
            }}
            className="flex flex-wrap justify-center gap-3.5 sm:gap-6 max-w-6xl mx-auto"
          >
            {[
              { name: 'ASROFI NOOR MASITHOH', role: 'Developer', photo: '/team/asrofi.webp' },
              { name: 'PUTRI AZZAHRA NAMORA', role: 'Developer', photo: '/team/putri.webp' },
              { name: 'REJA ARRAFI', role: 'Developer', photo: '/team/reja.webp' },
              { name: 'AIRLANGGA PRADANA PRAKUSA', role: 'Developer', photo: '/team/rangga.webp' },
              { name: 'SHAFWAN AULIA RAHMAN', role: 'Developer', photo: '/team/shafwan.webp' },
            ].map((member) => (
              <motion.div 
                key={member.name} 
                variants={{
                  hidden: { opacity: 0, scale: 0.94, y: 16 },
                  visible: { opacity: 1, scale: 1, y: 0, transition: { duration: 0.45 } }
                }}
                className="w-[calc(50%-8px)] sm:w-[calc(33.333%-16px)] lg:w-[calc(20%-20px)] max-w-[210px] shrink-0 group"
              >
                <div className="aspect-[3/4] w-full rounded-[24px] sm:rounded-[28px] overflow-hidden mb-3 bg-white/5 border border-white/15 group-hover:border-[#d9f99d]/50 transition-all duration-300 relative shadow-lg shadow-black/40">
                   <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent z-10 pointer-events-none" />
                   <img 
                      src={member.photo} 
                      alt={member.name} 
                      className="w-full h-full object-cover object-top grayscale opacity-80 group-hover:grayscale-0 group-hover:opacity-100 group-hover:scale-105 transition-all duration-500"
                      loading="lazy"
                    />
                    <div className="absolute bottom-3.5 inset-x-3.5 z-20 text-left">
                      <h3 className="text-xs sm:text-sm font-semibold text-white tracking-tight leading-snug mb-1">
                        {member.name}
                      </h3>
                      <p className="text-xs font-medium text-[#d9f99d] tracking-wide">
                        {member.role}
                      </p>
                    </div>
                </div>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>
      </main>

      {/* Footer */}
      <footer className="py-12 pb-[calc(3rem+env(safe-area-inset-bottom,0px))] border-t border-white/10 relative z-10 bg-black/30 text-center flex flex-col items-center" aria-label={isEn ? 'KINDO Footer' : 'Footer Kindo'}>
        <p className="text-xs tracking-widest uppercase text-white/70 font-semibold mb-8">
          {isEn ? 'Supported by Academic Institution' : 'Didukung oleh Institusi Besar'}
        </p>
        <div className="flex flex-wrap justify-center items-center gap-8 sm:gap-16 opacity-80 hover:opacity-100 transition-all duration-500 mb-14 px-6">
           <a
             href="https://www.ums.ac.id/"
             target="_blank"
             rel="noopener noreferrer"
             aria-label="Situs resmi Universitas Muhammadiyah Surakarta (UMS)"
             className="min-h-11 inline-flex flex-col items-center gap-2.5 px-2 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#d9f99d] rounded-lg"
           >
             <img src="https://res.cloudinary.com/airlanggapradana/image/upload/v1779886057/Resmi_Logo_UMS_White_FullText_1_pygmt0.webp" alt="Logo Universitas Muhammadiyah Surakarta (UMS)" width={160} height={40} loading="lazy" className="h-10 w-auto object-contain brightness-0 invert" />
             <span className="text-xs font-medium text-white/80">Universitas Muhammadiyah Surakarta (UMS)</span>
           </a>
        </div>
        
        <div className="w-full max-w-5xl border-t border-white/15 pt-8 flex flex-col sm:flex-row justify-between items-center gap-4 px-6 text-xs sm:text-sm text-white/75">
           <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-md bg-white/95 p-0.5 flex items-center justify-center shrink-0">
                <img src={KINDO_LOGO_URL} alt="Logo Kindo UMS" width={24} height={24} loading="lazy" className="w-full h-full object-contain" referrerPolicy="no-referrer" />
              </div>
              <span>© {new Date().getFullYear()} Kindo UMS — Universitas Muhammadiyah Surakarta.</span>
           </div>
           <nav aria-label={isEn ? 'Footer links' : 'Tautan footer'} className="flex flex-wrap justify-center items-center gap-x-5 gap-y-1">
             <Link to="/panduan" className="min-h-11 inline-flex items-center text-sm font-semibold text-white/90 hover:text-white transition-colors">
               {isEn ? 'User Guide' : 'Buku Panduan'}
             </Link>
             <Link to="/auth/login" className="min-h-11 inline-flex items-center text-white/80 hover:text-white transition-colors">
               {isEn ? 'Sign In' : 'Masuk'}
             </Link>
             <Link to="/auth/register" className="min-h-11 inline-flex items-center text-white/80 hover:text-white transition-colors">
               {isEn ? 'Register' : 'Daftar Akun'}
             </Link>
             <Link to="/privacy-policy" className="min-h-11 inline-flex items-center text-white/80 hover:text-white transition-colors">
               {isEn ? 'Privacy Policy' : 'Kebijakan Privasi'}
             </Link>
             <Link to="/terms-of-service" className="min-h-11 inline-flex items-center text-white/80 hover:text-white transition-colors">
               {isEn ? 'Terms of Service' : 'Syarat dan Ketentuan'}
             </Link>
           </nav>
        </div>
      </footer>
    </div>
  );
}
