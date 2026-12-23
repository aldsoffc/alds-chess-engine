// Minimal fake-DOM smoke test for chesscom-engine.user.js (run with node)
'use strict';
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const Engine = require('../engine.js');

class ClassList {
  constructor(el) { this.el = el; this.set = new Set(); }
  _sync() { this.set = new Set((this.el._className || '').split(/\s+/).filter(Boolean)); }
  contains(c) { this._sync(); return this.set.has(c); }
  add(c) { this._sync(); this.set.add(c); this.el._className = [...this.set].join(' '); }
  remove(c) { this._sync(); this.set.delete(c); this.el._className = [...this.set].join(' '); }
  toggle(c) { this._sync(); if (this.set.has(c)) { this.remove(c); return false; } this.add(c); return true; }
}

class El {
  constructor(tag, doc) {
    this.tagName = String(tag).toUpperCase();
    this.doc = doc;
    this._id = '';
    this._className = '';
    this.style = {};
    this.children = [];
    this.attributes = {};
    this.listeners = {};
    this._text = '';
    this.value = '';
    this.checked = false;
    this.parentNode = null;
    this._byId = {};
    this._innerHTML = '';
    this.offsetWidth = 310;
    this.offsetHeight = 360;
    this.classList = new ClassList(this);
  }
  get id() { return this._id; }
  set id(v) { this._id = v; if (this.doc) this.doc._els.add(this); }
  get className() { return this._className; }
  set className(v) { this._className = v; }
  get textContent() { return this._text; }
  set textContent(v) { this._text = String(v); }
  set innerHTML(html) {
    this._innerHTML = String(html);
    this._byId = {};
    // Create fake child elements for each id="..." in the HTML.
    const re = /<([a-zA-Z0-9]+)[^>]*\bid="([^"]+)"[^>]*>/g;
    let m;
    while ((m = re.exec(this._innerHTML))) {
      const child = new El(m[1], this.doc);
      child.id = m[2];
      child.parentNode = this;
      this._byId[m[2]] = child;
    }
  }
  get innerHTML() { return this._innerHTML; }
  setAttribute(k, v) { this.attributes[k] = String(v); }
  getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attributes, k) ? this.attributes[k] : null; }
  appendChild(c) { c.parentNode = this; this.children.push(c); return c; }
  remove() {}
  querySelector(sel) {
    if (sel.startsWith('#')) return this._byId[sel.slice(1)] || (this.doc ? this.doc.getElementById(sel.slice(1)) : null);
    return null;
  }
  querySelectorAll() { return []; }
  addEventListener(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); }
  dispatch(type, ev) {
    ev = Object.assign({ preventDefault() {}, stopPropagation() {}, target: this }, ev || {});
    for (const fn of (this.listeners[type] || [])) fn.call(this, ev);
  }
  getBoundingClientRect() {
    if (this === this.doc.body || this.id === 'tts-engine-panel' || this.id === 'tts-engine-style') {
      return { left: 0, top: 0, right: 300, bottom: 300, width: 300, height: 300 };
    }
    return { left: 0, top: 0, right: 800, bottom: 800, width: 800, height: 800 };
  }
}

