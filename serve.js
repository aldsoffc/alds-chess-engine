#!/usr/bin/env node
'use strict';

// Server lokal kecil buat transfer APK / install userscript dari HP.
// Jalankan: node serve.js   (atau: npm run serve)
// Lalu buka URL yang muncul di browser HP.

const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');

const PORT = parseInt(process.env.PORT, 10) || 8765;
const USERSCRIPT = path.join(__dirname, 'chesscom-engine.user.js');
const APK = path.join(__dirname, 'chesscom-engine.apk');
const BRANDING_DIR = path.join(__dirname, 'branding');

const uploadPage = `<!doctype html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Upload Logo</title>
<style>
body{font-family:system-ui,sans-serif;background:#0d1117;color:#dbe7f3;max-width:640px;margin:32px auto;padding:0 18px;line-height:1.55}
input[type=file]{display:block;margin:14px 0;color:#dbe7f3;max-width:100%}
button{background:#19c37d;color:#04120b;font-weight:700;border:0;border-radius:10px;padding:12px 18px;font-size:15px}
pre{background:#161f2c;padding:12px;border-radius:10px;white-space:pre-wrap;word-break:break-word}
</style></head>
<body>
<h1>Upload Logo Alds Chess Engine</h1>
<p>Pilih file logo dari HP (misal <code>Download/Alds Chess Engine.png</code>), lalu tap Upload. File akan masuk ke folder project di Termux.</p>
<input type="file" id="file" accept="image/*">
<button id="send">Upload</button>
<pre id="out">Belum ada file dipilih.</pre>
<script>
document.getElementById('send').addEventListener('click', async function () {
  var f = document.getElementById('file').files[0];
  var out = document.getElementById('out');
  if (!f) { out.textContent = 'Pilih file dulu.'; return; }
  out.textContent = 'Mengunggah ' + f.name + ' (' + Math.round(f.size / 1024) + ' KB)...';
  try {
    var res = await fetch('/upload?name=' + encodeURIComponent(f.name), {
      method: 'POST',
      headers: { 'Content-Type': f.type || 'application/octet-stream' },
      body: f
    });
    out.textContent = await res.text();
  } catch (err) {
    out.textContent = 'Gagal upload: ' + err;
  }
});
</script>
</body></html>`;

const landing = `<!doctype html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Alds Chess Engine</title>
<style>
body{font-family:system-ui,sans-serif;background:#0d1117;color:#dbe7f3;max-width:640px;margin:32px auto;padding:0 18px;line-height:1.55}
h2{margin-top:28px;font-size:18px}
a.btn{display:inline-block;background:#19c37d;color:#04120b;font-weight:700;text-decoration:none;padding:12px 18px;border-radius:10px;margin:8px 8px 8px 0}
a.btn.alt{background:#17283c;color:#dbe7f3}
code{background:#161f2c;padding:2px 6px;border-radius:5px}
li{margin:5px 0}
.hint{color:#8ea5c0;font-size:13px}
</style></head>
<body>
<h1>♞ Alds Chess Engine</h1>

<h2>Opsi 1 — Aplikasi Android (APK)</h2>
<p>Aplikasi WebView chess.com + engine otomatis (tanpa Tampermonkey).</p>
<a class="btn" href="/chesscom-engine.apk" download>Download APK</a>
<ol>
<li>Tap <b>Download APK</b>, buka file yang terunduh.</li>
<li>Kalau diminta, izinkan <b>Install unknown apps</b> untuk browser/file manager.</li>
<li>Buka app <b>Alds Chess Engine</b> → login chess.com → mulai game bot/live. Panel engine muncul otomatis.</li>
</ol>
<p class="hint">Login pakai email/password kalau tombol Google diblokir di WebView. APK ini debug-signed; buat publikasi Play Store perlu signing release sendiri.</p>

<h2>Opsi 2 — Userscript (Tampermonkey)</h2>
<ol>
<li>Install <b>Tampermonkey</b> dulu di browser ini (Firefox Android: menu → Add-ons; atau browser Chromium Android yang dukung ekstensi Chrome).</li>
<li>Tap tombol di bawah, lalu pilih <b>Install</b> di halaman Tampermonkey.</li>
<li>Buka <code>https://www.chess.com/play/online</code> atau main bot. Refresh kalau perlu — panel muncul di kanan bawah.</li>
</ol>
<a class="btn alt" href="/chesscom-engine.user.js">Install userscript</a>
<p class="hint">Kalau halaman install nggak muncul otomatis, buka dashboard Tampermonkey → Create a new script → paste isi file <code>chesscom-engine.user.js</code> → Save.</p>
</body></html>`;

