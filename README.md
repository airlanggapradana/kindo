<div align="center">

  <img src="https://res.cloudinary.com/airlanggapradana/image/upload/v1793887621/Smiling_Child_Growth_Healthcare_Logo_bwwi6q.png" alt="GrowthSync KINDO Logo" width="130" />

# 🌟 KINDO

### _Digital Child Growth & Development Screening Platform powered by Gemini AI_

**Platform Deteksi Dini Tumbuh Kembang Balita & Pencegahan Stunting Berbasis Instrumen KPSP Kemenkes RI**

  <p align="center">
    <a href="#-tentang-aplikasi">Tentang</a> •
    <a href="#-fitur-unggulan">Fitur Utama</a> •
    <a href="#-arsitektur-sistem">Arsitektur</a> •
    <a href="#-peran-pengguna-rbac">Peran Pengguna</a> •
    <a href="#-tech-stack">Tech Stack</a> •
    <a href="#-panduan-instalasi--menjalankan-proyek">Instalasi</a> •
    <a href="#-pengujian--deployment">Pengujian & Deploy</a> •
    <a href="#-tim-pengembang-contributors">Tim Pengembang</a>
  </p>

  <p align="center">
    <img src="https://img.shields.io/badge/React-19.3-61DAFB?style=for-the-badge&logo=react&logoColor=black" alt="React 19" />
    <img src="https://img.shields.io/badge/TypeScript-7.0-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Vite-8.3-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite 8" />
    <img src="https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS v4" />
    <img src="https://img.shields.io/badge/Google_Gemini-AI_%26_Live-8E75B2?style=for-the-badge&logo=googlegemini&logoColor=white" alt="Gemini AI & Live" />
    <img src="https://img.shields.io/badge/Firebase-v13-FFCA28?style=for-the-badge&logo=firebase&logoColor=black" alt="Firebase" />
    <img src="https://img.shields.io/badge/PostgreSQL-pgvector-4169E1?style=for-the-badge&logo=postgresql&logoColor=white" alt="PostgreSQL pgvector" />
    <img src="https://img.shields.io/badge/Express.js-v5-000000?style=for-the-badge&logo=express&logoColor=white" alt="Express.js v5" />
    <img src="https://img.shields.io/badge/License-MIT-22c55e?style=for-the-badge" alt="License MIT" />
  </p>

</div>

---

## 📖 Tentang Aplikasi

**KINDO** (dikembangkan pada repositori **GrowthSync**) adalah aplikasi kesehatan digital berbasis web yang dirancang oleh mahasiswa **Universitas Muhammadiyah Surakarta (UMS)** untuk mentransformasi pemantauan tumbuh kembang balita di Indonesia.

Melalui digitalisasi **Buku KIA (Kesehatan Ibu dan Anak)** dan instrumen resmi **KPSP (Kuesioner Pra Skrining Perkembangan) Kementerian Kesehatan RI**, platform ini memampukan orang tua mendeteksi potensi keterlambatan perkembangan anak secara mandiri (usia 3 hingga 72 bulan), memantau grafik pertumbuhan antropometri terhadap acuan median **WHO**, bertanya langsung ke asisten AI **Rusdi** (mode teks dan suara _real-time_), berkonsultasi dengan **Tenaga Kesehatan (Nakes)** terverifikasi, serta mencari fasilitas **Puskesmas** terdekat secara terintegrasi.

### 🎯 Masalah yang Diselesaikan

- **Buku KIA Manual yang Sulit Dipantau**: Orang tua kerap kesulitan membaca panduan manual dan melewatkan _golden age_ deteksi dini keterlambatan perkembangan atau risiko stunting.
- **Keterbatasan Frekuensi Posyandu**: Kunjungan bulanan ke Posyandu membutuhkan pemantauan mandiri yang terstruktur di rumah setiap 3 bulan lengkap dengan pengingat jadwal.
- **Ketiadaan Tindak Lanjut Terarah**: Skrining mandiri perlu diikuti saran stimulasi yang terkurasi, riwayat perkembangan terdokumentasi, serta akses komunikasi langsung ke tenaga kesehatan terverifikasi.

---

