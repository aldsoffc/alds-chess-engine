<p align="center">
  <img src="branding/alds-chess-engine.png" width="300" alt="Alds Chess Engine logo">
</p>

<h1 align="center">Alds Chess Engine</h1>

<p align="center">
  <b>Asisten catur lokal untuk chess.com — aplikasi Android</b><br>
  Analisis posisi, rekomendasi langkah, dan auto-play — jalan langsung di HP kamu.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/versi-1.1.6-22e584?style=flat-square" alt="versi">
  <img src="https://img.shields.io/github/v/release/aldsoffc/alds-chess-engine?style=flat-square&color=22e584" alt="rilis">
  <img src="https://img.shields.io/badge/platform-Android-0d1117?style=flat-square" alt="platform">
  <img src="https://img.shields.io/badge/status-aktif-22e584?style=flat-square" alt="status">
</p>

<p align="center">
  <a href="https://github.com/aldsoffc/alds-chess-engine/releases/latest/download/chesscom-engine.apk"><b>⬇️ Download APK</b></a>
</p>

---

## ✨ Fitur

- **Analisis langsung di papan chess.com** — langkah terbaik muncul otomatis saat kamu bermain atau membuka papan analisis.
- **Engine 1.1.6 yang jauh lebih kuat** — negamax alpha-beta, iterative deepening + aspiration windows, transposition table dengan skema penggantian, quiescence (stand pat, delta pruning, SEE), null move pruning, LMR, futility/razoring/SEE pruning, killer/history/countermove, check & singular extension, dan manajemen waktu soft/hard limit. Evaluasi tapered mg/eg dengan PST, mobilitas, struktur pion, keamanan raja, bishop pair, dan rook open file — semua parameter di `params.h` (struktur NNUE sudah disiapkan, belum diaktifkan).
- **3 saran langkah + panah glow** — saran dari engine ditampilkan berurutan (`1.`, `2.`, `3.`) dan selalu sinkron dengan langkah terbaik + auto-play; panah lebih terang + efek glow: pertama biru, kedua kuning, ketiga merah.
- **Panel overlay hitam-emas** — tema `#0a0908` / aksen emas `#c9a24b` / krem `#efe6d5`, font Playfair Display untuk judul, sudut membulat 24px, header dengan logo aplikasi + ikon kuda emas, badge fase `BOOT` / `OVERRIDE` / `ENDGAME PROTOCOL`, serta baris kontrol Engine, Suggestion, Thinking Time, dan Depth.
- **Auto-play opsional** — aktifkan lewat menu info (ikon `i`) kalau mau engine langsung menjalankan langkah saat giliranmu.
- **Bisa digeser, di-resize, diminimize & dibuka lagi** — panel bisa dipindah lewat header, diubah ukurannya, diminimize jadi logo kecil, lalu dibuka lagi dengan klik logo.
- **Update otomatis di dalam app** — sejak 1.1.3 aplikasi ngecek rilis terbaru di GitHub saat dibuka, tinggal tap **Update sekarang** buat download & pasang APK baru (nggak perlu install manual / pindah ke browser).
- **Deteksi warna otomatis** — engine menyesuaikan saat kamu bermain sebagai putih atau hitam (bisa juga diatur manual).
- **Privasi aman** — semua analisis dihitung di HP kamu sendiri, tanpa mengirim posisi permainan ke server luar.

---

## 📥 Download

