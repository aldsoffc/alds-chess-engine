// ==UserScript==
// @name         Alds Chess Engine — Chess.com
// @namespace    https://github.com/aldsoffc/alds-chess-engine
// @version      1.1.6
// @description  Engine catur lokal (JavaScript) untuk chess.com: analisis posisi, 3 saran langkah + panah glow berwarna, dan auto-play.
// @author       Aldsoffc
// @match        *://*.chess.com/*
// @match        *://chess.com/*
// @run-at       document-start
// @grant        none
// ==/UserScript==

/*__ENGINE_SOURCE__*/

(function () {
  'use strict';

  const PANEL_ID = 'tts-engine-panel';
  const ARROW_ID = 'tts-engine-arrow';
  const SETTINGS_KEY = 'tts_chesscom_engine_settings_v1';
  const POLL_MS = 280;
  const ENGINE_VERSION = '1.1.6';
  const LOGO_URI = '__LOGO_DATA_URI__';
  const TIME_OPTIONS = [500, 1000, 3000, 5000, 10000, 15000];
  const DEPTH_OPTIONS = [2, 4, 6, 8, 10];
  const MAX_DEPTH = 10;
  const MAX_MOVETIME = 15000;
  // Saran ke-1 biru, ke-2 kuning, ke-3 merah — lebih terang + glow.
  const ARROW_COLORS = ['#4db4ff', '#ffd84d', '#ff6b6b'];

  const WORKER_BRIDGE = [
    "let __ttsEngine = null;",
    "self.onmessage = function (ev) {",
    "  const m = ev.data || {};",
    "  if (m.type !== 'analyze') return;",
    "  try {",
    "    if (!__ttsEngine) __ttsEngine = new ChessEngine({ ttSize: 1 << 18 });",
    "    const result = __ttsEngine.search(m.fen, {",
    "      movetime: m.movetime,",
    "      depth: m.depth,",
    "      onInfo: function (info) { self.postMessage({ type: 'info', id: m.id, info: info }); }",
    "    });",
    "    self.postMessage({ type: 'result', id: m.id, result: result });",
    "  } catch (err) {",
    "    self.postMessage({ type: 'error', id: m.id, error: String(err && err.stack || err) });",
    "  }",
    "};"
  ].join('\n');

  const DEFAULT_SETTINGS = { engineOn: true, autoPlay: false, color: 'auto', movetime: 1000, depth: 10 };
  let settings = Object.assign({}, DEFAULT_SETTINGS);

  let worker = null;
  let workerBroken = false;
  let fallbackEngine = null;
  let reqSeq = 0;
  let currentReq = null;
  let analyzing = false;

  let lastFen = '';
  let stableSince = 0;
  let analyzedFen = '';
  let lastResult = null;
  let lastArrow = null;
  let lastArrowHtml = '';

  let lastAutoMovedFen = '';
  let lastMoveAt = 0;
  let autoPending = false;
  let autoTimer = 0;

  let castleTrack = { key: '', rights: 15, nodes: 0 };
  let el = {};

  // ---------------------------------------------------------------------------
  // Settings / small helpers
  // ---------------------------------------------------------------------------
  function nearestOption(options, value) {
    let best = options[0], bestDiff = Infinity;
    for (let i = 0; i < options.length; i++) {
      const d = Math.abs(options[i] - value);
      if (d < bestDiff) { bestDiff = d; best = options[i]; }
    }
    return best;
  }

  function loadSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (raw) {
        const s = JSON.parse(raw);
        const oldTime = parseInt(s.movetime, 10);
        const oldDepth = parseInt(s.depth, 10);
        settings = Object.assign({}, DEFAULT_SETTINGS, {
          engineOn: s.engineOn !== false,
          autoPlay: !!s.autoPlay,
          color: s.color === 'white' || s.color === 'black' ? s.color : 'auto',
          movetime: nearestOption(TIME_OPTIONS, oldTime > 0 ? oldTime : DEFAULT_SETTINGS.movetime),
          depth: nearestOption(DEPTH_OPTIONS, oldDepth > 0 ? oldDepth : DEFAULT_SETTINGS.depth)
        });
      }
    } catch (_) {}
  }

  function saveSettings() {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (_) {}
  }

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  function getEngineCtor() {
    try { if (window && window.ChessEngine) return window.ChessEngine; } catch (_) {}
    try { if (typeof ChessEngine !== 'undefined') return ChessEngine; } catch (_) {}
    return null;
  }

  function ensureFallbackEngine() {
    if (fallbackEngine) return fallbackEngine;
    const Ctor = getEngineCtor();
    if (Ctor) {
      try { fallbackEngine = new Ctor({ ttSize: 1 << 18 }); } catch (_) {}
    }
    return fallbackEngine;
  }

  function moveToUci(move) {
    const Ctor = getEngineCtor();
    return Ctor && Ctor.moveToUci ? Ctor.moveToUci(move) : '';
  }

  function colorName(c) { return c === 'w' ? 'putih' : c === 'b' ? 'hitam' : '?'; }

  function formatNodes(n) {
    if (!n) return '0';
    if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
    if (n >= 1000) return (n / 1000).toFixed(1) + 'k';
    return String(n);
  }

  function formatEval(info, turn) {
    if (!info || typeof info.score !== 'number') return 'eval –';
    let mate = info.mate || 0;
    let cp = info.score;
    if (turn === 'b') { mate = -mate; cp = -cp; }
    if (mate) return (mate > 0 ? '+M' : '-M') + Math.abs(mate);
    const v = cp / 100;
    return (v > 0 ? '+' : '') + v.toFixed(2);
  }

  // ---------------------------------------------------------------------------
  // FEN validation / engine color parsing
  // ---------------------------------------------------------------------------
  function isValidFen(fen) {
    if (!fen || typeof fen !== 'string') return false;
    const parts = fen.trim().split(/\s+/);
    if (parts.length < 4) return false;
    if (parts[1] !== 'w' && parts[1] !== 'b') return false;
    const ranks = parts[0].split('/');
    if (ranks.length !== 8) return false;
    for (const rank of ranks) {
      let n = 0;
      for (const ch of rank) {
        if ('pnbrqkPNBRQK'.includes(ch)) n++;
        else if (ch >= '1' && ch <= '8') n += +ch;
        else return false;
      }
      if (n !== 8) return false;
    }
    return true;
  }

  function isEndgameFen(fen) {
    try {
      const placement = fen.trim().split(/\s+/)[0];
      let nonPawn = 0, queens = 0;
      for (const ch of placement) {
        const l = ch.toLowerCase();
        if (l === 'q') { queens++; nonPawn++; }
        else if (l === 'r' || l === 'b' || l === 'n') nonPawn++;
      }
      return queens === 0 || nonPawn <= 6;
    } catch (_) { return false; }
  }

  function normalizeColorValue(v) {
    if (v === 1 || v === '1' || v === 'w' || v === 'white' || v === 'WHITE') return 'w';
    if (v === 2 || v === '2' || v === 'b' || v === 'black' || v === 'BLACK') return 'b';
    return null;
  }

  // ---------------------------------------------------------------------------
  // Chess.com DOM / board API access
  // ---------------------------------------------------------------------------
  function boardRectVisible(r) {
    if (!r || r.width <= 100 || r.height <= 100) return false;
    const vw = window.innerWidth || document.documentElement.clientWidth || 1024;
    const vh = window.innerHeight || document.documentElement.clientHeight || 768;
    // Buang board yang tersembunyi / di luar viewport (mis. board sisa SPA).
    const w = Math.min(r.right, vw) - Math.max(r.left, 0);
    const h = Math.min(r.bottom, vh) - Math.max(r.top, 0);
    return w > 80 && h > 80;
  }

  function findBoard() {
    if (!document || !document.querySelectorAll) return null;
    let best = null, bestArea = 0;
    for (const b of document.querySelectorAll('wc-chess-board, chess-board')) {
      const r = b.getBoundingClientRect();
      if (boardRectVisible(r)) {
        const area = r.width * r.height;
        if (area > bestArea) { best = b; bestArea = area; }
      }
    }
    if (best) return best;
    for (const b of document.querySelectorAll('#board-single, #board, #board-layout-chessboard, .board')) {
      const r = b.getBoundingClientRect();
      if (boardRectVisible(r)) {
        const area = r.width * r.height;
        if (area > bestArea) { best = b; bestArea = area; }
      }
    }
    return best;
  }

  function getFlipped(board) {
    try {
      const game = board && board.game;
      if (game) {
        if (typeof game.getOptions === 'function') {
          const o = game.getOptions();
          if (o && typeof o.flipped === 'boolean') return o.flipped;
        }
        if (typeof game.getIsFlipped === 'function') {
          const f = game.getIsFlipped();
          if (typeof f === 'boolean') return f;
        }
      }
    } catch (_) {}
    if (!board) return false;
    if (board.classList && board.classList.contains('flipped')) return true;
    const attr = board.getAttribute && board.getAttribute('flipped');
    if (attr === 'true' || attr === '') return true;
    if (attr === 'false') return false;
    return false;
  }

  // Deteksi orientasi papan dari posisi visual bidak (lebih andal kalau API
  // flipped tidak tersedia / nilainya tidak cocok dengan tampilan papan).
  function detectFlippedFromDom(board) {
    try {
      const rect = board && board.getBoundingClientRect && board.getBoundingClientRect();
      if (!rect || rect.width < 80 || rect.height < 80) return null;
      const pieces = board.querySelectorAll ? board.querySelectorAll('.piece') : [];
      for (let i = 0; i < pieces.length; i++) {
        const p = pieces[i];
        if (!p || typeof p.getBoundingClientRect !== 'function') continue;
        const cls = ((p.getAttribute && p.getAttribute('class')) || '') + ' ' +
          (typeof p.className === 'string' ? p.className : '');
        const m = cls.match(/(?:^|\s)square-(\d)(\d)(?=\s|$)/);
        if (!m) continue;
        const f = +m[1] - 1, r = +m[2] - 1;
        if (f < 0 || f > 7 || r < 0 || r > 7) continue;
        const pr = p.getBoundingClientRect();
        if (!pr || pr.width <= 0 || pr.height <= 0) continue;
        const cx = (pr.left + pr.width / 2 - rect.left) / rect.width;
        const cy = (pr.top + pr.height / 2 - rect.top) / rect.height;
        if (cx < 0.02 || cx > 0.98 || cy < 0.02 || cy > 0.98) continue;
        const du = Math.abs(cx - (f + 0.5) / 8) + Math.abs(cy - (7 - r + 0.5) / 8);
        const df = Math.abs(cx - (7 - f + 0.5) / 8) + Math.abs(cy - (r + 0.5) / 8);
        if (Math.abs(du - df) > 0.1) return df < du;
      }
    } catch (_) {}
    return null;
  }

  function getPlayingAs(board) {
    try {
      const game = board && board.game;
      if (game) {
        if (typeof game.getPlayingAs === 'function') {
          const c = normalizeColorValue(game.getPlayingAs());
          if (c) return c;
        }
        if (typeof game.getPlayerColor === 'function') {
          const c = normalizeColorValue(game.getPlayerColor());
          if (c) return c;
        }
      }
    } catch (_) {}
    return null;
  }

  function getFenApi(board) {
    try {
      const game = board && board.game;
      if (!game) return null;
      let fen = null;
      if (typeof game.getFEN === 'function') fen = game.getFEN();
      else if (typeof game.getFen === 'function') fen = game.getFen();
      if (typeof fen === 'string') {
        fen = fen.trim();
        if (isValidFen(fen)) return fen;
      }
    } catch (_) {}
    return null;
  }

  function pieceCodeFromEl(node) {
    const cls = ((node.getAttribute && node.getAttribute('class')) || '') + ' ' +
      (typeof node.className === 'string' ? node.className : '');
    const tokens = cls.split(/\s+/).filter(Boolean);
    for (const t of tokens) {
      if (/^[wb][pnbrqk]$/.test(t)) return t;
    }
    const lower = cls.toLowerCase();
    let color = null;
    if (/(^|\s)white(\s|$)/.test(lower) || /(^|\s)w(\s|-|$)/.test(lower)) color = 'w';
    else if (/(^|\s)black(\s|$)/.test(lower) || /(^|\s)b(\s|-|$)/.test(lower)) color = 'b';
    let type = null;
    if (lower.includes('pawn')) type = 'p';
    else if (lower.includes('knight') || lower.includes('horse')) type = 'n';
    else if (lower.includes('bishop')) type = 'b';
    else if (lower.includes('rook')) type = 'r';
    else if (lower.includes('queen')) type = 'q';
    else if (lower.includes('king')) type = 'k';
    return color && type ? color + type : null;
  }

  function squareIndexFromEl(node) {
    const cls = ((node.getAttribute && node.getAttribute('class')) || '');
    let m = cls.match(/(?:^|\s)square-(\d)(\d)(?=\s|$)/);
    if (m) {
      const f = +m[1] - 1, r = +m[2] - 1;
      if (f >= 0 && f < 8 && r >= 0 && r < 8) return r * 8 + f;
    }
    const attr = (node.getAttribute && (node.getAttribute('square') || node.getAttribute('data-square'))) || '';
    m = attr.match(/^([a-h])([1-8])$/i);
    if (m) return (+m[2] - 1) * 8 + 'abcdefgh'.indexOf(m[1].toLowerCase());
    m = attr.match(/^(\d)(\d)$/);
    if (m) {
      const f = +m[1] - 1, r = +m[2] - 1;
      if (f >= 0 && f < 8 && r >= 0 && r < 8) return r * 8 + f;
    }
    return -1;
  }

  function getMoveCount() {
    try {
      return document.querySelectorAll('wc-chess-move-list .node, .move-list .node, .node').length;
    } catch (_) { return 0; }
  }

  function scrapeFen(board) {
    const grid = new Array(64).fill(null);
    let count = 0;
    const pieces = board.querySelectorAll('.piece');
    for (const p of pieces) {
      const code = pieceCodeFromEl(p);
      const sq = squareIndexFromEl(p);
      if (!code || sq < 0) continue;
      grid[sq] = code[0] === 'w' ? code[1].toUpperCase() : code[1];
      count++;
    }
    if (!count) return null;

    let turn = null;
    let whiteHL = false, blackHL = false;
    for (const h of board.querySelectorAll('.highlight, [class*="highlight"]')) {
      const sq = squareIndexFromEl(h);
      if (sq < 0) continue;
      const p = grid[sq];
      if (!p) continue;
      if (p === p.toUpperCase()) whiteHL = true; else blackHL = true;
    }
    if (whiteHL && !blackHL) turn = 'b';
    else if (blackHL && !whiteHL) turn = 'w';

    const nodes = getMoveCount();
    if (!turn && nodes > 0) turn = nodes % 2 === 0 ? 'w' : 'b';
    if (!turn) turn = 'w';

    const key = location.origin + location.pathname + '|' + (board.id || '');
    if (castleTrack.key !== key || nodes < castleTrack.nodes) {
      castleTrack = { key: key, rights: 15, nodes: nodes };
    }
    let rights = castleTrack.rights;
    if (grid[4] !== 'K') rights &= ~3;
    if (grid[0] !== 'R') rights &= ~2;
    if (grid[7] !== 'R') rights &= ~1;
    if (grid[60] !== 'k') rights &= ~12;
    if (grid[56] !== 'r') rights &= ~8;
    if (grid[63] !== 'r') rights &= ~4;
    castleTrack.rights = rights;
    castleTrack.nodes = nodes;
    let cast = '';
    if (rights & 1) cast += 'K';
    if (rights & 2) cast += 'Q';
    if (rights & 4) cast += 'k';
    if (rights & 8) cast += 'q';
    if (!cast) cast = '-';

    let placement = '';
    for (let r = 7; r >= 0; r--) {
      let empty = 0;
      for (let f = 0; f < 8; f++) {
        const p = grid[r * 8 + f];
        if (p) {
          if (empty) { placement += empty; empty = 0; }
          placement += p;
        } else empty++;
      }
      if (empty) placement += empty;
      if (r) placement += '/';
    }
    const full = Math.floor(nodes / 2) + 1;
    return placement + ' ' + turn + ' ' + cast + ' - 0 ' + full;
  }

  function readState() {
    const board = findBoard();
    if (!board) return null;
    const rect = board.getBoundingClientRect();
    if (rect.width < 50 || rect.height < 50) return null;

    let fen = getFenApi(board);
    let fenSource = 'api';
    if (!fen) {
      fen = scrapeFen(board);
      fenSource = 'dom';
    }
    if (!fen || !isValidFen(fen)) return null;

    let flipped = getFlipped(board);
    const domFlipped = detectFlippedFromDom(board);
    if (domFlipped !== null) flipped = domFlipped;
    const playingAs = getPlayingAs(board);
    let myColor;
    if (settings.color === 'white') myColor = 'w';
    else if (settings.color === 'black') myColor = 'b';
    else myColor = playingAs || (flipped ? 'b' : 'w');
    const turn = fen.trim().split(/\s+/)[1] === 'b' ? 'b' : 'w';
    return {
      board: board,
      rect: rect,
      fen: fen.trim(),
      fenSource: fenSource,
      flipped: flipped,
      playingAs: playingAs,
      myColor: myColor,
      turn: turn,
      url: location.href
    };
  }

  // ---------------------------------------------------------------------------
  // UI — tema hitam pekat / emas / krem
  // ---------------------------------------------------------------------------
  function injectStyles() {
    if (document.getElementById('tts-engine-style')) return;
    const style = document.createElement('style');
    style.id = 'tts-engine-style';
    style.textContent = `
      @import url('https://fonts.googleapis.com/css2?family=Playfair+Display:wght@500;600;700&family=Inter:wght@400;500;600;700&display=swap');
      #${PANEL_ID} {
        position: fixed; right: 16px; bottom: 16px; width: min(356px, calc(100vw - 16px));
        z-index: 2147483646; background: #0a0908; color: #efe6d5;
        border: 1px solid rgba(201,162,75,.58); border-radius: 24px;
        font-family: 'Inter', system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
        font-size: 12px; line-height: 1.4;
        box-shadow: 0 22px 70px rgba(0,0,0,.82), 0 0 26px rgba(201,162,75,.10), inset 0 0 0 1px rgba(201,162,75,.06);
        overflow: hidden; user-select: none; position: fixed;
        background-image: radial-gradient(120% 80% at 100% 0%, rgba(201,162,75,.07), transparent 55%);
      }
      #${PANEL_ID}.tts-min {
        width: 48px !important; height: 48px !important; min-width: 0; min-height: 0;
        box-sizing: border-box; border-radius: 15px; cursor: pointer;
      }
      #${PANEL_ID}.tts-min #tts-body,
      #${PANEL_ID}.tts-min #tts-rh,
      #${PANEL_ID}.tts-min #tts-rv,
      #${PANEL_ID}.tts-min .tts-watermark,
      #${PANEL_ID}.tts-min .tts-vline,
      #${PANEL_ID}.tts-min .tts-title-wrap,
      #${PANEL_ID}.tts-min .tts-head-actions,
      #${PANEL_ID}.tts-min .tts-knight-badge { display: none !important; }
      #${PANEL_ID}.tts-min #tts-head {
        width: 100%; height: 100%; padding: 5px; border-bottom: 0;
        justify-content: center; cursor: pointer; background: transparent;
      }
      #${PANEL_ID}.tts-min #tts-head::before { display: none; }
      #${PANEL_ID}.tts-min .tts-brand { gap: 0; }
      #${PANEL_ID}.tts-min .tts-logo-wrap { width: 36px; height: 36px; }
      #${PANEL_ID}.tts-min .tts-logo { width: 36px; height: 36px; border-radius: 10px; }
      #${PANEL_ID} #tts-rh { position: absolute; top: 0; left: 0; right: 0; height: 6px; cursor: ns-resize; z-index: 8; touch-action: none; }
      #${PANEL_ID} #tts-rh:hover { background: rgba(201,162,75,.22); }
      #${PANEL_ID} #tts-rv { position: absolute; right: 0; top: 0; bottom: 0; width: 6px; cursor: ew-resize; z-index: 8; touch-action: none; }
      #${PANEL_ID} #tts-rv:hover { background: rgba(201,162,75,.22); }
      #tts-head {
        position: relative; display: flex; align-items: center; justify-content: space-between;
        gap: 10px; padding: 14px 16px; cursor: move; overflow: hidden;
        border-bottom: 1px solid rgba(201,162,75,.20);
        background: linear-gradient(180deg, rgba(201,162,75,.09), rgba(10,9,8,0) 85%);
        touch-action: none; -webkit-user-select: none; user-select: none;
        -webkit-tap-highlight-color: transparent;
      }
      #tts-head::before {
        content: ""; position: absolute; inset: 0; pointer-events: none; opacity: .13;
        background-image: repeating-conic-gradient(rgba(201,162,75,.85) 0% 25%, transparent 0% 50%);
        background-size: 22px 22px;
        -webkit-mask-image: linear-gradient(100deg, rgba(0,0,0,1) 0%, rgba(0,0,0,.55) 45%, rgba(0,0,0,0) 88%);
        mask-image: linear-gradient(100deg, rgba(0,0,0,1) 0%, rgba(0,0,0,.55) 45%, rgba(0,0,0,0) 88%);
      }
      #tts-head > * { position: relative; z-index: 1; }
      #tts-head .tts-brand { display: flex; align-items: center; gap: 10px; min-width: 0; }
      #tts-head .tts-logo-wrap { position: relative; flex: 0 0 auto; width: 38px; height: 38px; }
      #tts-head .tts-logo {
        width: 38px; height: 38px; object-fit: contain; display: block;
        border-radius: 11px; border: 1px solid rgba(201,162,75,.42);
        background: rgba(201,162,75,.06); box-shadow: 0 0 14px rgba(201,162,75,.12);
      }
      #tts-head .tts-knight-badge {
        position: absolute; right: -4px; bottom: -4px; width: 18px; height: 18px;
        border-radius: 50%; background: #0a0908; border: 1px solid rgba(201,162,75,.78);
        color: #e8cb82; font-family: 'Playfair Display', Georgia, serif;
        font-size: 12px; line-height: 1; display: grid; place-items: center;
        box-shadow: 0 0 10px rgba(201,162,75,.38); pointer-events: none;
      }
      #tts-head .tts-vline { width: 1px; height: 30px; background: linear-gradient(180deg, transparent, rgba(201,162,75,.65), transparent); flex: 0 0 auto; }
      #tts-head .tts-title-wrap { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
      #tts-head .tts-title {
        font-family: 'Playfair Display', Georgia, 'Times New Roman', serif;
        font-size: 20px; font-weight: 700; letter-spacing: 3.2px; line-height: 1;
        color: #efe6d5;
      }
      #tts-head .tts-tagline {
        font-family: 'Inter', system-ui, sans-serif;
        font-size: 7.5px; font-weight: 600; letter-spacing: 2.1px; text-transform: uppercase;
        color: rgba(201,162,75,.78); white-space: nowrap;
      }
      .tts-head-actions { display: flex; align-items: center; gap: 6px; flex: 0 0 auto; }
      .tts-phase {
        font-family: 'Inter', system-ui, sans-serif;
        font-size: 8px; font-weight: 700; letter-spacing: 1.1px; text-transform: uppercase;
        padding: 4px 7px; border-radius: 999px; border: 1px solid transparent; white-space: nowrap;
      }
      .tts-phase-boot { color: #0a0908; background: #c9a24b; border-color: #e6ca86; box-shadow: 0 0 12px rgba(201,162,75,.32); }
      .tts-phase-override { color: #ffc1b5; background: rgba(170,35,25,.32); border-color: #ff5a4a; animation: tts-pulse 1.1s infinite; }
      .tts-phase-endgame { color: #efe6d5; background: rgba(239,230,213,.08); border-color: rgba(239,230,213,.5); }
      @keyframes tts-pulse {
        0%, 100% { box-shadow: 0 0 0 0 rgba(255,90,74,.45); opacity: 1; }
        50% { box-shadow: 0 0 0 6px rgba(255,90,74,0); opacity: .72; }
      }
      .tts-iconbtn {
        width: 25px; height: 25px; border-radius: 50%; border: 1px solid rgba(201,162,75,.42);
        background: rgba(201,162,75,.06); color: #e4c983; cursor: pointer; line-height: 1;
        display: inline-grid; place-items: center; font-family: 'Playfair Display', Georgia, serif;
        font-size: 14px; font-weight: 700; padding: 0;
      }
      .tts-iconbtn:hover { background: rgba(201,162,75,.18); color: #fff3d6; }
      #tts-min { font-family: 'Inter', sans-serif; font-size: 15px; font-weight: 600; }
      #tts-body { position: relative; padding: 12px 15px 14px; z-index: 1; }
      .tts-watermark {
        position: absolute; right: 10px; bottom: 2px; z-index: 0; pointer-events: none;
        font-family: Georgia, 'Times New Roman', serif; font-size: 104px; line-height: .8;
        color: rgba(201,162,75,.055); letter-spacing: -8px; user-select: none;
      }
      #tts-body > *:not(.tts-watermark) { position: relative; z-index: 1; }
      .tts-status-row { display: flex; align-items: center; gap: 7px; min-height: 19px; margin-bottom: 10px; color: rgba(239,230,213,.72); font-size: 11px; }
      #tts-dot { width: 7px; height: 7px; border-radius: 50%; background: #6d6048; flex: 0 0 auto; }
      #tts-dot.ok { background: #d8b45f; box-shadow: 0 0 9px rgba(216,180,95,.8); }
      #tts-dot.loading { background: #ffd166; animation: tts-blink .8s infinite; }
      #tts-dot.err { background: #ff5a4a; box-shadow: 0 0 8px rgba(255,90,74,.7); }
      @keyframes tts-blink { 0%,100% { opacity: .3; } 50% { opacity: 1; } }
      #tts-status { flex: 1 1 auto; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      #tts-turn-badge {
        font-family: 'Inter', sans-serif; font-size: 9px; font-weight: 600; padding: 2px 7px;
        border-radius: 999px; background: rgba(201,162,75,.16); color: #e6cf95; white-space: nowrap;
      }
      .tts-hero {
        background: linear-gradient(135deg, rgba(201,162,75,.09), rgba(201,162,75,.025));
        border: 1px solid rgba(201,162,75,.24); border-radius: 16px; padding: 10px 13px; margin-bottom: 8px;
      }
      .tts-hero .tts-label {
        display: flex; justify-content: space-between; align-items: center;
        font-family: 'Playfair Display', Georgia, serif; color: rgba(201,162,75,.82);
        font-size: 10px; font-weight: 600; text-transform: uppercase; letter-spacing: 1.4px; margin-bottom: 3px;
      }
      #tts-best {
        font-family: 'Inter', system-ui, sans-serif; font-size: 28px; font-weight: 700;
        color: #f6e7bf; letter-spacing: 1.2px; min-height: 34px; font-variant-numeric: tabular-nums;
        text-shadow: 0 0 16px rgba(201,162,75,.25);
      }
      #tts-best.tts-wait { color: rgba(239,230,213,.4); font-size: 20px; font-weight: 600; text-shadow: none; }
      .tts-meta {
        display: flex; justify-content: space-between; color: rgba(239,230,213,.62);
        font-family: 'Inter', system-ui, sans-serif; font-size: 10.5px; margin-top: 3px;
        font-variant-numeric: tabular-nums;
      }
      .tts-controls { display: block; }
      .tts-row {
        display: flex; align-items: center; gap: 9px; padding: 9px 0;
        border-bottom: 1px solid rgba(201,162,75,.14);
      }
      .tts-row:last-child { border-bottom: none; padding-bottom: 2px; }
      .tts-ri { width: 17px; height: 17px; flex: 0 0 auto; color: #c9a24b; display: inline-grid; place-items: center; opacity: .92; }
      .tts-ri svg { width: 16px; height: 16px; display: block; }
      .tts-rl {
        flex: 0 0 88px; font-family: 'Playfair Display', Georgia, serif; font-size: 12.5px;
        font-weight: 600; letter-spacing: .7px; text-transform: uppercase; color: #e8dcc4;
      }
      .tts-row-ctl { margin-left: auto; display: flex; align-items: center; justify-content: flex-end; gap: 8px; flex: 1 1 auto; min-width: 0; }
      .tts-switch { position: relative; display: inline-flex; align-items: center; cursor: pointer; }
      .tts-switch input { position: absolute; opacity: 0; width: 0; height: 0; }
      .tts-track {
        width: 42px; height: 22px; border-radius: 999px; border: 1px solid rgba(201,162,75,.5);
        background: rgba(201,162,75,.12); position: relative; transition: background .15s, box-shadow .15s;
      }
      .tts-knob {
        position: absolute; top: 2px; left: 2px; width: 16px; height: 16px; border-radius: 50%;
        background: #efe6d5; box-shadow: 0 1px 4px rgba(0,0,0,.5); transition: transform .15s, background .15s;
      }
      .tts-switch input:checked + .tts-track { background: linear-gradient(90deg, #a37f35, #c9a24b); box-shadow: 0 0 14px rgba(201,162,75,.35); }
      .tts-switch input:checked + .tts-track .tts-knob { transform: translateX(20px); background: #0a0908; }
      #tts-engine-state {
        font-family: 'Inter', sans-serif; font-size: 10px; font-weight: 700; letter-spacing: 1px;
        color: #0a0908; background: #c9a24b; border-radius: 999px; padding: 3px 8px; min-width: 31px; text-align: center;
      }
      #tts-engine-state.off { color: rgba(239,230,213,.65); background: rgba(201,162,75,.12); border: 1px solid rgba(201,162,75,.25); }
      #tts-top3 { display: flex; flex-direction: column; gap: 4px; width: 100%; min-width: 0; }
      .tts-sug {
        display: flex; align-items: center; justify-content: space-between; gap: 6px;
        font-family: 'Inter', system-ui, sans-serif; font-size: 11.5px; font-weight: 600;
        padding: 4px 8px; border-radius: 9px; border-left: 2px solid currentColor;
        background: rgba(201,162,75,.045); width: 100%; box-sizing: border-box;
        font-variant-numeric: tabular-nums;
      }
      .tts-sug-0 { color: #72c6ff; border-color: #4db4ff; text-shadow: 0 0 10px rgba(77,180,255,.35); }
      .tts-sug-1 { color: #ffe17a; border-color: #ffd84d; text-shadow: 0 0 10px rgba(255,216,77,.3); }
      .tts-sug-2 { color: #ff8a8a; border-color: #ff6b6b; text-shadow: 0 0 10px rgba(255,107,107,.3); }
      .tts-sug-score { color: rgba(239,230,213,.66); font-weight: 500; font-size: 10.5px; text-shadow: none; }
      .tts-sug-empty { color: rgba(239,230,213,.38); font-size: 11px; padding: 3px 0; }
      select.tts-select {
        background: #100e0c; color: #efe6d5; border: 1px solid rgba(201,162,75,.38);
        border-radius: 8px; padding: 4px 6px; font-family: 'Inter', sans-serif; font-size: 11px;
        outline: none; flex: 0 0 76px; min-width: 0; cursor: pointer;
      }
      select.tts-select:focus { border-color: #c9a24b; box-shadow: 0 0 0 2px rgba(201,162,75,.14); }
      input.tts-range {
        -webkit-appearance: none; appearance: none; height: 4px; border-radius: 999px;
        background: linear-gradient(90deg, #c9a24b, rgba(201,162,75,.22));
        accent-color: #c9a24b; flex: 1 1 auto; min-width: 64px; outline: none; cursor: pointer;
      }
      input.tts-range::-webkit-slider-thumb {
        -webkit-appearance: none; appearance: none; width: 14px; height: 14px; border-radius: 50%;
        background: #e6c983; border: 2px solid #0a0908; box-shadow: 0 0 10px rgba(201,162,75,.55);
      }
      input.tts-range::-moz-range-thumb {
        width: 14px; height: 14px; border-radius: 50%; background: #e6c983;
        border: 2px solid #0a0908; box-shadow: 0 0 10px rgba(201,162,75,.55);
      }
      .tts-info-panel {
        display: none; margin-top: 8px; padding-top: 9px;
        border-top: 1px solid rgba(201,162,75,.18);
      }
      #${PANEL_ID}.tts-info-open .tts-info-panel { display: block; }
      .tts-info-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 7px; }
      .tts-info-row:last-child { margin-bottom: 0; }
      .tts-check { display: inline-flex; align-items: center; gap: 6px; font-size: 11px; color: #e8dcc4; cursor: pointer; }
      .tts-check input[type="checkbox"] { accent-color: #c9a24b; width: 14px; height: 14px; cursor: pointer; }
      .tts-color-wrap { display: inline-flex; align-items: center; gap: 5px; font-size: 10px; color: rgba(201,162,75,.82); text-transform: uppercase; letter-spacing: .8px; }
      #tts-redo {
        background: rgba(201,162,75,.14); color: #f0d898; border: 1px solid rgba(201,162,75,.42);
        border-radius: 9px; padding: 5px 10px; font-family: 'Inter', sans-serif; font-size: 10.5px;
        font-weight: 600; cursor: pointer; letter-spacing: .3px;
      }
      #tts-redo:hover { background: rgba(201,162,75,.25); color: #fff3d6; }
      #tts-debug { color: rgba(239,230,213,.4); font-size: 9.5px; text-align: right; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1 1 auto; }
      .tts-version { color: rgba(201,162,75,.55); font-size: 8.5px; letter-spacing: 1.3px; text-transform: uppercase; text-align: center; margin-top: 8px; }
      #${ARROW_ID} { position: fixed; pointer-events: none; z-index: 2147483647; overflow: visible; display: block; }
      #${ARROW_ID} svg { display: block; overflow: visible; }
      @media (max-width: 560px) {
        #${PANEL_ID} { right: 8px; bottom: 8px; width: min(340px, calc(100vw - 16px)); }
        #tts-head { padding: 12px 13px; }
        #tts-body { padding: 10px 12px 12px; }
        .tts-rl { flex-basis: 78px; font-size: 11.5px; }
      }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  function buildPanel() {
    if (document.getElementById(PANEL_ID)) return;
    injectStyles();
    const panel = document.createElement('div');
    panel.id = PANEL_ID;
    panel.innerHTML = `
      <div class="tts-watermark" aria-hidden="true">♚♛</div>
      <div id="tts-head">
        <div class="tts-brand">
          <span class="tts-logo-wrap">
            <img class="tts-logo" src="${LOGO_URI}" alt="Alds Chess Engine">
            <span class="tts-knight-badge" aria-hidden="true">♞</span>
          </span>
          <span class="tts-vline"></span>
          <div class="tts-title-wrap">
            <div class="tts-title">ENGINE</div>
            <div class="tts-tagline">Tactical Assist Core</div>
          </div>
        </div>
        <div class="tts-head-actions">
          <span id="tts-phase" class="tts-phase tts-phase-boot">BOOT</span>
          <button id="tts-info" class="tts-iconbtn" title="Info & pengaturan" aria-label="Info">i</button>
          <button id="tts-min" class="tts-iconbtn" title="Minimize / buka panel" aria-label="Minimize">–</button>
        </div>
      </div>
      <div id="tts-body">
        <div class="tts-status-row"><span id="tts-dot"></span><span id="tts-status">Memuat engine…</span><span id="tts-turn-badge">–</span></div>
        <div class="tts-hero">
          <div class="tts-label"><span>Langkah terbaik</span><span>BEST MOVE</span></div>
          <div id="tts-best" class="tts-wait">–</div>
          <div class="tts-meta"><span id="tts-eval">eval –</span><span id="tts-depth">depth –</span></div>
        </div>
        <div class="tts-controls">
          <div class="tts-row">
            <span class="tts-ri" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/></svg></span>
            <span class="tts-rl">Engine</span>
            <div class="tts-row-ctl">
              <label class="tts-switch" title="Engine ON/OFF"><input type="checkbox" id="tts-engine-toggle"><span class="tts-track"><span class="tts-knob"></span></span></label>
              <span id="tts-engine-state">ON</span>
            </div>
          </div>
          <div class="tts-row">
            <span class="tts-ri" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 20L20 4"/><path d="M14 4h6v6"/><circle cx="5" cy="19" r="1.6" fill="currentColor"/></svg></span>
            <span class="tts-rl">Suggestion</span>
            <div class="tts-row-ctl"><div id="tts-top3"><div class="tts-sug-empty">– menunggu analisis –</div></div></div>
          </div>
          <div class="tts-row">
            <span class="tts-ri" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6M12 2v3"/></svg></span>
            <span class="tts-rl">Thinking<br>Time</span>
            <div class="tts-row-ctl">
              <select id="tts-time" class="tts-select" title="Waktu pikir (maks 15 detik)">
                <option value="500">0.5s</option>
                <option value="1000">1s</option>
                <option value="3000">3s</option>
                <option value="5000">5s</option>
                <option value="10000">10s</option>
                <option value="15000">15s</option>
              </select>
              <input id="tts-time-slider" class="tts-range" type="range" min="0" max="5" step="1" value="1" title="Thinking time">
            </div>
          </div>
          <div class="tts-row">
            <span class="tts-ri" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 12l9 5 9-5M3 16l9 5 9-5"/></svg></span>
            <span class="tts-rl">Depth</span>
            <div class="tts-row-ctl">
              <select id="tts-depth-in" class="tts-select" title="Kedalaman search (maks 10)">
                <option value="2">2</option>
                <option value="4">4</option>
                <option value="6">6</option>
                <option value="8">8</option>
                <option value="10">10</option>
              </select>
              <input id="tts-depth-slider" class="tts-range" type="range" min="0" max="4" step="1" value="4" title="Depth">
            </div>
          </div>
        </div>
        <div id="tts-info-panel" class="tts-info-panel">
          <div class="tts-info-row">
            <label class="tts-check"><input type="checkbox" id="tts-auto"> Auto-play</label>
            <span class="tts-color-wrap">Warna
              <select id="tts-color" class="tts-select">
                <option value="auto">Auto</option>
                <option value="white">Putih</option>
                <option value="black">Hitam</option>
              </select>
            </span>
          </div>
          <div class="tts-info-row">
            <button id="tts-redo">Analisis ulang</button>
            <span id="tts-debug">—</span>
          </div>
          <div class="tts-version">Alds Chess Engine v${ENGINE_VERSION} • NNUE structure ready</div>
        </div>
      </div>
      <div id="tts-rh"></div>
      <div id="tts-rv"></div>`;
    document.body.appendChild(panel);

    el = {
      panel: panel,
      dot: panel.querySelector('#tts-dot'),
      status: panel.querySelector('#tts-status'),
      turnBadge: panel.querySelector('#tts-turn-badge'),
      best: panel.querySelector('#tts-best'),
      eval: panel.querySelector('#tts-eval'),
      depth: panel.querySelector('#tts-depth'),
      auto: panel.querySelector('#tts-auto'),
      color: panel.querySelector('#tts-color'),
      time: panel.querySelector('#tts-time'),
      timeSlider: panel.querySelector('#tts-time-slider'),
      depthIn: panel.querySelector('#tts-depth-in'),
      depthSlider: panel.querySelector('#tts-depth-slider'),
      redo: panel.querySelector('#tts-redo'),
      debug: panel.querySelector('#tts-debug'),
      min: panel.querySelector('#tts-min'),
      head: panel.querySelector('#tts-head'),
      top3: panel.querySelector('#tts-top3'),
      engineToggle: panel.querySelector('#tts-engine-toggle'),
      engineState: panel.querySelector('#tts-engine-state'),
      phase: panel.querySelector('#tts-phase'),
      info: panel.querySelector('#tts-info'),
      infoPanel: panel.querySelector('#tts-info-panel')
    };

    el.engineToggle.checked = settings.engineOn;
    el.engineState.textContent = settings.engineOn ? 'ON' : 'OFF';
    el.engineState.className = settings.engineOn ? '' : 'off';
    el.auto.checked = settings.autoPlay;
    el.color.value = settings.color;
    syncTimeControls();
    syncDepthControls();

    function setMinimized(min) {
      el.panel.classList.toggle('tts-min', !!min);
      el.min.textContent = min ? '+' : '–';
    }

    // Di layar HP (sempit), mulai dalam keadaan minimize biar papan nggak ketutupan.
    if (window.innerWidth < 560) setMinimized(true);

    el.engineToggle.addEventListener('change', function () {
      settings.engineOn = this.checked;
      el.engineState.textContent = settings.engineOn ? 'ON' : 'OFF';
      el.engineState.className = settings.engineOn ? '' : 'off';
      saveSettings();
      topCache = null;
      if (!settings.engineOn) {
        currentReq = null;
        analyzing = false;
        autoPending = false;
        clearTimeout(autoTimer);
        clearSuggestions();
        clearArrow();
        resetHero();
        setStatus('Engine OFF — panel siaga', '');
        setPhase('boot');
      } else {
        resetAnalysis();
      }
    });

    el.auto.addEventListener('change', function () {
      settings.autoPlay = this.checked;
      saveSettings();
      updatePhase(readState());
    });
    el.color.addEventListener('change', function () {
      settings.color = this.value;
      saveSettings();
      topCache = null;
      resetAnalysis();
    });
    el.time.addEventListener('change', function () {
      settings.movetime = parseInt(this.value, 10) || 1000;
      syncTimeControls();
      saveSettings();
      topCache = null;
      resetAnalysis();
    });
    el.timeSlider.addEventListener('input', function () {
      const idx = clamp(parseInt(this.value, 10) || 0, 0, TIME_OPTIONS.length - 1);
      settings.movetime = TIME_OPTIONS[idx];
      el.time.value = String(settings.movetime);
      saveSettings();
      topCache = null;
    });
    el.timeSlider.addEventListener('change', function () {
      resetAnalysis();
    });
    el.depthIn.addEventListener('change', function () {
      settings.depth = parseInt(this.value, 10) || 10;
      syncDepthControls();
      saveSettings();
      topCache = null;
      resetAnalysis();
    });
    el.depthSlider.addEventListener('input', function () {
      const idx = clamp(parseInt(this.value, 10) || 0, 0, DEPTH_OPTIONS.length - 1);
      settings.depth = DEPTH_OPTIONS[idx];
      el.depthIn.value = String(settings.depth);
      saveSettings();
      topCache = null;
    });
    el.depthSlider.addEventListener('change', function () {
      resetAnalysis();
    });
    el.redo.addEventListener('click', function (ev) {
      ev.preventDefault();
      topCache = null;
      resetAnalysis();
    });
    el.min.addEventListener('click', function (ev) {
      ev.stopPropagation();
      setMinimized(!el.panel.classList.contains('tts-min'));
    });
    // Saat minimize hanya logo kecil yang tampil; klik logo untuk membuka panel lagi.
    el.panel.addEventListener('click', function () {
      if (el.panel.classList.contains('tts-min')) setMinimized(false);
    });
    el.info.addEventListener('click', function (ev) {
      ev.stopPropagation();
      el.panel.classList.toggle('tts-info-open');
    });

    // Drag via header (mouse + touch/pointer)
    let drag = null;
    let dragMoved = false;
    function isDragBlocked(target) {
      return !!(target && target.closest && target.closest('button, input, select, label'));
    }
    function dragStart(clientX, clientY) {
      const r = el.panel.getBoundingClientRect();
      drag = { dx: clientX - r.left, dy: clientY - r.top, sx: clientX, sy: clientY };
      dragMoved = false;
      el.panel.style.left = r.left + 'px';
      el.panel.style.top = r.top + 'px';
      el.panel.style.right = 'auto';
      el.panel.style.bottom = 'auto';
    }
    function dragMove(clientX, clientY) {
      if (!drag) return;
      if (Math.abs(clientX - drag.sx) > 4 || Math.abs(clientY - drag.sy) > 4) dragMoved = true;
      const w = el.panel.offsetWidth, h = el.panel.offsetHeight;
      const left = clamp(clientX - drag.dx, 0, Math.max(0, window.innerWidth - w));
      const top = clamp(clientY - drag.dy, 0, Math.max(0, window.innerHeight - h));
      el.panel.style.left = left + 'px';
      el.panel.style.top = top + 'px';
    }
    function dragEnd() {
      if (!drag) return;
      const wasDrag = dragMoved;
      drag = null;
      // Tap/klik logo saat minimize (tanpa geser) -> buka panel lagi.
      if (!wasDrag && el.panel.classList.contains('tts-min')) setMinimized(false);
      setTimeout(function () { dragMoved = false; }, 0);
    }

    if (window.PointerEvent) {
      el.head.addEventListener('pointerdown', function (ev) {
        if (isDragBlocked(ev.target)) return;
        if (ev.pointerType === 'mouse' && ev.button !== 0) return;
        dragStart(ev.clientX, ev.clientY);
        try { el.head.setPointerCapture(ev.pointerId); } catch (_) {}
        ev.preventDefault();
      });
      document.addEventListener('pointermove', function (ev) { dragMove(ev.clientX, ev.clientY); });
      document.addEventListener('pointerup', dragEnd);
      document.addEventListener('pointercancel', dragEnd);
    } else {
      el.head.addEventListener('mousedown', function (ev) {
        if (isDragBlocked(ev.target)) return;
        dragStart(ev.clientX, ev.clientY);
        ev.preventDefault();
      });
      document.addEventListener('mousemove', function (ev) { dragMove(ev.clientX, ev.clientY); });
      document.addEventListener('mouseup', dragEnd);
      el.head.addEventListener('touchstart', function (ev) {
        if (isDragBlocked(ev.target) || !ev.touches || !ev.touches.length) return;
        dragStart(ev.touches[0].clientX, ev.touches[0].clientY);
        ev.preventDefault();
      }, { passive: false });
      document.addEventListener('touchmove', function (ev) {
        if (!drag || !ev.touches || !ev.touches.length) return;
        dragMove(ev.touches[0].clientX, ev.touches[0].clientY);
        ev.preventDefault();
      }, { passive: false });
      document.addEventListener('touchend', dragEnd);
      document.addEventListener('touchcancel', dragEnd);
    }

    // Resize panel lewat dua handle: #tts-rh (batas atas -> tinggi) dan #tts-rv (batas kanan -> lebar).
    const MIN_W = 200, MIN_H = 120;
    let rsz = null;
    function rszStart(clientX, clientY, handle, elHandle, pointerId) {
      const r = el.panel.getBoundingClientRect();
      rsz = {
        handle: handle,
        startW: r.width, startH: r.height,
        startX: clientX, startY: clientY,
        left: r.left, top: r.top, right: r.right, bottom: r.bottom
      };
      el.panel.style.left = r.left + 'px';
      el.panel.style.top = r.top + 'px';
      el.panel.style.right = 'auto';
      el.panel.style.bottom = 'auto';
      el.panel.style.width = r.width + 'px';
      el.panel.style.height = r.height + 'px';
      if (elHandle && pointerId != null) {
        try { elHandle.setPointerCapture(pointerId); } catch (_) {}
      }
    }
    function rszMove(clientX, clientY) {
      if (!rsz) return;
      const dx = clientX - rsz.startX;
      const dy = clientY - rsz.startY;
      if (rsz.handle === 'rh') {
        const maxH = Math.max(MIN_H, Math.min(rsz.bottom, window.innerHeight));
        const h = clamp(rsz.startH - dy, MIN_H, maxH);
        el.panel.style.height = h + 'px';
        el.panel.style.top = (rsz.bottom - h) + 'px';
      } else {
        const maxW = Math.max(MIN_W, window.innerWidth - rsz.left - 4);
        const w = clamp(rsz.startW + dx, MIN_W, maxW);
        el.panel.style.width = w + 'px';
        el.panel.style.left = rsz.left + 'px';
      }
    }
    function rszEnd() { rsz = null; }
    if (window.PointerEvent) {
      const rh = el.panel.querySelector('#tts-rh');
      const rv = el.panel.querySelector('#tts-rv');
      rh.addEventListener('pointerdown', function (ev) {
        if (isDragBlocked(ev.target)) return;
        if (ev.pointerType === 'mouse' && ev.button !== 0) return;
        rszStart(ev.clientX, ev.clientY, 'rh', rh, ev.pointerId);
        ev.preventDefault();
      });
      rv.addEventListener('pointerdown', function (ev) {
        if (isDragBlocked(ev.target)) return;
        if (ev.pointerType === 'mouse' && ev.button !== 0) return;
        rszStart(ev.clientX, ev.clientY, 'rv', rv, ev.pointerId);
        ev.preventDefault();
      });
      document.addEventListener('pointermove', function (ev) {
        if (!rsz) return;
        if (ev.pointerType === 'mouse' && ev.buttons === 0) { rsz = null; return; }
        rszMove(ev.clientX, ev.clientY);
      }, { passive: false });
      document.addEventListener('pointerup', rszEnd);
      document.addEventListener('pointercancel', rszEnd);
    } else {
      el.panel.querySelector('#tts-rh').addEventListener('mousedown', function (ev) {
        if (isDragBlocked(ev.target)) return;
        rszStart(ev.clientX, ev.clientY, 'rh', null, null);
        ev.preventDefault();
      });
      el.panel.querySelector('#tts-rv').addEventListener('mousedown', function (ev) {
        if (isDragBlocked(ev.target)) return;
        rszStart(ev.clientX, ev.clientY, 'rv', null, null);
        ev.preventDefault();
      });
      document.addEventListener('mousemove', function (ev) { rszMove(ev.clientX, ev.clientY); });
      document.addEventListener('mouseup', rszEnd);
    }

    window.addEventListener('resize', function () {
      const r = el.panel.getBoundingClientRect();
      const maxL = Math.max(0, window.innerWidth - r.width);
      const maxT = Math.max(0, window.innerHeight - r.height);
      const curL = parseFloat(el.panel.style.left);
      const curT = parseFloat(el.panel.style.top);
      if (!isNaN(curL)) el.panel.style.left = clamp(curL, 0, maxL) + 'px';
      if (!isNaN(curT)) el.panel.style.top = clamp(curT, 0, maxT) + 'px';
    });
  }

  function syncTimeControls() {
    const idx = Math.max(0, TIME_OPTIONS.indexOf(nearestOption(TIME_OPTIONS, settings.movetime)));
    settings.movetime = TIME_OPTIONS[idx];
    if (el.time) el.time.value = String(settings.movetime);
    if (el.timeSlider) el.timeSlider.value = String(idx);
  }

  function syncDepthControls() {
    const idx = Math.max(0, DEPTH_OPTIONS.indexOf(nearestOption(DEPTH_OPTIONS, settings.depth)));
    settings.depth = DEPTH_OPTIONS[idx];
    if (el.depthIn) el.depthIn.value = String(settings.depth);
    if (el.depthSlider) el.depthSlider.value = String(idx);
  }

  function setStatus(text, state) {
    if (!el.status) return;
    if (el.status.textContent !== text) el.status.textContent = text;
    if (el.dot) el.dot.className = state || '';
  }

  function setPhase(mode) {
    if (!el.phase) return;
    const phases = {
      boot: ['BOOT', 'tts-phase-boot'],
      override: ['OVERRIDE', 'tts-phase-override'],
      endgame: ['ENDGAME PROTOCOL', 'tts-phase-endgame']
    };
    const p = phases[mode] || phases.boot;
    if (el.phase.textContent !== p[0]) el.phase.textContent = p[0];
    el.phase.className = 'tts-phase ' + p[1];
  }

  function updatePhase(st) {
    if (!settings.engineOn) { setPhase('boot'); return; }
    if (settings.autoPlay) { setPhase('override'); return; }
    if (st && isEndgameFen(st.fen)) { setPhase('endgame'); return; }
    setPhase('boot');
  }

  function setHero(move, info, turn) {
    if (!el.best) return;
    if (!move) {
      el.best.textContent = '–';
      el.best.className = 'tts-wait';
      el.eval.textContent = 'eval –';
      el.depth.textContent = 'depth –';
      return;
    }
    el.best.textContent = move;
    el.best.className = '';
    el.eval.textContent = formatEval(info, turn);
    const d = info && info.depth ? info.depth : '–';
    const n = info && info.nodes ? ' • ' + formatNodes(info.nodes) : '';
    el.depth.textContent = 'depth ' + d + n;
  }

  function resetHero() {
    if (el.best) {
      el.best.textContent = '–';
      el.best.className = 'tts-wait';
    }
    if (el.eval) el.eval.textContent = 'eval –';
    if (el.depth) el.depth.textContent = 'depth –';
    if (el.turnBadge) el.turnBadge.textContent = '–';
  }

  function updateTurnBadge(st) {
    if (!el.turnBadge || !st) return;
    el.turnBadge.textContent = st.turn === 'w' ? 'giliran putih' : 'giliran hitam';
    const mine = st.turn === st.myColor;
    el.turnBadge.style.background = mine ? 'rgba(201,162,75,.24)' : 'rgba(239,230,213,.08)';
    el.turnBadge.style.color = mine ? '#f0d48a' : '#bfb5a3';
  }

  function updateDebug(st) {
    if (!el.debug) return;
    if (!st) { el.debug.textContent = '—'; return; }
    el.debug.textContent = (st.fenSource === 'api' ? 'api' : 'dom') + ' • kamu: ' + colorName(st.myColor) +
      ' • ' + (st.flipped ? 'flipped' : 'normal');
  }

  function resetAnalysis() {
    analyzedFen = '';
    lastResult = null;
    lastAutoMovedFen = '';
    lastArrow = null;
    autoPending = false;
    currentReq = null;
    analyzing = false;
    clearSuggestions();
    clearTimeout(autoTimer);
    clearArrow();
    resetHero();
    if (!settings.engineOn) {
      setStatus('Engine OFF — panel siaga', '');
      updatePhase(null);
      return;
    }
    setStatus('Siap menganalisis ulang…', '');
    updatePhase(readState());
  }

  // ---------------------------------------------------------------------------
  // Arrow overlay — 3 panah: biru, kuning, merah + glow
  // ---------------------------------------------------------------------------
  function squareToView(sqStr, flipped) {
    const file = 'abcdefgh'.indexOf(sqStr[0]);
    const rank = parseInt(sqStr[1], 10) - 1;
    if (file < 0 || rank < 0 || rank > 7) return null;
    if (!flipped) return { col: file, row: 7 - rank };
    return { col: 7 - file, row: rank };
  }

  function clearArrow() {
    lastArrow = null;
    lastArrowHtml = '';
    const layer = document.getElementById(ARROW_ID);
    if (layer) layer.innerHTML = '';
  }

  function arrowRect(state) {
    if (state && state.board && state.board.getBoundingClientRect) {
      return state.board.getBoundingClientRect();
    }
    return state ? state.rect : null;
  }

  // Build SVG markup for one suggestion arrow. Pakai line + polygon murni
  // (tanpa <marker>/<filter> defs) supaya selalu muncul di semua WebView/browser.
  // opts: { color, idx }
  function arrowMarkup(uci, state, opts) {
    if (!uci || uci.length < 4 || !state) return null;
    const rect = arrowRect(state);
    if (!rect || rect.width < 40 || rect.height < 40) return null;
    const flipped = state.flipped;
    const a = squareToView(uci.slice(0, 2), flipped);
    const b = squareToView(uci.slice(2, 4), flipped);
    if (!a || !b) return null;
    const sw = rect.width / 8, sh = rect.height / 8;
    const cell = Math.min(sw, sh);
    const x1 = (a.col + 0.5) * sw, y1 = (a.row + 0.5) * sh;
    const tx = (b.col + 0.5) * sw, ty = (b.row + 0.5) * sh;
    const dx = tx - x1, dy = ty - y1;
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    const ux = dx / len, uy = dy / len;
    const px = -uy, py = ux;
    const tipX = tx - ux * cell * 0.22;
    const tipY = ty - uy * cell * 0.22;
    const startX = x1 + ux * cell * 0.05;
    const startY = y1 + uy * cell * 0.05;
    const stroke = Math.max(5.5, cell * 0.115);
    const headLen = Math.max(12, cell * 0.27);
    const headHalf = Math.max(9, cell * 0.15);
    const baseX = tipX - ux * headLen;
    const baseY = tipY - uy * headLen;
    const shaftEndX = baseX + ux * 2;
    const shaftEndY = baseY + uy * 2;
    const wing1x = baseX + px * headHalf, wing1y = baseY + py * headHalf;
    const wing2x = baseX - px * headHalf, wing2y = baseY - py * headHalf;
    const color = (opts && opts.color) ? opts.color : ARROW_COLORS[0];

    // Lapisan glow (lebih lebar + transparan) supaya tetap kelihatan walau
    // CSS drop-shadow tidak didukung.
    const gTipX = tipX + ux * 2, gTipY = tipY + uy * 2;
    const gBaseX = baseX - ux * 2, gBaseY = baseY - uy * 2;
    const gHalf = headHalf + 4;
    const gw1x = gBaseX + px * gHalf, gw1y = gBaseY + py * gHalf;
    const gw2x = gBaseX - px * gHalf, gw2y = gBaseY - py * gHalf;
    let out = '<g class="tts-arrow-glow" opacity="0.36">' +
      '<line x1="' + startX + '" y1="' + startY + '" x2="' + shaftEndX + '" y2="' + shaftEndY + '" ' +
      'stroke="' + color + '" stroke-width="' + (stroke + 8) + '" stroke-linecap="round"/>' +
      '<polygon points="' + gTipX + ',' + gTipY + ' ' + gw1x + ',' + gw1y + ' ' + gw2x + ',' + gw2y + '" fill="' + color + '"/>' +
      '</g>';
    out += '<g class="tts-arrow-main">' +
      '<line x1="' + startX + '" y1="' + startY + '" x2="' + shaftEndX + '" y2="' + shaftEndY + '" ' +
      'stroke="' + color + '" stroke-width="' + stroke + '" stroke-linecap="round"/>' +
      '<polygon points="' + tipX + ',' + tipY + ' ' + wing1x + ',' + wing1y + ' ' + wing2x + ',' + wing2y + '" fill="' + color + '"/>' +
      '</g>';
    return out;
  }

  // Layer overlay berupa <div> tetap; isi SVG di-parse lewat innerHTML HTML
  // (lebih kompatibel daripada set innerHTML langsung pada elemen <svg>).
  function ensureArrowSvg(state) {
    let layer = document.getElementById(ARROW_ID);
    if (!layer) {
      layer = document.createElement('div');
      layer.id = ARROW_ID;
      document.body.appendChild(layer);
      lastArrowHtml = '';
    }
    // Inline style supaya tetap tampil walau CSS halaman bentrok / style belum terpasang.
    const st = layer.style;
    st.position = 'fixed';
    st.pointerEvents = 'none';
    st.zIndex = '2147483647';
    st.overflow = 'visible';
    st.display = 'block';
    st.background = 'transparent';
    st.margin = '0';
    st.padding = '0';
    st.border = '0';
    const rect = arrowRect(state);
    if (rect && rect.width >= 40 && rect.height >= 40) {
      st.left = rect.left + 'px';
      st.top = rect.top + 'px';
      st.width = rect.width + 'px';
      st.height = rect.height + 'px';
    }
    return layer;
  }

  // Render arrows for the suggestions: urutan 1 biru, 2 kuning, 3 merah.
  function renderTop3Arrows(st, items) {
    if (!st || !st.fen) { clearArrow(); return; }
    if (!items || !items.length) items = computeTop3(st.fen, st.turn, lastResult);
    if (!items || !items.length) { clearArrow(); return; }
    const rect = arrowRect(st);
    if (!rect || rect.width < 40 || rect.height < 40) { clearArrow(); return; }
    let inner = '';
    const n = Math.min(items.length, ARROW_COLORS.length);
    // Gambar dari saran terlemah dulu supaya panah biru (best) selalu paling atas.
    for (let i = n - 1; i >= 0; i--) {
      const color = ARROW_COLORS[i];
      const m = arrowMarkup(items[i].move, st, { color: color, idx: i });
      if (m) inner += m;
    }
    if (!inner) { clearArrow(); return; }
    const layer = ensureArrowSvg(st);
    const html = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + rect.width + ' ' + rect.height + '" ' +
      'width="' + rect.width + '" height="' + rect.height + '" ' +
      'style="display:block;width:100%;height:100%;overflow:visible;pointer-events:none">' + inner + '</svg>';
    // Jangan bandingkan dengan layer.innerHTML (serializer browser menormalisasi
    // markup), simpan sendiri supaya tidak di-reset tiap poll.
    if (lastArrowHtml !== html || !layer.firstChild) {
      layer.innerHTML = html;
      lastArrowHtml = html;
    }
    lastArrow = { uci: items[0].move, fen: st.fen };
  }

  // ---------------------------------------------------------------------------
  // Auto-play
  // ---------------------------------------------------------------------------
  function tryGameMove(uci) {
    try {
      const board = findBoard();
      const game = board && board.game;
      if (!game || typeof game.move !== 'function') return false;
      const mv = {
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        userGenerated: true
      };
      if (uci.length > 4) mv.promotion = uci[4];
      const res = game.move(mv);
      return res !== false;
    } catch (err) {
      console.warn('[Alds Chess Engine] game.move gagal:', err);
      return false;
    }
  }

  function fireMouse(target, type, x, y, buttons) {
    try {
      const isPointer = type.indexOf('pointer') === 0 && typeof PointerEvent === 'function';
      const init = {
        bubbles: true, cancelable: true, composed: true, view: window,
        clientX: x, clientY: y, button: 0, buttons: buttons
      };
      if (isPointer) {
        init.pointerId = 1; init.pointerType = 'mouse'; init.isPrimary = true;
      }
      const ev = isPointer ? new PointerEvent(type, init) : new MouseEvent(type, init);
      target.dispatchEvent(ev);
    } catch (_) {}
  }

  function clickSquareAt(x, y, board) {
    const hit = (typeof document.elementFromPoint === 'function' && document.elementFromPoint(x, y)) || board;
    const target = hit || board;
    fireMouse(target, 'pointerdown', x, y, 1);
    fireMouse(target, 'mousedown', x, y, 1);
    fireMouse(target, 'pointerup', x, y, 0);
    fireMouse(target, 'mouseup', x, y, 0);
    fireMouse(target, 'click', x, y, 0);
  }

  function choosePromotion(color, piece, board) {
    const win = document.querySelector('.promotion-window, [class*="promotion-window"]');
    if (!win) return false;
    const names = { q: 'queen', r: 'rook', b: 'bishop', n: 'knight' };
    const want = (color || 'w') + piece;
    const candidates = win.querySelectorAll('.promotion-piece, [class*="promotion-piece"], [data-piece], button, div');
    for (const c of candidates) {
      const cls = ((c.getAttribute && c.getAttribute('class')) || '') + ' ' +
        ((c.getAttribute && c.getAttribute('data-piece')) || '');
      const lower = cls.toLowerCase();
      const colorMatch = lower.includes(want) || lower.includes(color === 'w' ? 'white' : 'black') || lower.includes(color === 'w' ? ' w' : ' b');
      const pieceMatch = lower.includes(piece) || lower.includes(names[piece] || '');
      if (pieceMatch && colorMatch) {
        const r = c.getBoundingClientRect();
        if (r.width > 2 && r.height > 2) {
          clickSquareAt(r.left + r.width / 2, r.top + r.height / 2, board);
          return true;
        }
        c.click();
        return true;
      }
    }
    return false;
  }

  function clickMove(uci, state) {
    const board = findBoard();
    if (!board) return false;
    const rect = board.getBoundingClientRect();
    if (rect.width < 50) return false;
    const flipped = (state && typeof state.flipped === 'boolean') ? state.flipped : getFlipped(board);
    const a = squareToView(uci.slice(0, 2), flipped);
    const b = squareToView(uci.slice(2, 4), flipped);
    if (!a || !b) return false;
    const sw = rect.width / 8, sh = rect.height / 8;
    const x1 = rect.left + (a.col + 0.5) * sw, y1 = rect.top + (a.row + 0.5) * sh;
    const x2 = rect.left + (b.col + 0.5) * sw, y2 = rect.top + (b.row + 0.5) * sh;
    clickSquareAt(x1, y1, board);
    setTimeout(function () {
      clickSquareAt(x2, y2, board);
      if (uci.length > 4) {
        setTimeout(function () {
          choosePromotion(state.turn, uci[4], board);
        }, 180);
      }
    }, 90);
    return true;
  }

  function playMove(state, uci) {
    const fen = state.fen;
    lastAutoMovedFen = fen;
    lastMoveAt = Date.now();
    if (tryGameMove(uci)) {
      setStatus('Auto-play: ' + uci + ' dikirim via API', 'ok');
      return;
    }
    if (clickMove(uci, state)) {
      setStatus('Auto-play: ' + uci + ' via klik papan', 'ok');
    } else {
      lastAutoMovedFen = '';
      setStatus('Auto-play gagal: papan tidak bisa diakses', 'err');
    }
  }

  function scheduleAutoPlay(state, uci) {
    if (autoPending) return;
    autoPending = true;
    const fen = state.fen;
    clearTimeout(autoTimer);
    const delay = 120 + Math.random() * 220;
    autoTimer = setTimeout(function () {
      autoPending = false;
      if (!settings.autoPlay || !settings.engineOn) return;
      if (lastAutoMovedFen === fen) return;
      const st = readState();
      if (!st || st.fen !== fen) return;
      if (st.turn !== st.myColor) return;
      playMove(st, uci);
    }, delay);
  }

  // ---------------------------------------------------------------------------
  // Engine communication
  // ---------------------------------------------------------------------------
  function initWorker() {
    if (worker || workerBroken) return;
    if (typeof Worker === 'undefined' || typeof Blob === 'undefined' || !window.URL || typeof URL.createObjectURL !== 'function') {
      workerBroken = true;
      return;
    }
    try {
      const blob = new Blob([ENGINE_SOURCE + '\n' + WORKER_BRIDGE], { type: 'text/javascript' });
      const url = URL.createObjectURL(blob);
      worker = new Worker(url);
      worker.onmessage = function (ev) {
        const m = ev.data || {};
        if (m.type === 'info') handleInfo(m.id, m.info);
        else if (m.type === 'result') handleResult(m.id, m.result);
        else if (m.type === 'error') handleError(m.id, m.error);
      };
      worker.onerror = function (ev) {
        console.warn('[Alds Chess Engine] worker error, fallback ke main thread:', ev.message || ev);
        workerBroken = true;
        try { worker.terminate(); } catch (_) {}
        worker = null;
        if (currentReq && analyzing) {
          const req = currentReq;
          analyzing = false;
          runMainThread(req);
        }
      };
    } catch (err) {
      console.warn('[Alds Chess Engine] gagal membuat worker, fallback:', err);
      workerBroken = true;
      worker = null;
    }
  }

  function runMainThread(req) {
    analyzing = true;
    setStatus('Menganalisis (main thread)…', 'loading');
    setTimeout(function () {
      if (!currentReq || currentReq.id !== req.id) return;
      try {
        const eng = ensureFallbackEngine();
        if (!eng) throw new Error('ChessEngine tidak tersedia');
        const result = eng.search(req.fen, {
          movetime: req.movetime,
          depth: req.depth,
          onInfo: function (info) {
            if (currentReq && currentReq.id === req.id) handleInfo(req.id, info);
          }
        });
        if (currentReq && currentReq.id === req.id) handleResult(req.id, result);
      } catch (err) {
        handleError(req.id, err);
      }
    }, 25);
  }

  let topCache = null;

  function clearSuggestions() {
    topCache = null;
    if (el.top3) el.top3.innerHTML = '<div class="tts-sug-empty">– menunggu analisis –</div>';
  }

  // Hitung maksimal 3 saran. Saran #1 SELALU langkah terbaik dari search utama
  // (result.bestMove) supaya daftar, panah, dan auto-play konsisten.
  function computeTop3(fen, turn, result) {
    const bestMove = result && result.bestMove ? String(result.bestMove) : '';
    const bestScore = result && typeof result.score === 'number' && isFinite(result.score) ? result.score : 0;
    const depth = Math.min(Math.max(1, settings.depth || MAX_DEPTH), MAX_DEPTH);
    const movetime = Math.min(Math.max(120, Math.min(settings.movetime || 1000, 250)), MAX_MOVETIME);

    if (topCache && topCache.fen === fen && topCache.bestMove === bestMove &&
        topCache.depth === depth && topCache.movetime === movetime) {
      return topCache.items;
    }

    let raw = [];
    if (result && Array.isArray(result.suggestions) && result.suggestions.length) {
      raw = result.suggestions.slice();
    }
    if (raw.length < 3) {
      try {
        const eng = ensureFallbackEngine();
        if (eng) {
          const extra = eng.topMoves(fen, { depth: depth, movetime: movetime }, 3) || [];
          for (let i = 0; i < extra.length; i++) raw.push(extra[i]);
        }
      } catch (err) {
        console.warn('[Alds Chess Engine] topMoves gagal:', err);
      }
    }

    const out = [];
    const seen = {};
    function add(move, score) {
      if (!move || typeof move !== 'string' || move.length < 4 || out.length >= 3) return;
      const uci = move.slice(0, 5);
      if (seen[uci]) return;
      seen[uci] = true;
      out.push({ move: uci, score: typeof score === 'number' && isFinite(score) ? score : 0 });
    }

    if (bestMove) add(bestMove, bestScore);
    for (let i = 0; i < raw.length && out.length < 3; i++) add(raw[i].move, raw[i].score);

    // Kalau topMoves gagal / kurang dari 3, lengkapi dari langkah legal agar
    // daftar & panah tetap tampil (tidak pernah kosong selama ada langkah).
    if (out.length < 3) {
      try {
        const eng = ensureFallbackEngine();
        if (eng) {
          eng.loadFen(fen);
          const legal = eng.generateLegalMoves();
          for (let i = 0; i < legal.length && out.length < 3; i++) {
            const uci = moveToUci(legal[i]);
            if (uci) add(uci, 0);
          }
        }
      } catch (err) {
        console.warn('[Alds Chess Engine] fallback saran gagal:', err);
      }
    }

    topCache = { fen: fen, bestMove: bestMove, depth: depth, movetime: movetime, items: out };
    return out;
  }

  function renderTop3(items, turn) {
    if (!el.top3) return;
    const box = el.top3;
    if (!items || !items.length) {
      box.innerHTML = '<div class="tts-sug-empty">Tidak ada langkah</div>';
      return;
    }
    let html = '';
    for (let i = 0; i < items.length && i < 3; i++) {
      const it = items[i];
      let sc = typeof it.score === 'number' ? it.score : 0;
      if (turn === 'b') sc = -sc;
      const v = sc / 100;
      const s = v > 0 ? '+' + v.toFixed(2) : v.toFixed(2);
      const cls = 'tts-sug tts-sug-' + Math.min(i, 2);
      html += '<div class="' + cls + '"><span class="tts-sug-main">' + (i + 1) + '.' + it.move +
        '</span><span class="tts-sug-score">' + s + '</span></div>';
    }
    if (box.innerHTML !== html) box.innerHTML = html;
  }

  function requestAnalysis(state) {
    if (!settings.engineOn) return;
    const id = ++reqSeq;
    const req = {
      id: id,
      fen: state.fen,
      turn: state.turn,
      myColor: state.myColor,
      movetime: Math.min(settings.movetime, MAX_MOVETIME),
      depth: Math.min(settings.depth, MAX_DEPTH)
    };
    currentReq = req;
    analyzing = true;
    analyzedFen = '';
    lastResult = null;
    clearSuggestions();
    setHero('…', null, state.turn);
    if (el.best) el.best.className = 'tts-wait';
    setStatus('Menganalisis posisi…', 'loading');
    updatePhase(state);
    if (worker && !workerBroken) {
      worker.postMessage({ type: 'analyze', id: id, fen: req.fen, movetime: req.movetime, depth: req.depth });
    } else {
      initWorker();
      if (worker && !workerBroken) {
        worker.postMessage({ type: 'analyze', id: id, fen: req.fen, movetime: req.movetime, depth: req.depth });
      } else {
        runMainThread(req);
      }
    }
  }

  function handleInfo(id, info) {
    if (!currentReq || currentReq.id !== id) return;
    if (analyzing && info && info.bestMove) {
      setHero(info.bestMove, info, currentReq.turn);
      setStatus('Menganalisis… depth ' + info.depth, 'loading');
    }
  }

  function handleResult(id, result) {
    if (!currentReq || currentReq.id !== id) return;
    analyzing = false;
    const st = readState();
    if (!st || st.fen !== currentReq.fen) {
      analyzedFen = '';
      lastResult = null;
      return;
    }
    analyzedFen = st.fen;
    lastResult = result;
    if (!result || !result.bestMove) {
      resetHero();
      clearArrow();
      clearSuggestions();
      setStatus('Tidak ada langkah legal (game selesai?)', 'err');
      updatePhase(st);
      return;
    }
    setHero(result.bestMove, result, st.turn);
    updatePhase(st);
    const myTurn = st.turn === st.myColor;
    if (!myTurn) {
      clearArrow();
      setStatus('Menunggu lawan (' + colorName(st.turn) + ')', '');
      return;
    }
    setStatus('Terbaik: ' + result.bestMove + ' • depth ' + result.depth, 'ok');
    const topItems = computeTop3(st.fen, st.turn, result);
    renderTop3(topItems, st.turn);
    renderTop3Arrows(st, topItems);
    const best = topItems && topItems[0] ? topItems[0].move : result.bestMove;
    if (settings.autoPlay && st.fen !== lastAutoMovedFen) scheduleAutoPlay(st, best);
  }

  function handleError(id, err) {
    if (!currentReq || currentReq.id !== id) return;
    analyzing = false;
    const msg = typeof err === 'string' ? err : (err && err.message) || String(err);
    console.warn('[Alds Chess Engine] error:', err);
    setStatus('Error engine: ' + msg, 'err');
  }

  // ---------------------------------------------------------------------------
  // Poll loop
  // ---------------------------------------------------------------------------
  function poll() {
    try {
      if (!document || !document.body) return;
      if (!document.getElementById(PANEL_ID)) buildPanel();
      const st = readState();
      if (!st) {
        if (lastFen) {
          lastFen = '';
          analyzedFen = '';
          lastResult = null;
          lastArrow = null;
          currentReq = null;
          analyzing = false;
          clearSuggestions();
          clearArrow();
          resetHero();
        }
        setStatus('Buka game / papan chess.com…', '');
        updateDebug(null);
        updatePhase(null);
        return;
      }

      if (st.fen !== lastFen) {
        lastFen = st.fen;
        stableSince = Date.now();
        analyzedFen = '';
        lastResult = null;
        currentReq = null;
        analyzing = false;
        clearSuggestions();
        clearArrow();
        resetHero();
        autoPending = false;
        clearTimeout(autoTimer);
        updateTurnBadge(st);
        updateDebug(st);
        updatePhase(st);
        setStatus('Posisi berubah — menunggu papan tenang…', 'loading');
        return;
      }
      if (Date.now() - stableSince < 150) return;

      updateTurnBadge(st);
      updateDebug(st);
      updatePhase(st);

      if (!settings.engineOn) {
        if (!analyzing) {
          clearArrow();
          setStatus('Engine OFF — panel siaga', '');
        }
        return;
      }

      const myTurn = st.turn === st.myColor;
      if (settings.autoPlay && myTurn && lastAutoMovedFen === st.fen && Date.now() - lastMoveAt > 3000) {
        lastAutoMovedFen = '';
      }

      if (!myTurn) {
        if (!analyzing) {
          clearArrow();
          setStatus('Menunggu lawan (' + colorName(st.turn) + ')', '');
        }
        return;
      }

      if (analyzing) return;

      if (analyzedFen === st.fen && lastResult) {
        if (lastResult.bestMove) {
          let items = (topCache && topCache.fen === st.fen) ? topCache.items : null;
          if (!items || !items.length) items = computeTop3(st.fen, st.turn, lastResult);
          renderTop3(items, st.turn);
          renderTop3Arrows(st, items);
          const best = items && items[0] ? items[0].move : lastResult.bestMove;
          if (settings.autoPlay && st.fen !== lastAutoMovedFen && !autoPending) {
            scheduleAutoPlay(st, best);
          }
        }
        return;
      }

      requestAnalysis(st);
    } catch (err) {
      console.warn('[Alds Chess Engine] poll error:', err);
      setStatus('Error: ' + ((err && err.message) || err), 'err');
    }
  }

  function boot() {
    if (window.__ttsChessEngineBooted) return;
    window.__ttsChessEngineBooted = true;
    loadSettings();
    buildPanel();
    setPhase('boot');
    initWorker();
    if (workerBroken && !fallbackEngine && getEngineCtor()) ensureFallbackEngine();
    setInterval(poll, POLL_MS);
    setTimeout(poll, 250);
  }

  if (document.body) boot();
  else document.addEventListener('DOMContentLoaded', boot, { once: true });
})();