## ✨ Fitur Unggulan

<table>
  <tr>
    <td width="50%">
      <h3>📋 Skrining KPSP & Timeline 12 Bulan</h3>
      <ul>
        <li><b>16 Kelompok Usia</b>: Mencakup usia 3, 6, 9, 12, 15, 18, 21, 24, 30, 36, 42, 48, 54, 60, 66, hingga 72 bulan (10 soal per formulir, total 160 butir).</li>
        <li><b>4 Domain Perkembangan</b>: Gerak Kasar, Gerak Halus, Bicara & Bahasa, serta Sosialisasi & Kemandirian.</li>
        <li><b>Panduan Visual, Alat Peraga & Timeline</b>: Daftar alat persiapan skrining, ilustrasi soal, serta rencana jadwal skrining 12 bulan ke depan (interval 3 bulan) beserta pengingat keterlambatan.</li>
      </ul>
    </td>
    <td width="50%">
      <h3>🤖 Analisis Cerdas Google Gemini AI</h3>
      <ul>
        <li><b>Interpretasi Klinis Dwibahasa</b>: Menghasilkan ringkasan dan saran stimulasi hasil skrining (<i>Sesuai</i>, <i>Meragukan</i>, atau <i>Penyimpangan</i>) dalam Bahasa Indonesia & Inggris.</li>
        <li><b>Grounded Clinical Interventions</b>: Berpedoman pada dokumen rujukan intervensi Kemenkes RI yang diikat di sisi server.</li>
        <li><b>Dual-Layer Resilience Fallback</b>: Otomatis beralih ke <i>Rule-Based Clinical Engine</i> lokal saat API Key belum diatur atau kuota API terganggu.</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <h3>🎙️ Asisten AI Rusdi (Teks & Suara Live)</h3>
      <ul>
        <li><b>Tanya Rusdi (Teks & RAG)</b>: Menjawab panduan fitur KINDO, statistik & alat peraga KPSP deterministik, serta membaca profil & hasil skrining anak milik akun yang login.</li>
        <li><b>Suara Real-Time (Gemini Live API)</b>: Percakapan suara dua arah berlatensi rendah dengan <i>ephemeral auth token</i> sisi server dan tool terverifikasi (<code>/api/rusdi/live/*</code>).</li>
        <li><b>Anti-Halusinasi & Batasan Medis</b>: Didukung snapshot lokal + pencarian vektor <b>PostgreSQL pgvector</b> (768 dimensi), menolak topik di luar KINDO, dan mengarahkan diagnosis/kondisi darurat ke Nakes atau layanan 119.</li>
      </ul>
    </td>
    <td width="50%">
      <h3>📈 Kurva Pertumbuhan Antropometri WHO</h3>
      <ul>
        <li>Visualisasi interaktif grafik <b>Berat Badan (BB)</b>, <b>Tinggi Badan (TB)</b>, dan <b>Lingkar Kepala (LK)</b> menggunakan Recharts.</li>
        <li>Komparasi catatan pertumbuhan anak terhadap estimasi standar median WHO sesuai usia dan jenis kelamin.</li>
        <li>Manajemen multi-profil anak dalam satu akun orang tua serta ekspor riwayat ke format <b>CSV</b>.</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <h3>💬 Telekonsultasi Real-time Nakes & Ortu</h3>
      <ul>
        <li>Pesan <i>real-time</i> berbasis Cloud Firestore dengan status baca (<i>read receipt</i>), penghitung pesan belum dibaca, dan pelacakan status aktif (<i>presence heartbeat</i>).</li>
        <li>Pengelompokan Nakes (Dokter, Bidan, Ahli Gizi, Kader Posyandu) dengan validasi pasangan perawatan (<i>care pair</i>) di aturan Firestore.</li>
        <li>Penugasan dan penugasan ulang pasien oleh Admin kepada Nakes terverifikasi.</li>
      </ul>
    </td>
    <td width="50%">
      <h3>🗺️ Puskesmas Finder & Geonavigasi</h3>
      <ul>
        <li>Pencarian berdasarkan lokasi perangkat (dengan perkiraan lokasi IP sebagai fallback), pilihan pin peta, atau pencarian wilayah via Google Geocoding API.</li>
        <li>Integrasi <b>Google Places API (New)</b> dengan radius 5, 10, atau 25 km (jarak garis lurus) dan penyaringan fasilitas tutup permanen/duplikat.</li>
        <li>Navigasi rute jalan dibuka langsung ke Google Maps; tanpa pembuatan daftar fasilitas fiktif saat layanan gagal.</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <h3>📚 Edukasi, Panduan & Pusat Bantuan</h3>
      <ul>
        <li><b>Edukasi Tumbuh Kembang</b>: Konten stimulasi terkurasi sesuai kategori hasil skrining (dapat diperbarui oleh Admin).</li>
        <li><b>Buku Panduan Publik (<code>/panduan</code>)</b>: Dokumentasi dwibahasa dengan pencarian, filter audiens, dan tautan bab.</li>
        <li><b>Pusat Bantuan & UU PDP</b>: Pengajuan tiket bantuan teknis serta permintaan ekspor, koreksi, atau penghapusan data pribadi.</li>
      </ul>
    </td>
    <td width="50%">
      <h3>📄 Laporan PDF/CSV, i18n & Tema</h3>
      <ul>
        <li>Ekspor resume hasil skrining beserta analisis ke PDF siap cetak via <code>jspdf</code> dan <code>html-to-image</code>, serta ekspor laporan Admin (CSV & PDF).</li>
        <li>Dukungan dwibahasa (Bahasa Indonesia & Bahasa Inggris) via <code>i18next</code> & <code>LanguageContext</code>.</li>
        <li>Mode Gelap (<i>Dark Mode</i>) dan Mode Terang (<i>Light Mode</i>) responsif di desktop maupun perangkat mobile.</li>
      </ul>
    </td>
  </tr>
</table>

---

## 🏛️ Arsitektur Sistem

Aplikasi berjalan di atas arsitektur **Backend-for-Frontend (BFF)** menggunakan Express.js v5 yang melayani bundle SPA React (atau middleware Vite HMR saat development), terintegrasi dengan layanan real-time Firebase dan database vektor PostgreSQL (`pgvector`):

```mermaid
flowchart TD
    subgraph Client ["Client (Frontend SPA)"]
        SPA["React 19 + TypeScript\nVite 8 + Tailwind CSS v4 + Motion"]
        Charts["Recharts WHO Growth Curve\n& Screening Timeline"]
        MapEngine["Google Maps Platform\n(@vis.gl/react-google-maps)"]
        RusdiUI["RusdiDock\n(Teks & Gemini Live WebSocket)"]
        Export["jspdf + html-to-image + CSV"]
    end

    subgraph BFF ["Backend for Frontend (Express.js v5)"]
        Router["API & Static / Vite Router"]
        AIEngine["Gemini Analysis & Translation\n(@google/genai) + Local Fallback"]
        RusdiSvc["Rusdi Knowledge, Stats\n& Live Token/Tool Service"]
        PuskesmasAPI["Puskesmas, Geocoding\n& IP Location Router"]
        AdminAPI["Admin API Router\n(Health, Rusdi Stats, Firebase Admin SDK)"]
        WilayahProxy["Wilayah.id REST Proxy"]
    end

    subgraph DataCloud ["Cloud Services & Databases"]
        GeminiAPI["Google Gemini API\n(Generate, Embed, Live API)"]
        MapsAPI["Google Places (New)\n& Geocoding API"]
        FirebaseAuth["Firebase Auth & Admin SDK"]
        FirestoreDB["Cloud Firestore\n(Real-time NoSQL + Rules)"]
        PgVector["PostgreSQL + pgvector\n(Knowledge Releases & Feedback)"]
    end

    SPA <-->|REST JSON + Bearer Token| Router
    RusdiUI <-->|Ephemeral Token & Tool Calls| RusdiSvc
    RusdiUI <-->|Audio WebSocket| GeminiAPI
    Router --> AIEngine
    Router --> PuskesmasAPI
    Router --> AdminAPI
    Router --> WilayahProxy
    AIEngine --> GeminiAPI
    RusdiSvc --> GeminiAPI
    RusdiSvc --> PgVector
    PuskesmasAPI --> MapsAPI
    AdminAPI --> FirebaseAuth
    AdminAPI --> PgVector
    SPA <-->|WebSockets & Auth| FirebaseAuth & FirestoreDB
    MapEngine <--> MapsAPI
```

---

## 👥 Peran Pengguna (RBAC)

Aplikasi membagi hak akses ke dalam 3 peran utama yang dijaga melalui `firestore.rules` dan middleware otorisasi server:

```mermaid
flowchart LR
    A[Pengguna] -->|Registrasi / Login| B{Peran Akun}

    B -->|orang_tua| C[Orang Tua]
    C --> C1[Onboarding & Multi-Profil Anak]
    C --> C2[Skrining KPSP 16 Usia + Timeline]
    C --> C3[Kurva WHO + Ekspor CSV/PDF]
    C --> C4[Tanya Rusdi Teks & Suara Live]
    C --> C5[Konsultasi Nakes & Puskesmas Finder]
    C --> C6[Tiket Bantuan & Permintaan Data UU PDP]

    B -->|nakes| D[Tenaga Kesehatan]
    D --> D1[Registrasi dengan Nomor SIP & Wilayah]
    D --> D2[Verifikasi oleh Admin]
    D --> D3[Klaim Pasien Orang Tua Baru]
    D --> D4[Inspeksi Rekam Medis & Skrining Anak]
    D --> D5[Telekonsultasi Real-time Pasien]

    B -->|admin| E[Administrator]
    E --> E1[Overview & Analitik getCountFromServer]
    E --> E2[Verifikasi / Tolak / Cabut & Tambah Nakes]
    E --> E3[Manajemen Akun & Penugasan Nakes-Pasien]
    E --> E4[Monitoring Kasus Berisiko & Audit Log]
    E --> E5[Analitik / Toggle Rusdi & Kesehatan Sistem]
    E --> E6[Pengumuman, Laporan CSV/PDF & Tiket/UU PDP]
```

### Ringkasan 12 Tab Dashboard Admin

| Tab                  | Fungsi Utama                                                                                       |
| -------------------- | -------------------------------------------------------------------------------------------------- |
| **Overview**         | Ringkasan metrik inti pengguna, profil anak, dan antrean verifikasi Nakes                          |
| **Verifikasi Nakes** | Terima, tolak dengan alasan, cabut verifikasi, dan tambah akun Nakes atomik via Admin SDK          |
| **Pengguna**         | Daftar seluruh akun dengan pencarian, filter peran/status, penangguhan (_suspend_), dan hapus akun |
| **Penugasan**        | Setujui dan atur ulang penugasan Nakes pendamping sebelum akses skrining dibuka                     |
| **Analitik**         | Agregasi statistik menggunakan `getCountFromServer` dan ekspor tren CSV                            |
| **Tindak Lanjut**    | Pantau hasil skrining berisiko (_penyimpangan_, skor `< 7`) yang memerlukan atensi                 |
| **Rusdi**            | Statistik penggunaan, rilis knowledge aktif, feedback _helpful_, dan toggle aktif/nonaktif live    |
| **Sistem**           | Status konfigurasi layanan (Gemini, Maps, Database, Admin SDK) dan telemetri latensi/fallback      |
| **Pengumuman**       | Kelola _announcement banner_ (`info`, `warning`, `important`) untuk Orang Tua & Nakes              |
| **Laporan**          | Generate dan ekspor ringkasan laporan operasional ke format CSV dan PDF                            |
| **Tata Kelola**      | Proses tiket bantuan pengguna (`supportTickets`) dan permintaan data UU PDP (`dataRequests`)       |
| **Audit Log**        | Jejak aktivitas administratif _append-only_ (`adminLogs`) dengan ekspor CSV                        |

---

## 💻 Tech Stack

| Komponen               | Teknologi                                             | Keterangan                                                                   |
| ---------------------- | ----------------------------------------------------- | ---------------------------------------------------------------------------- |
| **Frontend Framework** | **React 19**, **TypeScript**, **React Router 7**      | Antarmuka SPA reaktif dengan code-splitting `React.lazy` & pengetikan ketat  |
| **Build Tool**         | **Vite 8** (`@tailwindcss/vite`, `rolldown`)          | Hot Module Replacement (HMR) dan optimasi pemisahan chunk vendor produksi    |
| **Styling & Motion**   | **Tailwind CSS v4**, **Motion (`motion/react`)**      | Styling utilitas modern, tema gelap/terang, serta transisi & parallax halus  |
| **AI & Live Voice**    | **@google/genai**                                     | Analisis skrining, terjemahan, embedding semantik, & Gemini Live API suara   |
| **Knowledge Rusdi**    | **PostgreSQL + pgvector**, **Docker**                 | Rilis versi FAQ terkurasi, pencarian cosine similarity (768d), dan feedback  |
| **Backend & BFF**      | **Express.js v5**, **Node.js**, **tsx**, **esbuild**  | Server REST API modular, proxy wilayah, telemetri admin, & penyaji SPA       |
| **Database & Auth**    | **Firebase Auth**, **Cloud Firestore**, **Admin SDK** | Login email/kata sandi dan Google, sinkronisasi real-time, aturan akses, dan manajemen akun |
| **Maps & Lokasi**      | **@vis.gl/react-google-maps**                         | Peta interaktif, Google Places API (New), Geocoding API, & IP fallback       |
| **Visualisasi Data**   | **Recharts**                                          | Grafik kurva pertumbuhan antropometri (BB, TB, LK) dan analitik admin        |
| **PDF & Ekspor**       | **jspdf**, **html-to-image**, **CSV**                 | Ekspor laporan klinis hasil skrining, riwayat anak, serta laporan admin      |
| **Internasionalisasi** | **i18next**, **react-i18next**                        | Dukungan penuh Bahasa Indonesia & Bahasa Inggris                             |

---

## 📂 Struktur Direktori

```text
growthsync/
├── app_knowledge/                # Dokumen panduan Markdown & JSON terkurasi untuk Rusdi
│   ├── 01_tentang_kindo.md ... 11_pengetahuan_tumbuh_kembang_anak_dan_kpsp.md
│   ├── RUSDI_INTEGRATION.md
│   └── rusdi-app.json
├── archive/                      # Skrip migrasi & patch historis (referensi)
├── data/kpsp/                    # Bahan sumber & hasil ekstraksi KPSP (16 usia)
│   ├── source/                   # Spreadsheet .xlsx per usia (3–72 bulan)
│   └── extracted/                # Hasil ekstraksi JSON & teks
├── db/                           # Skema PostgreSQL & inisialisasi container pgvector
│   ├── init/
│   └── migrations/001_rusdi.sql
├── docs/                         # Dokumentasi teknis, desain, PRD, dan panduan setup
│   ├── Admin Dashboard Extended Features.md
│   ├── design/
│   ├── knowledge/
│   ├── prd/rusdi-chatbot.md
│   ├── references/intervensi-kuesioner.md
│   ├── repository.md
│   └── rusdi-setup.md
├── public/                       # Aset statis publik
│   ├── illustrations/            # Ilustrasi pertanyaan KPSP
│   └── team/                     # Foto tim pengembang
├── scripts/                      # Skrip build, migrasi, ingest, & benchmark knowledge
├── server/                       # Modul backend Express (tidak diimpor frontend)
│   ├── admin/                    # Auth Admin SDK, metrik, statistik Rusdi, manajemen user
│   ├── rusdi/                    # AI client, database pool, router, live voice, user-data
│   ├── http.ts                   # Middleware verifikasi token & rate limiting
│   └── puskesmas.ts              # Pencarian Puskesmas, Geocoding, & IP location fallback
├── src/                          # Kode frontend SPA
│   ├── components/               # Tampilan utama, RusdiDock, PuskesmasMapModal, SupportModal
│   │   ├── admin/                # 12 tab & komponen Dashboard Admin
│   │   └── domain/               # Komponen domain (AspectCard, BottomNav, ScoreRing, dll.)
│   ├── contexts/                 # Context React (LanguageContext)
│   ├── data/                     # Bank soal KPSP, edukasi, panduan, intervensi, terjemahan
│   ├── lib/                      # Firebase client, API helper, rusdiLive, quickLogin, SEO
│   ├── utils/                    # Utilitas avatar & helper
│   ├── App.tsx                   # Routing, layout sidebar/mobile, & orkestrasi state
│   └── main.tsx                  # Entry point React
├── tests/                        # Pengujian backend, API, Rusdi, dan emulator Firestore
│   └── firestore/                # Suite pengujian firestore.rules terisolasi
├── server.ts                     # Entry point server Express & API utama
├── compose.yaml                  # Layanan Docker PostgreSQL + pgvector lokal
├── Dockerfile                    # Multi-stage build container untuk produksi / Cloud Run
├── cloudbuild.yaml               # Pipeline Google Cloud Build ke Cloud Run
├── firebase.json                 # Konfigurasi rules & indexes Firebase
├── firebase-applet-config.json   # Konfigurasi proyek Firebase frontend
├── firestore.rules               # Aturan keamanan Cloud Firestore
├── firestore.indexes.json        # Definisi indeks komposit Firestore
├── vite.config.ts                # Konfigurasi Vite & pembagian bundle
├── tsconfig.json                 # Konfigurasi TypeScript
└── package.json                  # Dependensi dan skrip npm
```

Panduan penempatan file selengkapnya tersedia di [docs/repository.md](docs/repository.md), dan rincian konfigurasi Rusdi serta Puskesmas Finder ada di [docs/rusdi-setup.md](docs/rusdi-setup.md).

---

## 🚀 Panduan Instalasi & Menjalankan Proyek

### 1. Prasyarat Sistem

- **Node.js** versi `v24.12.0` atau lebih tinggi
- **npm** (atau package manager kompatibel)
- **Docker Desktop** (opsional namun direkomendasikan untuk menjalankan database `pgvector` Rusdi secara lokal)
- **Google AI Studio API Key** (untuk analisis Gemini, embedding semantik, dan suara live Rusdi)
- **Google Cloud Platform API Key** (untuk Google Maps JavaScript API, Places API New, dan Geocoding API)
- **Kredensial Firebase Admin SDK** untuk API yang dilindungi dan operasi admin. Gunakan Application Default Credentials atau `GOOGLE_APPLICATION_CREDENTIALS` saat development.

### 2. Kloning Repositori & Instalasi Dependensi

```bash
git clone https://github.com/airlanggapradana/kindo.git
cd kindo
npm install
```

### 3. Konfigurasi Environment Variables

Salin file [`.env.example`](.env.example) menjadi `.env` di root proyek:

```bash
cp .env.example .env
```

Lengkapi variabel utama sesuai kebutuhan lingkungan Anda:

```env
# ── Google Gemini & Rusdi ─────────────────────────────────────────────────────
GEMINI_API_KEY=""
GEMINI_GENERATION_MODEL=""
RUSDI_GENERATION_MODEL=""
RUSDI_EMBEDDING_MODEL="gemini-embedding-001"
RUSDI_EMBEDDING_DIMENSIONS=768
RUSDI_ENABLED=true

# ── Gemini Live Voice (Rusdi Suara Real-Time) ─────────────────────────────────
RUSDI_LIVE_ENABLED=true
RUSDI_LIVE_MODEL="gemini-3.8-live"
RUSDI_LIVE_VOICE="Achird"

# ── Google Maps & Places (Pisahkan Key Server & Key Browser) ──────────────────
GOOGLE_PLACES_SERVER_KEY=""
VITE_GOOGLE_MAPS_BROWSER_KEY=""
VITE_GOOGLE_MAP_ID=""

# ── PostgreSQL + pgvector (Docker Lokal) ──────────────────────────────────────
POSTGRES_PASSWORD="CHANGE_ADMIN_PASSWORD"
RUSDI_DB_PASSWORD="CHANGE_RUNTIME_PASSWORD"
RUSDI_DB_PORT=15432
DATABASE_MIGRATION_URL="postgresql://kindo_admin:CHANGE_ADMIN_PASSWORD@127.0.0.1:15432/kindo_knowledge"
DATABASE_URL="postgresql://rusdi_runtime:CHANGE_RUNTIME_PASSWORD@127.0.0.1:15432/kindo_knowledge"

# ── Firebase Admin SDK & Server ───────────────────────────────────────────────
FIREBASE_PROJECT_ID=""
GOOGLE_APPLICATION_CREDENTIALS=""
VITE_SIP_VERIFY_URL="https://satusehat.kemkes.go.id/sdmk"
PORT=3000
```

> **Catatan Keamanan & Development**:
>
> - Jangan pernah memberi awalan `VITE_` pada kunci server rahasia (`GEMINI_API_KEY`, `GOOGLE_PLACES_SERVER_KEY`, `DATABASE_URL`).
> - Variabel `VITE_QUICK_LOGIN_*` di `.env.example` hanya mengaktifkan tombol _1-click quick login_ pada `/auth/login` saat mode development dan otomatis dihapus dari bundle produksi.

### Autentikasi Firebase dan Penugasan Nakes

1. Aktifkan penyedia **Email/Password** dan **Google** di Firebase Authentication untuk proyek yang dipakai frontend. Tambahkan domain frontend pada daftar **Authorized domains**, termasuk domain pengujian yang dipakai.
2. Pengguna lama masuk dengan metode akun yang sudah ada, lalu memilih **Hubungkan Google** dari menu akun. Penautan mempertahankan UID Firebase, profil anak, dan riwayat skrining. Pengguna baru yang masuk lewat Google mendapat profil orang tua.
3. Sediakan kredensial Firebase Admin SDK pada backend. Verifikasi token yang dicabut dan pemeriksaan status akun memerlukan akses ke Firebase Authentication dan Firestore pada proyek KINDO.
4. Admin menetapkan Nakes pendamping melalui menu **Penugasan**. Penugasan lama perlu disetujui ulang sebelum Nakes bisa membuka profil anak dan hasil skrining.

Rincian kontrol akses, hasil pengujian, dan temuan yang masih terbuka tersedia pada [laporan audit keamanan Firebase](docs/security-audit-firebase.md).

### 4. Siapkan Knowledge & Database Rusdi _(Opsional untuk Lokal)_

Tanpa PostgreSQL maupun `GEMINI_API_KEY`, server tetap berjalan menggunakan _knowledge snapshot_ bawaan dan _Rule-Based Clinical Fallback_. Untuk mengaktifkan database pengetahuan PostgreSQL + `pgvector`:

```bash
docker compose up -d --wait
npm run knowledge:build
npm run knowledge:migrate
npm run knowledge:ingest
```

Untuk menyertakan embedding semantik Gemini saat ingest:

```bash
npm run knowledge:ingest -- --require-embeddings
```

### 5. Jalankan Aplikasi (Development)

```bash
npm run dev
```

Buka browser dan akses aplikasi di:

```text
http://localhost:3000
```

Rute publik yang tersedia tanpa login meliputi `/` (Landing Page), `/panduan` (Buku Panduan Pengguna), `/privacy-policy`, `/terms-of-service`, `/auth/login`, dan `/auth/register`.

---

## 🧪 Pengujian & Deployment

### Pengujian & Pemeriksaan Kode

```bash
# Menjalankan unit & integration test (backend, HTTP, Puskesmas, Rusdi, Admin)
npm test

# Pemeriksaan tipe TypeScript
npm run lint

# Benchmark performa query statistik Rusdi
npm run benchmark:rusdi

# Pengujian aturan keamanan Firestore menggunakan Firebase Emulator
npm --prefix tests/firestore ci
npm --prefix tests/firestore test
```

### Build Produksi

```bash
# Membangun snapshot knowledge, bundle frontend Vite, dan bundle server dist/server.cjs
npm run build

# Menjalankan server produksi
npm start
```

Untuk membersihkan hasil build (`dist/` dan artefak build lama), jalankan `npm run clean`.

### Deployment Container / Google Cloud Run

Repositori sudah dilengkapi [`Dockerfile`](Dockerfile) (multi-stage build Node 24) dan [`cloudbuild.yaml`](cloudbuild.yaml) untuk deployment langsung ke **Google Cloud Run**. Variabel build-time frontend (`VITE_GOOGLE_MAPS_BROWSER_KEY`, `VITE_GOOGLE_MAP_ID`) dikirim sebagai `--build-arg`, sedangkan secret runtime (`GEMINI_API_KEY`, `GOOGLE_PLACES_SERVER_KEY`, `DATABASE_URL`, dll.) dikelola melalui konfigurasi _Variables & Secrets_ Cloud Run.

Terapkan [aturan Firestore](firestore.rules) dan [indeks](firestore.indexes.json) pada database yang ditetapkan di [firebase.json](firebase.json) sebagai bagian dari rilis aplikasi. Pastikan indeks siap, penyedia Google aktif, dan service account Cloud Run dapat memverifikasi sesi serta membaca profil pengguna. Uji login email, penautan Google pada akun lama, pemblokiran akun, dan akses skrining Nakes di staging sebelum rollout produksi.

Jika Better Auth sudah pernah digunakan, tinjau penautan lama dan siapkan pemulihan akses untuk akun yang hanya memiliki kata sandi Better Auth. Pertahankan UID Firebase yang terkait dengan data pengguna.

---

## 👨‍💻 Tim Pengembang (Contributors)

Platform ini dirancang dan dikembangkan dengan dedikasi tinggi oleh mahasiswa **Universitas Muhammadiyah Surakarta (UMS)**:

<div align="center">
  <table>
    <tr>
      <td align="center" width="33%">
        <img src="public/team/asrofi.webp" width="100px;" alt="Asrofi Noor Masithoh" style="border-radius:50%;" /><br />
        <sub><b>Asrofi Noor Masithoh</b></sub><br />
        <sub>Project Leader</sub>
      </td>
      <td align="center" width="33%">
        <img src="public/team/putri.webp" width="100px;" alt="Putri Azzahra Namora" style="border-radius:50%;" /><br />
        <sub><b>Putri Azzahra Namora</b></sub><br />
        <sub>Project Assistant</sub>
      </td>
      <td align="center" width="33%">
        <img src="public/team/reja.webp" width="100px;" alt="Reja Arrafi" style="border-radius:50%;" /><br />
        <sub><b>Reja Arrafi</b></sub><br />
        <sub>Project Assistant</sub>
      </td>
    </tr>
    <tr>
      <td align="center" width="33%">
        <img src="public/team/rangga.webp" width="100px;" alt="Airlangga Pradana Prakusa" style="border-radius:50%;" /><br />
        <sub><b>Airlangga Pradana Prakusa</b></sub><br />
        <sub>Fullstack Developer</sub>
      </td>
      <td align="center" width="33%">
        <img src="public/team/shafwan.webp" width="100px;" alt="Shafwan Aulia Rahman" style="border-radius:50%;" /><br />
        <sub><b>Shafwan Aulia Rahman</b></sub><br />
        <sub>DevOps Engineer</sub>
      </td>
      <td align="center" width="33%">
        <img src="public/team/alfin.webp" width="100px;" alt="Alfin Andhika Mardanni" style="border-radius:50%;" /><br />
        <sub><b>Alfin Andhika Mardanni</b></sub><br />
        <sub>Backend Developer</sub>
      </td>
    </tr>
  </table>
</div>

---

## 📜 Lisensi & Penghargaan

- **Lisensi**: Proyek ini dirilis di bawah ketentuan **MIT License**.
- **Ucapan Terima Kasih**:
  - **Kementerian Kesehatan Republik Indonesia (Kemenkes RI)** atas standarisasi instrumen skrining KPSP dan Buku KIA.
  - **Universitas Muhammadiyah Surakarta (UMS)** atas dukungan akademis dan fasilitas riset inovasi.
  - **Google AI for Developers** atas dukungan teknologi Google Gemini API & Gemini Live API.

<div align="center">
  <br />
  <sub>Dibuat dengan ❤️ demi masa depan anak-anak Indonesia yang lebih cerdas dan bebas stunting.</sub><br />
  <img src="public/Resmi_Logo_UMS_Color.png" alt="Universitas Muhammadiyah Surakarta" width="60" />
</div>