| Platform | File | Keterangan |
|---|---|---|
| **Android** | [**`chesscom-engine.apk`**](https://github.com/aldsoffc/alds-chess-engine/releases/latest/download/chesscom-engine.apk) | Versi 1.1.6 · ±550 KB · Android 7.0 ke atas · [semua rilis](https://github.com/aldsoffc/alds-chess-engine/releases) |

---

## 📲 Cara Install

1. Download [`chesscom-engine.apk`](https://github.com/aldsoffc/alds-chess-engine/releases/latest/download/chesscom-engine.apk) atau tekan tombol **Download APK** di atas.
2. Buka file APK-nya. Kalau muncul peringatan, izinkan **Install unknown apps / Install unknown sources** untuk browser atau file manager yang kamu pakai.
3. Tap **Install**, lalu tunggu sampai selesai.
4. Buka aplikasi **Alds Chess Engine** → login ke chess.com → pilih permainan atau papan analisis.
5. Panel **Alds Chess Engine** akan muncul otomatis. Tap logo kecilnya untuk membuka kontrol panel.

> Kalau login lewat Google ditolak di aplikasi, gunakan login **email & password**.
> **Update manual ke 1.1.6:** install APK 1.1.6 di atas versi lama — package & signing key sama dan versionCode naik (9), jadi **nggak perlu hapus aplikasi**; data dan login nggak hilang.
>
> Setelah pakai **1.1.6**, update berikutnya tinggal lewat dialog **Update tersedia** di dalam aplikasi: tap **Update sekarang** → izinkan **Install unknown apps** untuk Alds Chess Engine sekali → tap **Install**. Nggak perlu download manual lagi.

---

## 🎮 Kontrol Panel

| Kontrol | Fungsi |
|---|---|
| **Chip ENGINE** | Toggle `ON/OFF` (emas) untuk menghidupkan/mematikan engine. |
| **Suggestion** | Menampilkan 3 saran langkah dari engine sesuai urutan + warna panah: `1.` biru, `2.` kuning, `3.` merah. |
| **Thinking Time** | Dropdown `0.5s / 1s / 3s / 5s / 10s / 15s` (maks 15 detik) + slider emas yang sinkron dua arah. |
| **Depth** | Dropdown `2 / 4 / 6 / 8 / 10` (maks 10) + slider yang sinkron dua arah. |
| **Info (ikon i)** | Buka pengaturan tambahan: Auto-play, Warna, Analisis ulang, dan info debug. |
| **Minimize / buka** | Tombol `–` menciutkan panel jadi logo kecil; klik logo untuk membukanya lagi. |
| **Header panel** | Tekan dan geser untuk memindahkan panel; tarik handle tepi untuk resize. |

---

## 🔄 Update Otomatis

Sejak versi **1.1.3**, aplikasi mengecek rilis terbaru di GitHub setiap kali dibuka. Versi **1.1.6** membawa mesin baru + panel baru dengan tema hitam-emas, perbaikan panah papan, dan mode minimize logo kecil.

1. Kalau ada versi baru, muncul dialog **Update tersedia: vX.Y.Z**.
2. Tap **Update sekarang** — APK diunduh ke cache aplikasi.
3. Kalau diminta, izinkan **Install unknown apps** untuk **Alds Chess Engine** (cukup sekali), lalu kembali ke aplikasi.
4. Installer Android muncul → tap **Install**. Data & login tetap aman karena package dan signing key sama.

> Update pertama ke 1.1.3 masih manual (install APK 1.1.3 di atas versi lama). Setelah itu update berikutnya otomatis dari dalam aplikasi; update ke 1.1.6 bisa lewat dialog Update tersedia atau install APK 1.1.6 manual.

---

## ♟️ 3 Suggestion (Tiga Saran Terbaik)

Tiap analisis selesai, panel menampilkan **3 saran langkah terbaik** lengkap dengan skornya, dan papan menggambar panah untuk masing-masing saran:

| Saran | Warna panah | Arti |
|---|---|---|
| Ke-1 | 🔵 Biru | Langkah terbaik |
| Ke-2 | 🟡 Kuning | Alternatif yang masih bagus |
| Ke-3 | 🔴 Merah | Pilihan paling lemah / blunder |

---

## ⚠️ Peringatan Fair Play

Auto-play di permainan **rated** melanggar aturan chess.com dan akun kamu bisa terkena ban. Gunakan fitur auto-play hanya di permainan bot, papan analisis, atau akun yang memang kamu siapkan untuk latihan.

---

## ❓ FAQ

**Panel tidak muncul?**
Pastikan kamu sedang berada di halaman permainan atau papan analisis chess.com, lalu refresh halaman. Tunggu beberapa detik sampai posisi papan terbaca.

**APK gagal di-install?**
Aktifkan izin **Install unknown apps** untuk browser/file manager yang membuka APK, lalu coba install ulang.

**Login Google gagal di aplikasi?**
Gunakan login email & password di halaman login chess.com.

**Kenapa analisisnya kadang lambat?**
Atur **Thinking Time** di panel. Pilih `0.5s`/`1s` untuk respons cepat, atau `3s`–`15s` untuk analisis lebih dalam. **Depth** membatasi kedalaman maksimum pencarian (maks 10).

---

<p align="center">
  Dibuat untuk belajar dan menikmati catur(pdhl skill issue). ♟️
</p>
