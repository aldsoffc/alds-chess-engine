#!/usr/bin/env node
'use strict';

// Builds chesscom-engine.user.js from params.h + engine.js + src/userscript.template.js.
// Run: node build.js

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const root = __dirname;
const paramsPath = path.join(root, 'params.h');
const enginePath = path.join(root, 'engine.js');
const templatePath = path.join(root, 'src', 'userscript.template.js');
const logoPath = path.join(root, 'branding', 'alds-chess-engine-panel.png');
const outPath = path.join(root, 'chesscom-engine.user.js');

const params = fs.readFileSync(paramsPath, 'utf8');
const engine = fs.readFileSync(enginePath, 'utf8');
let template = fs.readFileSync(templatePath, 'utf8');
const marker = '/*__ENGINE_SOURCE__*/';

if (!template.includes(marker)) {
  throw new Error('Marker ' + marker + ' not found in userscript template');
}

let logoSrc = '';
if (fs.existsSync(logoPath)) {
  logoSrc = 'data:image/png;base64,' + fs.readFileSync(logoPath).toString('base64');
}
template = template.split('__LOGO_DATA_URI__').join(logoSrc);

const combinedEngine = params + '\n' + engine;
const embedded =
  '/* ===== Alds Chess Engine (embedded copy: params.h + engine.js) ===== */\n' +
  combinedEngine +
  '\n/* ===== Engine source string for Web Worker ===== */\n' +
  'const ENGINE_SOURCE = ' + JSON.stringify(combinedEngine) + ';\n';

const output = template.replace(marker, function () { return embedded; });
fs.writeFileSync(outPath, output, 'utf8');
console.log('Built ' + path.relative(root, outPath) + ' (' + (output.length / 1024).toFixed(1) + ' KB)');

// Sinkronin ke asset project Android (kalau folder android/ ada).
const androidDir = path.join(root, 'android');
if (fs.existsSync(androidDir)) {
  const assetsDir = path.join(androidDir, 'assets');
  fs.mkdirSync(assetsDir, { recursive: true });
  fs.writeFileSync(path.join(assetsDir, 'chesscom-engine.user.js'), output, 'utf8');
  console.log('Synced android/assets/chesscom-engine.user.js');
}

// Build ekstensi browser (Chrome/Edge/Firefox) dari userscript yang sama.
const extDir = path.join(root, 'browser-extension');
if (fs.existsSync(extDir)) {
  const manifestPath = path.join(extDir, 'manifest.json');
  if (fs.existsSync(manifestPath)) {
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    manifest.version = pkg.version;
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
    fs.writeFileSync(path.join(extDir, 'content.js'), output, 'utf8');
    console.log('Synced browser-extension/content.js (v' + manifest.version + ')');
  }
  const zipPath = path.join(root, 'alds-chess-extension.zip');
  try { fs.unlinkSync(zipPath); } catch (_) {}
  const zr = spawnSync('zip', ['-qr', zipPath, 'manifest.json', 'content.js', 'icons'], { cwd: extDir });
  if (zr.status === 0) {
    console.log('Built alds-chess-extension.zip (' + (fs.statSync(zipPath).size / 1024).toFixed(1) + ' KB)');
  } else {
    console.warn('Gagal membuat alds-chess-extension.zip:', (zr.stderr || '').toString().trim());
  }
}
