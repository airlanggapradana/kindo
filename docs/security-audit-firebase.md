# Audit ulang keamanan Firebase Auth KINDO

Perubahan lokal menutup jalur pengambilalihan akun Firebase yang ditemukan pada commit `681ef28`. Login email dan Google menggunakan Firebase Auth. API dan Firestore menerima kedua metode itu dan menolak sesi bertipe `custom` yang sebelumnya diterbitkan melalui bridge Better Auth. [Audit sebelumnya](security-audit-681ef28.md) · [Middleware API](../server/http.ts#L4) · [Aturan autentikasi Firestore](../firestore.rules#L4)

Audit mencakup penautan akun, pemblokiran dan penghapusan akun, akses klinis, dan dependensi produksi. Panduan Cloudflare digunakan untuk memetakan batas kepercayaan dan memeriksa jalur alternatif. Bagian triase dan penanganan bukti dari Claude BugHunter digunakan untuk menilai prasyarat dan dampak berdasarkan kode serta pengujian dengan akun fiktif. Konfigurasi dan trafik produksi berada di luar verifikasi lokal. [Cloudflare Security Audit](https://github.com/cloudflare/security-audit-skill/blob/main/skills/security-audit/SKILL.md) · [Claude BugHunter Triage](https://github.com/elementalsouls/Claude-BugHunter/blob/main/skills/triage-validation/SKILL.md)

## Hasil pemeriksaan

| Area | Hasil pada perubahan lokal |
| --- | --- |
| Penautan akun | Endpoint Better Auth dan bridge dihapus. Pengguna yang sudah masuk bisa menautkan Google menggunakan Firebase pada UID yang aktif. Pendaftaran dan reset kata sandi menggunakan Firebase. [Login Google](../src/components/AuthView.tsx#L225) · [Penautan Google](../src/App.tsx#L345) |
| Pemblokiran dan reaktivasi | API memeriksa pencabutan token dan status profil. Firestore menolak akses akun yang diblokir serta sesi yang lebih lama dari waktu pencabutan setelah akun kembali aktif. Pemeriksaan peran admin membaca peran terbaru. [Middleware API](../server/http.ts#L4) · [Aturan sesi Firestore](../firestore.rules#L10) · [Pemblokiran akun](../server/admin/users.ts#L138) |
| Penghapusan | Penghapusan menonaktifkan akses profil, menghapus akun Firebase, dan menyimpan penanda UID internal untuk mencegah pembuatan ulang profil menggunakan sesi lama. Kesalahan penghapusan Firebase menghentikan penyelesaian permintaan, kecuali akun memang sudah tidak ada. [Penghapusan akun](../server/admin/users.ts#L272) · [Aturan pembuatan profil](../firestore.rules#L55) |
| Akses nakes | Profil orang tua, data skrining, dan catatan tindak lanjut memerlukan penugasan yang disetujui admin. Penugasan lama yang hanya punya `assignedNakesId` perlu diperiksa dan disetujui ulang karena sumber penugasannya bisa berupa klaim mandiri. [Aturan baca skrining](../firestore.rules#L21) · [Aturan tindak lanjut](../firestore.rules#L108) · [Menu penugasan admin](../src/components/admin/tabs/AssignmentsTab.tsx#L83) |

## Temuan yang masih terbuka

- **Sedang · Profil nakes masih bisa dibaca secara utuh oleh semua akun aktif.** Dokumen dapat berisi email dan SIP. Firestore memberi akses baca pada tingkat dokumen. Pisahkan data direktori dari data verifikasi privat agar direktori tetap bisa dipakai. [Aturan pengguna](../firestore.rules#L55) · [Dokumentasi akses bidang Firestore](https://firebase.google.com/docs/firestore/security/rules-fields)
- **Cakupan penghapusan data perlu ditinjau.** Alur penghapusan akun memproses profil anak, skrining, dan pesan. Catatan tindak lanjut dan tiket dukungan bisa tetap tersimpan. Tentukan data yang perlu dihapus atau dipertahankan sesuai kebijakan retensi KINDO. [Alur penghapusan](../server/admin/users.ts#L272)
- **Advisory dependensi.** Audit lockfile produksi melaporkan 18 entri dengan 1 kritis, 4 tinggi, dan 13 sedang. Entri kritis berasal dari `cross-spawn` 7.0.6 melalui `cross-env` dan membutuhkan kondisi eksekusi tertentu di Windows. Empat entri tinggi berasal dari satu rantai Firebase dan gRPC. Keterjangkauan kondisi advisory dari endpoint KINDO belum terverifikasi. [Advisory cross-spawn](https://github.com/advisories/GHSA-ghv9-86vm-4v8m) · [Advisory gRPC](https://github.com/advisories/GHSA-m9gg-hp2v-232j)

## Prasyarat rilis

Aktifkan penyedia Google dan otorisasi domain aplikasi pada konfigurasi Firebase. Terapkan aturan serta indeks pada database Firestore yang dipakai KINDO, lalu verifikasi Google OAuth dan izin service account backend di staging. Admin perlu meninjau penugasan lama melalui menu **Penugasan**. [Panduan setup KINDO](../README.md#autentikasi-firebase-dan-penugasan-nakes) · [Panduan Google Login Firebase](https://firebase.google.com/docs/auth/web/google-signin)

Jika Better Auth pernah dipakai di produksi, tinjau tautan akun yang sudah dibuat dan siapkan pemulihan untuk akun yang sebelumnya hanya punya kata sandi Better Auth. Pertahankan UID Firebase yang terkait dengan profil dan hasil skrining. Penonaktifan bridge tidak menghapus data Better Auth yang mungkin sudah tersimpan di PostgreSQL.

## Verifikasi lokal

- Build produksi dan pemeriksaan TypeScript lulus.
- 116 tes backend lulus. Tes integrasi PostgreSQL terpisah gagal terhubung karena PostgreSQL lokal tidak berjalan di port 15432.
- 30 tes emulator Firestore lulus. Pengujian mencakup akses pada UID yang sama untuk Google dan kata sandi, penolakan sesi bridge lama, pemblokiran, reaktivasi, penghapusan, serta persetujuan penugasan nakes. [Tes API](../tests/http.test.ts) · [Tes Firestore](../tests/firestore/rules.test.mjs)
- Google OAuth dengan akun Google dan konfigurasi deployment masih perlu diuji di staging.
