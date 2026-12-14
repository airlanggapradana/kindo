# Pemasangan dan penggunaan KINDO sebagai PWA

## Walkthrough

1. Buka KINDO melalui HTTPS saat perangkat tersambung ke internet. Pada kunjungan pertama, browser mengunduh halaman offline dan ikon aplikasi.
2. Pilih **Pasang KINDO** di footer beranda atau di dashboard setelah masuk. Jika browser menyediakan dialog pemasangan, konfirmasi di dialog tersebut. Jika belum tersedia, KINDO menampilkan panduan sesuai perangkat.
3. Buka ikon KINDO dari layar utama, Dock, atau menu Start. Ikon dapat membuka jendela aplikasi atau pintasan ke browser, tergantung platform. Menu pintasan aplikasi menyediakan **Panduan** dan **Masuk** pada perangkat yang mendukungnya.
4. Jika koneksi terputus ketika dashboard terbuka, KINDO menampilkan status offline. Jika membuka ulang halaman tanpa koneksi setelah service worker siap, KINDO menampilkan halaman pemulihan. Setelah internet tersedia, pilih **Coba lagi** untuk melanjutkan ke alamat yang sama. Pengiriman hasil skrining dan konsultasi membutuhkan jaringan.
5. Saat versi baru tersedia, selesaikan pekerjaan dan tutup semua jendela atau tab KINDO pada browser tersebut. Browser dapat mengaktifkan pembaruan setelah jendela terakhir ditutup.

## Cara memasang melalui menu browser

| Browser dan perangkat | Tempat memasang |
| --- | --- |
| Chrome, Brave, Opera, dan browser Chromium lain di komputer | Gunakan ikon pemasangan di bilah alamat atau cari opsi instalasi di menu browser jika tersedia. |
| Edge di komputer | Gunakan ikon di bilah alamat atau cari **Aplikasi** di menu Edge. |
| Chrome, Edge, Opera, dan browser Android lain | Cari **Instal aplikasi** atau **Tambahkan ke layar utama** di menu. Sebagian browser menambahkan pintasan dengan ikon browser. |
| Samsung Internet di Android | Gunakan ikon tambah di bilah alamat jika tersedia atau pilih **Tambahkan halaman ke → Layar depan**. |
| Firefox di Android | Pilih **Instal** dari menu tiga titik, lalu tambahkan ikon ke layar utama. |
| Firefox di Windows | Gunakan ikon aplikasi web di bilah alamat. Fitur ini tersedia mulai versi 143 untuk unduhan langsung dan versi 150 untuk Microsoft Store. |
| Safari di macOS Sonoma atau lebih baru | Pilih **File → Add to Dock**. |
| iPhone dan iPad | Pilih **Bagikan → Tambah ke Layar Utama**. Gunakan Safari jika pilihan tersebut belum tersedia di browser lain. |
| Browser di dalam aplikasi atau browser dengan pemasangan terbatas | Buka tautan di browser utama perangkat. Jika browser hanya menyediakan bookmark, simpan KINDO dan buka lewat bookmark tersebut. |

Rujukan menu browser. [MDN](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable) · [Firefox untuk Windows](https://support.mozilla.org/en-US/kb/web-apps-firefox-windows) · [Firefox untuk Android](https://support.mozilla.org/en-US/kb/use-web-apps-firefox-android) · [Samsung Internet](https://developer.samsung.com/browser/android/overview.html) · [Safari di Mac](https://support.apple.com/en-ca/104996)

## Verifikasi build

Gunakan Node sesuai Dockerfile proyek. Jalankan `npm run build`, lalu `npm start` dengan konfigurasi server lokal. Buka alamat localhost server atau gunakan HTTPS untuk pengujian di ponsel. Registrasi service worker secara default hanya aktif pada build produksi.

| Pengujian | Hasil yang diharapkan |
| --- | --- |
| Buka panel Application di DevTools | Manifest terbaca, ikon lokal dapat dimuat, dan service worker aktif dengan scope `/`. |
| Putuskan koneksi setelah worker aktif lalu buka `/auth/login` | Halaman pemulihan beserta logo tampil. Setelah tersambung, **Coba lagi** membuka halaman masuk. |
| Periksa Cache Storage setelah membuka beberapa halaman | Cache PWA berisi halaman offline, manifest, ikon dan ilustrasi KPSP publik yang telah dimuat. Navigasi dan respons API berada di luar cache ini. |
| Sajikan build kedua pada origin yang sama dan periksa pembaruan | Worker baru menunggu selama tab lama masih terbuka. Setelah semua tab ditutup, versi baru aktif dan cache PWA lama dibersihkan. |
| Buka KINDO dari layar utama | Jendela standalone menyembunyikan tombol pemasangan. |
