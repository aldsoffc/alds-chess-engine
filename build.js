#!/usr/bin/env node
'use strict';

// Builds chesscom-engine.user.js from params.h + engine.js + src/userscript.template.js.
// Run: node build.js

const fs = require('fs');
const path = require('path');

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
