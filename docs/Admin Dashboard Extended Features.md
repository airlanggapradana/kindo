# Admin Dashboard Extended Features

> **Proyek**: GrowthSync (KINDO – Kuesioner Tumbuh Kembang Anak)
> **Cakupan**: Analisis dashboard Admin saat ini, identifikasi kekurangan, dan usulan fitur tambahan yang sesuai dengan arsitektur aplikasi yang sudah ada.
> **Tanggal analisis**: 29 November 2026 (direvisi sama hari setelah keputusan produk K-1 s.d. K-3)
> **Sumber analisis**: [`AdminDashboardView.tsx`](../src/components/AdminDashboardView.tsx), [`firestore.rules`](../firestore.rules), [`firestore.indexes.json`](../firestore.indexes.json), [`types.ts`](../src/types.ts), [`server.ts`](../server.ts), [`server/http.ts`](../server/http.ts), [`server/rusdi/*`](../server/rusdi), [`db/migrations/001_rusdi.sql`](../db/migrations/001_rusdi.sql), [`NakesDashboardView.tsx`](../src/components/NakesDashboardView.tsx), [`docs/overview.md`](overview.md).

---

## Keputusan Produk (Ditetapkan 29 November 2026)

Keputusan berikut sudah ditetapkan pemilik produk dan **menggantikan** asumsi awal pada bagian lain dokumen ini.

| # | Keputusan | Dampak pada rancangan |
|---|---|---|
| K-1 | **Analitik cukup memakai `getCountFromServer`**; tidak ada agregat harian terkomputasi. | EF-05, EF-07, EF-12 dirancang ulang berbasis *count query* langsung. Tidak ada koleksi `analytics/daily`, tidak ada pekerjaan terjadwal agregasi, dan panel yang tidak bisa dijawab oleh *count query* ditunda (lihat batasan di EF-05). |
| K-2 | **Hanya ada 1 admin.** | RBAC berjenjang (`super_admin`, `admin_analis`, dst.), *custom claims*, dan undang/cabut admin **dibatalkan**. EF-14 diubah menjadi *Pengamanan Akun Admin Tunggal* (ringan). Helper `admin()` pada `firestore.rules` dipertahankan apa adanya. |
| K-3 | **Verifikasi SIP tanpa bukti dokumen untuk saat ini.** | Fitur unggah bukti SIP (Firebase Storage) dihapus dari EF-03 dan tidak perlu mengubah alur registrasi `AuthView.tsx`. Verifikasi tetap berbasis nomor SIP yang diinput dan pengecekan manual oleh admin. |

Keputusan ini juga mengurangi jumlah fitur dari 16 menjadi **15 fitur aktif** (EF-14 berubah cakupan) dan memperkecil prasyarat teknis (lihat catatan Admin SDK di EF-14 dan §7).

---

## Daftar Isi

