import React, { useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { ArrowLeft, FileText, CheckCircle2, AlertTriangle, Scale, Stethoscope, Home, Languages } from 'lucide-react';
import { applySEO, PAGE_SEO } from '../lib/seo';
import { KINDO_LOGO_URL } from './PageTransition';
import { useLanguage } from '../contexts/LanguageContext';

export default function TermsOfServiceView() {
  const navigate = useNavigate();
  const { language, setLanguage } = useLanguage();
  const isEn = language === 'en';

  useEffect(() => {
    applySEO({
      ...PAGE_SEO.termsOfService(),
      ogLocale: isEn ? 'en_US' : 'id_ID',
    });
    window.scrollTo(0, 0);
  }, [isEn]);

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#050A07] text-slate-800 dark:text-slate-100 font-sans selection:bg-[#0F766E] selection:text-white dark:selection:bg-[#d9f99d] dark:selection:text-[#050A07]">
      <a href="#legal-main" className="skip-link">
        {isEn ? 'Skip to main content' : 'Langsung ke konten utama'}
      </a>

      {/* Top Header */}
      <header className="sticky top-0 z-40 bg-white/90 dark:bg-[#050A07]/85 backdrop-blur-md border-b border-slate-200 dark:border-white/15 px-4 sm:px-8 py-3">
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-2">
          <Link
            to="/"
            className="min-h-11 inline-flex items-center gap-2.5 text-slate-900 dark:text-white hover:opacity-85 transition-opacity"
          >
            <div className="w-8 h-8 rounded-lg bg-white border border-slate-200 dark:border-transparent p-0.5 flex items-center justify-center shrink-0">
              <img
                src={KINDO_LOGO_URL}
                alt="Logo Kindo"
                width={32}
                height={32}
                className="w-full h-full object-contain"
                referrerPolicy="no-referrer"
              />
            </div>
            <span className="font-bold tracking-wider text-sm">KINDO</span>
          </Link>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLanguage(isEn ? 'id' : 'en')}
              aria-label={isEn ? 'Ganti ke Bahasa Indonesia' : 'Switch to English'}
              className="min-h-11 px-3 rounded-full border border-slate-200 dark:border-white/15 bg-white dark:bg-white/5 text-slate-700 dark:text-white/90 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Languages className="w-4 h-4" aria-hidden="true" />
              <span>{isEn ? 'EN' : 'ID'}</span>
            </button>

            <button
              type="button"
              onClick={() => navigate(-1)}
              className="min-h-11 inline-flex items-center gap-2 text-sm font-semibold px-4 rounded-full bg-slate-100 dark:bg-white/10 border border-slate-200 dark:border-white/15 text-slate-800 dark:text-white hover:bg-slate-200 dark:hover:bg-white/15 transition-colors cursor-pointer"
              aria-label={isEn ? 'Go back to previous page' : 'Kembali ke halaman sebelumnya'}
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>{isEn ? 'Back' : 'Kembali'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main id="legal-main" tabIndex={-1} className="max-w-4xl mx-auto px-4 sm:px-8 py-8 sm:py-12 outline-none">
        {/* Breadcrumb Navigation */}
        <nav aria-label="Breadcrumb" className="mb-6 text-sm text-slate-600 dark:text-white/75">
          <ol className="flex flex-wrap items-center gap-2">
            <li>
              <Link to="/" className="min-h-11 inline-flex items-center gap-1.5 hover:text-[#0F766E] dark:hover:text-[#d9f99d] transition-colors">
                <Home className="w-4 h-4" aria-hidden="true" />
                <span>{isEn ? 'Home' : 'Beranda'}</span>
              </Link>
            </li>
            <li aria-hidden="true">/</li>
            <li className="text-[#0F766E] dark:text-[#d9f99d] font-semibold" aria-current="page">
              {isEn ? 'Terms of Service' : 'Syarat dan Ketentuan'}
            </li>
          </ol>
        </nav>

        {/* Hero Title */}
        <div className="mb-10 border-b border-slate-200 dark:border-white/15 pb-8">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-50 dark:bg-emerald-500/15 border border-teal-200 dark:border-emerald-500/30 text-[#0F766E] dark:text-[#d9f99d] text-xs font-semibold mb-4">
            <Scale className="w-4 h-4" aria-hidden="true" />
            <span>{isEn ? 'Platform Terms of Service' : 'Ketentuan Layanan Platform'}</span>
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 dark:text-white mb-4">
            {isEn ? 'Terms of Service' : 'Syarat dan Ketentuan Layanan'}
          </h1>
          <p className="text-slate-600 dark:text-white/80 text-base leading-relaxed">
            {isEn
              ? 'Last updated: November 7, 2026. Please read these terms and conditions carefully before using KINDO.'
              : 'Terakhir diperbarui: 7 November 2026. Mohon baca syarat dan ketentuan ini dengan saksama sebelum menggunakan layanan Kindo.'}
          </p>
        </div>

        {/* Content Sections */}
        <div className="space-y-10 text-slate-700 dark:text-white/85 leading-relaxed text-base">
          <section aria-labelledby="tos-1" className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-white/10 border border-teal-200 dark:border-white/15 flex items-center justify-center text-[#0F766E] dark:text-[#d9f99d] shrink-0">
                <FileText className="w-4 h-4" aria-hidden="true" />
              </div>
              <h2 id="tos-1" className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                {isEn ? '1. Acceptance of Terms' : '1. Penerimaan Ketentuan'}
              </h2>
            </div>
            <p>
              {isEn ? (
                <>By accessing and registering on KINDO (<a href="https://kindo.fun" className="text-[#0F766E] dark:text-[#d9f99d] underline">kindo.fun</a>), you confirm that you have read, understood, and agreed to be bound by these Terms of Service. If you do not agree, please refrain from using the platform.</>
              ) : (
                <>Dengan mengakses dan mendaftar di platform Kindo (<a href="https://kindo.fun" className="text-[#0F766E] dark:text-[#d9f99d] underline">kindo.fun</a>), Anda menyatakan telah membaca, memahami, dan menyetujui untuk terikat oleh Syarat dan Ketentuan ini. Jika Anda tidak menyetujui ketentuan ini, Anda disarankan untuk tidak menggunakan platform ini.</>
              )}
            </p>
          </section>

          <section aria-labelledby="tos-2" className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-white/10 border border-teal-200 dark:border-white/15 flex items-center justify-center text-[#0F766E] dark:text-[#d9f99d] shrink-0">
                <Stethoscope className="w-4 h-4" aria-hidden="true" />
              </div>
              <h2 id="tos-2" className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                {isEn ? '2. Medical Disclaimer & Early Detection' : '2. Sifat Layanan Medis & Deteksi Dini'}
              </h2>
            </div>
            <div className="p-5 rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 text-amber-950 dark:text-amber-100 space-y-2 text-sm sm:text-base">
              <div className="flex items-center gap-2 font-bold text-amber-900 dark:text-amber-300">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
                <span>{isEn ? 'Important Medical Notice' : 'Pemberitahuan Medis Penting'}</span>
              </div>
              <p className="leading-relaxed">
                {isEn ? (
                  <>KINDO is a digital self-screening instrument based on the Indonesian Ministry of Health KPSP standard. Questionnaire scores and AI summaries serve as <strong>early detection and educational guidance</strong>, not a definitive medical diagnosis.</>
                ) : (
                  <>Kindo adalah instrumen skrining mandiri digital berbasis KPSP Kementerian Kesehatan RI. Hasil kuisioner, skor evaluasi, dan analisis kecerdasan buatan bersifat sebagai <strong>deteksi dini dan bahan edukasi</strong>, bukan diagnosa medis definitif.</>
                )}
              </p>
            </div>
            <p>
              {isEn
                ? 'Users are advised to always confirm screening evaluations with a pediatrician, general practitioner, midwife at Posyandu, or primary health facility (Puskesmas).'
                : 'Pengguna disarankan untuk selalu mengonfirmasikan hasil evaluasi perkembangan kepada dokter spesialis anak, dokter umum, bidan di Posyandu, atau fasilitas kesehatan primer (Puskesmas).'}
            </p>
          </section>

          <section aria-labelledby="tos-3" className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-white/10 border border-teal-200 dark:border-white/15 flex items-center justify-center text-[#0F766E] dark:text-[#d9f99d] shrink-0">
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              </div>
              <h2 id="tos-3" className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                {isEn ? '3. Account & User Responsibilities' : '3. Akun dan Tanggung Jawab Pengguna'}
              </h2>
            </div>
            <ul className="list-disc pl-6 space-y-2.5">
              <li>{isEn ? 'Users must provide truthful and accurate age and questionnaire responses so evaluations match the child’s developmental stage.' : 'Pengguna wajib memberikan data yang jujur dan akurat saat mengisi tanggal lahir dan respon kuesioner anak agar evaluasi tepat sasaran.'}</li>
              <li>{isEn ? 'Users are fully responsible for maintaining the security of their passwords and account activities.' : 'Pengguna bertanggung jawab penuh atas keamanan kata sandi dan aktivitas yang dilakukan melalui akun pribadinya.'}</li>
              <li>{isEn ? 'Health professionals joining KINDO must hold valid medical qualifications or practice licenses under Indonesian law.' : 'Tenaga kesehatan yang tergabung di Kindo wajib memiliki kualifikasi atau izin praktik yang sah sesuai peraturan perundang-undangan di Indonesia.'}</li>
            </ul>
          </section>

          <section aria-labelledby="tos-4" className="space-y-4">
            <h2 id="tos-4" className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
              {isEn ? '4. Service Fees' : '4. Biaya Layanan'}
            </h2>
            <p>
              {isEn ? (
                <>KINDO can be accessed and used <strong className="text-slate-900 dark:text-white">free of charge</strong> by parents for KPSP questionnaires, AI reports, stimulation guides, and developmental teleconsultation.</>
              ) : (
                <>Platform Kindo dapat diakses dan digunakan secara <strong className="text-slate-900 dark:text-white">gratis</strong> oleh orang tua untuk pengisian kuisioner KPSP, penerimaan laporan AI, panduan stimulasi, serta komunikasi telekonsultasi tumbuh kembang anak.</>
              )}
            </p>
          </section>

          <section aria-labelledby="tos-5" className="space-y-4">
            <h2 id="tos-5" className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
              {isEn ? '5. Intellectual Property' : '5. Hak Kekayaan Intelektual'}
            </h2>
            <p>
              {isEn
                ? 'All source code, visual designs, the KINDO logo, and supporting materials are developed by students of Universitas Muhammadiyah Surakarta and protected under applicable Indonesian copyright law.'
                : 'Seluruh kode sumber, desain grafis, logo Kindo, serta materi pendukung dikembangkan oleh tim mahasiswa Universitas Muhammadiyah Surakarta dan dilindungi oleh undang-undang hak cipta yang berlaku di Republik Indonesia.'}
            </p>
          </section>

          <section aria-labelledby="tos-6" className="space-y-4 border-t border-slate-200 dark:border-white/15 pt-8">
            <h2 id="tos-6" className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
              {isEn ? '6. Changes to Terms' : '6. Perubahan Ketentuan'}
            </h2>
            <p>
              {isEn
                ? 'We reserve the right to update these Terms of Service to comply with evolving digital health regulations. Updates will be reflected by the revision date on this page.'
                : 'Kami berhak memperbarui Syarat dan Ketentuan ini sewaktu-waktu demi mematuhi perkembangan regulasi kesehatan digital. Perubahan akan diumumkan melalui pembaruan tanggal di halaman ini.'}
            </p>
          </section>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 dark:border-white/15 py-8 pb-[calc(2rem+env(safe-area-inset-bottom,0px))] px-4 text-center text-sm text-slate-600 dark:text-white/75">
        <div className="max-w-4xl mx-auto flex flex-col sm:flex-row justify-between items-center gap-4">
          <p>© {new Date().getFullYear()} Kindo. All rights reserved.</p>
          <nav aria-label={isEn ? 'Footer links' : 'Tautan footer'} className="flex flex-wrap justify-center gap-6">
            <Link to="/panduan" className="min-h-11 inline-flex items-center hover:text-[#0F766E] dark:hover:text-white transition-colors">
              {isEn ? 'User Guide' : 'Buku Panduan'}
            </Link>
            <Link to="/privacy-policy" className="min-h-11 inline-flex items-center hover:text-[#0F766E] dark:hover:text-white transition-colors">
              {isEn ? 'Privacy Policy' : 'Kebijakan Privasi'}
            </Link>
            <Link to="/" className="min-h-11 inline-flex items-center hover:text-[#0F766E] dark:hover:text-white transition-colors">
              {isEn ? 'Home' : 'Beranda'}
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}