function lanAddresses() {
  const out = [];
  try {
    for (const list of Object.values(os.networkInterfaces())) {
      for (const ni of list || []) {
        if (ni.family === 'IPv4' && !ni.internal) out.push(ni.address);
      }
    }
  } catch (_) {}
  return out;
}

function sendFile(res, file, headers, label) {
  let body;
  try {
    body = fs.readFileSync(file);
  } catch (err) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(label + ' belum ada: ' + file);
    return;
  }
  res.writeHead(200, Object.assign({
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*'
  }, headers));
  res.end(body);
}

const server = http.createServer(function (req, res) {
  const url = (req.url || '/').split('?')[0];
  if (url === '/upload' && req.method === 'POST') {
    const ct = String(req.headers['content-type'] || '');
    if (!ct.startsWith('image/')) {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Content-Type harus image/*');
      return;
    }
    const u = new URL(req.url, 'http://localhost');
    const rawName = u.searchParams.get('name') || 'upload.png';
    const base = path.basename(rawName).replace(/[^a-zA-Z0-9._-]/g, '_');
    const ext = (path.extname(base) || '.png').toLowerCase();
    if (!['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg'].includes(ext)) {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Format file nggak didukung (pakai png/jpg/webp/gif/svg)');
      return;
    }
    const chunks = [];
    let size = 0, tooBig = false;
    req.on('data', function (c) {
      size += c.length;
      if (size > 25 * 1024 * 1024) { tooBig = true; req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', function () {
      if (tooBig) return;
      fs.mkdirSync(BRANDING_DIR, { recursive: true });
      const out = path.join(BRANDING_DIR, base);
      fs.writeFileSync(out, Buffer.concat(chunks));
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('OK! Logo tersimpan: branding/' + base + ' (' + Math.round(size / 1024) + ' KB)');
    });
    req.on('error', function () {});
    return;
  }
  if (url === '/upload' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(uploadPage);
    return;
  }
  if (url === '/chesscom-engine.user.js') {
    sendFile(res, USERSCRIPT, { 'Content-Type': 'text/javascript; charset=utf-8' }, 'Userscript');
    return;
  }
  if (url === '/chesscom-engine.apk') {
    sendFile(res, APK, {
      'Content-Type': 'application/vnd.android.package-archive',
      'Content-Disposition': 'attachment; filename="chesscom-engine.apk"'
    }, 'APK');
    return;
  }
  if (url === '/' || url === '/index.html') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(landing);
    return;
  }
  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('404');
});

server.listen(PORT, '0.0.0.0', function () {
  console.log('Server lokal jalan di port ' + PORT);
  console.log('');
  console.log('Dari HP yang sama         : http://127.0.0.1:' + PORT + '/');
  for (const ip of lanAddresses()) {
    console.log('Dari perangkat lain (WiFi): http://' + ip + ':' + PORT + '/');
  }
  console.log('');
  console.log('APK     : http://127.0.0.1:' + PORT + '/chesscom-engine.apk');
  console.log('Userscript: http://127.0.0.1:' + PORT + '/chesscom-engine.user.js');
  console.log('Upload logo: http://127.0.0.1:' + PORT + '/upload');
  console.log('Tekan Ctrl+C untuk berhenti.');
});
