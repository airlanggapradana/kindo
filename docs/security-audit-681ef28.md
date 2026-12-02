# Audit keamanan autentikasi KINDO

Laporan ini mencatat kondisi pada commit `681ef28`. Tindak lanjut tersedia pada [laporan audit ulang Firebase](security-audit-firebase.md).

**Tahan rollout Better Auth sampai penautan akun Firebase diperbaiki.** Pada commit `681ef28`, bridge dapat memberikan akses ke akun Firebase lama berdasarkan kecocokan email saja. Dampaknya mengikuti hak akun lama, termasuk akses ke hasil skrining anak atau fungsi administrator.

Audit terfokus mencakup perubahan dari `c192b4f` ke `681ef28`, jalur admin dan aturan Firestore yang terkait, serta dependensi produksi di lockfile. Temuan aplikasi berasal dari penelusuran kode. Pengujian runtime, verifikasi independen, dan pemeriksaan deployment produksi belum dilakukan. [Panduan audit Cloudflare](https://github.com/cloudflare/security-audit-skill/blob/main/skills/security-audit/SKILL.md)

## Temuan pembaruan Better Auth

### Kritis · Pengambilalihan akun Firebase lama

Pendaftaran Better Auth langsung membuat sesi tanpa verifikasi email. Bridge menerima sesi tersebut, mencari akun Firebase dengan email yang sama, lalu dapat menerbitkan token untuk UID akun lama. Jika akun Firebase yang aktif belum memiliki akun Better Auth, kepemilikan email dan akses ke akun lama tidak dibuktikan sebelum penautan. Otorisasi admin membaca peran dari profil Firestore milik UID itu. [Konfigurasi pendaftaran](https://github.com/airlanggapradana/kindo/blob/681ef285cceb07a5dc652ccbef52b32a3cd4b92f/server/lib/auth.ts#L67) · [Penautan akun](https://github.com/airlanggapradana/kindo/blob/681ef285cceb07a5dc652ccbef52b32a3cd4b92f/server/auth-bridge.ts#L81) · [Penerbitan token](https://github.com/airlanggapradana/kindo/blob/681ef285cceb07a5dc652ccbef52b32a3cd4b92f/server/auth-bridge.ts#L161) · [Otorisasi admin](https://github.com/airlanggapradana/kindo/blob/681ef285cceb07a5dc652ccbef52b32a3cd4b92f/server/admin/auth.ts#L122)

**Perbaikan.** Hapus penautan otomatis berdasarkan email. Tautkan UID akun lama hanya setelah pemiliknya membuktikan akses melalui autentikasi ulang Firebase. Verifikasi email untuk pendaftaran baru dan tolak penautan jika kepemilikan belum terbukti. Jika fitur sudah aktif di produksi, batasi bridge sementara, tinjau penautan yang telah dibuat, dan cabut sesi di kedua sistem untuk akun yang penautannya tidak sah.

### Tinggi · Sesi tetap bisa mengakses API setelah akun diblokir

Pemblokiran menonaktifkan akun Firebase dan mencabut refresh token Firebase. Middleware API juga menerima cookie Better Auth tanpa memeriksa status pemblokiran. Jalur token Firebase memakai `verifyIdToken` tanpa pemeriksaan pencabutan, sehingga ID token yang sudah terbit masih dapat diterima sampai masa berlakunya habis. [Pemblokiran akun](https://github.com/airlanggapradana/kindo/blob/681ef285cceb07a5dc652ccbef52b32a3cd4b92f/server/admin/users.ts#L132) · [Middleware API](https://github.com/airlanggapradana/kindo/blob/681ef285cceb07a5dc652ccbef52b32a3cd4b92f/server/http.ts#L7) · [Pencabutan sesi Firebase](https://firebase.google.com/docs/auth/admin/manage-sessions)

**Perbaikan.** Terapkan pemeriksaan status akun pada kedua jalur autentikasi dan pada bridge sebelum token baru diterbitkan. Cabut sesi Better Auth dan Firebase saat akun diblokir, serta pastikan aturan Firestore memberlakukan status pemblokiran untuk akses yang harus berhenti.

### Tinggi · Akun yang dihapus dapat dibuat kembali

Alur penghapusan menghapus profil Firestore dan akun Firebase tetapi membiarkan data profil, kredensial, dan sesi Better Auth tersimpan. Saat akun Firebase tidak ditemukan, bridge dapat membuat ulang akun dengan UID yang masih tercatat di Better Auth. [Alur penghapusan](https://github.com/airlanggapradana/kindo/blob/681ef285cceb07a5dc652ccbef52b32a3cd4b92f/server/admin/users.ts#L261) · [Pembuatan akun Firebase](https://github.com/airlanggapradana/kindo/blob/681ef285cceb07a5dc652ccbef52b32a3cd4b92f/server/auth-bridge.ts#L81) · [Skema Better Auth](https://github.com/airlanggapradana/kindo/blob/681ef285cceb07a5dc652ccbef52b32a3cd4b92f/db/migrations/002_better_auth.sql#L4)

**Perbaikan.** Blokir akses saat penghapusan dimulai, cabut sesi kedua sistem, dan hapus data akun di kedua penyimpanan. Cegah bridge memprovisikan kembali akun yang sedang atau sudah dihapus. Pastikan permintaan yang gagal sebagian bisa dilanjutkan dengan aman.

### Tinggi · Migrasi dan reset kata sandi memakai kontrol yang berbeda

Endpoint migrasi pertama menerima ID token Firebase tanpa pemeriksaan pencabutan atau waktu autentikasi terakhir, lalu menetapkan kata sandi Better Auth dari permintaan. Token Firebase yang diperoleh pihak lain dan masih diterima server dapat digunakan untuk menetapkan kredensial pada akun yang belum bermigrasi. Reset kata sandi oleh admin hanya membuat tautan reset Firebase, sehingga kredensial dan sesi Better Auth tidak ikut diperbarui atau dicabut. [Validasi migrasi](https://github.com/airlanggapradana/kindo/blob/681ef285cceb07a5dc652ccbef52b32a3cd4b92f/server/auth-bridge.ts#L194) · [Penyimpanan kredensial](https://github.com/airlanggapradana/kindo/blob/681ef285cceb07a5dc652ccbef52b32a3cd4b92f/server/auth-bridge.ts#L233) · [Reset admin](https://github.com/airlanggapradana/kindo/blob/681ef285cceb07a5dc652ccbef52b32a3cd4b92f/server/admin/users.ts#L203)

**Perbaikan.** Wajibkan autentikasi ulang dan pemeriksaan pencabutan token sebelum migrasi. Untuk akun yang telah bermigrasi, arahkan reset ke penyedia kredensial yang aktif dan cabut sesi yang relevan di kedua sistem. Tetapkan kapan login Firebase lama dihentikan untuk akun yang telah bermigrasi.

## Temuan yang sudah ada di Firestore

- **Tinggi · Penugasan nakes memberikan akses ke data skrining.** Nakes terverifikasi bisa menetapkan dirinya sebagai pendamping orang tua yang belum memiliki pendamping. Penugasan itu memberi akses ke profil anak dan hasil skrining tanpa persetujuan orang tua atau admin. Wajibkan persetujuan yang tercatat sebelum akses klinis diberikan. [Akses data kesehatan](https://github.com/airlanggapradana/kindo/blob/681ef285cceb07a5dc652ccbef52b32a3cd4b92f/firestore.rules#L14) · [Aturan penugasan](https://github.com/airlanggapradana/kindo/blob/681ef285cceb07a5dc652ccbef52b32a3cd4b92f/firestore.rules#L63)
- **Sedang · Profil nakes membuka data pribadi.** Semua pengguna yang masuk dapat membaca dokumen profil nakes secara utuh, termasuk email dan SIP jika tersimpan. Pisahkan data direktori yang memang ditampilkan dari dokumen profil privat. [Aturan baca profil](https://github.com/airlanggapradana/kindo/blob/681ef285cceb07a5dc652ccbef52b32a3cd4b92f/firestore.rules#L48) · [Dokumentasi akses per dokumen](https://firebase.google.com/docs/firestore/security/rules-fields)

## Dependensi produksi

`npm audit --omit=dev --package-lock-only` melaporkan **18 entri** dengan **1 kritis, 4 tinggi, dan 13 sedang**. Temuan kritis berasal dari `cross-spawn` 7.0.6 melalui `cross-env`, yang sudah ada sebelum pembaruan dan berdampak pada kondisi tertentu di Windows. Versi 7.1.0 memuat perbaikannya. Empat entri tinggi berasal dari rantai dependensi Firebase dan gRPC. Hasil audit menunjukkan versi yang terdampak. Kondisi penggunaan yang memicu advisory belum terverifikasi di KINDO. [Lockfile](https://github.com/airlanggapradana/kindo/blob/681ef285cceb07a5dc652ccbef52b32a3cd4b92f/package-lock.json#L4638) · [Advisory cross-spawn](https://github.com/advisories/GHSA-ghv9-86vm-4v8m) · [Advisory gRPC](https://github.com/advisories/GHSA-m9gg-hp2v-232j)
