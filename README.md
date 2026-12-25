<p align="center">
  <img src="branding/alds-chess-engine.png" alt="Alds Chess Engine" width="120">
</p>

<h1 align="center">Alds Chess Engine</h1>

<p align="center">
  Asisten analisis catur untuk chess.com — jalan langsung di HP Android atau PC/laptop lewat browser, tanpa kirim posisi ke server luar.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/versi-1.1.6-22e584?style=flat-square" alt="versi">
  <img src="https://img.shields.io/github/v/release/aldsoffc/alds-chess-engine?style=flat-square&color=22e584" alt="rilis">
  <img src="https://img.shields.io/badge/platform-Android%20%7C%20PC-0d1117?style=flat-square" alt="platform">
  <img src="https://img.shields.io/badge/status-aktif-22e584?style=flat-square" alt="status">
</p>

<p align="center">
  <a href="https://github.com/aldsoffc/alds-chess-engine/releases/latest/download/chesscom-engine.apk">
    <img src="https://img.shields.io/badge/Download-APK-22e584?style=for-the-badge&logo=android&logoColor=white" alt="Download APK">
  </a>
  &nbsp;&nbsp;
  <a href="https://github.com/aldsoffc/alds-chess-engine/releases/latest/download/alds-chess-extension.zip">
    <img src="https://img.shields.io/badge/Download-Extension-c9a24b?style=for-the-badge&logo=googlechrome&logoColor=0a0908" alt="Download Extension">
  </a>
</p>

---

## ✨ Fitur

- **Bisa dipakai di Android & PC/laptop** — nikmati engine lewat APK Android, userscript atau eksistensi di browser (Chrome/Edge/Firefox) dengan Tampermonkey/Violentmonkey.
- **Analisis langsung di papan chess.com** — langkah terbaik muncul otomatis saat kamu bermain atau membuka papan analisis.
- **Engine catur kuat dan responsif** — analisis berjalan langsung di perangkat dengan evaluasi akurat dan pencarian mendalam.
- **3 saran langkah + panah berwarna** — saran ditampilkan berurutan (`1.`, `2.`, `3.`) dan sinkron dengan langkah terbaik + auto-play; panah di papan berwarna biru, kuning, dan merah dengan efek glow.
- **Panel overlay hitam-emas** — tema elegan dengan logo aplikasi, badge fase `BOOT` / `OVERRIDE` / `ENDGAME PROTOCOL`, serta kontrol Engine, Suggestion, Thinking Time, dan Depth.
- **Auto-play opsional** — aktifkan lewat menu info (ikon `i`) kalau mau engine langsung menjalankan langkah saat giliranmu.
- **Bisa digeser, di-resize, diminimize & dibuka lagi** — panel bisa dipindah lewat header, diubah ukurannya, diminimize jadi logo kecil, lalu dibuka lagi dengan klik logo.
- **Update otomatis di dalam app** — aplikasi mengecek rilis terbaru di GitHub saat dibuka, tinggal tap **Update sekarang** buat download & pasang APK baru.
- **Deteksi warna otomatis** — engine menyesuaikan saat kamu bermain sebagai putih atau hitam (bisa juga diatur manual).
- **Privasi aman** — semua analisis dihitung di HP kamu sendiri, tanpa mengirim posisi permainan ke server luar.

---

## 📥 Download

| Platform | File | Keterangan |
|---|---|---|
| **Android** | [**`chesscom-engine.apk`**](https://github.com/aldsoffc/alds-chess-engine/releases/latest/download/chesscom-engine.apk) | Versi 1.1.6 · ±550 KB · Android 7.0 ke atas · [semua rilis](https://github.com/aldsoffc/alds-chess-engine/releases) |
| **PC/Laptop** | [**`alds-chess-extension.zip`**](https://github.com/aldsoffc/alds-chess-engine/releases/latest/download/alds-chess-extension.zip) | Ekstensi browser siap pakai (Chrome/Edge/Firefox)  versi 1.1.6  |
| **PC/Laptop (userscript)** | [**`chesscom-engine.user.js`**](https://github.com/aldsoffc/alds-chess-engine/blob/main/chesscom-engine.user.js) | Alternatif versi 1.1.6 via Tampermonkey/Violentmonkey |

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

## 💻 Pakai di PC/Laptop (Ekstensi Browser)

Bisa dimainkan di Windows/Linux pakai browser **Chrome, Edge, atau Firefox** tanpa perlu Tampermonkey.

### Chrome / Edge
1. Download [`alds-chess-extension.zip`](https://github.com/aldsoffc/alds-chess-engine/releases/latest/download/alds-chess-extension.zip), lalu **extract** ke folder biasa.
2. Buka `chrome://extensions` (Chrome) atau `edge://extensions` (Edge).
3. Aktifkan **Developer mode**.
4. Klik **Load unpacked** → pilih folder hasil extract tadi.
5. Buka `https://www.chess.com/play/online` atau papan analisis, lalu refresh halaman dan login.
6. Panel **Alds Chess Engine** muncul di kanan bawah. Kalau cuma tampil logo kecil, klik logo untuk membuka panel.
7. Cara pakainya sama seperti versi Android: pilih Thinking Time/Depth, lihat 3 saran + panah, dan atur Auto-play lewat ikon `i`.

### Firefox
1. Download zip dan extract, lalu buka `about:debugging#/runtime/this-firefox`.
2. Klik **Load Temporary Add-on** → pilih `manifest.json` dari folder hasil extract.
3. Buka chess.com dan refresh halaman. Untuk pemasangan permanen di Firefox, ekstensi perlu ditandatangani lewat AMO.

### Alternatif: userscript (Tampermonkey/Violentmonkey)
1. Install ekstensi **Tampermonkey** atau **Violentmonkey** di browser.
2. Buka `https://raw.githubusercontent.com/aldsoffc/alds-chess-engine/main/chesscom-engine.user.js` — kalau muncul halaman **Install**, klik **Install**.
3. Kalau tidak muncul, buka dashboard ekstensi → **Create a new script** → paste isi [`chesscom-engine.user.js`](https://github.com/aldsoffc/alds-chess-engine/blob/main/chesscom-engine.user.js) → **Ctrl+S**.
4. Pastikan script aktif, lalu buka chess.com dan refresh halaman.

> Tidak perlu install APK di PC. Cukup browser + ekstensi (zip) atau userscript.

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
| Ke-3 | 🔴 Merah | Pilihan paling lemah |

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