1. [Ringkasan Eksekutif](#1-ringkasan-eksekutif)
2. [Analisis Dashboard Admin Saat Ini](#2-analisis-dashboard-admin-saat-ini)
3. [Temuan: Kekurangan & Risiko pada Implementasi Saat Ini](#3-temuan-kekurangan--risiko-pada-implementasi-saat-ini)
4. [Aset yang Sudah Ada dan Bisa Dimanfaatkan](#4-aset-yang-sudah-ada-dan-bisa-dimanfaatkan)
5. [Usulan Fitur Tambahan](#5-usulan-fitur-tambahan)
6. [Prioritas & Roadmap](#6-prioritas--roadmap)
7. [Rancangan Teknis Pendukung](#7-rancangan-teknis-pendukung)
8. [Pertimbangan Privasi, Keamanan, dan Etika Medis](#8-pertimbangan-privasi-keamanan-dan-etika-medis)
9. [Fitur yang Sengaja Tidak Direkomendasikan](#9-fitur-yang-sengaja-tidak-direkomendasikan)
10. [Keputusan & Pertanyaan Terbuka](#10-keputusan--pertanyaan-terbuka)

---

## 1. Ringkasan Eksekutif

Dashboard Admin saat ini berfungsi sebagai **alat verifikasi Nakes** yang ditambah tiga kartu statistik, satu grafik batang, dan daftar log. Seluruh logikanya berada di satu komponen (±600 baris) dan hanya menjangkau dua dari lima koleksi Firestore yang ada (`users`, `childProfiles`, `adminLogs`). Data yang paling bernilai bagi pengelola platform, yaitu **hasil skrining KPSP** (`questionnaireResults`), **penugasan Nakes–orang tua**, **sebaran wilayah**, dan **kualitas chatbot Rusdi**, belum tersentuh.

**Kesimpulan utama**

| Aspek | Kondisi saat ini | Tingkat kekurangan |
|---|---|---|
| Manajemen pengguna | Tidak ada daftar/pencarian/penonaktifan pengguna | 🔴 Tinggi |
| Siklus verifikasi Nakes | Hanya "Verifikasi"; tidak ada Tolak/Cabut | 🔴 Tinggi |
| Audit log | Hanya 2 jenis aksi, tampilan salah label, tanpa filter/paginasi | 🟠 Sedang–Tinggi |
| Analitik | 3 angka total; tanpa dimensi waktu, wilayah, atau hasil skrining | 🔴 Tinggi |
| Penugasan Nakes | Admin tidak bisa melihat atau mengatur penugasan | 🟠 Sedang–Tinggi |
| Monitoring sistem/AI/Rusdi | Tidak ada | 🟠 Sedang |
| Konten & komunikasi | Konten statis di kode; tidak ada pengumuman | 🟡 Sedang |
| Laporan & kepatuhan data | Tidak ada ekspor atau alur permintaan hapus data | 🟡 Sedang |

Dokumen ini mengusulkan **16 fitur** (15 aktif setelah keputusan produk; EF-14 dipersempit) dalam 3 prioritas (P1 fondasi, P2 nilai tambah, P3 pelengkap) beserta rancangan data, aturan keamanan, dan roadmap bertahap.

---

## 2. Analisis Dashboard Admin Saat Ini

### 2.1 Inventaris Fitur yang Ada

| # | Fitur | Implementasi | Referensi |
|---|---|---|---|
| 1 | **Kartu statistik**: Total Orang Tua, Total Anak, Nakes Terverifikasi | `getDocs` seluruh `users` dan `childProfiles`, dihitung di klien | `AdminDashboardView.tsx` L91–L124 |
| 2 | **Verifikasi Nakes** (daftar menunggu + modal detail + tombol Verifikasi) | `updateDoc(users/{id}, { isVerified: true })` + tulis `adminLogs` | L147–L162, L315–L348, L535–L604 |
| 3 | **Tambah Nakes manual** (nama, SIP, email, password, wilayah 4 tingkat) | Membuat akun Auth via *secondary Firebase app*, lalu `setDoc` ke `users` dengan `isVerified: true` | L164–L226, L350–L486 |
| 4 | **Grafik "Statistik Pendaftaran"** | `BarChart` Recharts, 3 batang dari angka total | L228–L232, L489–L505 |
| 5 | **Riwayat Aktivitas** | `getDocs` semua `adminLogs` urut `timestamp desc`, daftar scroll `max-h-[300px]` | L126–L133, L508–L533 |
| 6 | **Notifikasi toast** jumlah Nakes menunggu + lencana di judul | State lokal | L240–L264, L273–L277 |
| 7 | **Selektor wilayah bertingkat** | Proxy `/api/wilayah/*` ke API wilayah.id | `server.ts` L761–L820 |

### 2.2 Cakupan Data (Koleksi yang Dipakai vs Tidak)

```mermaid
flowchart LR
    subgraph Dipakai["Dipakai Dashboard Admin"]
        U[users]
        C[childProfiles]
        L[adminLogs]
    end
    subgraph TidakDipakai["Belum Dimanfaatkan"]
        Q[questionnaireResults]
        M[messages]
        R[(Postgres: rusdi_feedback, knowledge_releases)]
        API[Log penggunaan AI / Maps / rate-limit]
    end
```

### 2.3 Kontrol Akses yang Berlaku (Ringkasan `firestore.rules`)

- Admin dapat **membaca** `users`, `childProfiles`, `questionnaireResults`, dan `adminLogs` (`admin()` pada `healthAccess` dan aturan `users`).
- Admin dapat **mengubah** dokumen `users` apa pun, dan **membuat** dokumen `users` baru.
- Admin **tidak** dapat membaca `messages` (hanya pengirim/penerima), dan itu merupakan keputusan privasi yang baik serta harus dipertahankan.
- `adminLogs` bersifat **append-only**: tidak ada `update` atau `delete`, sehingga cocok sebagai jejak audit.
- `users` hanya bisa dihapus oleh pemiliknya sendiri; **admin tidak bisa menghapus atau menonaktifkan** akun lain.
- Server Express (`requireUser`) hanya memverifikasi token Firebase, **tanpa pengecekan peran**; belum ada endpoint `/api/admin/*`.

---

## 3. Temuan: Kekurangan & Risiko pada Implementasi Saat Ini

### 3.1 Kekurangan Fungsional

| ID | Temuan | Dampak |
|---|---|---|
| F-1 | Tidak ada daftar **semua** pengguna (orang tua, Nakes, admin) beserta pencarian/filter | Admin tidak bisa membantu pengguna atau menelusuri akun bermasalah |
| F-2 | Verifikasi hanya satu arah (**tidak ada Tolak dengan alasan** dan **Cabut verifikasi**). Nakes yang ditolak tetap muncul di daftar menunggu selamanya | Antrean membengkak; Nakes tidak mendapat kejelasan status |
| F-3 | Nakes **terverifikasi** tidak bisa dilihat/dikelola (hanya jumlahnya) | Tidak ada cara menangani SIP kedaluwarsa atau pelanggaran |
| F-4 | Admin tidak bisa **melihat atau mengubah penugasan** `assignedNakesId`. Penugasan hanya lewat klaim mandiri oleh Nakes (`NakesDashboardView.tsx` L109) | Beban kerja tidak seimbang; orang tua bisa "menggantung" tanpa Nakes; saat Nakes berhenti, pasiennya terkunci |
| F-5 | **Tidak ada analitik hasil skrining** meski `questionnaireResults` menyimpan `totalScore`, `ageCategory`, `createdAt` | Tidak diketahui berapa anak berstatus *meragukan*/*penyimpangan*, atau tren per wilayah |
| F-6 | Grafik hanya 3 batang total, **tanpa dimensi waktu**, wilayah, atau segmentasi | Tidak bisa menjawab "apakah platform bertumbuh?" |
| F-7 | Tidak ada pemantauan **kasus berisiko** (skor < 7) yang belum mendapat tindak lanjut | Peluang deteksi dini yang menjadi tujuan produk tidak ditindaklanjuti di level operasional |
| F-8 | Tidak ada pemantauan **Rusdi** (feedback *helpful*, alasan, rilis pengetahuan aktif) meski data sudah tersimpan di Postgres | Kualitas chatbot tidak terukur |
| F-9 | Tidak ada visibilitas **penggunaan Gemini / fallback / rate-limit / Maps** | Kuota habis (429) hanya terlihat saat pengguna mengeluh |
| F-10 | Tidak ada **pengumuman/broadcast**, **manajemen konten edukasi**, **ekspor laporan**, atau **alur permintaan hapus data** | Operasional dan kepatuhan UU PDP bergantung pada intervensi manual di kode/console |
| F-11 | Akun admin tunggal tanpa pengamanan tambahan (MFA, larangan hapus diri sendiri). *Pemisahan peran tidak dibutuhkan* karena admin hanya satu (K-2) | Risiko *single point of failure* dan pengambilalihan akun |

### 3.2 Bug & Utang Teknis yang Terdeteksi

| ID | Temuan | Lokasi | Saran perbaikan |
|---|---|---|---|
| B-1 | **Label log selalu "Memverifikasi Nakes: …"**, termasuk untuk aksi `ADD_NAKES`; ikon juga selalu sama | L521 | Petakan `log.action` → label/ikon/warna |
| B-2 | Query log **tanpa `limit`/paginasi**; seluruh riwayat diunduh tiap kali dashboard dibuka | L127–L133 | `limit(50)` + `startAfter` / tombol "Muat lagi" |
| B-3 | Statistik dihitung dengan **mengunduh seluruh koleksi** `users` dan `childProfiles` | L95–L124 | `getCountFromServer` dengan `where` (diputuskan, K-1) |
| B-4 | **Skema log tidak konsisten dengan dokumentasi**: kode menulis `adminId`/`targetEmail`/`timestamp`, sedangkan `overview.md` menyebut `adminUid`/`targetUid`/`details`/`createdAt` | L151–L156, L199–L204 vs `overview.md` §5 | Tetapkan satu skema (lihat §7.2) dan perbarui dokumentasi |
| B-5 | **Pembuatan Nakes tidak atomik**: akun Auth dibuat dulu, baru `setDoc`. Jika `setDoc` gagal, tersisa akun Auth yatim tanpa profil | L183–L197 | Pindahkan ke endpoint server (Admin SDK) dengan *rollback*, atau tangani kegagalan dengan menghapus pengguna Auth |
| B-6 | *Secondary app* Firebase tidak di-`deleteApp` setelah dipakai (kebocoran instans per pendaftaran) | L180–L206 | Panggil `deleteApp(secondaryApp)` di `finally` |
| B-7 | Admin **menentukan password Nakes** dan melihatnya; tidak ada alur "paksa ganti password" atau tautan reset | L183 | Kirim *password reset email* / tautan undangan |
| B-8 | Pesan galat memakai `alert()` bawaan browser; komponen tidak memakai pola toast yang sudah ada | L160, L167, L222 | Gunakan toast/inline error konsisten |
| B-9 | Teks UI Admin **hardcoded bahasa Indonesia**, sedangkan aplikasi mendukung ID/EN (`LanguageContext`, `i18n.ts`) | seluruh komponen | Pindahkan ke kunci `admin.*` pada `i18n.ts` |
| B-10 | Seluruh dashboard adalah **satu komponen ±600 baris dengan ±25 `useState`** | seluruh file | Pecah menjadi `components/admin/*` dengan tab (lihat §7.1) |
| B-11 | Daftar menunggu menampilkan **email saja**, bukan nama/SIP; pemverifikasi harus membuka modal untuk tiap entri | L332 | Tampilkan nama, SIP, wilayah, tanggal daftar di baris |
| B-12 | Data wilayah di `users` disimpan sebagai **nama teks**, bukan kode wilayah | L192–L195 | Simpan juga kode (`provinceCode`, dst.) untuk agregasi yang andal |
| B-13 | Pembuatan dokumen `users` oleh klien dibatasi `hasOnly([...])` pada rules; penambahan field baru (mis. `verificationStatus`) saat registrasi akan ditolak | `firestore.rules` L37–L39 | Perbarui rules bersamaan dengan fitur terkait |

> [!NOTE]
> B-1 sampai B-6 dapat diperbaiki dengan perubahan kecil dan sebaiknya dikerjakan **sebelum atau bersamaan** dengan fitur P1 karena fitur baru bergantung pada log dan pembuatan akun yang benar.

---

## 4. Aset yang Sudah Ada dan Bisa Dimanfaatkan

Fitur yang diusulkan **tidak memerlukan teknologi baru yang besar**; sebagian besar memanfaatkan aset berikut:

| Aset | Pemanfaatan untuk fitur admin |
|---|---|
| `questionnaireResults` (`totalScore`, `ageCategory`, `createdAt`, `userId`, `profileId`) | Analitik skrining, kasus berisiko, tren waktu |
| `childProfiles` (`gender`, `ageInMonths`, `heightCm`, `weightKg`, `growthHistory`) | Demografi balita, ringkasan status pertumbuhan |
| `users` (`province`/`regency`/`district`/`village`, `role`, `isVerified`, `assignedNakesId`, `isOnline`, `lastActive`) | Sebaran wilayah, beban kerja Nakes, aktivitas |
| Klasifikasi skor KPSP (9–10 Sesuai, 7–8 Meragukan, <7 Penyimpangan) | Definisi kategori pada seluruh analitik |
| `recharts` | Grafik tren, donat, batang bertumpuk |
| `jspdf` + `html-to-image` | Ekspor laporan PDF |
| `firebase-admin` (sudah terpasang; dipakai `requireUser` untuk `verifyIdToken`) | Endpoint admin di server: hapus/nonaktifkan akun Auth, pembuatan akun Nakes yang atomik |
| `rateLimit` + `requireUser` di `server/http.ts` | Dasar untuk `requireAdmin` dan pencatatan penggunaan |
| Postgres + `rusdi_feedback`, `knowledge_releases` | Monitoring kualitas Rusdi |
| Proxy `/api/wilayah/*` + `PuskesmasMapModal` / Google Maps provider | Peta sebaran dan cakupan Nakes |
| Pola desain (`docs/design/design-system.md`), kelas Tailwind kartu `rounded-[32px]`, palet `#263c32` / `#0F766E` | Konsistensi tampilan |

---

## 5. Usulan Fitur Tambahan

Legenda **Effort**: **S** (≤ 2 hari), **M** (3–5 hari), **L** (1–2 minggu). **Nilai**: dampak terhadap operasional/tujuan produk.

### Ringkasan Seluruh Fitur

| ID | Fitur | Prioritas | Nilai | Effort | Menyelesaikan |
|---|---|:---:|:---:|:---:|---|
| EF-01 | Navigasi tab & perapian struktur dashboard | P1 | Tinggi | M | B-8, B-9, B-10 |
| EF-02 | Manajemen Pengguna (daftar, cari, filter, detail, nonaktifkan) | P1 | Tinggi | L | F-1, F-11 (sebagian) |
| EF-03 | Siklus verifikasi Nakes lengkap (Tolak, Cabut, Riwayat, Massal) | P1 | Tinggi | M | F-2, F-3, B-11 |
| EF-04 | Audit Log lengkap (filter, paginasi, ekspor, semua aksi) | P1 | Tinggi | M | B-1, B-2, B-4 |
| EF-05 | Analitik Skrining & Pertumbuhan (berbasis `getCountFromServer`) | P1 | Tinggi | M | F-5, F-6, B-3 |
| EF-06 | Penugasan & Beban Kerja Nakes | P1 | Tinggi | M | F-4 |
| EF-07 | Analitik Wilayah (cakupan Nakes vs orang tua) | P2 | Tinggi | M | F-6 |
| EF-08 | Pemantauan Kasus Berisiko (*follow-up queue*) | P2 | Tinggi | M | F-7 |
| EF-09 | Monitoring Chatbot Rusdi | P2 | Sedang | M | F-8 |
| EF-10 | Monitoring Penggunaan AI & Kesehatan Sistem | P2 | Sedang | M | F-9 |
| EF-11 | Pengumuman & Notifikasi Broadcast | P2 | Sedang | M | F-10 |
| EF-12 | Laporan & Ekspor Data (CSV/PDF, teranonimkan) | P2 | Sedang | M | F-10 |
| EF-13 | Manajemen Konten Edukasi & Rilis Pengetahuan | P3 | Sedang | L | F-10 |
| EF-14 | Pengamanan Akun Admin Tunggal (sebelumnya RBAC berjenjang; dipersempit oleh K-2) | P3 | Sedang | S | F-11 (sebagian) |
| EF-15 | Kepatuhan Data (UU PDP): permintaan hapus/ekspor data, log persetujuan | P3 | Tinggi (regulasi) | L | F-10 |
| EF-16 | Kotak Masuk Bantuan & Umpan Balik Pengguna | P3 | Sedang | M | F-10 |

---

### EF-01 · Navigasi Tab & Perapian Struktur Dashboard (P1 · M)

**Masalah**: Semua panel ditumpuk dalam satu halaman; menambah fitur akan memperburuk keterbacaan (B-10).

**Usulan**
- Tab/sidebar internal admin: **Ringkasan · Pengguna · Nakes · Analitik · Wilayah · Kasus · Rusdi · Sistem · Pengumuman · Log**.
- Pecah `AdminDashboardView.tsx` menjadi komponen per tab di `src/components/admin/`.
- Ganti `alert()` dengan toast; pindahkan teks ke `i18n.ts` (ID/EN).
- Pusatkan akses data ke *hook* (`useAdminStats`, `useAuditLog`) dengan *loading/error/empty state* seragam.
- Pertahankan *lazy loading* per tab (`React.lazy`) agar bundel `AdminDashboardView` tidak membesar.

**Kriteria penerimaan**
- Perilaku fitur yang ada (verifikasi, tambah Nakes, log) identik setelah refaktor.
- Tidak ada teks UI Admin yang hardcoded.
- Tab tidak aktif tidak memicu *query* Firestore.

---

### EF-02 · Manajemen Pengguna (P1 · L)

**Fungsi**
- Tabel pengguna semua peran dengan **pencarian** (nama/email), **filter** (peran, status verifikasi, wilayah, aktif/nonaktif), **urut**, dan **paginasi berbasis kursor**.
- **Halaman detail** pengguna:
  - Orang tua: jumlah anak, jumlah skrining, Nakes yang ditugaskan, terakhir aktif.
  - Nakes: SIP, wilayah, jumlah pasien, status verifikasi, riwayat aksi admin terhadapnya.
- **Aksi**: nonaktifkan/aktifkan akun (*suspend*), kirim tautan reset password, ubah wilayah. (Perubahan peran tidak tersedia dari dashboard; hanya ada satu admin, K-2.)
- Semua aksi **wajib tercatat** di audit log (EF-04) dengan alasan.

**Rancangan teknis**
- Tambah field `status: 'active' | 'suspended'`, `suspendedReason`, `suspendedAt`, `createdAt` (dijadikan wajib), `lastLoginAt` pada `users`.
- **Penonaktifan harus ditegakkan di server**: endpoint `POST /api/admin/users/:uid/suspend` memakai Admin SDK `auth.updateUser(uid, { disabled: true })` dan `auth.revokeRefreshTokens(uid)`; hanya mengubah field Firestore tidak cukup karena pengguna masih memegang token valid.
- Pencarian teks: Firestore tidak mendukung *substring search*; gunakan *prefix query* (`orderBy('name').startAt().endAt()`) atau field `searchKeywords` huruf kecil. Untuk skala besar, pertimbangkan Postgres yang sudah ada.

**Kriteria penerimaan**
- Pengguna yang dinonaktifkan tidak bisa masuk dan sesi aktifnya dicabut.
- Admin tidak bisa menonaktifkan atau menghapus akunnya sendiri (hanya ada satu admin; K-2).
- Daftar tetap responsif pada ≥ 10.000 pengguna (paginasi, tanpa mengunduh seluruh koleksi).

---

### EF-03 · Siklus Verifikasi Nakes Lengkap (P1 · M)

**Fungsi**
- Status eksplisit: `pending → verified | rejected`, plus `revoked`.
- **Tolak** dengan alasan wajib (SIP tidak valid, data tidak lengkap, dll.) dan templat alasan.
- **Cabut verifikasi** untuk Nakes aktif, dengan opsi **mengalihkan pasien** ke Nakes lain (terhubung ke EF-06).
- Baris antrean menampilkan nama, SIP, wilayah, tanggal daftar, dan **lama menunggu** (sorot jika > 3 hari).
- **Verifikasi massal** (pilih banyak) dan filter status.
- **Catatan internal** pemeriksa dan tautan pintas ke pengecekan SIP (mis. situs resmi pencarian tenaga kesehatan; tautan dikonfigurasi, bukan di-*hardcode*).
- ~~Pengunggahan bukti SIP~~ — **tidak dilakukan untuk saat ini (K-3)**. Verifikasi memakai nomor SIP yang diinput saat registrasi dan dicek manual oleh admin; alur registrasi di `AuthView.tsx` tidak perlu diubah. Jika kelak dibutuhkan, fitur ini dapat ditambahkan tanpa mengubah model status verifikasi di bawah.

**Rancangan data** (`users`): `verificationStatus`, `verifiedAt`, `verifiedBy`, `rejectionReason`, `verificationNote`. Pertahankan `isVerified` (boolean) sebagai *derived field* agar `firestore.rules` yang sudah ada (`nakes()`) tetap berlaku tanpa perubahan.

**Kriteria penerimaan**
- Nakes yang ditolak tidak lagi muncul di antrean menunggu dan dapat melihat alasannya saat masuk.
- Pencabutan langsung menghilangkan hak `nakes()` (bergantung pada `isVerified == false`).
- Setiap transisi status tercatat di audit log.

---

### EF-04 · Audit Log Lengkap (P1 · M)

**Fungsi**
- Katalog aksi baku: `VERIFY_NAKES`, `REJECT_NAKES`, `REVOKE_NAKES`, `ADD_NAKES`, `SUSPEND_USER`, `REACTIVATE_USER`, `REASSIGN_PATIENT`, `SEND_ANNOUNCEMENT`, `EXPORT_DATA`, `DELETE_USER_DATA`, `UPDATE_CONTENT`, dst.
- Tampilan: ikon/warna per aksi, **nama pelaku** (bukan UID), **target**, alasan/detail, waktu relatif + absolut.
- **Filter** (aksi, pelaku, rentang tanggal, target) dan **paginasi** (`limit` + `startAfter`).
- **Ekspor CSV** log terfilter (dan log ekspor itu sendiri dicatat).
- Perbaiki B-1, B-2, B-4.

**Skema usulan** (`adminLogs`, tetap *append-only*):

```ts
interface AdminLog {
  action: AdminAction;            // enum di atas
  adminId: string;                // dipertahankan: dipakai rules (adminId == request.auth.uid)
  adminName?: string;             // denormalisasi untuk tampilan
  targetUid?: string;
  targetEmail?: string;
  targetType?: 'user' | 'announcement' | 'content' | 'system';
  details?: Record<string, unknown>; // alasan, nilai sebelum/sesudah
  timestamp: Timestamp;           // serverTimestamp()
}
```

> [!IMPORTANT]
> Pertahankan `adminId` dan `timestamp` (bukan `adminUid`/`createdAt`) karena sudah dipakai oleh `firestore.rules` dan query `orderBy('timestamp')`. Yang perlu disesuaikan adalah `docs/overview.md`.

**Indeks**: tambahkan komposit `adminLogs(action ASC, timestamp DESC)` dan `adminLogs(adminId ASC, timestamp DESC)` ke `firestore.indexes.json`.

---

### EF-05 · Analitik Skrining & Pertumbuhan — berbasis `getCountFromServer` (P1 · M)

**Pertanyaan bisnis yang dijawab**: Berapa skrining dilakukan? Bagaimana distribusi hasilnya? Usia mana yang paling sering bermasalah? Apakah penggunaan naik?

> [!NOTE]
> Sesuai **K-1**, seluruh angka dihitung dengan `getCountFromServer(query(... where ...))` langsung dari Firestore. Hanya angka hitungan yang ditransfer ke browser, bukan dokumen (tidak ada PII anak yang diunduh). Tidak ada koleksi agregat, tidak ada pekerjaan terjadwal, dan tidak ada kebutuhan akun layanan tambahan untuk fitur ini. Biaya: 1 pembacaan per ≤ 1.000 entri indeks yang dipindai per *count query*.

**Panel yang dapat dijawab oleh *count query***

| Panel | Cara menghitung | Jumlah query |
|---|---|---|
| Total pengguna per peran | `where('role','==', r)` | 3 |
| Nakes menunggu / terverifikasi | `where('role','==','nakes') + where('isVerified','==', bool)` | 2 |
| Total anak, total skrining | `count(childProfiles)`, `count(questionnaireResults)` | 2 |
| **Distribusi hasil** (Sesuai / Meragukan / Penyimpangan) | `totalScore >= 9`; `totalScore >= 7 & <= 8`; `totalScore < 7` | 3 |
| **Tren skrining** per periode (7/30/90 hari, 6–12 bulan) | `createdAt >= awal & < akhir` per bucket (Timestamp) | 1 per bucket |
| **Tren pendaftaran** per peran | `users.createdAt` per bucket. **Catatan tipe data**: field ini disimpan sebagai *string ISO* (`AuthView.tsx` L188), sehingga *range query* memakai string ISO, bukan `Timestamp` | 1–2 per bucket |
| **Hasil per kelompok usia** | `ageCategory == k` dan 3 rentang skor; **dimuat saat diminta** (mis. saat panel dibuka), paralel dengan `Promise.all` | 16 × 3 = 48 (atau 16 bila hanya menghitung "Penyimpangan") |
| Demografi balita | `gender == 'Laki-laki' / 'Perempuan'` | 2 |
| Pengguna aktif 7/30 hari | `users.lastActive >= batas` (field sudah diperbarui `serverTimestamp()` di `App.tsx`) | 2 |

**Panel yang TIDAK dapat dijawab oleh *count query* — ditunda (konsekuensi K-1)**

| Panel | Alasan | Alternatif bila kelak dibutuhkan |
|---|---|---|
| Aspek perkembangan (% jawaban "TIDAK" per aspek) | `answers` adalah *map* per pertanyaan; butuh hitungan per pertanyaan lintas 160 butir soal | Terbatas: untuk **satu kategori usia terpilih** hitung 10 pertanyaan (`answers.<id> == 0`) — memerlukan indeks per-field. Pemetaan ke aspek lewat `questions.ts` |
| % orang tua dengan ≥ 1 skrining; rata-rata skrining per anak | Butuh *distinct count*, tidak didukung `count()` | Gunakan `sum`/`average` hanya pada angka yang tersedia; atau tambahkan penghitung `screeningCount` pada `users` saat skrining tersimpan |
| Ringkasan status pertumbuhan (z-score BB/TB/LK) | Perlu membaca dokumen anak dan menghitung z-score | Ditunda; bukan prioritas bila volume kecil |

**Rancangan teknis**
- Satu *hook* `useAdminCounts(range)` yang menjalankan query secara paralel, men-*cache* hasil di memori selama sesi (mis. 5 menit) dan menyediakan tombol **Segarkan**, agar kunjungan berulang tidak menambah biaya.
- Hanya tab Analitik yang aktif yang memicu query (lihat EF-01).
- **Indeks komposit** yang dibutuhkan (tambahkan ke `firestore.indexes.json`):
  - `questionnaireResults(ageCategory ASC, totalScore ASC)`
  - `questionnaireResults(createdAt ASC, totalScore ASC)` (distribusi hasil per periode)
  - `users(role ASC, createdAt ASC)`, `users(role ASC, lastActive ASC)`
  - Query yang hanya memakai kesetaraan (`==`), mis. `role`, `isVerified`, `gender`, tidak memerlukan indeks komposit.
- Hitung batas periode di klien dalam zona waktu WIB (`Asia/Jakarta`) agar bucket harian/bulanan sesuai ekspektasi admin.
- Kontrol: pemilih periode, perbandingan dengan periode sebelumnya, unduh grafik sebagai gambar/CSV.
- **Batas yang diterima**: jumlah query meningkat seiring jumlah bucket/kategori, dan *latency* tampilan awal bergantung padanya. Bila nanti tidak memadai, jalur peningkatan adalah agregat harian (opsi yang kini **sengaja ditunda**, bukan dibuang).

**Kriteria penerimaan**
- Definisi kategori skor identik dengan `ResultView`/`overview.md` §4.1 (9–10 / 7–8 / < 7); jumlah ketiganya sama dengan total skrining pada periode yang sama.
- Memuat panel analitik **tidak mengunduh dokumen** `questionnaireResults`/`childProfiles` individual.
- Angka dapat direkonsiliasi dengan hitungan manual pada data uji; query tanpa indeks menghasilkan pesan galat yang jelas, bukan layar kosong.

---

### EF-06 · Penugasan & Beban Kerja Nakes (P1 · M)

**Fungsi**
- **Tabel beban kerja**: setiap Nakes terverifikasi → jumlah pasien, jumlah kasus berisiko, terakhir aktif, wilayah.
- **Antrean orang tua tanpa Nakes** (`assignedNakesId == null`), sortir berdasar lama menunggu dan wilayah.
- **Tugaskan / pindahkan** pasien (satuan atau massal) ke Nakes lain.
- **Saran otomatis**: rekomendasikan Nakes dengan wilayah terdekat (kecocokan kabupaten/kecamatan) dan beban terendah.
- **Alihkan massal** saat verifikasi Nakes dicabut atau Nakes berhenti (terhubung ke EF-03).
- Setelah dipindah, Nakes lama kehilangan akses (otomatis oleh `healthAccess` karena bergantung pada `assignedNakesId`) dan **pemberitahuan** dikirim ke pihak terkait.

**Catatan keamanan**: `firestore.rules` sudah mengizinkan admin mengubah `users` sehingga **tidak perlu perubahan rules**. Percakapan lama tetap milik kedua pihak (`messages` tidak diubah); namun `carePair` akan menolak pesan baru ke Nakes lama, dan perilaku ini perlu dijelaskan ke pengguna di UI.

**Kriteria penerimaan**
- Admin dapat memindahkan pasien tanpa Nakes asal perlu bertindak.
- Setiap perpindahan tercatat (`REASSIGN_PATIENT`, nilai sebelum/sesudah).
- Orang tua yang dialihkan melihat Nakes barunya pada kunjungan berikutnya.

---

### EF-07 · Analitik Wilayah — berbasis `getCountFromServer` (P2 · M)

**Fungsi (cakupan awal, sesuai K-1)**
- **Tabel/batang sebaran** orang tua dan Nakes terverifikasi per provinsi, dengan **drill-down** ke kabupaten/kota lalu kecamatan (query dijalankan saat baris dibuka, bukan sekaligus).
- **Rasio cakupan**: jumlah orang tua per Nakes terverifikasi di tiap wilayah; sorot **wilayah tanpa Nakes**.
- Dasar keputusan: di mana merekrut Nakes baru dan di mana melakukan sosialisasi.

**Rancangan teknis**
- Query: `count(users where role == 'orang_tua' and province == X)` dan `count(users where role == 'nakes' and isVerified == true and province == X)`. Daftar wilayah diambil dari `/api/wilayah/*` (sudah ada).
- Karena `users` menyimpan wilayah sebagai **nama teks** (B-12), kecocokan bergantung pada konsistensi ejaan dari API wilayah.id. Simpan juga kode wilayah (`provinceCode`, `regencyCode`, …) untuk pengguna baru; *backfill* data lama bersifat opsional.
- Query wilayah hanya memakai kesetaraan (`role`, `isVerified`, `province`/`regency`), sehingga **tidak memerlukan indeks komposit tambahan**.
- Jumlah query terkendali karena dimuat per tingkat (38 provinsi → daftar kabupaten saat dipilih).

**Ditunda karena tidak dapat dijawab oleh *count query* tanpa denormalisasi (konsekuensi K-1)**
- Jumlah **balita** dan hasil skrining **per wilayah**: `childProfiles` dan `questionnaireResults` tidak menyimpan wilayah (hanya `userId`). Jika kelak dibutuhkan, tambahkan field `regency`/`province` ke dokumen baru saat ditulis (aturan `validChild`/`validResult` memakai `hasAll`, sehingga field tambahan masih diizinkan) — beserta *backfill* data lama.
- **Peta panas** persentase hasil skrining per wilayah dengan ambang minimum sampel (n ≥ 10); bergantung pada poin di atas.
- Peta koroplet (GeoJSON) tetap opsional; tabel + batang sudah memadai.

---

### EF-08 · Pemantauan Kasus Berisiko (P2 · M)

**Tujuan**: Menutup celah "skrining berakhir tanpa tindak lanjut" (masalah ke-3 pada `overview.md` §1).

**Fungsi**
- Antrean anak dengan hasil **Penyimpangan (< 7)** terbaru, ditandai status tindak lanjut: *Belum ada Nakes* · *Ada Nakes, belum ada konsultasi* · *Sudah dikonsultasikan* · *Selesai*.
- Penanda **umur kasus** (mis. > 7 hari tanpa tindak lanjut → merah).
- Aksi admin: **tugaskan ke Nakes** (EF-06), **kirim pengingat** ke Nakes yang bertanggung jawab, tandai selesai dengan catatan.
- Tampilan **minim data pribadi**: inisial anak, usia, kategori usia, skor, wilayah; detail penuh hanya dibuka bila diperlukan (dan tindakan membuka detail dicatat di audit log).

**Rancangan data**: koleksi `followUps/{resultId}` → `{ status, assignedNakesId, lastActionAt, note, resolvedAt }`. Dibuat/diperbarui oleh server saat hasil `< 7` tersimpan, atau dihitung berkala oleh pekerjaan agregasi.

> [!WARNING]
> Pengecekan "sudah dikonsultasikan" tidak boleh membaca isi `messages` (admin tidak berhak). Gunakan sinyal *metadata* saja (mis. ada pesan dalam `chatId` pasangan tersebut setelah waktu hasil, dihitung oleh server), bukan isi percakapan.

---

### EF-09 · Monitoring Chatbot Rusdi (P2 · M)

**Fungsi**
- Kartu: total umpan balik, **% membantu**, sebaran alasan negatif (`incorrect` / `unclear` / `missing_source` / `other`), tren mingguan.
- **Rilis pengetahuan aktif** (`knowledge_releases.active`, `published_at`, `embedding_model`, jumlah dokumen/chunk) dan riwayat rilis.
- Sakelar status Rusdi (aktif/nonaktif; saat ini dikendalikan `enabled()` di `router.ts`) dengan konfirmasi dan pencatatan audit.
- Daftar topik yang sering mendapat umpan balik negatif sebagai masukan perbaikan basis pengetahuan (`app_knowledge/*`).

**Rancangan teknis**
- Endpoint baru `GET /api/admin/rusdi/stats` (dilindungi `requireAdmin`) yang membaca tabel `rusdi_feedback` dan `knowledge_releases`.
- Skema Postgres saat ini memberi hak `INSERT` pada `rusdi_feedback` ke peran `rusdi_runtime`; tambahkan peran **read-only** terpisah (mis. `rusdi_admin_ro`) untuk statistik, jangan memperluas hak peran runtime.
- Jangan menampilkan isi percakapan pengguna; hanya agregat (sesuai prinsip minimisasi data).

---

### EF-10 · Monitoring Penggunaan AI & Kesehatan Sistem (P2 · M)

**Masalah**: Server punya mekanisme *fallback* (kuota Gemini habis → mesin aturan lokal), `rateLimit`, dan Maps Places, tetapi tidak ada yang mengamati.

**Fungsi**
- Penghitung per hari: panggilan `analyze-questionnaire`, `translate-analysis`, `nearby-puskesmas`, `rusdi/chat`; jumlah **fallback**, **429**, **rate-limit tercapai**, galat 5xx; latensi rata-rata/p95.
- Indikator status: konfigurasi Gemini/Maps terisi, Rusdi aktif, basis data Postgres terjangkau.
- Peringatan ambang (mis. fallback > 20% dalam sehari) pada Ringkasan.

**Rancangan teknis**
- *Middleware* ringan di `server.ts` yang menaikkan penghitung (memori + *flush* berkala ke dokumen `analytics/api/{tanggal}`) atau mencatat ke Postgres.
- Catat **sumber hasil analisis** (`gemini` vs `fallback`) pada respons agar bisa dihitung; tidak menyimpan isi prompt.
- Endpoint `GET /api/admin/system/health`.
- Catatan: *rate limit* saat ini **in-memory** (`server/http.ts` L19–L20); penghitung memori akan hilang saat restart dan tidak akurat bila instans > 1. *Flush* berkala ke penyimpanan bersama mengatasinya.

---

### EF-11 · Pengumuman & Notifikasi Broadcast (P2 · M)

**Fungsi**
- Admin menulis pengumuman (judul, isi ID/EN, tingkat: info/penting, jadwal tampil–berakhir).
- **Penargetan**: semua pengguna / per peran / per wilayah.
- Ditampilkan sebagai **banner** pada dashboard orang tua/Nakes dan dapat ditutup; status *dibaca*.
- Pratinjau sebelum terbit; arsip pengumuman.
- Kasus pakai: jadwal Posyandu, pemeliharaan sistem, pembaruan KPSP, kampanye imunisasi.

**Rancangan data**: `announcements/{id}` → `{ title, titleEn, body, bodyEn, level, audience: { roles[], regencyCodes[] }, startsAt, endsAt, createdBy, createdAt }`.
**Rules**: baca oleh pengguna masuk; tulis hanya `admin()`; validasi panjang dan nilai `level`. Sertakan di `tests/firestore/rules.test.mjs`.
**Jangkauan lanjutan** (di luar cakupan awal): email/WhatsApp/push memerlukan penyedia pihak ketiga dan persetujuan pengguna.

---

### EF-12 · Laporan & Ekspor Data (P2 · M)

**Fungsi**
- Laporan periodik (bulanan/triwulan): pengguna aktif, jumlah skrining, distribusi hasil, cakupan wilayah, dan beban Nakes (jumlah pasien per Nakes). Seluruh angka bersumber dari *count query* (K-1).
- Format **CSV** (data tabel) dan **PDF** (ringkasan, memakai `jspdf` yang sudah ada).
- **Mode teranonimkan** sebagai default (tanpa nama/email; wilayah hanya sampai kabupaten/kota; sel dengan n < 5 disamarkan).
- Ekspor data individual (identitas) hanya untuk peran admin dengan alasan wajib, dan **dicatat di audit log** (`EXPORT_DATA`).
- Cocok untuk pelaporan kepada Puskesmas/Dinas Kesehatan atau kebutuhan akademik.

**Ditunda**: metrik waktu respons Nakes (pesan pertama orang tua → balasan Nakes) memerlukan metadata percakapan yang dihitung di server dan tidak bisa dijawab oleh `count()`; tidak masuk cakupan awal (K-1). Bila kelak dibutuhkan, hitung hanya dari *metadata* (bukan isi pesan).

---

### EF-13 · Manajemen Konten Edukasi & Rilis Pengetahuan (P3 · L)

**Masalah**: Konten edukasi (`edukasiData.ts`, ±29 KB), panduan (`guideData.ts`), dan basis pengetahuan Rusdi (`app_knowledge/*`, `knowledge-snapshot.json`) hanya bisa diubah lewat kode dan *deploy*.

**Fungsi**
- Editor konten edukasi/stimulasi (ID & EN) dengan *draft → publish*, versi, dan pratinjau.
- Alur **penerbitan rilis pengetahuan Rusdi** dari UI admin (memicu proses *ingest* yang sekarang dilakukan lewat skrip) dengan status aktif/rollback (tabel `knowledge_releases` sudah mendukung satu rilis aktif).
- Untuk bank soal KPSP: **hanya tampilan baca + riwayat versi**; perubahan pertanyaan harus tetap melalui proses sumber resmi Kemenkes (lihat §9).

**Catatan**: ini fitur terbesar di P3 karena mengubah sumber data dari berkas statis ke penyimpanan dinamis (mis. koleksi `content/{id}`) beserta *fallback* ke data bawaan.

---

### EF-14 · Pengamanan Akun Admin Tunggal (P3 · S)

> [!NOTE]
> Rancangan awal (RBAC berjenjang, undang/cabut admin, *custom claims*) **dibatalkan** karena admin hanya satu (**K-2**). Helper `admin()` pada `firestore.rules` tetap memakai pemeriksaan `users/{uid}.role == 'admin'` seperti sekarang.

Karena seluruh wewenang terpusat pada satu akun, fokusnya adalah mengurangi risiko pengambilalihan dan terkunci keluar.

**Fungsi**
- **Larangan aksi diri sendiri**: akun admin tidak dapat menonaktifkan, menghapus, atau menurunkan perannya sendiri (ditegakkan di server dan di `firestore.rules`; rules saat ini sudah melarang hapus dokumen `users` berperan `admin`).
- Aktifkan **MFA** untuk akun admin (Firebase Auth mendukung MFA TOTP/SMS; memerlukan upgrade ke Identity Platform). Bila tidak ingin MFA, minimal gunakan kata sandi kuat dan email pemulihan.
- **Prosedur pemulihan** terdokumentasi bila akses admin hilang (mengubah `role` lewat Firebase Console/skrip dengan akun layanan), karena tidak ada admin lain sebagai cadangan.
- Tampilkan **aktivitas masuk terakhir** admin pada Ringkasan dan catat aksi admin ke audit log (EF-04).
- Pastikan pendaftaran mandiri tidak dapat memilih peran `admin` (aturan `create` saat ini sudah membatasi `role in ['orang_tua','nakes']`; pertahankan dan uji).

> [!IMPORTANT]
> Admin SDK saat ini diinisialisasi hanya dengan `projectId` (`server/http.ts` L10), yang cukup untuk `verifyIdToken`. **Operasi yang butuh kredensial** (mis. `auth.updateUser`, `revokeRefreshTokens`, `createUser`, baca Firestore dari server) memerlukan Application Default Credentials / akun layanan. Setelah K-1, prasyarat ini hanya dibutuhkan oleh **EF-02** (nonaktifkan akun), **EF-03** (pembuatan Nakes atomik), **EF-10** (penghitung penggunaan), **EF-09** (statistik Rusdi, memakai Postgres), dan **EF-15** (penghapusan data). **EF-05 dan EF-07 tidak membutuhkannya** (dibaca langsung dari klien). Pastikan lingkungan *deploy* (`cloudbuild.yaml`) menyediakan akun layanan dengan peran minimum dan dokumentasikan di `.env.example`.
---

### EF-15 · Kepatuhan Data / UU PDP (P3 · L)

Platform memproses **data kesehatan anak** (data pribadi spesifik menurut UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi), sehingga alur hak subjek data layak menjadi fitur formal, bukan tindakan manual.

**Fungsi**
- Antrean **permintaan subjek data** (akses/ekspor, koreksi, **penghapusan akun & data**), dengan tenggat dan status.
- **Hapus akun terjadwal**: hapus Auth + `users` + `childProfiles` + `questionnaireResults` + `messages` terkait (server, transaksi/batch bertahap, hasilnya dicatat).
- **Log persetujuan**: versi Kebijakan Privasi/Ketentuan yang disetujui dan waktunya (`consents` pada `users` atau koleksi sendiri); minta persetujuan ulang saat versi berubah.
- **Kebijakan retensi**: mis. penghapusan otomatis akun tidak aktif > N bulan setelah pemberitahuan (nilai N ditetapkan tim hukum).
- **Laporan insiden**: catatan kejadian keamanan data beserta tindakan.

**Catatan**: Aturan saat ini mengizinkan pemilik menghapus dokumen `users` sendiri, namun tidak ada pembersihan data turunan; ini celah yang diisi fitur ini. Rincian kewajiban hukum perlu dikonfirmasi dengan konsultan hukum sebelum implementasi.

---

### EF-16 · Kotak Masuk Bantuan & Umpan Balik Pengguna (P3 · M)

**Fungsi**
- Formulir "Laporkan masalah / saran" di aplikasi (orang tua & Nakes) → koleksi `supportTickets`.
- Admin: daftar tiket dengan status (*baru, diproses, selesai*), kategori (akun, verifikasi, galat teknis, konten, lainnya), balasan, dan tautan ke pengguna terkait.
- Tiket "FAQ berulang" dapat dijadikan masukan ke `app_knowledge/09_faq_dan_troubleshooting.md` dan basis pengetahuan Rusdi.
- **Pelaporan penyalahgunaan percakapan**: pengguna dapat melaporkan pesan tertentu; hanya pesan yang **dilaporkan** (dengan persetujuan pelapor) yang disalin ke tiket untuk ditinjau admin. Ini menjaga aturan bahwa admin tidak membaca `messages` secara bebas.

---

## 6. Prioritas & Roadmap

### 6.1 Matriks Nilai vs Usaha

```mermaid
quadrantChart
    title Prioritas Fitur (Nilai vs Usaha)
    x-axis Usaha Rendah --> Usaha Tinggi
    y-axis Nilai Rendah --> Nilai Tinggi
    quadrant-1 Rencanakan matang
    quadrant-2 Kerjakan segera
    quadrant-3 Opsional
    quadrant-4 Tunda
    EF-01: [0.35, 0.7]
    EF-03: [0.4, 0.85]
    EF-04: [0.4, 0.8]
    EF-06: [0.45, 0.8]
    EF-08: [0.5, 0.78]
    EF-11: [0.45, 0.55]
    EF-09: [0.45, 0.5]
    EF-10: [0.5, 0.5]
    EF-12: [0.5, 0.55]
    EF-14: [0.2, 0.45]
    EF-16: [0.5, 0.4]
    EF-02: [0.8, 0.9]
    EF-05: [0.55, 0.88]
    EF-07: [0.55, 0.7]
    EF-15: [0.85, 0.7]
    EF-13: [0.88, 0.5]
```

### 6.2 Tahapan Implementasi

| Fase | Fokus | Isi | Hasil |
|---|---|---|---|
| **0 · Fondasi** (± 1 minggu) | Prasyarat & perbaikan bug | Perbaiki B-1…B-9 · akun layanan Admin SDK + `requireAdmin` + `/api/admin/*` · standar skema log (EF-04 bagian skema) · **EF-01** (tab & refaktor) | Basis aman untuk fitur berikutnya |
| **1 · Operasional inti** (± 2–3 minggu) | Kontrol & akuntabilitas | **EF-03** verifikasi lengkap · **EF-04** audit log · **EF-06** penugasan · **EF-02** manajemen pengguna | Admin dapat mengelola siklus hidup pengguna & Nakes |
| **2 · Wawasan** (± 2–3 minggu) | Data & keputusan | **EF-05** analitik skrining (*count query*) · **EF-08** kasus berisiko · **EF-07** wilayah | Dashboard menjawab pertanyaan misi produk |
| **3 · Kualitas & komunikasi** (± 2 minggu) | Keandalan & jangkauan | **EF-09** Rusdi · **EF-10** sistem/AI · **EF-11** pengumuman · **EF-12** laporan | Operasional proaktif |
| **4 · Tata kelola** (± 3–4 minggu) | Skala & kepatuhan | **EF-14** pengamanan admin · **EF-15** UU PDP · **EF-16** bantuan · **EF-13** konten | Siap untuk operasi jangka panjang |

> [!TIP]
> Bila sumber daya terbatas, paket **minimum bernilai** adalah: Fase 0 + EF-03 + EF-04 + EF-05 + EF-06. EF-05 memakai `getCountFromServer` (K-1), sehingga tidak perlu akun layanan server. Paket ini menutup celah operasional terbesar dengan perubahan rules yang minimal.

### 6.3 Ketergantungan Antar Fitur

```mermaid
flowchart TD
    P0[Fase 0: Admin SDK + requireAdmin + skema log] --> EF02[EF-02 Manajemen Pengguna]
    P0 --> EF04[EF-04 Audit Log]
    EF01 --> EF05[EF-05 Analitik count query]
    P0 --> EF10[EF-10 Monitoring Sistem]
    EF01[EF-01 Tab & Refaktor] --> EF02
    EF01 --> EF03[EF-03 Verifikasi Lengkap]
    EF04 --> EF02
    EF04 --> EF03
    EF03 --> EF06[EF-06 Penugasan]
    EF06 --> EF08[EF-08 Kasus Berisiko]
    EF05 --> EF07[EF-07 Wilayah]
    EF05 --> EF08
    EF05 --> EF12[EF-12 Laporan]
    P0 --> EF14[EF-14 Pengamanan Admin]
    P0 --> EF15[EF-15 UU PDP]
    EF02 --> EF15
```

---

## 7. Rancangan Teknis Pendukung

### 7.1 Struktur Berkas yang Disarankan

```text
src/components/admin/
├─ AdminLayout.tsx            # tab/sidebar + guard peran
├─ tabs/
│  ├─ OverviewTab.tsx         # kartu ringkas + peringatan
│  ├─ UsersTab.tsx            # EF-02
│  ├─ NakesVerificationTab.tsx# EF-03 (+ form Tambah Nakes yang sudah ada)
│  ├─ AssignmentsTab.tsx      # EF-06
│  ├─ AnalyticsTab.tsx        # EF-05, EF-07
│  ├─ FollowUpTab.tsx         # EF-08
│  ├─ RusdiTab.tsx            # EF-09
│  ├─ SystemTab.tsx           # EF-10
│  ├─ AnnouncementsTab.tsx    # EF-11
│  ├─ ReportsTab.tsx          # EF-12
│  └─ AuditLogTab.tsx         # EF-04
├─ hooks/                     # useAdminStats, useAuditLog, usePagedQuery, ...
└─ lib/adminActions.ts        # satu pintu untuk menulis aksi + audit log

server/admin/
├─ router.ts                  # /api/admin/*  (requireUser → requireAdmin)
├─ auth.ts                    # requireAdmin(minRole), Admin SDK dengan kredensial
├─ users.ts                   # suspend, reset, delete data, create nakes
├─ analytics.ts               # agregasi harian
├─ system.ts                  # health, penghitung penggunaan
└─ rusdi.ts                   # statistik umpan balik (Postgres read-only)
```

### 7.2 Perubahan Model Data (Ringkasan)

| Koleksi / Tabel | Perubahan | Fitur |
|---|---|---|
| `users` | `status`, `suspendedReason/At`, `createdAt` (wajib), `lastLoginAt`, `verificationStatus`, `verifiedAt`, `verifiedBy`, `rejectionReason`, kode wilayah (`provinceCode`, `regencyCode`, `districtCode`, `villageCode`), `consents[]` | EF-02, 03, 07, 15 |
| `adminLogs` | Katalog aksi baku, `adminName`, `targetUid`, `details` | EF-04 |
| `analytics/api/{tanggal}` *(baru)* | Penghitung penggunaan AI/Maps/Rusdi, fallback, 429 | EF-10 |
| `followUps/{resultId}` *(baru)* | Status tindak lanjut kasus berisiko | EF-08 |
| `announcements/{id}` *(baru)* | Pengumuman bertarget | EF-11 |
| `supportTickets/{id}` *(baru)* | Tiket bantuan | EF-16 |
| `dataRequests/{id}` *(baru)* | Permintaan subjek data | EF-15 |
| `content/{id}` *(baru, opsional)* | Konten edukasi dinamis | EF-13 |
| Postgres | Peran *read-only* untuk statistik Rusdi | EF-09 |

### 7.3 Perubahan `firestore.rules` yang Diperlukan

| Perubahan | Alasan |
|---|---|
| Izinkan field baru pada `users` *create* oleh admin (sudah diizinkan: `admin() ||`), serta tetap batasi pendaftaran mandiri | B-13 |
| Larang pengguna biasa mengubah field sensitif baru (`status`, `verificationStatus`, `consents` yang bukan miliknya) | Mencegah eskalasi hak; aturan `update` saat ini sudah memakai `affectedKeys().hasOnly([...])`, cukup **tidak** menambahkan field baru ke daftar itu |
| `announcements`: baca = masuk; tulis = `admin()` | EF-11 |
| `analytics/*`: baca = `admin()`; tulis = false (hanya Admin SDK) | EF-05, 10 |
| `followUps`, `supportTickets`, `dataRequests`: akses sesuai pemilik/`admin()` | EF-08, 15, 16 |
| Pertahankan `adminLogs` tanpa `update`/`delete` | Integritas audit |
| Tambahkan kasus uji untuk setiap koleksi baru pada `tests/firestore/rules.test.mjs` | Menjaga regresi keamanan |

### 7.4 Endpoint Server Baru (Ringkasan)

| Endpoint | Metode | Fungsi | Fitur |
|---|---|---|---|
| `/api/admin/users/:uid/suspend` · `/reactivate` | POST | Nonaktifkan/aktifkan + cabut token | EF-02 |
| `/api/admin/users/:uid/password-reset` | POST | Hasilkan tautan reset | EF-02 |
| `/api/admin/nakes` | POST | Buat Nakes atomik (Auth + profil + log + email undangan) | EF-03, B-5, B-7 |
| `/api/admin/nakes/:uid/reject` · `/revoke` | POST | Ubah status verifikasi + log | EF-03 |
| `/api/admin/assignments/reassign` | POST | Pindah pasien (satuan/massal) | EF-06 |
| *(tidak ada)* | — | Analitik EF-05/07 dibaca langsung dari klien dengan `getCountFromServer` (K-1); aturan `read` untuk `admin()` yang ada sudah cukup | EF-05, 07 |
| `/api/admin/rusdi/stats` · `/toggle` | GET/POST | Statistik & sakelar Rusdi | EF-09 |
| `/api/admin/system/health` | GET | Status dan penghitung | EF-10 |
| `/api/admin/data-requests/:id/execute` | POST | Eksekusi hapus/ekspor data | EF-15 |

Semua endpoint: `requireUser → requireAdmin → rateLimit khusus admin → validasi input → aksi → tulis audit log`.

### 7.5 Indeks Firestore Tambahan (Perkiraan)

```json
{ "collectionGroup": "adminLogs", "fields": [{"fieldPath":"action","order":"ASCENDING"},{"fieldPath":"timestamp","order":"DESCENDING"}] }
{ "collectionGroup": "adminLogs", "fields": [{"fieldPath":"adminId","order":"ASCENDING"},{"fieldPath":"timestamp","order":"DESCENDING"}] }
{ "collectionGroup": "users",     "fields": [{"fieldPath":"role","order":"ASCENDING"},{"fieldPath":"verificationStatus","order":"ASCENDING"},{"fieldPath":"createdAt","order":"DESCENDING"}] }
{ "collectionGroup": "users",     "fields": [{"fieldPath":"role","order":"ASCENDING"},{"fieldPath":"assignedNakesId","order":"ASCENDING"}] }
{ "collectionGroup": "users",     "fields": [{"fieldPath":"role","order":"ASCENDING"},{"fieldPath":"createdAt","order":"ASCENDING"}] }
{ "collectionGroup": "users",     "fields": [{"fieldPath":"role","order":"ASCENDING"},{"fieldPath":"lastActive","order":"ASCENDING"}] }
{ "collectionGroup": "questionnaireResults", "fields": [{"fieldPath":"ageCategory","order":"ASCENDING"},{"fieldPath":"totalScore","order":"ASCENDING"}] }
{ "collectionGroup": "questionnaireResults", "fields": [{"fieldPath":"createdAt","order":"ASCENDING"},{"fieldPath":"totalScore","order":"ASCENDING"}] }
```

### 7.6 Pengujian

- **Rules**: perluas `tests/firestore/rules.test.mjs` untuk koleksi/field baru (admin boleh, nakes/orang tua ditolak).
- **Server**: uji unit `requireAdmin`, endpoint admin (pola seperti `tests/http.test.ts`, `tests/rusdi.test.ts`).
- **Analitik**: uji *hook* hitungan dengan emulator Firestore dan *fixture* kecil; bandingkan dengan hitungan manual, termasuk batas periode zona WIB.
- **UI**: pengujian alur utama (verifikasi → tolak → cabut; pindah pasien; ekspor) dengan emulator Firebase.

---

## 8. Pertimbangan Privasi, Keamanan, dan Etika Medis

1. **Prinsip minimisasi data**: dashboard admin default menampilkan **agregat**; data individual dibuka bila perlu dan **dicatat**.
2. **Admin tidak membaca isi percakapan** (`messages`). Pertahankan aturan saat ini; tinjauan hanya lewat pelaporan yang disetujui pelapor (EF-16).
3. **Admin tidak mengubah data medis** (`childProfiles`, `questionnaireResults`); aturan saat ini sudah menahan hal ini dan harus dipertahankan.
4. **Ambang anonimitas** (n minimum) pada seluruh tampilan wilayah/ekspor agar individu tidak dapat diidentifikasi ulang.
5. **Penegakan di server** untuk aksi berisiko tinggi (suspend, hapus data, ekspor PII): jangan mengandalkan penyembunyian tombol di UI.
6. **Konfirmasi dua langkah** dan alasan wajib untuk aksi destruktif/berdampak pasien (cabut verifikasi, hapus data, pindah pasien massal).
7. **Pengamanan akun admin tunggal** (MFA, larangan aksi pada akun sendiri, prosedur pemulihan); lihat EF-14.
8. **Audit log tak dapat diubah** (append-only) dan dibatasi masa simpan sesuai kebijakan.
9. **Penafian medis**: analitik adalah **alat skrining populasi**, bukan diagnosis; pertahankan `DisclaimerNote` pada tampilan yang menyajikan hasil kesehatan.
10. **Kerahasiaan kunci**: kredensial akun layanan dikelola lewat secret manager/variabel lingkungan (bukan di repositori; `.env` sudah ada di proyek, pastikan tetap di `.gitignore`).

---

## 9. Fitur yang Sengaja Tidak Direkomendasikan

| Gagasan | Alasan tidak direkomendasikan |
|---|---|
| Admin membaca/menelusuri seluruh isi percakapan orang tua–Nakes | Melanggar ekspektasi privasi dan prinsip minimisasi; gunakan pelaporan terarah |
| Admin mengedit hasil skrining/profil anak | Mengikis integritas data medis dan menimbulkan risiko hukum; koreksi dilakukan pemilik data atas permintaan (EF-15) |
| Mengubah soal KPSP lewat editor bebas | Instrumen bersumber resmi Kemenkes; ubah hanya lewat proses sumber (`data/kpsp/*`) dan versi terdokumentasi |
| Memberi diagnosis/tindakan klinis dari dashboard | Di luar peran platform skrining; keputusan klinis ada pada Nakes |
| Impersonasi ("masuk sebagai pengguna") | Risiko privasi tinggi; jika sangat perlu, gunakan sesi terbatas, berbatas waktu, dan tercatat penuh, serta dengan persetujuan pengguna |
| Penjadwalan kunjungan/rekam medis lengkap | Perluasan produk besar di luar cakupan skrining |

---

## 10. Keputusan & Pertanyaan Terbuka

### 10.1 Sudah Diputuskan

| # | Pertanyaan | Keputusan | Dampak |
|---|---|---|---|
| 1 | Skala pengguna 6–12 bulan; agregat harian atau `getCountFromServer`? | **Cukup `getCountFromServer`** | K-1: EF-05/07/12 berbasis *count query*; agregat harian ditunda, bukan dibuang |
| 3 | Lebih dari satu admin / peran berjenjang? | **Tidak, hanya 1 admin** | K-2: RBAC dibatalkan; EF-14 dipersempit menjadi pengamanan akun |
| 4 | Verifikasi SIP perlu bukti dokumen? | **Tidak perlu untuk saat ini** | K-3: unggah bukti SIP dihapus dari EF-03 |

### 10.2 Masih Terbuka

1. **Kredensial server**: apakah lingkungan *deploy* (Cloud Run/`cloudbuild.yaml`) sudah memiliki akun layanan untuk Admin SDK selain `verifyIdToken`? Masih menjadi prasyarat EF-02, EF-03 (atomik), EF-10, dan EF-15, tetapi **tidak lagi** untuk EF-05/EF-07.
2. **Wilayah operasional**: layanan nasional atau pilot di wilayah tertentu? (memengaruhi seberapa dalam drill-down EF-07 dan kebutuhan denormalisasi wilayah pada anak/hasil skrining).
3. **Kanal notifikasi**: cukup banner dalam aplikasi (EF-11), atau perlu email/WhatsApp?
4. **Kebijakan retensi & hukum**: siapa penanggung jawab keputusan retensi data dan hak subjek data (EF-15)?
5. **Pelaporan eksternal**: apakah ada kebutuhan format laporan khusus dari Puskesmas/Dinkes/kampus (EF-12)?
6. **MFA admin** (EF-14): apakah bersedia meningkatkan ke Identity Platform, atau cukup kata sandi kuat + prosedur pemulihan?
---

*Dokumen ini adalah hasil analisis statis atas kode dan dokumentasi proyek; belum ada perubahan pada kode aplikasi. Estimasi usaha bersifat kasar dan perlu divalidasi saat perencanaan sprint.*