function makeEnv() {
  const doc = {
    _els: new Set(),
    listeners: {},
    createElement(tag) { const e = new El(tag, doc); doc._els.add(e); return e; },
    createElementNS(ns, tag) { const e = new El(tag, doc); doc._els.add(e); return e; },
    getElementById(id) { for (const e of doc._els) if (e.id === id) return e; return null; },
    querySelectorAll(sel) {
      if (sel.includes('wc-chess-board')) return board ? [board] : [];
      if (sel.includes('wc-chess-move-list')) return [];
      if (sel.includes('.piece')) return board ? board._pieces : [];
      if (sel.includes('.highlight')) return board ? board._highlights : [];
      return [];
    },
    querySelector(sel) {
      if (sel.includes('wc-chess-board')) return board || null;
      return null;
    },
    addEventListener(type, fn) { (doc.listeners[type] = doc.listeners[type] || []).push(fn); }
  };
  doc.documentElement = doc.createElement('html');
  doc.head = doc.createElement('head');
  doc.body = doc.createElement('body');

  let currentFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const moves = [];
  const board = {
    id: 'board-single',
    classList: new ClassList({ _className: '' }),
    _className: '',
    _pieces: [],
    _highlights: [],
    game: {
      getFEN: () => currentFen,
      getPlayingAs: () => 1,
      getOptions: () => ({ flipped: false }),
      move: (mv) => {
        moves.push(mv);
        const e = new Engine();
        e.loadFen(currentFen);
        const legal = e.generateLegalMoves().map(Engine.moveToUci);
        const uci = mv.from + mv.to + (mv.promotion || '');
        if (!legal.includes(uci)) { console.log('TEST: game.move ILLEGAL', uci); return false; }
        e.loadFen(currentFen);
        e.makeMove(Engine.uciToMove(uci));
        currentFen = e.getFen();
        return true;
      }
    },
    getBoundingClientRect: () => ({ left: 20, top: 20, right: 820, bottom: 820, width: 800, height: 800 }),
    getAttribute() { return null; },
    querySelectorAll(sel) {
      if (sel === '.piece') return board._pieces;
      if (sel.includes('highlight')) return board._highlights;
      return [];
    }
  };

  const store = {};
  const localStorage = {
    getItem: k => Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null,
    setItem: (k, v) => { store[k] = String(v); }
  };
  const sandbox = {
    console: console,
    document: doc,
    localStorage: localStorage,
    location: { origin: 'https://www.chess.com', pathname: '/game/live/1', href: 'https://www.chess.com/game/live/1' },
    Blob: global.Blob,
    URL: global.URL,
    setTimeout: global.setTimeout,
    clearTimeout: global.clearTimeout,
    setInterval: global.setInterval,
    clearInterval: global.clearInterval,
    innerWidth: 1440,
    innerHeight: 900,
    addEventListener() {},
    examine() {}
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;
  // deliberately no Worker -> fallback to main thread
  const code = fs.readFileSync(path.join(__dirname, '..', 'chesscom-engine.user.js'), 'utf8');
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox, { filename: 'chesscom-engine.user.js' });
  return {
    sandbox, doc, board, moves, localStorage,
    getFen: () => currentFen,
    setFen: (f) => { currentFen = f; },
    panel: () => doc.getElementById('tts-engine-panel'),
    sleep: (ms) => new Promise(r => setTimeout(r, ms))
  };
}

(async function main() {
  const env = makeEnv();
  await env.sleep(100);
  const panel = env.panel();
  if (!panel) throw new Error('panel not built');
  const best = panel.querySelector('#tts-best');
  const status = panel.querySelector('#tts-status');
  const auto = panel.querySelector('#tts-auto');
  const redo = panel.querySelector('#tts-redo');
  console.log('after boot status:', status.textContent);
  await env.sleep(1800); // first poll + analysis (700ms fallback)
  console.log('analysis hero:', best.textContent, '| status:', status.textContent, '| eval:', panel.querySelector('#tts-eval').textContent);
  const arrow = env.doc.getElementById('tts-engine-arrow');
  console.log('arrow has line:', !!(arrow && arrow.innerHTML.includes('<line')));
  if (!/^[a-h][1-8][a-h][1-8]/.test(best.textContent)) throw new Error('no best move shown: ' + best.textContent);
  if (!arrow || !arrow.innerHTML.includes('<line')) throw new Error('no arrow drawn');

  // Toggle auto-play and force reanalysis; engine should send a legal move.
  auto.checked = true;
  auto.dispatch('change');
  redo.dispatch('click');
  await env.sleep(2200);
  console.log('moves after auto-play:', JSON.stringify(env.moves), '| status:', status.textContent);
  if (env.moves.length !== 1) throw new Error('expected exactly 1 auto move, got ' + env.moves.length);
  console.log('FEN after move:', env.getFen());

  // Wait for next poll: it is now Black's turn, so panel should say waiting.
  await env.sleep(600);
  console.log('status waiting opponent:', status.textContent, '| FEN:', env.getFen());

  // DOM scrape fallback test: set board game removed + mate-in-1 position.
  env.board.game = null;
  const e = new Engine();
  e.loadFen('6k1/5ppp/8/8/8/8/8/R3K3 w Q - 0 1');
  env.board._pieces = [];
  for (let sq = 0; sq < 64; sq++) {
    const p = e.board[sq];
    if (!p) continue;
    const type = ' pnbrqk'[p & 7];
    const color = (p >> 3) === 0 ? 'w' : 'b';
    const file = (sq & 7) + 1, rank = (sq >> 3) + 1;
    env.board._pieces.push({ getAttribute: (k) => k === 'class' ? `piece ${color}${type} square-${file}${rank}` : null });
  }
  // last move highlight: white rook now on a8 (index 56). Use black piece highlight? Just use move count parity: nodes=0 -> white to move correct already.
  env.board._highlights = [];
  env.setFen('6k1/5ppp/8/8/8/8/8/R3K3 w Q - 0 1');
  await env.sleep(1800);
  console.log('DOM fallback hero:', best.textContent, '| status:', status.textContent, '| debug:', panel.querySelector('#tts-debug').textContent);
  if (best.textContent !== 'a1a8') throw new Error('DOM fallback expected a1a8, got ' + best.textContent);
  console.log('ALL SMOKE TESTS PASSED');
  process.exit(0);
})().catch(err => { console.error('SMOKE TEST FAILED:', err); process.exit(1); });
