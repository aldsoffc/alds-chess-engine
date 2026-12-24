// ==UserScript==
// @name         Alds Chess Engine — Chess.com
// @namespace    https://github.com/aldsoffc/alds-chess-engine
// @version      1.1.1
// @description  Engine catur lokal (JavaScript) untuk chess.com: analisis posisi, panah langkah terbaik, dan auto-play.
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

  const DEFAULT_SETTINGS = { autoPlay: false, color: 'auto', movetime: 700, depth: 0 };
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

  let lastAutoMovedFen = '';
  let lastMoveAt = 0;
  let autoPending = false;
  let autoTimer = 0;

  let castleTrack = { key: '', rights: 15, nodes: 0 };
  let el = {};

  // ---------------------------------------------------------------------------
  // Settings / small helpers
  // ---------------------------------------------------------------------------
  function loadSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (raw) {
        const s = JSON.parse(raw);
        settings = Object.assign({}, DEFAULT_SETTINGS, {
          autoPlay: !!s.autoPlay,
          color: s.color === 'white' || s.color === 'black' ? s.color : 'auto',
          movetime: Math.max(100, Math.min(10000, parseInt(s.movetime, 10) || 700)),
          depth: Math.max(0, Math.min(20, parseInt(s.depth, 10) || 0))
        });
      }
    } catch (_) {}
  }

  function saveSettings() {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (_) {}
  }

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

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

  function normalizeColorValue(v) {
    if (v === 1 || v === '1' || v === 'w' || v === 'white' || v === 'WHITE') return 'w';
    if (v === 2 || v === '2' || v === 'b' || v === 'black' || v === 'BLACK') return 'b';
    return null;
  }

  // ---------------------------------------------------------------------------
  // Chess.com DOM / board API access
  // ---------------------------------------------------------------------------
  function findBoard() {
    if (!document || !document.querySelectorAll) return null;
    let best = null, bestArea = 0;
    for (const b of document.querySelectorAll('wc-chess-board, chess-board')) {
      const r = b.getBoundingClientRect();
      if (r.width > 100 && r.height > 100) {
        const area = r.width * r.height;
        if (area > bestArea) { best = b; bestArea = area; }
      }
    }
    if (best) return best;
    for (const b of document.querySelectorAll('#board-single, #board, #board-layout-chessboard, .board')) {
      const r = b.getBoundingClientRect();
      if (r.width > 100 && r.height > 100) {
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

    // Side to move: if the last-move highlight contains a piece, that's the
    // side that just moved, so the other side is to move.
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

    // Castling rights: cards are cleared as soon as the king/rook leaves its
    // original square; reset the tracker when the move list shrinks (new game).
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

    const flipped = getFlipped(board);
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
  // UI
  // ---------------------------------------------------------------------------
  function injectStyles() {
    if (document.getElementById('tts-engine-style')) return;
    const style = document.createElement('style');
    style.id = 'tts-engine-style';
    style.textContent = `
      #${PANEL_ID} {
        position: fixed; right: 16px; bottom: 16px; width: min(310px, calc(100vw - 16px));
        z-index: 2147483646; background: #0d1117; color: #dbe7f3;
        border: 1px solid #263244; border-radius: 14px;
        font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
        font-size: 12px; line-height: 1.4; box-shadow: 0 12px 42px rgba(0,0,0,.6);
        overflow: hidden; user-select: none;
      }
      #${PANEL_ID}.tts-min #tts-body { display: none; }
      #${PANEL_ID} #tts-rh { position: absolute; top: 0; left: 0; right: 0; height: 6px; cursor: ns-resize; z-index: 5; touch-action: none; }
      #${PANEL_ID} #tts-rh:hover { background: rgba(29,155,240,.18); }
      #${PANEL_ID} #tts-rv { position: absolute; right: 0; top: 0; bottom: 0; width: 6px; cursor: ew-resize; z-index: 5; touch-action: none; }
      #${PANEL_ID} #tts-rv:hover { background: rgba(29,155,240,.18); }
      #${PANEL_ID}.tts-min { height: auto !important; }
      #${PANEL_ID}.tts-min #tts-rh, #${PANEL_ID}.tts-min #tts-rv { display: none; }
      #tts-head {
        display: flex; align-items: center; justify-content: space-between;
        padding: 10px 12px; background: #131c29; cursor: move;
        border-bottom: 1px solid #1e2b3d;
        touch-action: none; -webkit-user-select: none; user-select: none;
        -webkit-tap-highlight-color: transparent;
      }
      #tts-head .tts-title { display: flex; align-items: center; gap: 8px; font-weight: 700; letter-spacing: .3px; }
      #tts-head .tts-logo {
        width: 22px; height: 22px; display: grid; place-items: center;
        border-radius: 6px; background: linear-gradient(135deg, #1d9bf0, #19c37d);
        color: #06121c; font-size: 15px; font-weight: 900;
      }
      #tts-min {
        width: 24px; height: 24px; border-radius: 6px; border: 1px solid #2b3a50;
        background: transparent; color: #8ea5c0; cursor: pointer; line-height: 1;
      }
      #tts-min:hover { background: #233247; color: #fff; }
      #tts-body { padding: 10px 12px 12px; }
      .tts-status { display: flex; align-items: center; gap: 7px; min-height: 18px; color: #8ea5c0; margin-bottom: 9px; }
      #tts-dot { width: 8px; height: 8px; border-radius: 50%; background: #51647d; flex: 0 0 auto; }
      #tts-dot.ok { background: #19c37d; box-shadow: 0 0 7px #19c37d; }
      #tts-dot.loading { background: #f0b429; animation: tts-blink .8s infinite; }
      #tts-dot.err { background: #ff4d5e; }
      @keyframes tts-blink { 0%,100% { opacity: .3; } 50% { opacity: 1; } }
      .tts-hero { background: #111a27; border: 1px solid #1f2e42; border-radius: 10px; padding: 10px 12px; margin-bottom: 10px; }
      .tts-hero .tts-label { display: flex; justify-content: space-between; align-items: center; color: #6f85a0; font-size: 10px; text-transform: uppercase; letter-spacing: .8px; margin-bottom: 3px; }
      #tts-turn-badge { font-size: 10px; padding: 2px 7px; border-radius: 12px; background: #2a3a50; color: #cfe0f5; letter-spacing: 0; text-transform: none; }
      #tts-best { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 27px; font-weight: 800; color: #22e584; letter-spacing: 1px; min-height: 33px; }
      #tts-best.tts-wait { color: #6f85a0; font-size: 20px; font-weight: 600; }
      .tts-meta { display: flex; justify-content: space-between; color: #8ea5c0; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11px; margin-top: 3px; }
      .tts-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 7px 10px; margin-bottom: 9px; }
      .tts-grid label { display: flex; flex-direction: column; gap: 3px; color: #8ea5c0; font-size: 10px; text-transform: uppercase; letter-spacing: .5px; }
      .tts-grid label.tts-check { flex-direction: row; align-items: center; gap: 6px; text-transform: none; font-size: 12px; letter-spacing: 0; color: #dbe7f3; grid-column: span 1; }
      .tts-grid input[type="checkbox"] { accent-color: #19c37d; width: 15px; height: 15px; cursor: pointer; }
      .tts-grid input[type="number"], .tts-grid select {
        width: 100%; box-sizing: border-box; background: #0a1018; color: #dbe7f3;
        border: 1px solid #26364c; border-radius: 6px; padding: 5px 7px; font-size: 12px; outline: none;
      }
      .tts-grid input[type="number"]:focus, .tts-grid select:focus { border-color: #1d9bf0; }
      .tts-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; border-top: 1px solid #1b2839; padding-top: 8px; }
      #tts-top3 { padding: 0 12px 12px; font-size: 11px; color: #8ea5c0; }
      #tts-top3 .tts-top3-title { color: #6f85a0; text-transform: uppercase; letter-spacing: .8px; font-size: 10px; margin-bottom: 3px; }
      #tts-top3 .tts-top3-item { padding: 1px 0; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
      #tts-redo { background: #17283c; color: #b8d4f1; border: 1px solid #2a425d; border-radius: 7px; padding: 5px 9px; font-size: 11px; cursor: pointer; }
      #tts-redo:hover { background: #203a56; color: #fff; }
      #tts-debug { color: #5d7290; font-size: 10px; text-align: right; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      #${ARROW_ID} { position: fixed; pointer-events: none; z-index: 2147483640; overflow: visible; }
      @media (max-width: 560px) {
        #${PANEL_ID} { right: 8px; bottom: 8px; }
        #tts-head { padding: 9px 10px; }
        #tts-body { padding: 9px 10px 10px; }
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
      <div id="tts-head">
        <div class="tts-title"><span class="tts-logo">♞</span><span>Alds Chess Engine</span></div>
        <button id="tts-min" title="Minimize / expand">–</button>
      </div>
      <div id="tts-body">
        <div class="tts-status"><span id="tts-dot"></span><span id="tts-status">Memuat engine…</span></div>
        <div class="tts-hero">
          <div class="tts-label"><span>Langkah terbaik</span><span id="tts-turn-badge">–</span></div>
          <div id="tts-best" class="tts-wait">–</div>
          <div class="tts-meta"><span id="tts-eval">eval –</span><span id="tts-depth">depth –</span></div>
        </div>
        <div id="tts-top3"></div>
        <div class="tts-grid">
          <label class="tts-check"><input type="checkbox" id="tts-auto"> Auto-play</label>
          <label>Warna <select id="tts-color">
            <option value="auto">Auto</option>
            <option value="white">Putih</option>
            <option value="black">Hitam</option>
          </select></label>
          <label>Waktu pikir (ms) <input type="number" id="tts-time" min="100" max="10000" step="100"></label>
          <label>Depth (0 = waktu) <input type="number" id="tts-depth-in" min="0" max="20" step="1"></label>
        </div>
        <div class="tts-foot">
          <button id="tts-redo">Analisis ulang</button>
          <span id="tts-debug">—</span>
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
      depthIn: panel.querySelector('#tts-depth-in'),
      redo: panel.querySelector('#tts-redo'),
      debug: panel.querySelector('#tts-debug'),
      min: panel.querySelector('#tts-min'),
      head: panel.querySelector('#tts-head'),
      top3: panel.querySelector('#tts-top3')
    };

    el.auto.checked = settings.autoPlay;
    el.color.value = settings.color;
    el.time.value = settings.movetime;
    el.depthIn.value = settings.depth;

    // Di layar HP (sempit), mulai dalam keadaan minimize biar papan nggak ketutupan.
    if (window.innerWidth < 560) {
      el.panel.classList.add('tts-min');
      el.min.textContent = '+';
    }

    el.auto.addEventListener('change', function () {
      settings.autoPlay = this.checked;
      saveSettings();
    });
    el.color.addEventListener('change', function () {
      settings.color = this.value;
      saveSettings();
      resetAnalysis();
    });
    el.time.addEventListener('change', function () {
      settings.movetime = clamp(parseInt(this.value, 10) || 700, 100, 10000);
      this.value = settings.movetime;
      saveSettings();
    });
    el.depthIn.addEventListener('change', function () {
      settings.depth = clamp(parseInt(this.value, 10) || 0, 0, 20);
      this.value = settings.depth;
      saveSettings();
    });
    el.redo.addEventListener('click', function (ev) {
      ev.preventDefault();
      resetAnalysis();
    });
    el.min.addEventListener('click', function (ev) {
      ev.stopPropagation();
      const minimized = el.panel.classList.toggle('tts-min');
      el.min.textContent = minimized ? '+' : '–';
    });

    // Drag via header (mouse + touch/pointer)
    let drag = null;
    function isDragBlocked(target) {
      return !!(target && target.closest && target.closest('button'));
    }
    function dragStart(clientX, clientY) {
      const r = el.panel.getBoundingClientRect();
      drag = { dx: clientX - r.left, dy: clientY - r.top };
      el.panel.style.left = r.left + 'px';
      el.panel.style.top = r.top + 'px';
      el.panel.style.right = 'auto';
      el.panel.style.bottom = 'auto';
    }
    function dragMove(clientX, clientY) {
      if (!drag) return;
      const w = el.panel.offsetWidth, h = el.panel.offsetHeight;
      const left = clamp(clientX - drag.dx, 0, Math.max(0, window.innerWidth - w));
      const top = clamp(clientY - drag.dy, 0, Math.max(0, window.innerHeight - h));
      el.panel.style.left = left + 'px';
      el.panel.style.top = top + 'px';
    }
    function dragEnd() { drag = null; }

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
    const MIN_W = 180, MIN_H = 120;
    let rsz = null;
    function rszStart(clientX, clientY, handle, elHandle, pointerId) {
      const r = el.panel.getBoundingClientRect();
      rsz = {
        handle: handle,
        startW: r.width, startH: r.height,
        startX: clientX, startY: clientY,
        left: r.left, top: r.top, right: r.right, bottom: r.bottom
      };
      // Kunci posisi ke kiri/atas biar nggak loncat antara anchor right/bottom dan left/top.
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
        // Tarik batas atas: sisi bawah tetap, tinggi ikut jari.
        const maxH = Math.max(MIN_H, Math.min(rsz.bottom, window.innerHeight));
        const h = clamp(rsz.startH - dy, MIN_H, maxH);
        el.panel.style.height = h + 'px';
        el.panel.style.top = (rsz.bottom - h) + 'px';
      } else {
        // Tarik batas kanan: sisi kiri tetap, lebar ikut jari.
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

    // Jaga panel tetap di dalam layar kalau HP diputar / ukuran viewport berubah.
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

  function setStatus(text, state) {
    if (!el.status) return;
    if (el.status.textContent !== text) el.status.textContent = text;
    if (el.dot) el.dot.className = state || '';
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
    el.turnBadge.style.background = (st.turn === st.myColor) ? '#14432e' : '#2a3a50';
    el.turnBadge.style.color = (st.turn === st.myColor) ? '#7df5b3' : '#cfe0f5';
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
    clearTimeout(autoTimer);
    clearArrow();
    resetHero();
    setStatus('Siap menganalisis ulang…', '');
  }

  // ---------------------------------------------------------------------------
  // Arrow overlay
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
    const svg = document.getElementById(ARROW_ID);
    if (svg) svg.innerHTML = '';
  }

  function arrowRect(state) {
    if (state && state.board && state.board.getBoundingClientRect) {
      return state.board.getBoundingClientRect();
    }
    return state ? state.rect : null;
  }

  // Build SVG markup for one suggestion arrow.
  // opts: { color, glow, idx }
  function arrowMarkup(uci, state, opts) {
    if (!uci || uci.length < 4 || !state) return null;
    const rect = arrowRect(state);
    if (!rect || rect.width < 40 || rect.height < 40) return null;
    const flipped = state.flipped;
    const a = squareToView(uci.slice(0, 2), flipped);
    const b = squareToView(uci.slice(2, 4), flipped);
    if (!a || !b) return null;
    const sw = rect.width / 8, sh = rect.height / 8;
    const x1 = (a.col + 0.5) * sw, y1 = (a.row + 0.5) * sh;
    let x2 = (b.col + 0.5) * sw, y2 = (b.row + 0.5) * sh;
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    const shorten = Math.min(sw, sh) * 0.28;
    x2 -= (dx / len) * shorten;
    y2 -= (dy / len) * shorten;
    const stroke = Math.max(5, Math.min(sw, sh) * 0.11);
    const color = (opts && opts.color) ? opts.color : '#22e584';
    const markerId = 'tts-arrow-head-' + ((opts && opts.idx) ? opts.idx : 0);
    let out = '<defs>';
    out += '<marker id="' + markerId + '" viewBox="0 0 10 10" refX="8" refY="5" ' +
      'markerWidth="4.2" markerHeight="4.2" orient="auto">' +
      '<path d="M0,0 L10,5 L0,10 z" fill="' + color + '"' +
      ((opts && opts.glow) ? ' filter="url(#tts-glow)"' : '') + '/></marker>';
    if (opts && opts.glow) {
      out += '<filter id="tts-glow"><feGaussianBlur stdDeviation="2.5" result="blur"/>' +
        '<feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter>';
    }
    out += '</defs>';
    let line = '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" ' +
      'stroke="' + color + '" stroke-width="' + stroke + '" stroke-linecap="round" ' +
      'opacity="0.95" marker-end="url(#' + markerId + ')"';
    if (opts && opts.glow) line += ' filter="url(#tts-glow)"';
    line += '/>';
    return out + line;
  }

  function ensureArrowSvg(state) {
    let svg = document.getElementById(ARROW_ID);
    if (!svg) {
      svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.id = ARROW_ID;
      document.body.appendChild(svg);
    }
    const rect = arrowRect(state);
    if (rect && rect.width >= 40 && rect.height >= 40) {
      svg.style.left = rect.left + 'px';
      svg.style.top = rect.top + 'px';
      svg.style.width = rect.width + 'px';
      svg.style.height = rect.height + 'px';
      svg.setAttribute('viewBox', '0 0 ' + rect.width + ' ' + rect.height);
    }
    return svg;
  }

  // Render arrows for the top-3 suggestions:
  // 1st (best) = blue + glowing, 2nd = yellow, 3rd (blunder) = red.
  function renderTop3Arrows(st, items) {
    if (!st || !st.fen) { clearArrow(); return; }
    if (!items || !items.length) items = computeTop3(st.fen, st.turn);
    if (!items || !items.length) { clearArrow(); return; }
    let markup = '';
    for (let i = 0; i < items.length; i++) {
      const color = i === 0 ? '#3b9eff' : (i === 1 ? '#ffd166' : '#ff5a5a');
      const m = arrowMarkup(items[i].move, st, { color: color, glow: i === 0, idx: i });
      if (m) markup += m;
    }
    if (!markup) { clearArrow(); return; }
    const svg = ensureArrowSvg(st);
    svg.innerHTML = markup;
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
    const flipped = getFlipped(board);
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
      if (!settings.autoPlay) return;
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
    const started = Date.now();
    setStatus('Menganalisis (main thread)…', 'loading');
    setTimeout(function () {
      if (!currentReq || currentReq.id !== req.id) return;
      try {
        if (!fallbackEngine) fallbackEngine = new window.ChessEngine({ ttSize: 1 << 18 });
        const result = fallbackEngine.search(req.fen, {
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
  function computeTop3(fen, turn) {
    if (topCache && topCache.fen === fen) return topCache.items;
    try {
      if (!fallbackEngine) fallbackEngine = new window.ChessEngine({ ttSize: 1 << 18 });
      const depth = (settings.depth > 0 ? settings.depth : 4);
      const items = fallbackEngine.topMoves(fen, { depth: depth }, 3) || [];
      topCache = { fen: fen, items: items };
      return items;
    } catch (err) {
      return null;
    }
  }

  function renderTop3(fen, turn) {
    if (!el.top3) return null;
    const box = el.top3;
    box.innerHTML = '';
    if (!fen) return null;
    const items = computeTop3(fen, turn);
    if (items === null) { box.textContent = 'Top3 gagal'; return null; }
    if (!items || !items.length) { box.textContent = 'Tidak ada langkah'; return null; }
    let html = '<div class="tts-top3-title">Top 3</div>';
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      let sc = it.score;
      if (turn === 'b') sc = -sc;
      const v = sc / 100;
      const s = v > 0 ? '+' + v.toFixed(2) : v.toFixed(2);
      html += '<div class="tts-top3-item">' + (i + 1) + '. ' + it.move + ' ' + s + '</div>';
    }
    box.innerHTML = html;
    return items;
  }

  function requestAnalysis(state) {
    const id = ++reqSeq;
    const req = {
      id: id,
      fen: state.fen,
      turn: state.turn,
      myColor: state.myColor,
      movetime: settings.movetime,
      depth: settings.depth
    };
    currentReq = req;
    analyzing = true;
    analyzedFen = '';
    lastResult = null;
    setHero('…', null, state.turn);
    if (el.top3) el.top3.innerHTML = '';
    if (el.best) el.best.className = 'tts-wait';
    setStatus('Menganalisis posisi…', 'loading');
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
      setStatus('Tidak ada langkah legal (game selesai?)', 'err');
      return;
    }
    setHero(result.bestMove, result, st.turn);
    const myTurn = st.turn === st.myColor;
    if (!myTurn) {
      clearArrow();
      setStatus('Menunggu lawan (' + colorName(st.turn) + ')', '');
      return;
    }
    setStatus('Terbaik: ' + result.bestMove + ' • depth ' + result.depth, 'ok');
    const topItems = renderTop3(st.fen, st.turn);
    if (topItems && topItems.length) renderTop3Arrows(st, topItems);
    if (settings.autoPlay && st.fen !== lastAutoMovedFen) scheduleAutoPlay(st, result.bestMove);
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
          if (el.top3) el.top3.innerHTML = '';
          clearArrow();
          resetHero();
        }
        setStatus('Buka game / papan chess.com…', '');
        updateDebug(null);
        return;
      }

      if (st.fen !== lastFen) {
        lastFen = st.fen;
        stableSince = Date.now();
        analyzedFen = '';
        lastResult = null;
        currentReq = null;
        analyzing = false;
        clearArrow();
        resetHero();
        autoPending = false;
        clearTimeout(autoTimer);
        updateTurnBadge(st);
        updateDebug(st);
        setStatus('Posisi berubah — menunggu papan tenang…', 'loading');
        return;
      }
      if (Date.now() - stableSince < 150) return;

      updateTurnBadge(st);
      updateDebug(st);

      const myTurn = st.turn === st.myColor;
      if (settings.autoPlay && myTurn && lastAutoMovedFen === st.fen && Date.now() - lastMoveAt > 3000) {
        // The move call probably didn't take effect; allow another try.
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
          renderTop3Arrows(st);
          if (settings.autoPlay && st.fen !== lastAutoMovedFen && !autoPending) {
            scheduleAutoPlay(st, lastResult.bestMove);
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
    initWorker();
    // Warm up fallback engine if workers are unavailable.
    if (workerBroken && !fallbackEngine && window.ChessEngine) {
      try { fallbackEngine = new window.ChessEngine({ ttSize: 1 << 18 }); } catch (_) {}
    }
    setInterval(poll, POLL_MS);
    setTimeout(poll, 250);
  }

  if (document.body) boot();
  else document.addEventListener('DOMContentLoaded', boot, { once: true });
})();
