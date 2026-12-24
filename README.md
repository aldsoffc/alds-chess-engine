<p align="center">
  <img src="branding/alds-chess-engine.png" width="300" alt="Alds Chess Engine logo">
</p>

<h1 align="center">Alds Chess Engine</h1>

<p align="center">
  <b>Asisten catur lokal untuk chess.com — aplikasi Android</b><br>
  Analisis posisi, rekomendasi langkah, dan auto-play — jalan langsung di HP kamu.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/versi-1.1.3-22e584?style=flat-square" alt="versi">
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
- **3 saran langkah + panah berwarna** — tiap analisis menampilkan 3 saran langkah terbaik di papan, langkah terbaik: biru
- **Panel overlay yang rapi** — menampilkan langkah terbaik, nilai evaluasi, kedalaman pencarian, dan kecepatan analisis.
- **Auto-play opsional** — aktifkan kalau mau engine langsung menjalankan langkah saat giliranmu.
- **Bisa digeser dan diringkas** — panel bisa dipindah sesuka hati lewat header, dan otomatis mulai ringkas di layar HP.
- **Update otomatis di dalam app** — sejak 1.1.3 aplikasi ngecek rilis terbaru di GitHub saat dibuka, tinggal tap **Update sekarang** buat download & pasang APK baru (nggak perlu install manual / pindah ke browser).
- **Deteksi warna otomatis** — engine menyesuaikan saat kamu bermain sebagai putih atau hitam (bisa juga diatur manual).
- **Privasi aman** — semua analisis dihitung di HP kamu sendiri, tanpa mengirim posisi permainan ke server luar.

---

## 📥 Download

| Platform | File | Keterangan |
|---|---|---|
| **Android** | [**`chesscom-engine.apk`**](https://github.com/aldsoffc/alds-chess-engine/releases/latest/download/chesscom-engine.apk) | Versi 1.1.3 · ±490 KB · Android 7.0 ke atas · [semua rilis](https://github.com/aldsoffc/alds-chess-engine/releases) |

---

## 📲 Cara Install

1. Download [`chesscom-engine.apk`](https://github.com/aldsoffc/alds-chess-engine/releases/latest/download/chesscom-engine.apk) atau tekan tombol **Download APK** di atas.
2. Buka file APK-nya. Kalau muncul peringatan, izinkan **Install unknown apps / Install unknown sources** untuk browser atau file manager yang kamu pakai.
3. Tap **Install**, lalu tunggu sampai selesai.
4. Buka aplikasi **Alds Chess Engine** → login ke chess.com → pilih permainan atau papan analisis.
5. Panel **Alds Chess Engine** akan muncul otomatis. Tap `+` untuk membuka kontrol panel.

> Kalau login lewat Google ditolak di aplikasi, gunakan login **email & password**.
> **Update manual (sekali) ke 1.1.3:** install APK 1.1.3 di atas versi lama — package & signing key sama dan versionCode naik, jadi **nggak perlu hapus aplikasi**; data dan login nggak hilang.
>
> Setelah pakai **1.1.3**, update berikutnya (1.1.4 ke atas) tinggal lewat dialog **Update tersedia** di dalam aplikasi: tap **Update sekarang** → izinkan **Install unknown apps** untuk Alds Chess Engine sekali → tap **Install**. Nggak perlu download manual lagi.

---

## 🎮 Kontrol Panel

| Kontrol | Fungsi |
|---|---|
| **Auto-play** | Aktifkan kalau mau engine langsung memainkan langkah saat giliranmu. |
| **Warna** | `Auto` biasanya sudah tepat; pilih `Putih` atau `Hitam` kalau arah papan tidak terdeteksi dengan benar. |
| **Waktu pikir (ms)** | Default `700`. Naikkan ke `1500`–`3000` untuk analisis yang lebih dalam (lebih lambat). |
| **Depth** | `0` = berhenti sesuai waktu pikir; isi angka tertentu untuk membatasi kedalaman analisis. |
| **3 Saran** | Daftar 3 langkah terbaik + skor; panah di papan ikut diwarnai (biru = terbaik, kuning = kedua, merah = blunder). |
| **Analisis ulang** | Paksa analisis ulang posisi yang sedang tampil. |
| **Header panel** | Tekan dan geser untuk memindahkan panel ke posisi lain. |

---

## 🔄 Update Otomatis

Sejak versi **1.1.3**, aplikasi mengecek rilis terbaru di GitHub setiap kali dibuka.

1. Kalau ada versi baru, muncul dialog **Update tersedia: vX.Y.Z**.
2. Tap **Update sekarang** — APK diunduh ke cache aplikasi.
3. Kalau diminta, izinkan **Install unknown apps** untuk **Alds Chess Engine** (cukup sekali), lalu kembali ke aplikasi.
4. Installer Android muncul → tap **Install**. Data & login tetap aman karena package dan signing key sama.

> Update pertama ke 1.1.3 masih manual (install APK 1.1.3 di atas versi lama). Setelah itu update berikutnya otomatis dari dalam aplikasi.

---

## ♟️ 3 Suggestion (Tiga Saran Terbaik)

Tiap analisis selesai, panel menampilkan **3 saran langkah terbaik** lengkap dengan skornya, dan papan menggambar panah untuk masing-masing saran:

| Saran | Warna panah | Arti |
|---|---|---|
| Ke-1 | 🔵 Biru | Langkah terbaik |
| Ke-2 | 🟡 Kuning | Alternatif yang masih bagus |
| Ke-3 | 🔴 Merah | Pilihan paling lemah / blunder |

Kalau posisi cuma punya sedikit langkah, warnanya menyesuaikan otomatis:

- **2 saran** → saran terbaik **biru**, saran jelek **merah**.
- **1 saran** → panahnya **biru**.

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
Naikkan atau turunkan **Waktu pikir** di panel. Waktu pikir lebih kecil membuat respons lebih cepat, lebih besar membuat analisis lebih dalam.

---

<p align="center">
  Dibuat untuk belajar dan menikmati catur. ♟️
</p>
