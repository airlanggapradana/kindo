import React, { useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { ArrowLeft, ShieldCheck, Lock, Eye, Database, HeartHandshake, Home, Languages } from 'lucide-react';
import { applySEO, PAGE_SEO } from '../lib/seo';
import { KINDO_LOGO_URL } from './PageTransition';
import { useLanguage } from '../contexts/LanguageContext';

export default function PrivacyPolicyView() {
  const navigate = useNavigate();
  const { language, setLanguage } = useLanguage();
  const isEn = language === 'en';

  useEffect(() => {
    applySEO({
      ...PAGE_SEO.privacyPolicy(),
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
              {isEn ? 'Privacy Policy' : 'Kebijakan Privasi'}
            </li>
          </ol>
        </nav>

        {/* Hero Title */}
        <div className="mb-10 border-b border-slate-200 dark:border-white/15 pb-8">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-50 dark:bg-emerald-500/15 border border-teal-200 dark:border-emerald-500/30 text-[#0F766E] dark:text-[#d9f99d] text-xs font-semibold mb-4">
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            <span>{isEn ? 'Privacy & Child Data Protection' : 'Privasi & Perlindungan Data Anak'}</span>
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 dark:text-white mb-4">
            {isEn ? 'KINDO Privacy Policy' : 'Kebijakan Privasi Kindo'}
          </h1>
          <p className="text-slate-600 dark:text-white/80 text-base leading-relaxed">
            {isEn
              ? 'Last updated: November 7, 2026. We are committed to protecting your privacy and your child’s developmental records with the highest security standards.'
              : 'Terakhir diperbarui: 7 November 2026. Kami berkomitmen untuk melindungi privasi Anda serta data tumbuh kembang buah hati Anda dengan standar keamanan tertinggi.'}
          </p>
        </div>

        {/* Content Sections */}
        <div className="space-y-10 text-slate-700 dark:text-white/85 leading-relaxed text-base">
          <section aria-labelledby="section-1" className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-white/10 border border-teal-200 dark:border-white/15 flex items-center justify-center text-[#0F766E] dark:text-[#d9f99d] shrink-0">
                <Eye className="w-4 h-4" aria-hidden="true" />
              </div>
              <h2 id="section-1" className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                {isEn ? '1. Information We Collect' : '1. Informasi yang Kami Kumpulkan'}
              </h2>
            </div>
            <p>
              {isEn
                ? 'KINDO collects the information necessary to provide child growth and development screening based on the Indonesian Ministry of Health KPSP instrument:'
                : 'Kindo mengumpulkan informasi yang diperlukan untuk menyelenggarakan pemantauan tumbuh kembang anak berbasis Kuesioner Pra Skrining Perkembangan (KPSP) dari Kementerian Kesehatan RI:'}
            </p>
            <ul className="list-disc pl-6 space-y-2.5">
              <li>
                <strong className="text-slate-900 dark:text-white">{isEn ? 'User Account Data:' : 'Data Akun Pengguna:'}</strong>{' '}
                {isEn ? 'Email address, full name, and user role (parent or health worker).' : 'Alamat email, nama lengkap, dan peran pengguna (orang tua atau tenaga kesehatan).'}
              </li>
              <li>
                <strong className="text-slate-900 dark:text-white">{isEn ? 'Child Profile Data:' : 'Data Profil Anak:'}</strong>{' '}
                {isEn ? 'Child’s name (or initials), gender, and age/birth date to determine the exact KPSP age bracket (0 to 72 months).' : 'Nama anak (atau inisial), jenis kelamin, dan tanggal lahir untuk menentukan kelompok kuesioner usia yang presisi (0 hingga 72 bulan).'}
              </li>
              <li>
                <strong className="text-slate-900 dark:text-white">{isEn ? 'Questionnaire Responses:' : 'Jawaban Kuesioner:'}</strong>{' '}
                {isEn ? 'Screening responses across gross motor, fine motor, speech/language, and social independence aspects.' : 'Hasil respon terhadap pertanyaan skrining perkembangan gerak kasar, gerak halus, bahasa/bicara, dan kemandirian/sosial.'}
              </li>
              <li>
                <strong className="text-slate-900 dark:text-white">{isEn ? 'Consultation & Communication Data:' : 'Data Komunikasi & Telekonsultasi:'}</strong>{' '}
                {isEn ? 'Consultation message history between parents and verified health workers.' : 'Riwayat pesan konsultasi antara orang tua dan tenaga kesehatan resmi (bidan/dokter).'}
              </li>
            </ul>
          </section>

          <section aria-labelledby="section-2" className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-white/10 border border-teal-200 dark:border-white/15 flex items-center justify-center text-[#0F766E] dark:text-[#d9f99d] shrink-0">
                <Database className="w-4 h-4" aria-hidden="true" />
              </div>
              <h2 id="section-2" className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                {isEn ? '2. How We Use Information' : '2. Penggunaan Informasi'}
              </h2>
            </div>
            <p>{isEn ? 'Collected information is used solely to:' : 'Informasi yang dikumpulkan digunakan semata-mata untuk tujuan:'}</p>
            <ul className="list-disc pl-6 space-y-2.5">
              <li>{isEn ? 'Generate accurate, age-matched child developmental screening evaluations.' : 'Menghasilkan analisis evaluasi perkembangan anak yang akurat dan tepat usia.'}</li>
              <li>{isEn ? 'Provide targeted daily stimulation guidance for parents at home.' : 'Memberikan panduan stimulasi harian terarah bagi orang tua di rumah.'}</li>
              <li>{isEn ? 'Facilitate online consultations with verified health professionals.' : 'Memfasilitasi konsultasi daring dengan tenaga kesehatan terverifikasi.'}</li>
              <li>{isEn ? 'Help locate nearby community health centers (Puskesmas) when further intervention is needed.' : 'Membantu pencarian fasilitas kesehatan atau Puskesmas rujukan terdekat secara geografis saat dibutuhkan intervensi lanjutan.'}</li>
            </ul>
          </section>

          <section aria-labelledby="section-3" className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-white/10 border border-teal-200 dark:border-white/15 flex items-center justify-center text-[#0F766E] dark:text-[#d9f99d] shrink-0">
                <Lock className="w-4 h-4" aria-hidden="true" />
              </div>
              <h2 id="section-3" className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                {isEn ? '3. Data Security & Confidentiality' : '3. Keamanan Data & Kerahasiaan'}
              </h2>
            </div>
            <p>{isEn ? 'We apply strict technical and organizational safeguards:' : 'Kami menerapkan langkah-langkah teknis dan organisasional yang ketat:'}</p>
            <ul className="list-disc pl-6 space-y-2.5">
              <li>{isEn ? 'Data is stored in encrypted Google Firebase Cloud Firestore protected by strict Firestore Security Rules.' : 'Data disimpan dalam basis data terenkripsi Google Firebase Cloud Firestore dengan aturan keamanan ketat (Firestore Security Rules).'}</li>
              <li>{isEn ? 'Your child’s records are accessible only to your parent account and your assigned health worker.' : 'Data anak Anda hanya dapat diakses oleh akun orang tua yang bersangkutan dan nakes yang dipilih dalam sesi konsultasi aktif.'}</li>
              <li>
                {isEn ? (
                  <>KINDO <strong className="text-slate-900 dark:text-white">never sells, rents, or trades</strong> your or your child’s personal data to any third party.</>
                ) : (
                  <>Kindo <strong className="text-slate-900 dark:text-white">tidak pernah menjual, menyewakan, atau memperdagangkan</strong> data pribadi Anda atau anak Anda kepada pihak ketiga mana pun.</>
                )}
              </li>
            </ul>
          </section>

          <section aria-labelledby="section-4" className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-white/10 border border-teal-200 dark:border-white/15 flex items-center justify-center text-[#0F766E] dark:text-[#d9f99d] shrink-0">
                <HeartHandshake className="w-4 h-4" aria-hidden="true" />
              </div>
              <h2 id="section-4" className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                {isEn ? '4. Role of Artificial Intelligence (AI)' : '4. Peran Kecerdasan Buatan (AI)'}
              </h2>
            </div>
            <p>
              {isEn ? (
                <>KINDO uses artificial intelligence (Google Gemini API) to draft easy-to-understand summaries and organize stimulation tips. AI serves as early educational support and is <strong className="text-slate-900 dark:text-white">not a replacement for an official medical diagnosis</strong> from a pediatrician.</>
              ) : (
                <>Kindo memanfaatkan teknologi kecerdasan buatan (Google Gemini API) untuk membantu menyusun ringkasan bahasa yang mudah dimengerti serta mengelompokkan rekomendasi stimulasi. AI bertindak sebagai pendukung edukasi awal dan <strong className="text-slate-900 dark:text-white">bukan pengganti diagnosa medis resmi</strong> dari dokter spesialis anak.</>
              )}
            </p>
          </section>

          <section aria-labelledby="section-5" className="space-y-4">
            <h2 id="section-5" className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
              {isEn ? '5. User Rights' : '5. Hak Pengguna'}
            </h2>
            <p>
              {isEn
                ? 'You have the right to view, update child profiles, and request deletion of your account and screening history at any time via the in-app Help & Data Rights (UU PDP) menu or by contacting the KINDO team at Universitas Muhammadiyah Surakarta.'
                : 'Anda berhak melihat, memperbarui profil anak, serta meminta penghapusan akun beserta riwayat kuesioner kapan saja melalui pengaturan akun atau menghubungi tim pengembang Kindo di Universitas Muhammadiyah Surakarta.'}
            </p>
          </section>

          <section aria-labelledby="section-6" className="space-y-4 border-t border-slate-200 dark:border-white/15 pt-8">
            <h2 id="section-6" className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
              {isEn ? '6. Contact Us' : '6. Hubungi Kami'}
            </h2>
            <p>
              {isEn
                ? 'If you have questions regarding this Privacy Policy, please contact us:'
                : 'Jika Anda memiliki pertanyaan mengenai Kebijakan Privasi ini, silakan hubungi kami melalui:'}
            </p>
            <div className="p-5 rounded-2xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/15 text-slate-700 dark:text-white/85 space-y-1.5 shadow-xs">
              <p><strong className="text-slate-900 dark:text-white">{isEn ? 'KINDO Development Team' : 'Tim Pengembang Kindo'}</strong></p>
              <p>
                <a
                  href="https://www.ums.ac.id/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#0F766E] dark:text-[#d9f99d] hover:underline underline-offset-4 transition-colors"
                >
                  Universitas Muhammadiyah Surakarta (UMS)
                </a>
              </p>
              <p>Jl. A. Yani, Pabelan, Kartasura, Sukoharjo, Jawa Tengah 57169</p>
              <p>{isEn ? 'Website:' : 'Situs Web:'}{' '}
                <a href="https://kindo.fun" className="text-[#0F766E] dark:text-[#d9f99d] underline">https://kindo.fun</a>
              </p>
            </div>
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
            <Link to="/terms-of-service" className="min-h-11 inline-flex items-center hover:text-[#0F766E] dark:hover:text-white transition-colors">
              {isEn ? 'Terms of Service' : 'Syarat & Ketentuan'}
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

