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

/* ===== Alds Chess Engine (embedded copy) ===== */
/* Alds Chess Engine — self-contained JavaScript chess engine
 * Works in Node (CommonJS) and browsers/Web Workers (global ChessEngine).
 * Board square index: a1 = 0 ... h8 = 63, file = sq & 7, rank = sq >> 3.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports && typeof window === 'undefined') module.exports = factory();
  else root.ChessEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const WHITE = 0, BLACK = 1;
  const EMPTY = 0;
  const PAWN = 1, KNIGHT = 2, BISHOP = 3, ROOK = 4, QUEEN = 5, KING = 6;

  const MATE = 100000;
  const INF = 1000000;
  const EXACT = 0, LOWER = 1, UPPER = 2;

  const PIECE_VALUE = [0, 100, 320, 330, 500, 900, 0];
  const PROMO_ORDER = [QUEEN, ROOK, BISHOP, KNIGHT];

  // Piece-square tables, indexed [rank 1..8][file a..h], i.e. a1=0 ... h8=63.
  const PST_PAWN = [
    0, 0, 0, 0, 0, 0, 0, 0,
    5, 10, 10, -20, -20, 10, 10, 5,
    5, -5, -10, 0, 0, -10, -5, 5,
    0, 0, 0, 20, 20, 0, 0, 0,
    5, 5, 10, 25, 25, 10, 5, 5,
    10, 10, 20, 30, 30, 20, 10, 10,
    50, 50, 50, 50, 50, 50, 50, 50,
    0, 0, 0, 0, 0, 0, 0, 0
  ];
  const PST_KNIGHT = [
    -50, -40, -30, -30, -30, -30, -40, -50,
    -40, -20, 0, 5, 5, 0, -20, -40,
    -30, 5, 10, 15, 15, 10, 5, -30,
    -30, 0, 15, 20, 20, 15, 0, -30,
    -30, 5, 15, 20, 20, 15, 5, -30,
    -30, 0, 10, 15, 15, 10, 0, -30,
    -40, -20, 0, 0, 0, 0, -20, -40,
    -50, -40, -30, -30, -30, -30, -40, -50
  ];
  const PST_BISHOP = [
    -20, -10, -10, -10, -10, -10, -10, -20,
    -10, 5, 0, 0, 0, 0, 5, -10,
    -10, 10, 10, 10, 10, 10, 10, -10,
    -10, 0, 10, 10, 10, 10, 0, -10,
    -10, 5, 5, 10, 10, 5, 5, -10,
    -10, 0, 5, 10, 10, 5, 0, -10,
    -10, 0, 0, 0, 0, 0, 0, -10,
    -20, -10, -10, -10, -10, -10, -10, -20
  ];
  const PST_ROOK = [
    0, 0, 0, 5, 5, 0, 0, 0,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    5, 10, 10, 10, 10, 10, 10, 5
  ];
  const PST_QUEEN = [
    -20, -10, -10, -5, -5, -10, -10, -20,
    -10, 0, 5, 0, 0, 0, 0, -10,
    -10, 5, 5, 5, 5, 5, 0, -10,
    0, 0, 5, 5, 5, 5, 0, -5,
    -5, 0, 5, 5, 5, 5, 0, -5,
    -10, 0, 5, 5, 5, 5, 0, -10,
    -10, 0, 0, 0, 0, 0, 0, -10,
    -20, -10, -10, -5, -5, -10, -10, -20
  ];
  const PST_KING_MG = [
    20, 30, 10, 0, 0, 10, 30, 20,
    20, 20, 0, 0, 0, 0, 20, 20,
    -10, -20, -20, -20, -20, -20, -20, -10,
    -20, -30, -30, -40, -40, -30, -30, -20,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30
  ];
  const PST_KING_EG = [
    -50, -30, -30, -30, -30, -30, -30, -50,
    -30, -30, 0, 0, 0, 0, -30, -30,
    -30, -10, 20, 30, 30, 20, -10, -30,
    -30, -10, 30, 40, 40, 30, -10, -30,
    -30, -10, 30, 40, 40, 30, -10, -30,
    -30, -10, 20, 30, 30, 20, -10, -30,
    -30, -20, -10, 0, 0, -10, -20, -30,
    -50, -40, -30, -20, -20, -30, -40, -50
  ];
  const PSTS = [null, PST_PAWN, PST_KNIGHT, PST_BISHOP, PST_ROOK, PST_QUEEN, null];

  const KNIGHT_MOVES = [];
  const KING_MOVES = [];
  for (let sq = 0; sq < 64; sq++) {
    const f = sq & 7, r = sq >> 3;
    const kn = [];
    for (const [df, dr] of [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]]) {
      const nf = f + df, nr = r + dr;
      if (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) kn.push(nr * 8 + nf);
    }
    KNIGHT_MOVES.push(kn);
    const km = [];
    for (let df = -1; df <= 1; df++) for (let dr = -1; dr <= 1; dr++) {
      if (!df && !dr) continue;
      const nf = f + df, nr = r + dr;
      if (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) km.push(nr * 8 + nf);
    }
    KING_MOVES.push(km);
  }

  const BISHOP_DIRS = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  const ROOK_DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const QUEEN_DIRS = BISHOP_DIRS.concat(ROOK_DIRS);

  function sqName(sq) {
    return String.fromCharCode(97 + (sq & 7)) + ((sq >> 3) + 1);
  }
  function parseSq(s) {
    return (s.charCodeAt(1) - 49) * 8 + (s.charCodeAt(0) - 97);
  }
  function encodeMove(from, to, promo) {
    return from | (to << 6) | ((promo || 0) << 12);
  }
  function moveFrom(m) { return m & 63; }
  function moveTo(m) { return (m >> 6) & 63; }
  function movePromo(m) { return (m >> 12) & 7; }
  function moveToUci(m) {
    const p = movePromo(m);
    return sqName(moveFrom(m)) + sqName(moveTo(m)) + (p ? 'nbrq'[p - 2] : '');
  }
  function uciToMove(uci) {
    const from = parseSq(uci.slice(0, 2));
    const to = parseSq(uci.slice(2, 4));
    let promo = 0;
    if (uci.length > 4) promo = { n: KNIGHT, b: BISHOP, r: ROOK, q: QUEEN }[uci[4].toLowerCase()] || 0;
    return encodeMove(from, to, promo);
  }

  class ChessEngine {
    constructor(opts = {}) {
      this.board = new Int8Array(64);
      this.side = WHITE;
      this.castling = 0;
      this.ep = -1;
      this.half = 0;
      this.full = 1;
      this.kingPos = [4, 60];
      this.undoStack = [];
      this.posHistory = [];

      this.hashLo = 0;
      this.hashHi = 0;
      this._initZobrist();

      const ttSize = opts.ttSize || (1 << 19);
      this.ttSize = ttSize;
      this.ttMask = ttSize - 1;
      this.ttKey = new Int32Array(ttSize);
      this.ttScore = new Int32Array(ttSize);
      this.ttDepth = new Int8Array(ttSize);
      this.ttFlag = new Uint8Array(ttSize);
      this.ttMove = new Int32Array(ttSize);
      this.ttUsed = new Uint8Array(ttSize);

      this.killers = new Int32Array(64 * 2);
      this.history = new Int32Array(15 * 64 * 64);

      this.nodes = 0;
      this.deadline = Infinity;
      this.stopped = false;
      this.maxDepthReached = 0;
      this.onInfo = null;
    }

    _initZobrist() {
      let s = 0x9e3779b9 | 0;
      const rnd = () => {
        s ^= s << 13; s |= 0;
        s ^= s >>> 17;
        s ^= s << 5; s |= 0;
        return s | 0;
      };
      const n = (count) => {
        const a = new Int32Array(count), b = new Int32Array(count);
        for (let i = 0; i < count; i++) { a[i] = rnd(); b[i] = rnd(); }
        return [a, b];
      };
      [this.zPieceLo, this.zPieceHi] = n(15 * 64);
      [this.zCastleLo, this.zCastleHi] = n(16);
      [this.zEpLo, this.zEpHi] = n(65);
      // make index 0 of castling/ep effectively zero
      this.zCastleLo[0] = 0; this.zCastleHi[0] = 0;
      this.zEpLo[0] = 0; this.zEpHi[0] = 0;
      this.zSideLo = rnd();
      this.zSideHi = rnd();
    }

    clearTT() {
      this.ttUsed.fill(0);
      this.ttKey.fill(0);
      this.ttMove.fill(0);
    }

    reset() {
      this.board.fill(0);
      this.board[0] = ROOK; this.board[1] = KNIGHT; this.board[2] = BISHOP;
      this.board[3] = QUEEN; this.board[4] = KING; this.board[5] = BISHOP;
      this.board[6] = KNIGHT; this.board[7] = ROOK;
      for (let i = 8; i < 16; i++) { this.board[i] = PAWN; this.board[i + 40] = PAWN + 8; }
      this.board[56] = ROOK + 8; this.board[57] = KNIGHT + 8; this.board[58] = BISHOP + 8;
      this.board[59] = QUEEN + 8; this.board[60] = KING + 8; this.board[61] = BISHOP + 8;
      this.board[62] = KNIGHT + 8; this.board[63] = ROOK + 8;
      this.side = WHITE; this.castling = 15; this.ep = -1; this.half = 0; this.full = 1;
      this.kingPos = [4, 60];
      this.undoStack.length = 0;
      this._recomputeHash();
      this.posHistory = [this.hashHi];
    }

    _recomputeHash() {
      let lo = 0, hi = 0;
      for (let sq = 0; sq < 64; sq++) {
        const p = this.board[sq];
        if (p) { lo ^= this.zPieceLo[p * 64 + sq]; hi ^= this.zPieceHi[p * 64 + sq]; }
      }
      if (this.side === BLACK) { lo ^= this.zSideLo; hi ^= this.zSideHi; }
      lo ^= this.zCastleLo[this.castling]; hi ^= this.zCastleHi[this.castling];
      if (this.ep >= 0) { lo ^= this.zEpLo[this.ep + 1]; hi ^= this.zEpHi[this.ep + 1]; }
      this.hashLo = lo; this.hashHi = hi;
    }

    loadFen(fen) {
      if (typeof fen !== 'string') throw new Error('Invalid FEN');
      const parts = fen.trim().split(/\s+/);
      if (parts.length < 4) throw new Error('Invalid FEN');
      this.board.fill(0);
      const ranks = parts[0].split('/');
      if (ranks.length !== 8) throw new Error('Invalid FEN board');
      for (let r = 0; r < 8; r++) {
        let f = 0;
        const row = ranks[r];
        for (let i = 0; i < row.length; i++) {
          const c = row[i];
          if (c >= '1' && c <= '8') { f += +c; continue; }
          if (f > 7) throw new Error('Invalid FEN rank');
          let p = 0;
          switch (c.toLowerCase()) {
            case 'p': p = PAWN; break;
            case 'n': p = KNIGHT; break;
            case 'b': p = BISHOP; break;
            case 'r': p = ROOK; break;
            case 'q': p = QUEEN; break;
            case 'k': p = KING; break;
            default: throw new Error('Invalid FEN piece');
          }
          if (c === c.toLowerCase()) p += 8;
          this.board[(7 - r) * 8 + f] = p;
          f++;
        }
        if (f !== 8) throw new Error('Invalid FEN row');
      }
      this.side = parts[1] === 'b' ? BLACK : WHITE;
      this.castling = 0;
      if (parts[2] !== '-') {
        if (parts[2].includes('K')) this.castling |= 1;
        if (parts[2].includes('Q')) this.castling |= 2;
        if (parts[2].includes('k')) this.castling |= 4;
        if (parts[2].includes('q')) this.castling |= 8;
      }
      this.ep = -1;
      if (parts[3] !== '-') this.ep = parseSq(parts[3]);
      this.half = parts[4] !== undefined ? parseInt(parts[4], 10) || 0 : 0;
      this.full = parts[5] !== undefined ? parseInt(parts[5], 10) || 1 : 1;
      this.kingPos = [-1, -1];
      for (let sq = 0; sq < 64; sq++) {
        const p = this.board[sq];
        if ((p & 7) === KING) this.kingPos[p >> 3] = sq;
      }
      this.undoStack.length = 0;
      this._recomputeHash();
      this.posHistory = [this.hashHi];
    }

    getFen() {
      let out = '';
      for (let r = 7; r >= 0; r--) {
        let empty = 0;
        for (let f = 0; f < 8; f++) {
          const p = this.board[r * 8 + f];
          if (!p) { empty++; continue; }
          if (empty) { out += empty; empty = 0; }
          const chars = '.pnbrqk';
          let ch = chars[p & 7];
          if ((p >> 3) === WHITE) ch = ch.toUpperCase();
          out += ch;
        }
        if (empty) out += empty;
        if (r) out += '/';
      }
      let cast = '';
      if (this.castling & 1) cast += 'K';
      if (this.castling & 2) cast += 'Q';
      if (this.castling & 4) cast += 'k';
      if (this.castling & 8) cast += 'q';
      return out + ' ' + (this.side === WHITE ? 'w' : 'b') + ' ' + (cast || '-') +
        ' ' + (this.ep >= 0 ? sqName(this.ep) : '-') + ' ' + this.half + ' ' + this.full;
    }

    isAttacked(sq, by) {
      const b = this.board;
      const f = sq & 7;
      // pawns
      if (by === WHITE) {
        if (f > 0 && sq >= 9 && b[sq - 9] === PAWN) return true;
        if (f < 7 && sq >= 7 && b[sq - 7] === PAWN) return true;
      } else {
        if (f < 7 && sq + 9 < 64 && b[sq + 9] === PAWN + 8) return true;
        if (f > 0 && sq + 7 < 64 && b[sq + 7] === PAWN + 8) return true;
      }
      // knights
      const kn = KNIGHT_MOVES[sq];
      const knP = (by << 3) | KNIGHT;
      for (let i = 0; i < kn.length; i++) if (b[kn[i]] === knP) return true;
      // king
      const km = KING_MOVES[sq];
      const kP = (by << 3) | KING;
      for (let i = 0; i < km.length; i++) if (b[km[i]] === kP) return true;
      // sliders
      const rq = (by << 3) | ROOK, qq = (by << 3) | QUEEN, bq = (by << 3) | BISHOP;
      for (let d = 0; d < 4; d++) {
        const df = ROOK_DIRS[d][0], dr = ROOK_DIRS[d][1];
        let ff = f + df, rr = (sq >> 3) + dr;
        while (ff >= 0 && ff < 8 && rr >= 0 && rr < 8) {
          const p = b[rr * 8 + ff];
          if (p) {
            if (p === rq || p === qq) return true;
            break;
          }
          ff += df; rr += dr;
        }
      }
      for (let d = 0; d < 4; d++) {
        const df = BISHOP_DIRS[d][0], dr = BISHOP_DIRS[d][1];
        let ff = f + df, rr = (sq >> 3) + dr;
        while (ff >= 0 && ff < 8 && rr >= 0 && rr < 8) {
          const p = b[rr * 8 + ff];
          if (p) {
            if (p === bq || p === qq) return true;
            break;
          }
          ff += df; rr += dr;
        }
      }
      return false;
    }

    inCheck(color) {
      return this.isAttacked(this.kingPos[color], color ^ 1);
    }

    generatePseudoMoves() {
      const moves = [];
      const b = this.board;
      const us = this.side;
      const opp = us ^ 1;
      const dir = us === WHITE ? 8 : -8;
      const startRank = us === WHITE ? 1 : 6;
      const promoRank = us === WHITE ? 7 : 0;

      for (let sq = 0; sq < 64; sq++) {
        const piece = b[sq];
        if (!piece || (piece >> 3) !== us) continue;
        const type = piece & 7;
        const f = sq & 7, r = sq >> 3;

        if (type === PAWN) {
          const one = sq + dir;
          if (one >= 0 && one < 64 && b[one] === 0) {
            if ((one >> 3) === promoRank) {
              for (let i = 0; i < 4; i++) moves.push(encodeMove(sq, one, PROMO_ORDER[i]));
            } else {
              moves.push(encodeMove(sq, one, 0));
              if (r === startRank) {
                const two = sq + dir * 2;
                if (b[two] === 0) moves.push(encodeMove(sq, two, 0));
              }
            }
          }
          for (let df = -1; df <= 1; df += 2) {
            const nf = f + df;
            if (nf < 0 || nf > 7) continue;
            const to = sq + dir + df;
            if (to < 0 || to >= 64) continue;
            const target = b[to];
            if (target && (target >> 3) === opp) {
              if ((to >> 3) === promoRank) {
                for (let i = 0; i < 4; i++) moves.push(encodeMove(sq, to, PROMO_ORDER[i]));
              } else moves.push(encodeMove(sq, to, 0));
            } else if (to === this.ep && target === 0) {
              moves.push(encodeMove(sq, to, 0));
            }
          }
        } else if (type === KNIGHT) {
          const list = KNIGHT_MOVES[sq];
          for (let i = 0; i < list.length; i++) {
            const to = list[i], t = b[to];
            if (!t || (t >> 3) === opp) moves.push(encodeMove(sq, to, 0));
          }
        } else if (type === BISHOP || type === ROOK || type === QUEEN) {
          const dirs = type === BISHOP ? BISHOP_DIRS : type === ROOK ? ROOK_DIRS : QUEEN_DIRS;
          for (let d = 0; d < dirs.length; d++) {
            let ff = f + dirs[d][0], rr = r + dirs[d][1];
            while (ff >= 0 && ff < 8 && rr >= 0 && rr < 8) {
              const to = rr * 8 + ff, t = b[to];
              if (!t) moves.push(encodeMove(sq, to, 0));
              else {
                if ((t >> 3) === opp) moves.push(encodeMove(sq, to, 0));
                break;
              }
              ff += dirs[d][0]; rr += dirs[d][1];
            }
          }
        } else if (type === KING) {
          const list = KING_MOVES[sq];
          for (let i = 0; i < list.length; i++) {
            const to = list[i], t = b[to];
            if (!t || (t >> 3) === opp) moves.push(encodeMove(sq, to, 0));
          }
          // castling
          if (us === WHITE && sq === 4) {
            if ((this.castling & 1) && b[5] === 0 && b[6] === 0 && b[7] === ROOK &&
                !this.isAttacked(4, BLACK) && !this.isAttacked(5, BLACK) && !this.isAttacked(6, BLACK)) {
              moves.push(encodeMove(4, 6, 0));
            }
            if ((this.castling & 2) && b[3] === 0 && b[2] === 0 && b[1] === 0 && b[0] === ROOK &&
                !this.isAttacked(4, BLACK) && !this.isAttacked(3, BLACK) && !this.isAttacked(2, BLACK)) {
              moves.push(encodeMove(4, 2, 0));
            }
          } else if (us === BLACK && sq === 60) {
            if ((this.castling & 4) && b[61] === 0 && b[62] === 0 && b[63] === ROOK + 8 &&
                !this.isAttacked(60, WHITE) && !this.isAttacked(61, WHITE) && !this.isAttacked(62, WHITE)) {
              moves.push(encodeMove(60, 62, 0));
            }
            if ((this.castling & 8) && b[59] === 0 && b[58] === 0 && b[57] === 0 && b[56] === ROOK + 8 &&
                !this.isAttacked(60, WHITE) && !this.isAttacked(59, WHITE) && !this.isAttacked(58, WHITE)) {
              moves.push(encodeMove(60, 58, 0));
            }
          }
        }
      }
      return moves;
    }

    generateLegalMoves() {
      const pseudo = this.generatePseudoMoves();
      const legal = [];
      const us = this.side;
      for (let i = 0; i < pseudo.length; i++) {
        const m = pseudo[i];
        this.makeMove(m);
        if (!this.isAttacked(this.kingPos[us], us ^ 1)) legal.push(m);
        this.unmakeMove();
      }
      return legal;
    }

    makeMove(move) {
      const from = move & 63, to = (move >> 6) & 63;
      let promo = (move >> 12) & 7;
      const b = this.board;
      const us = this.side;
      const piece = b[from];
      const type = piece & 7;

      const u = {
        move,
        captured: 0, capturedSq: -1,
        castling: this.castling, ep: this.ep, half: this.half, full: this.full,
        hashLo: this.hashLo, hashHi: this.hashHi,
        k0: this.kingPos[0], k1: this.kingPos[1],
        movedPiece: piece
      };
      this.undoStack.push(u);

      let lo = this.hashLo, hi = this.hashHi;
      lo ^= this.zPieceLo[piece * 64 + from]; hi ^= this.zPieceHi[piece * 64 + from];
      lo ^= this.zCastleLo[this.castling]; hi ^= this.zCastleHi[this.castling];
      if (this.ep >= 0) { lo ^= this.zEpLo[this.ep + 1]; hi ^= this.zEpHi[this.ep + 1]; }

      let captured = b[to];
      let capturedSq = to;
      if (type === PAWN && to === this.ep && (from & 7) !== (to & 7) && captured === 0) {
        capturedSq = to + (us === WHITE ? -8 : 8);
        captured = b[capturedSq];
      }
      if (captured) {
        b[capturedSq] = 0;
        lo ^= this.zPieceLo[captured * 64 + capturedSq]; hi ^= this.zPieceHi[captured * 64 + capturedSq];
      }
      u.captured = captured;
      u.capturedSq = capturedSq;

      b[from] = 0;
      if (type === PAWN && ((us === WHITE && (to >> 3) === 7) || (us === BLACK && (to >> 3) === 0))) {
        if (!promo || promo < KNIGHT || promo > QUEEN) promo = QUEEN;
      } else promo = 0;
      const placed = promo ? ((us << 3) | promo) : piece;
      b[to] = placed;
      lo ^= this.zPieceLo[placed * 64 + to]; hi ^= this.zPieceHi[placed * 64 + to];

      if (type === KING) this.kingPos[us] = to;

      // castling rook move
      if (type === KING && Math.abs(to - from) === 2) {
        let rf, rt;
        if (to === 6) { rf = 7; rt = 5; }
        else if (to === 2) { rf = 0; rt = 3; }
        else if (to === 62) { rf = 63; rt = 61; }
        else { rf = 56; rt = 59; }
        const rook = b[rf];
        b[rf] = 0; b[rt] = rook;
        lo ^= this.zPieceLo[rook * 64 + rf]; hi ^= this.zPieceHi[rook * 64 + rf];
        lo ^= this.zPieceLo[rook * 64 + rt]; hi ^= this.zPieceHi[rook * 64 + rt];
      }

      // castling rights
      let rights = this.castling;
      if (type === KING) rights &= us === WHITE ? ~3 : ~12;
      if (from === 7 || to === 7) rights &= ~1;
      if (from === 0 || to === 0) rights &= ~2;
      if (from === 63 || to === 63) rights &= ~4;
      if (from === 56 || to === 56) rights &= ~8;
      this.castling = rights;

      // en passant square
      this.ep = -1;
      if (type === PAWN && Math.abs(to - from) === 16) this.ep = (from + to) >> 1;

      if (type === PAWN || captured) this.half = 0; else this.half++;
      if (us === BLACK) this.full++;
      this.side = us ^ 1;

      lo ^= this.zSideLo; hi ^= this.zSideHi;
      lo ^= this.zCastleLo[this.castling]; hi ^= this.zCastleHi[this.castling];
      if (this.ep >= 0) { lo ^= this.zEpLo[this.ep + 1]; hi ^= this.zEpHi[this.ep + 1]; }
      this.hashLo = lo; this.hashHi = hi;
      this.posHistory.push(hi);
    }

    unmakeMove() {
      const u = this.undoStack.pop();
      this.posHistory.pop();
      const move = u.move;
      const from = move & 63, to = (move >> 6) & 63;
      const b = this.board;
      const us = this.side ^ 1;

      const placed = b[to];
      const type = placed & 7;
      if (type === KING && Math.abs(to - from) === 2) {
        let rf, rt;
        if (to === 6) { rf = 7; rt = 5; }
        else if (to === 2) { rf = 0; rt = 3; }
        else if (to === 62) { rf = 63; rt = 61; }
        else { rf = 56; rt = 59; }
        b[rt] = 0;
        b[rf] = (us << 3) | ROOK;
      }
      b[to] = 0;
      if (u.captured) b[u.capturedSq] = u.captured;
      b[from] = u.movedPiece;

      this.side = us;
      this.castling = u.castling;
      this.ep = u.ep;
      this.half = u.half;
      this.full = u.full;
      this.hashLo = u.hashLo; this.hashHi = u.hashHi;
      this.kingPos[0] = u.k0; this.kingPos[1] = u.k1;
    }

    _make(move) {
      this.makeMove(move);
    }
    _unmake() { this.unmakeMove(); }

    isRepetition() {
      const h = this.hashHi;
      const hist = this.posHistory;
      for (let i = hist.length - 2; i >= 0; i--) {
        if (hist[i] === h) return true;
      }
      return false;
    }

    evaluate() {
      const b = this.board;
      let score = 0;
      let npMaterial = 0;
      let wb = 0, bb = 0;
      let wNonPawn = 0, bNonPawn = 0;

      for (let sq = 0; sq < 64; sq++) {
        const p = b[sq];
        if (!p) continue;
        const type = p & 7;
        if (type === KING) continue;
        const color = p >> 3;
        const val = PIECE_VALUE[type];
        const idx = color === WHITE ? sq : sq ^ 56;
        const pst = PSTS[type][idx];
        if (color === WHITE) score += val + pst; else score -= val + pst;
        if (type !== PAWN) {
          npMaterial += val;
          if (color === WHITE) wNonPawn += val; else bNonPawn += val;
        }
        if (type === BISHOP) { if (color === WHITE) wb++; else bb++; }
      }
      if (wb >= 2) score += 30;
      if (bb >= 2) score -= 30;
      if (wNonPawn > bNonPawn + 150) score += 12; // tiny initiative bonus
      if (bNonPawn > wNonPawn + 150) score -= 12;

      const endgame = npMaterial <= 1300;
      const kingTable = endgame ? PST_KING_EG : PST_KING_MG;
      const wk = this.kingPos[WHITE], bk = this.kingPos[BLACK];
      if (wk >= 0) score += kingTable[wk];
      if (bk >= 0) score -= kingTable[bk ^ 56];

      return this.side === WHITE ? score : -score;
    }

    _timeUp() {
      return Date.now() >= this.deadline;
    }

    _orderMoves(moves, ttMove, ply) {
      const b = this.board;
      const scored = new Array(moves.length);
      const k1 = this.killers[ply * 2], k2 = this.killers[ply * 2 + 1];
      for (let i = 0; i < moves.length; i++) {
        const m = moves[i];
        let s;
        if (m === ttMove) s = 10000000;
        else {
          const from = m & 63, to = (m >> 6) & 63, promo = (m >> 12) & 7;
          const piece = b[from];
          let captured = b[to];
          if (!captured && (piece & 7) === PAWN && to === this.ep && (from & 7) !== (to & 7)) {
            captured = (this.side ^ 1) << 3 | PAWN;
          }
          if (promo) s = 9000000 + promo;
          else if (captured) s = 1000000 + PIECE_VALUE[captured & 7] * 10 - PIECE_VALUE[piece & 7];
          else if (m === k1) s = 800000;
          else if (m === k2) s = 700000;
          else {
            const h = this.history[(piece & 7) * 4096 + from * 64 + to];
            s = Math.min(h, 500000);
          }
        }
        scored[i] = [s, m];
      }
      scored.sort((a, b) => b[0] - a[0]);
      for (let i = 0; i < scored.length; i++) moves[i] = scored[i][1];
      return moves;
    }

    quiescence(alpha, beta, ply) {
      if (this.stopped) return 0;
      if ((++this.nodes & 2047) === 0 && this._timeUp()) { this.stopped = true; return 0; }
      if (ply > 70) return this.evaluate();

      const us = this.side;
      const inCheck = this.inCheck(us);
      let bestScore = -INF;
      if (!inCheck) {
        const stand = this.evaluate();
        if (stand >= beta) return stand;
        if (stand > alpha) alpha = stand;
        bestScore = stand;
      }

      const pseudo = this.generatePseudoMoves();
      const moves = [];
      for (let i = 0; i < pseudo.length; i++) {
        const m = pseudo[i];
        if (inCheck) { moves.push(m); continue; }
        const from = m & 63, to = (m >> 6) & 63, promo = (m >> 12) & 7;
        let cap = this.board[to] !== 0;
        if (!cap && (this.board[from] & 7) === PAWN && to === this.ep && (from & 7) !== (to & 7)) cap = true;
        if (cap || promo) moves.push(m);
      }
      // order by victim value
      if (moves.length > 1) {
        const b = this.board;
        const scored = moves.map(m => {
          const from = m & 63, to = (m >> 6) & 63, promo = (m >> 12) & 7;
          const victim = b[to] ? (b[to] & 7) : PAWN;
          const attacker = b[from] ? (b[from] & 7) : PAWN;
          return [(promo ? 1000 : 0) + PIECE_VALUE[victim] * 10 - PIECE_VALUE[attacker], m];
        });
        scored.sort((a, b) => b[0] - a[0]);
        for (let i = 0; i < scored.length; i++) moves[i] = scored[i][1];
      }

      let legal = 0;
      for (let i = 0; i < moves.length; i++) {
        const m = moves[i];
        this._make(m);
        if (this.isAttacked(this.kingPos[us], us ^ 1)) { this._unmake(); continue; }
        legal++;
        const score = -this.quiescence(-beta, -alpha, ply + 1);
        this._unmake();
        if (this.stopped) return 0;
        if (score > bestScore) bestScore = score;
        if (score > alpha) alpha = score;
        if (alpha >= beta) break;
      }
      if (inCheck && legal === 0) return -MATE + ply;
      return bestScore;
    }

    negamax(depth, alpha, beta, ply) {
      if (this.stopped) return 0;
      if ((++this.nodes & 2047) === 0 && this._timeUp()) { this.stopped = true; return 0; }
      if (ply > 0 && this.isRepetition()) return 0;
      if (this.half >= 100) return 0;
      if (depth <= 0) return this.quiescence(alpha, beta, ply);

      const alphaOrig = alpha;
      const idx = this.hashLo & this.ttMask;
      let ttMove = 0;
      if (this.ttUsed[idx] && this.ttKey[idx] === this.hashHi) {
        ttMove = this.ttMove[idx];
        if (this.ttDepth[idx] >= depth) {
          let sc = this.ttScore[idx];
          if (sc > MATE - 1000) sc -= ply;
          else if (sc < -MATE + 1000) sc += ply;
          const flag = this.ttFlag[idx];
          if (flag === EXACT) return sc;
          if (flag === LOWER) {
            if (sc >= beta) return sc;
            if (sc > alpha) alpha = sc;
          } else {
            if (sc <= alpha) return sc;
            if (sc < beta) beta = sc;
          }
          if (alpha >= beta) return sc;
        }
      }

      const us = this.side;
      const moves = this._orderMoves(this.generatePseudoMoves(), ttMove, ply);
      let bestScore = -INF;
      let bestMove = 0;
      let legal = 0;

      for (let i = 0; i < moves.length; i++) {
        const m = moves[i];
        this._make(m);
        if (this.isAttacked(this.kingPos[us], us ^ 1)) { this._unmake(); continue; }
        legal++;
        let score;
        if (legal === 1) {
          score = -this.negamax(depth - 1, -beta, -alpha, ply + 1);
        } else {
          score = -this.negamax(depth - 1, -alpha - 1, -alpha, ply + 1);
          if (!this.stopped && score > alpha && score < beta) {
            score = -this.negamax(depth - 1, -beta, -alpha, ply + 1);
          }
        }
        this._unmake();
        if (this.stopped) return 0;
        if (score > bestScore) {
          bestScore = score;
          bestMove = m;
        }
        if (score > alpha) alpha = score;
        if (alpha >= beta) {
          const from = m & 63, to = (m >> 6) & 63;
          if (this.board[to] === 0) {
            this.killers[ply * 2 + 1] = this.killers[ply * 2];
            this.killers[ply * 2] = m;
            const p = this.board[from];
            const hi = (p & 7) * 4096 + from * 64 + to;
            this.history[hi] = Math.min(500000, this.history[hi] + depth * depth);
          }
          break;
        }
      }

      if (legal === 0) return this.inCheck(us) ? -MATE + ply : 0;

      let flag = EXACT;
      if (bestScore <= alphaOrig) flag = UPPER;
      else if (bestScore >= beta) flag = LOWER;

      let ts = bestScore;
      if (ts > MATE - 1000) ts += ply;
      else if (ts < -MATE + 1000) ts -= ply;

      this.ttUsed[idx] = 1;
      this.ttKey[idx] = this.hashHi;
      this.ttScore[idx] = ts;
      this.ttDepth[idx] = depth;
      this.ttFlag[idx] = flag;
      this.ttMove[idx] = bestMove;
      return bestScore;
    }

    search(fen, opts = {}) {
      this.loadFen(fen);
      const movetime = opts.movetime !== undefined ? opts.movetime : 1000;
      const depthLimit = opts.depth && opts.depth > 0 ? opts.depth : 64;
      this.deadline = movetime > 0 ? Date.now() + movetime : Infinity;
      this.stopped = false;
      this.nodes = 0;
      this.onInfo = opts.onInfo || null;
      this.killers.fill(0);
      this.history.fill(0);
      this.maxDepthReached = 0;
      this.ttUsed.fill(0);

      const start = Date.now();
      const rootMoves = this.generateLegalMoves();
      if (rootMoves.length === 0) {
        const inChk = this.inCheck(this.side);
        return {
          bestMove: null, bestMoveInt: 0,
          score: inChk ? -MATE : 0,
          mate: inChk ? 0 : 0, depth: 0, nodes: this.nodes, time: 0
        };
      }

      this._orderMoves(rootMoves, 0, 0);
      let bestMoveInt = rootMoves[0];
      let bestScore = -INF;
      let completedDepth = 0;

      for (let depth = 1; depth <= depthLimit; depth++) {
        let alpha = -INF, beta = INF;
        let bestThis = 0;
        let bestThisScore = -INF;
        let first = true;
        for (let i = 0; i < rootMoves.length; i++) {
          const m = rootMoves[i];
          this._make(m);
          let score;
          if (first) {
            score = -this.negamax(depth - 1, -beta, -alpha, 1);
          } else {
            score = -this.negamax(depth - 1, -alpha - 1, -alpha, 1);
            if (!this.stopped && score > alpha && score < beta) {
              score = -this.negamax(depth - 1, -beta, -alpha, 1);
            }
          }
          this._unmake();
          if (this.stopped) break;
          first = false;
          if (score > bestThisScore) {
            bestThisScore = score;
            bestThis = m;
          }
          if (score > alpha) alpha = score;
        }
        if (this.stopped) break;
        completedDepth = depth;
        bestMoveInt = bestThis;
        bestScore = bestThisScore;
        this.maxDepthReached = depth;

        // Store root result in TT.
        const idx = this.hashLo & this.ttMask;
        let ts = bestScore;
        if (ts > MATE - 1000) ts += 0;
        else if (ts < -MATE + 1000) ts -= 0;
        this.ttUsed[idx] = 1;
        this.ttKey[idx] = this.hashHi;
        this.ttScore[idx] = ts;
        this.ttDepth[idx] = depth;
        this.ttFlag[idx] = EXACT;
        this.ttMove[idx] = bestMoveInt;

        // Put best move first for next iteration.
        const pos = rootMoves.indexOf(bestMoveInt);
        if (pos > 0) { rootMoves.splice(pos, 1); rootMoves.unshift(bestMoveInt); }

        const uci = moveToUci(bestMoveInt);
        let mate = 0;
        if (bestScore > MATE - 1000) mate = Math.ceil((MATE - bestScore) / 2);
        else if (bestScore < -MATE + 1000) mate = -Math.ceil((MATE + bestScore) / 2);
        const info = {
          depth, score: bestScore, mate, bestMove: uci, bestMoveInt,
          nodes: this.nodes, time: Date.now() - start
        };
        if (this.onInfo) this.onInfo(info);
        if (Math.abs(bestScore) > MATE - 1000) break;
        if (Date.now() >= this.deadline) break;
      }

      let mate = 0;
      if (!completedDepth) bestScore = 0;
      if (bestScore > MATE - 1000) mate = Math.ceil((MATE - bestScore) / 2);
      else if (bestScore < -MATE + 1000) mate = -Math.ceil((MATE + bestScore) / 2);
      return {
        bestMove: moveToUci(bestMoveInt), bestMoveInt,
        score: bestScore, mate, depth: completedDepth,
        nodes: this.nodes, time: Date.now() - start
      };
    }

    perft(depth) {
      if (depth === 0) return 1;
      const moves = this.generatePseudoMoves();
      const us = this.side;
      let nodes = 0;
      for (let i = 0; i < moves.length; i++) {
        const m = moves[i];
        this._make(m);
        if (!this.isAttacked(this.kingPos[us], us ^ 1)) {
          nodes += depth === 1 ? 1 : this.perft(depth - 1);
        }
        this._unmake();
      }
      return nodes;
    }

    // Top-N suggestions: mengembalikan N langkah terbaik (dari N=3 default)
    // dengan skor masing-masing. Skor dihitung dengan search mendalam di depth-1
    // setelah tiap langkah (full window), jadi urutannya benar-benar.
    topMoves(fen, opts = {}, n = 3) {
      this.loadFen(fen);
      this.stopped = false;
      this.deadline = Infinity;
      const depth = (opts && opts.depth && opts.depth > 0) ? opts.depth : 4;
      const rootMoves = this.generateLegalMoves();
      const scored = [];
      for (let i = 0; i < rootMoves.length; i++) {
        const m = rootMoves[i];
        this._make(m);
        let val = 0;
        if (!this.stopped) val = this.negamax(depth - 1, -INF, INF);
        this._unmake();
        if (this.stopped) break;
        scored.push({ move: moveToUci(m), score: -val });
      }
      scored.sort((a, b) => b.score - a.score);
      return scored.slice(0, n);
    }
  }

  ChessEngine.WHITE = WHITE;
  ChessEngine.BLACK = BLACK;
  ChessEngine.MATE = MATE;
  ChessEngine.moveToUci = moveToUci;
  ChessEngine.uciToMove = uciToMove;
  return ChessEngine;
});

/* ===== Engine source string for Web Worker ===== */
const ENGINE_SOURCE = "/* Alds Chess Engine — self-contained JavaScript chess engine\n * Works in Node (CommonJS) and browsers/Web Workers (global ChessEngine).\n * Board square index: a1 = 0 ... h8 = 63, file = sq & 7, rank = sq >> 3.\n */\n(function (root, factory) {\n  if (typeof module === 'object' && module.exports && typeof window === 'undefined') module.exports = factory();\n  else root.ChessEngine = factory();\n})(typeof self !== 'undefined' ? self : this, function () {\n  'use strict';\n\n  const WHITE = 0, BLACK = 1;\n  const EMPTY = 0;\n  const PAWN = 1, KNIGHT = 2, BISHOP = 3, ROOK = 4, QUEEN = 5, KING = 6;\n\n  const MATE = 100000;\n  const INF = 1000000;\n  const EXACT = 0, LOWER = 1, UPPER = 2;\n\n  const PIECE_VALUE = [0, 100, 320, 330, 500, 900, 0];\n  const PROMO_ORDER = [QUEEN, ROOK, BISHOP, KNIGHT];\n\n  // Piece-square tables, indexed [rank 1..8][file a..h], i.e. a1=0 ... h8=63.\n  const PST_PAWN = [\n    0, 0, 0, 0, 0, 0, 0, 0,\n    5, 10, 10, -20, -20, 10, 10, 5,\n    5, -5, -10, 0, 0, -10, -5, 5,\n    0, 0, 0, 20, 20, 0, 0, 0,\n    5, 5, 10, 25, 25, 10, 5, 5,\n    10, 10, 20, 30, 30, 20, 10, 10,\n    50, 50, 50, 50, 50, 50, 50, 50,\n    0, 0, 0, 0, 0, 0, 0, 0\n  ];\n  const PST_KNIGHT = [\n    -50, -40, -30, -30, -30, -30, -40, -50,\n    -40, -20, 0, 5, 5, 0, -20, -40,\n    -30, 5, 10, 15, 15, 10, 5, -30,\n    -30, 0, 15, 20, 20, 15, 0, -30,\n    -30, 5, 15, 20, 20, 15, 5, -30,\n    -30, 0, 10, 15, 15, 10, 0, -30,\n    -40, -20, 0, 0, 0, 0, -20, -40,\n    -50, -40, -30, -30, -30, -30, -40, -50\n  ];\n  const PST_BISHOP = [\n    -20, -10, -10, -10, -10, -10, -10, -20,\n    -10, 5, 0, 0, 0, 0, 5, -10,\n    -10, 10, 10, 10, 10, 10, 10, -10,\n    -10, 0, 10, 10, 10, 10, 0, -10,\n    -10, 5, 5, 10, 10, 5, 5, -10,\n    -10, 0, 5, 10, 10, 5, 0, -10,\n    -10, 0, 0, 0, 0, 0, 0, -10,\n    -20, -10, -10, -10, -10, -10, -10, -20\n  ];\n  const PST_ROOK = [\n    0, 0, 0, 5, 5, 0, 0, 0,\n    -5, 0, 0, 0, 0, 0, 0, -5,\n    -5, 0, 0, 0, 0, 0, 0, -5,\n    -5, 0, 0, 0, 0, 0, 0, -5,\n    -5, 0, 0, 0, 0, 0, 0, -5,\n    -5, 0, 0, 0, 0, 0, 0, -5,\n    -5, 0, 0, 0, 0, 0, 0, -5,\n    5, 10, 10, 10, 10, 10, 10, 5\n  ];\n  const PST_QUEEN = [\n    -20, -10, -10, -5, -5, -10, -10, -20,\n    -10, 0, 5, 0, 0, 0, 0, -10,\n    -10, 5, 5, 5, 5, 5, 0, -10,\n    0, 0, 5, 5, 5, 5, 0, -5,\n    -5, 0, 5, 5, 5, 5, 0, -5,\n    -10, 0, 5, 5, 5, 5, 0, -10,\n    -10, 0, 0, 0, 0, 0, 0, -10,\n    -20, -10, -10, -5, -5, -10, -10, -20\n  ];\n  const PST_KING_MG = [\n    20, 30, 10, 0, 0, 10, 30, 20,\n    20, 20, 0, 0, 0, 0, 20, 20,\n    -10, -20, -20, -20, -20, -20, -20, -10,\n    -20, -30, -30, -40, -40, -30, -30, -20,\n    -30, -40, -40, -50, -50, -40, -40, -30,\n    -30, -40, -40, -50, -50, -40, -40, -30,\n    -30, -40, -40, -50, -50, -40, -40, -30,\n    -30, -40, -40, -50, -50, -40, -40, -30\n  ];\n  const PST_KING_EG = [\n    -50, -30, -30, -30, -30, -30, -30, -50,\n    -30, -30, 0, 0, 0, 0, -30, -30,\n    -30, -10, 20, 30, 30, 20, -10, -30,\n    -30, -10, 30, 40, 40, 30, -10, -30,\n    -30, -10, 30, 40, 40, 30, -10, -30,\n    -30, -10, 20, 30, 30, 20, -10, -30,\n    -30, -20, -10, 0, 0, -10, -20, -30,\n    -50, -40, -30, -20, -20, -30, -40, -50\n  ];\n  const PSTS = [null, PST_PAWN, PST_KNIGHT, PST_BISHOP, PST_ROOK, PST_QUEEN, null];\n\n  const KNIGHT_MOVES = [];\n  const KING_MOVES = [];\n  for (let sq = 0; sq < 64; sq++) {\n    const f = sq & 7, r = sq >> 3;\n    const kn = [];\n    for (const [df, dr] of [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]]) {\n      const nf = f + df, nr = r + dr;\n      if (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) kn.push(nr * 8 + nf);\n    }\n    KNIGHT_MOVES.push(kn);\n    const km = [];\n    for (let df = -1; df <= 1; df++) for (let dr = -1; dr <= 1; dr++) {\n      if (!df && !dr) continue;\n      const nf = f + df, nr = r + dr;\n      if (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) km.push(nr * 8 + nf);\n    }\n    KING_MOVES.push(km);\n  }\n\n  const BISHOP_DIRS = [[1, 1], [1, -1], [-1, 1], [-1, -1]];\n  const ROOK_DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];\n  const QUEEN_DIRS = BISHOP_DIRS.concat(ROOK_DIRS);\n\n  function sqName(sq) {\n    return String.fromCharCode(97 + (sq & 7)) + ((sq >> 3) + 1);\n  }\n  function parseSq(s) {\n    return (s.charCodeAt(1) - 49) * 8 + (s.charCodeAt(0) - 97);\n  }\n  function encodeMove(from, to, promo) {\n    return from | (to << 6) | ((promo || 0) << 12);\n  }\n  function moveFrom(m) { return m & 63; }\n  function moveTo(m) { return (m >> 6) & 63; }\n  function movePromo(m) { return (m >> 12) & 7; }\n  function moveToUci(m) {\n    const p = movePromo(m);\n    return sqName(moveFrom(m)) + sqName(moveTo(m)) + (p ? 'nbrq'[p - 2] : '');\n  }\n  function uciToMove(uci) {\n    const from = parseSq(uci.slice(0, 2));\n    const to = parseSq(uci.slice(2, 4));\n    let promo = 0;\n    if (uci.length > 4) promo = { n: KNIGHT, b: BISHOP, r: ROOK, q: QUEEN }[uci[4].toLowerCase()] || 0;\n    return encodeMove(from, to, promo);\n  }\n\n  class ChessEngine {\n    constructor(opts = {}) {\n      this.board = new Int8Array(64);\n      this.side = WHITE;\n      this.castling = 0;\n      this.ep = -1;\n      this.half = 0;\n      this.full = 1;\n      this.kingPos = [4, 60];\n      this.undoStack = [];\n      this.posHistory = [];\n\n      this.hashLo = 0;\n      this.hashHi = 0;\n      this._initZobrist();\n\n      const ttSize = opts.ttSize || (1 << 19);\n      this.ttSize = ttSize;\n      this.ttMask = ttSize - 1;\n      this.ttKey = new Int32Array(ttSize);\n      this.ttScore = new Int32Array(ttSize);\n      this.ttDepth = new Int8Array(ttSize);\n      this.ttFlag = new Uint8Array(ttSize);\n      this.ttMove = new Int32Array(ttSize);\n      this.ttUsed = new Uint8Array(ttSize);\n\n      this.killers = new Int32Array(64 * 2);\n      this.history = new Int32Array(15 * 64 * 64);\n\n      this.nodes = 0;\n      this.deadline = Infinity;\n      this.stopped = false;\n      this.maxDepthReached = 0;\n      this.onInfo = null;\n    }\n\n    _initZobrist() {\n      let s = 0x9e3779b9 | 0;\n      const rnd = () => {\n        s ^= s << 13; s |= 0;\n        s ^= s >>> 17;\n        s ^= s << 5; s |= 0;\n        return s | 0;\n      };\n      const n = (count) => {\n        const a = new Int32Array(count), b = new Int32Array(count);\n        for (let i = 0; i < count; i++) { a[i] = rnd(); b[i] = rnd(); }\n        return [a, b];\n      };\n      [this.zPieceLo, this.zPieceHi] = n(15 * 64);\n      [this.zCastleLo, this.zCastleHi] = n(16);\n      [this.zEpLo, this.zEpHi] = n(65);\n      // make index 0 of castling/ep effectively zero\n      this.zCastleLo[0] = 0; this.zCastleHi[0] = 0;\n      this.zEpLo[0] = 0; this.zEpHi[0] = 0;\n      this.zSideLo = rnd();\n      this.zSideHi = rnd();\n    }\n\n    clearTT() {\n      this.ttUsed.fill(0);\n      this.ttKey.fill(0);\n      this.ttMove.fill(0);\n    }\n\n    reset() {\n      this.board.fill(0);\n      this.board[0] = ROOK; this.board[1] = KNIGHT; this.board[2] = BISHOP;\n      this.board[3] = QUEEN; this.board[4] = KING; this.board[5] = BISHOP;\n      this.board[6] = KNIGHT; this.board[7] = ROOK;\n      for (let i = 8; i < 16; i++) { this.board[i] = PAWN; this.board[i + 40] = PAWN + 8; }\n      this.board[56] = ROOK + 8; this.board[57] = KNIGHT + 8; this.board[58] = BISHOP + 8;\n      this.board[59] = QUEEN + 8; this.board[60] = KING + 8; this.board[61] = BISHOP + 8;\n      this.board[62] = KNIGHT + 8; this.board[63] = ROOK + 8;\n      this.side = WHITE; this.castling = 15; this.ep = -1; this.half = 0; this.full = 1;\n      this.kingPos = [4, 60];\n      this.undoStack.length = 0;\n      this._recomputeHash();\n      this.posHistory = [this.hashHi];\n    }\n\n    _recomputeHash() {\n      let lo = 0, hi = 0;\n      for (let sq = 0; sq < 64; sq++) {\n        const p = this.board[sq];\n        if (p) { lo ^= this.zPieceLo[p * 64 + sq]; hi ^= this.zPieceHi[p * 64 + sq]; }\n      }\n      if (this.side === BLACK) { lo ^= this.zSideLo; hi ^= this.zSideHi; }\n      lo ^= this.zCastleLo[this.castling]; hi ^= this.zCastleHi[this.castling];\n      if (this.ep >= 0) { lo ^= this.zEpLo[this.ep + 1]; hi ^= this.zEpHi[this.ep + 1]; }\n      this.hashLo = lo; this.hashHi = hi;\n    }\n\n    loadFen(fen) {\n      if (typeof fen !== 'string') throw new Error('Invalid FEN');\n      const parts = fen.trim().split(/\\s+/);\n      if (parts.length < 4) throw new Error('Invalid FEN');\n      this.board.fill(0);\n      const ranks = parts[0].split('/');\n      if (ranks.length !== 8) throw new Error('Invalid FEN board');\n      for (let r = 0; r < 8; r++) {\n        let f = 0;\n        const row = ranks[r];\n        for (let i = 0; i < row.length; i++) {\n          const c = row[i];\n          if (c >= '1' && c <= '8') { f += +c; continue; }\n          if (f > 7) throw new Error('Invalid FEN rank');\n          let p = 0;\n          switch (c.toLowerCase()) {\n            case 'p': p = PAWN; break;\n            case 'n': p = KNIGHT; break;\n            case 'b': p = BISHOP; break;\n            case 'r': p = ROOK; break;\n            case 'q': p = QUEEN; break;\n            case 'k': p = KING; break;\n            default: throw new Error('Invalid FEN piece');\n          }\n          if (c === c.toLowerCase()) p += 8;\n          this.board[(7 - r) * 8 + f] = p;\n          f++;\n        }\n        if (f !== 8) throw new Error('Invalid FEN row');\n      }\n      this.side = parts[1] === 'b' ? BLACK : WHITE;\n      this.castling = 0;\n      if (parts[2] !== '-') {\n        if (parts[2].includes('K')) this.castling |= 1;\n        if (parts[2].includes('Q')) this.castling |= 2;\n        if (parts[2].includes('k')) this.castling |= 4;\n        if (parts[2].includes('q')) this.castling |= 8;\n      }\n      this.ep = -1;\n      if (parts[3] !== '-') this.ep = parseSq(parts[3]);\n      this.half = parts[4] !== undefined ? parseInt(parts[4], 10) || 0 : 0;\n      this.full = parts[5] !== undefined ? parseInt(parts[5], 10) || 1 : 1;\n      this.kingPos = [-1, -1];\n      for (let sq = 0; sq < 64; sq++) {\n        const p = this.board[sq];\n        if ((p & 7) === KING) this.kingPos[p >> 3] = sq;\n      }\n      this.undoStack.length = 0;\n      this._recomputeHash();\n      this.posHistory = [this.hashHi];\n    }\n\n    getFen() {\n      let out = '';\n      for (let r = 7; r >= 0; r--) {\n        let empty = 0;\n        for (let f = 0; f < 8; f++) {\n          const p = this.board[r * 8 + f];\n          if (!p) { empty++; continue; }\n          if (empty) { out += empty; empty = 0; }\n          const chars = '.pnbrqk';\n          let ch = chars[p & 7];\n          if ((p >> 3) === WHITE) ch = ch.toUpperCase();\n          out += ch;\n        }\n        if (empty) out += empty;\n        if (r) out += '/';\n      }\n      let cast = '';\n      if (this.castling & 1) cast += 'K';\n      if (this.castling & 2) cast += 'Q';\n      if (this.castling & 4) cast += 'k';\n      if (this.castling & 8) cast += 'q';\n      return out + ' ' + (this.side === WHITE ? 'w' : 'b') + ' ' + (cast || '-') +\n        ' ' + (this.ep >= 0 ? sqName(this.ep) : '-') + ' ' + this.half + ' ' + this.full;\n    }\n\n    isAttacked(sq, by) {\n      const b = this.board;\n      const f = sq & 7;\n      // pawns\n      if (by === WHITE) {\n        if (f > 0 && sq >= 9 && b[sq - 9] === PAWN) return true;\n        if (f < 7 && sq >= 7 && b[sq - 7] === PAWN) return true;\n      } else {\n        if (f < 7 && sq + 9 < 64 && b[sq + 9] === PAWN + 8) return true;\n        if (f > 0 && sq + 7 < 64 && b[sq + 7] === PAWN + 8) return true;\n      }\n      // knights\n      const kn = KNIGHT_MOVES[sq];\n      const knP = (by << 3) | KNIGHT;\n      for (let i = 0; i < kn.length; i++) if (b[kn[i]] === knP) return true;\n      // king\n      const km = KING_MOVES[sq];\n      const kP = (by << 3) | KING;\n      for (let i = 0; i < km.length; i++) if (b[km[i]] === kP) return true;\n      // sliders\n      const rq = (by << 3) | ROOK, qq = (by << 3) | QUEEN, bq = (by << 3) | BISHOP;\n      for (let d = 0; d < 4; d++) {\n        const df = ROOK_DIRS[d][0], dr = ROOK_DIRS[d][1];\n        let ff = f + df, rr = (sq >> 3) + dr;\n        while (ff >= 0 && ff < 8 && rr >= 0 && rr < 8) {\n          const p = b[rr * 8 + ff];\n          if (p) {\n            if (p === rq || p === qq) return true;\n            break;\n          }\n          ff += df; rr += dr;\n        }\n      }\n      for (let d = 0; d < 4; d++) {\n        const df = BISHOP_DIRS[d][0], dr = BISHOP_DIRS[d][1];\n        let ff = f + df, rr = (sq >> 3) + dr;\n        while (ff >= 0 && ff < 8 && rr >= 0 && rr < 8) {\n          const p = b[rr * 8 + ff];\n          if (p) {\n            if (p === bq || p === qq) return true;\n            break;\n          }\n          ff += df; rr += dr;\n        }\n      }\n      return false;\n    }\n\n    inCheck(color) {\n      return this.isAttacked(this.kingPos[color], color ^ 1);\n    }\n\n    generatePseudoMoves() {\n      const moves = [];\n      const b = this.board;\n      const us = this.side;\n      const opp = us ^ 1;\n      const dir = us === WHITE ? 8 : -8;\n      const startRank = us === WHITE ? 1 : 6;\n      const promoRank = us === WHITE ? 7 : 0;\n\n      for (let sq = 0; sq < 64; sq++) {\n        const piece = b[sq];\n        if (!piece || (piece >> 3) !== us) continue;\n        const type = piece & 7;\n        const f = sq & 7, r = sq >> 3;\n\n        if (type === PAWN) {\n          const one = sq + dir;\n          if (one >= 0 && one < 64 && b[one] === 0) {\n            if ((one >> 3) === promoRank) {\n              for (let i = 0; i < 4; i++) moves.push(encodeMove(sq, one, PROMO_ORDER[i]));\n            } else {\n              moves.push(encodeMove(sq, one, 0));\n              if (r === startRank) {\n                const two = sq + dir * 2;\n                if (b[two] === 0) moves.push(encodeMove(sq, two, 0));\n              }\n            }\n          }\n          for (let df = -1; df <= 1; df += 2) {\n            const nf = f + df;\n            if (nf < 0 || nf > 7) continue;\n            const to = sq + dir + df;\n            if (to < 0 || to >= 64) continue;\n            const target = b[to];\n            if (target && (target >> 3) === opp) {\n              if ((to >> 3) === promoRank) {\n                for (let i = 0; i < 4; i++) moves.push(encodeMove(sq, to, PROMO_ORDER[i]));\n              } else moves.push(encodeMove(sq, to, 0));\n            } else if (to === this.ep && target === 0) {\n              moves.push(encodeMove(sq, to, 0));\n            }\n          }\n        } else if (type === KNIGHT) {\n          const list = KNIGHT_MOVES[sq];\n          for (let i = 0; i < list.length; i++) {\n            const to = list[i], t = b[to];\n            if (!t || (t >> 3) === opp) moves.push(encodeMove(sq, to, 0));\n          }\n        } else if (type === BISHOP || type === ROOK || type === QUEEN) {\n          const dirs = type === BISHOP ? BISHOP_DIRS : type === ROOK ? ROOK_DIRS : QUEEN_DIRS;\n          for (let d = 0; d < dirs.length; d++) {\n            let ff = f + dirs[d][0], rr = r + dirs[d][1];\n            while (ff >= 0 && ff < 8 && rr >= 0 && rr < 8) {\n              const to = rr * 8 + ff, t = b[to];\n              if (!t) moves.push(encodeMove(sq, to, 0));\n              else {\n                if ((t >> 3) === opp) moves.push(encodeMove(sq, to, 0));\n                break;\n              }\n              ff += dirs[d][0]; rr += dirs[d][1];\n            }\n          }\n        } else if (type === KING) {\n          const list = KING_MOVES[sq];\n          for (let i = 0; i < list.length; i++) {\n            const to = list[i], t = b[to];\n            if (!t || (t >> 3) === opp) moves.push(encodeMove(sq, to, 0));\n          }\n          // castling\n          if (us === WHITE && sq === 4) {\n            if ((this.castling & 1) && b[5] === 0 && b[6] === 0 && b[7] === ROOK &&\n                !this.isAttacked(4, BLACK) && !this.isAttacked(5, BLACK) && !this.isAttacked(6, BLACK)) {\n              moves.push(encodeMove(4, 6, 0));\n            }\n            if ((this.castling & 2) && b[3] === 0 && b[2] === 0 && b[1] === 0 && b[0] === ROOK &&\n                !this.isAttacked(4, BLACK) && !this.isAttacked(3, BLACK) && !this.isAttacked(2, BLACK)) {\n              moves.push(encodeMove(4, 2, 0));\n            }\n          } else if (us === BLACK && sq === 60) {\n            if ((this.castling & 4) && b[61] === 0 && b[62] === 0 && b[63] === ROOK + 8 &&\n                !this.isAttacked(60, WHITE) && !this.isAttacked(61, WHITE) && !this.isAttacked(62, WHITE)) {\n              moves.push(encodeMove(60, 62, 0));\n            }\n            if ((this.castling & 8) && b[59] === 0 && b[58] === 0 && b[57] === 0 && b[56] === ROOK + 8 &&\n                !this.isAttacked(60, WHITE) && !this.isAttacked(59, WHITE) && !this.isAttacked(58, WHITE)) {\n              moves.push(encodeMove(60, 58, 0));\n            }\n          }\n        }\n      }\n      return moves;\n    }\n\n    generateLegalMoves() {\n      const pseudo = this.generatePseudoMoves();\n      const legal = [];\n      const us = this.side;\n      for (let i = 0; i < pseudo.length; i++) {\n        const m = pseudo[i];\n        this.makeMove(m);\n        if (!this.isAttacked(this.kingPos[us], us ^ 1)) legal.push(m);\n        this.unmakeMove();\n      }\n      return legal;\n    }\n\n    makeMove(move) {\n      const from = move & 63, to = (move >> 6) & 63;\n      let promo = (move >> 12) & 7;\n      const b = this.board;\n      const us = this.side;\n      const piece = b[from];\n      const type = piece & 7;\n\n      const u = {\n        move,\n        captured: 0, capturedSq: -1,\n        castling: this.castling, ep: this.ep, half: this.half, full: this.full,\n        hashLo: this.hashLo, hashHi: this.hashHi,\n        k0: this.kingPos[0], k1: this.kingPos[1],\n        movedPiece: piece\n      };\n      this.undoStack.push(u);\n\n      let lo = this.hashLo, hi = this.hashHi;\n      lo ^= this.zPieceLo[piece * 64 + from]; hi ^= this.zPieceHi[piece * 64 + from];\n      lo ^= this.zCastleLo[this.castling]; hi ^= this.zCastleHi[this.castling];\n      if (this.ep >= 0) { lo ^= this.zEpLo[this.ep + 1]; hi ^= this.zEpHi[this.ep + 1]; }\n\n      let captured = b[to];\n      let capturedSq = to;\n      if (type === PAWN && to === this.ep && (from & 7) !== (to & 7) && captured === 0) {\n        capturedSq = to + (us === WHITE ? -8 : 8);\n        captured = b[capturedSq];\n      }\n      if (captured) {\n        b[capturedSq] = 0;\n        lo ^= this.zPieceLo[captured * 64 + capturedSq]; hi ^= this.zPieceHi[captured * 64 + capturedSq];\n      }\n      u.captured = captured;\n      u.capturedSq = capturedSq;\n\n      b[from] = 0;\n      if (type === PAWN && ((us === WHITE && (to >> 3) === 7) || (us === BLACK && (to >> 3) === 0))) {\n        if (!promo || promo < KNIGHT || promo > QUEEN) promo = QUEEN;\n      } else promo = 0;\n      const placed = promo ? ((us << 3) | promo) : piece;\n      b[to] = placed;\n      lo ^= this.zPieceLo[placed * 64 + to]; hi ^= this.zPieceHi[placed * 64 + to];\n\n      if (type === KING) this.kingPos[us] = to;\n\n      // castling rook move\n      if (type === KING && Math.abs(to - from) === 2) {\n        let rf, rt;\n        if (to === 6) { rf = 7; rt = 5; }\n        else if (to === 2) { rf = 0; rt = 3; }\n        else if (to === 62) { rf = 63; rt = 61; }\n        else { rf = 56; rt = 59; }\n        const rook = b[rf];\n        b[rf] = 0; b[rt] = rook;\n        lo ^= this.zPieceLo[rook * 64 + rf]; hi ^= this.zPieceHi[rook * 64 + rf];\n        lo ^= this.zPieceLo[rook * 64 + rt]; hi ^= this.zPieceHi[rook * 64 + rt];\n      }\n\n      // castling rights\n      let rights = this.castling;\n      if (type === KING) rights &= us === WHITE ? ~3 : ~12;\n      if (from === 7 || to === 7) rights &= ~1;\n      if (from === 0 || to === 0) rights &= ~2;\n      if (from === 63 || to === 63) rights &= ~4;\n      if (from === 56 || to === 56) rights &= ~8;\n      this.castling = rights;\n\n      // en passant square\n      this.ep = -1;\n      if (type === PAWN && Math.abs(to - from) === 16) this.ep = (from + to) >> 1;\n\n      if (type === PAWN || captured) this.half = 0; else this.half++;\n      if (us === BLACK) this.full++;\n      this.side = us ^ 1;\n\n      lo ^= this.zSideLo; hi ^= this.zSideHi;\n      lo ^= this.zCastleLo[this.castling]; hi ^= this.zCastleHi[this.castling];\n      if (this.ep >= 0) { lo ^= this.zEpLo[this.ep + 1]; hi ^= this.zEpHi[this.ep + 1]; }\n      this.hashLo = lo; this.hashHi = hi;\n      this.posHistory.push(hi);\n    }\n\n    unmakeMove() {\n      const u = this.undoStack.pop();\n      this.posHistory.pop();\n      const move = u.move;\n      const from = move & 63, to = (move >> 6) & 63;\n      const b = this.board;\n      const us = this.side ^ 1;\n\n      const placed = b[to];\n      const type = placed & 7;\n      if (type === KING && Math.abs(to - from) === 2) {\n        let rf, rt;\n        if (to === 6) { rf = 7; rt = 5; }\n        else if (to === 2) { rf = 0; rt = 3; }\n        else if (to === 62) { rf = 63; rt = 61; }\n        else { rf = 56; rt = 59; }\n        b[rt] = 0;\n        b[rf] = (us << 3) | ROOK;\n      }\n      b[to] = 0;\n      if (u.captured) b[u.capturedSq] = u.captured;\n      b[from] = u.movedPiece;\n\n      this.side = us;\n      this.castling = u.castling;\n      this.ep = u.ep;\n      this.half = u.half;\n      this.full = u.full;\n      this.hashLo = u.hashLo; this.hashHi = u.hashHi;\n      this.kingPos[0] = u.k0; this.kingPos[1] = u.k1;\n    }\n\n    _make(move) {\n      this.makeMove(move);\n    }\n    _unmake() { this.unmakeMove(); }\n\n    isRepetition() {\n      const h = this.hashHi;\n      const hist = this.posHistory;\n      for (let i = hist.length - 2; i >= 0; i--) {\n        if (hist[i] === h) return true;\n      }\n      return false;\n    }\n\n    evaluate() {\n      const b = this.board;\n      let score = 0;\n      let npMaterial = 0;\n      let wb = 0, bb = 0;\n      let wNonPawn = 0, bNonPawn = 0;\n\n      for (let sq = 0; sq < 64; sq++) {\n        const p = b[sq];\n        if (!p) continue;\n        const type = p & 7;\n        if (type === KING) continue;\n        const color = p >> 3;\n        const val = PIECE_VALUE[type];\n        const idx = color === WHITE ? sq : sq ^ 56;\n        const pst = PSTS[type][idx];\n        if (color === WHITE) score += val + pst; else score -= val + pst;\n        if (type !== PAWN) {\n          npMaterial += val;\n          if (color === WHITE) wNonPawn += val; else bNonPawn += val;\n        }\n        if (type === BISHOP) { if (color === WHITE) wb++; else bb++; }\n      }\n      if (wb >= 2) score += 30;\n      if (bb >= 2) score -= 30;\n      if (wNonPawn > bNonPawn + 150) score += 12; // tiny initiative bonus\n      if (bNonPawn > wNonPawn + 150) score -= 12;\n\n      const endgame = npMaterial <= 1300;\n      const kingTable = endgame ? PST_KING_EG : PST_KING_MG;\n      const wk = this.kingPos[WHITE], bk = this.kingPos[BLACK];\n      if (wk >= 0) score += kingTable[wk];\n      if (bk >= 0) score -= kingTable[bk ^ 56];\n\n      return this.side === WHITE ? score : -score;\n    }\n\n    _timeUp() {\n      return Date.now() >= this.deadline;\n    }\n\n    _orderMoves(moves, ttMove, ply) {\n      const b = this.board;\n      const scored = new Array(moves.length);\n      const k1 = this.killers[ply * 2], k2 = this.killers[ply * 2 + 1];\n      for (let i = 0; i < moves.length; i++) {\n        const m = moves[i];\n        let s;\n        if (m === ttMove) s = 10000000;\n        else {\n          const from = m & 63, to = (m >> 6) & 63, promo = (m >> 12) & 7;\n          const piece = b[from];\n          let captured = b[to];\n          if (!captured && (piece & 7) === PAWN && to === this.ep && (from & 7) !== (to & 7)) {\n            captured = (this.side ^ 1) << 3 | PAWN;\n          }\n          if (promo) s = 9000000 + promo;\n          else if (captured) s = 1000000 + PIECE_VALUE[captured & 7] * 10 - PIECE_VALUE[piece & 7];\n          else if (m === k1) s = 800000;\n          else if (m === k2) s = 700000;\n          else {\n            const h = this.history[(piece & 7) * 4096 + from * 64 + to];\n            s = Math.min(h, 500000);\n          }\n        }\n        scored[i] = [s, m];\n      }\n      scored.sort((a, b) => b[0] - a[0]);\n      for (let i = 0; i < scored.length; i++) moves[i] = scored[i][1];\n      return moves;\n    }\n\n    quiescence(alpha, beta, ply) {\n      if (this.stopped) return 0;\n      if ((++this.nodes & 2047) === 0 && this._timeUp()) { this.stopped = true; return 0; }\n      if (ply > 70) return this.evaluate();\n\n      const us = this.side;\n      const inCheck = this.inCheck(us);\n      let bestScore = -INF;\n      if (!inCheck) {\n        const stand = this.evaluate();\n        if (stand >= beta) return stand;\n        if (stand > alpha) alpha = stand;\n        bestScore = stand;\n      }\n\n      const pseudo = this.generatePseudoMoves();\n      const moves = [];\n      for (let i = 0; i < pseudo.length; i++) {\n        const m = pseudo[i];\n        if (inCheck) { moves.push(m); continue; }\n        const from = m & 63, to = (m >> 6) & 63, promo = (m >> 12) & 7;\n        let cap = this.board[to] !== 0;\n        if (!cap && (this.board[from] & 7) === PAWN && to === this.ep && (from & 7) !== (to & 7)) cap = true;\n        if (cap || promo) moves.push(m);\n      }\n      // order by victim value\n      if (moves.length > 1) {\n        const b = this.board;\n        const scored = moves.map(m => {\n          const from = m & 63, to = (m >> 6) & 63, promo = (m >> 12) & 7;\n          const victim = b[to] ? (b[to] & 7) : PAWN;\n          const attacker = b[from] ? (b[from] & 7) : PAWN;\n          return [(promo ? 1000 : 0) + PIECE_VALUE[victim] * 10 - PIECE_VALUE[attacker], m];\n        });\n        scored.sort((a, b) => b[0] - a[0]);\n        for (let i = 0; i < scored.length; i++) moves[i] = scored[i][1];\n      }\n\n      let legal = 0;\n      for (let i = 0; i < moves.length; i++) {\n        const m = moves[i];\n        this._make(m);\n        if (this.isAttacked(this.kingPos[us], us ^ 1)) { this._unmake(); continue; }\n        legal++;\n        const score = -this.quiescence(-beta, -alpha, ply + 1);\n        this._unmake();\n        if (this.stopped) return 0;\n        if (score > bestScore) bestScore = score;\n        if (score > alpha) alpha = score;\n        if (alpha >= beta) break;\n      }\n      if (inCheck && legal === 0) return -MATE + ply;\n      return bestScore;\n    }\n\n    negamax(depth, alpha, beta, ply) {\n      if (this.stopped) return 0;\n      if ((++this.nodes & 2047) === 0 && this._timeUp()) { this.stopped = true; return 0; }\n      if (ply > 0 && this.isRepetition()) return 0;\n      if (this.half >= 100) return 0;\n      if (depth <= 0) return this.quiescence(alpha, beta, ply);\n\n      const alphaOrig = alpha;\n      const idx = this.hashLo & this.ttMask;\n      let ttMove = 0;\n      if (this.ttUsed[idx] && this.ttKey[idx] === this.hashHi) {\n        ttMove = this.ttMove[idx];\n        if (this.ttDepth[idx] >= depth) {\n          let sc = this.ttScore[idx];\n          if (sc > MATE - 1000) sc -= ply;\n          else if (sc < -MATE + 1000) sc += ply;\n          const flag = this.ttFlag[idx];\n          if (flag === EXACT) return sc;\n          if (flag === LOWER) {\n            if (sc >= beta) return sc;\n            if (sc > alpha) alpha = sc;\n          } else {\n            if (sc <= alpha) return sc;\n            if (sc < beta) beta = sc;\n          }\n          if (alpha >= beta) return sc;\n        }\n      }\n\n      const us = this.side;\n      const moves = this._orderMoves(this.generatePseudoMoves(), ttMove, ply);\n      let bestScore = -INF;\n      let bestMove = 0;\n      let legal = 0;\n\n      for (let i = 0; i < moves.length; i++) {\n        const m = moves[i];\n        this._make(m);\n        if (this.isAttacked(this.kingPos[us], us ^ 1)) { this._unmake(); continue; }\n        legal++;\n        let score;\n        if (legal === 1) {\n          score = -this.negamax(depth - 1, -beta, -alpha, ply + 1);\n        } else {\n          score = -this.negamax(depth - 1, -alpha - 1, -alpha, ply + 1);\n          if (!this.stopped && score > alpha && score < beta) {\n            score = -this.negamax(depth - 1, -beta, -alpha, ply + 1);\n          }\n        }\n        this._unmake();\n        if (this.stopped) return 0;\n        if (score > bestScore) {\n          bestScore = score;\n          bestMove = m;\n        }\n        if (score > alpha) alpha = score;\n        if (alpha >= beta) {\n          const from = m & 63, to = (m >> 6) & 63;\n          if (this.board[to] === 0) {\n            this.killers[ply * 2 + 1] = this.killers[ply * 2];\n            this.killers[ply * 2] = m;\n            const p = this.board[from];\n            const hi = (p & 7) * 4096 + from * 64 + to;\n            this.history[hi] = Math.min(500000, this.history[hi] + depth * depth);\n          }\n          break;\n        }\n      }\n\n      if (legal === 0) return this.inCheck(us) ? -MATE + ply : 0;\n\n      let flag = EXACT;\n      if (bestScore <= alphaOrig) flag = UPPER;\n      else if (bestScore >= beta) flag = LOWER;\n\n      let ts = bestScore;\n      if (ts > MATE - 1000) ts += ply;\n      else if (ts < -MATE + 1000) ts -= ply;\n\n      this.ttUsed[idx] = 1;\n      this.ttKey[idx] = this.hashHi;\n      this.ttScore[idx] = ts;\n      this.ttDepth[idx] = depth;\n      this.ttFlag[idx] = flag;\n      this.ttMove[idx] = bestMove;\n      return bestScore;\n    }\n\n    search(fen, opts = {}) {\n      this.loadFen(fen);\n      const movetime = opts.movetime !== undefined ? opts.movetime : 1000;\n      const depthLimit = opts.depth && opts.depth > 0 ? opts.depth : 64;\n      this.deadline = movetime > 0 ? Date.now() + movetime : Infinity;\n      this.stopped = false;\n      this.nodes = 0;\n      this.onInfo = opts.onInfo || null;\n      this.killers.fill(0);\n      this.history.fill(0);\n      this.maxDepthReached = 0;\n      this.ttUsed.fill(0);\n\n      const start = Date.now();\n      const rootMoves = this.generateLegalMoves();\n      if (rootMoves.length === 0) {\n        const inChk = this.inCheck(this.side);\n        return {\n          bestMove: null, bestMoveInt: 0,\n          score: inChk ? -MATE : 0,\n          mate: inChk ? 0 : 0, depth: 0, nodes: this.nodes, time: 0\n        };\n      }\n\n      this._orderMoves(rootMoves, 0, 0);\n      let bestMoveInt = rootMoves[0];\n      let bestScore = -INF;\n      let completedDepth = 0;\n\n      for (let depth = 1; depth <= depthLimit; depth++) {\n        let alpha = -INF, beta = INF;\n        let bestThis = 0;\n        let bestThisScore = -INF;\n        let first = true;\n        for (let i = 0; i < rootMoves.length; i++) {\n          const m = rootMoves[i];\n          this._make(m);\n          let score;\n          if (first) {\n            score = -this.negamax(depth - 1, -beta, -alpha, 1);\n          } else {\n            score = -this.negamax(depth - 1, -alpha - 1, -alpha, 1);\n            if (!this.stopped && score > alpha && score < beta) {\n              score = -this.negamax(depth - 1, -beta, -alpha, 1);\n            }\n          }\n          this._unmake();\n          if (this.stopped) break;\n          first = false;\n          if (score > bestThisScore) {\n            bestThisScore = score;\n            bestThis = m;\n          }\n          if (score > alpha) alpha = score;\n        }\n        if (this.stopped) break;\n        completedDepth = depth;\n        bestMoveInt = bestThis;\n        bestScore = bestThisScore;\n        this.maxDepthReached = depth;\n\n        // Store root result in TT.\n        const idx = this.hashLo & this.ttMask;\n        let ts = bestScore;\n        if (ts > MATE - 1000) ts += 0;\n        else if (ts < -MATE + 1000) ts -= 0;\n        this.ttUsed[idx] = 1;\n        this.ttKey[idx] = this.hashHi;\n        this.ttScore[idx] = ts;\n        this.ttDepth[idx] = depth;\n        this.ttFlag[idx] = EXACT;\n        this.ttMove[idx] = bestMoveInt;\n\n        // Put best move first for next iteration.\n        const pos = rootMoves.indexOf(bestMoveInt);\n        if (pos > 0) { rootMoves.splice(pos, 1); rootMoves.unshift(bestMoveInt); }\n\n        const uci = moveToUci(bestMoveInt);\n        let mate = 0;\n        if (bestScore > MATE - 1000) mate = Math.ceil((MATE - bestScore) / 2);\n        else if (bestScore < -MATE + 1000) mate = -Math.ceil((MATE + bestScore) / 2);\n        const info = {\n          depth, score: bestScore, mate, bestMove: uci, bestMoveInt,\n          nodes: this.nodes, time: Date.now() - start\n        };\n        if (this.onInfo) this.onInfo(info);\n        if (Math.abs(bestScore) > MATE - 1000) break;\n        if (Date.now() >= this.deadline) break;\n      }\n\n      let mate = 0;\n      if (!completedDepth) bestScore = 0;\n      if (bestScore > MATE - 1000) mate = Math.ceil((MATE - bestScore) / 2);\n      else if (bestScore < -MATE + 1000) mate = -Math.ceil((MATE + bestScore) / 2);\n      return {\n        bestMove: moveToUci(bestMoveInt), bestMoveInt,\n        score: bestScore, mate, depth: completedDepth,\n        nodes: this.nodes, time: Date.now() - start\n      };\n    }\n\n    perft(depth) {\n      if (depth === 0) return 1;\n      const moves = this.generatePseudoMoves();\n      const us = this.side;\n      let nodes = 0;\n      for (let i = 0; i < moves.length; i++) {\n        const m = moves[i];\n        this._make(m);\n        if (!this.isAttacked(this.kingPos[us], us ^ 1)) {\n          nodes += depth === 1 ? 1 : this.perft(depth - 1);\n        }\n        this._unmake();\n      }\n      return nodes;\n    }\n\n    // Top-N suggestions: mengembalikan N langkah terbaik (dari N=3 default)\n    // dengan skor masing-masing. Skor dihitung dengan search mendalam di depth-1\n    // setelah tiap langkah (full window), jadi urutannya benar-benar.\n    topMoves(fen, opts = {}, n = 3) {\n      this.loadFen(fen);\n      this.stopped = false;\n      this.deadline = Infinity;\n      const depth = (opts && opts.depth && opts.depth > 0) ? opts.depth : 4;\n      const rootMoves = this.generateLegalMoves();\n      const scored = [];\n      for (let i = 0; i < rootMoves.length; i++) {\n        const m = rootMoves[i];\n        this._make(m);\n        let val = 0;\n        if (!this.stopped) val = this.negamax(depth - 1, -INF, INF);\n        this._unmake();\n        if (this.stopped) break;\n        scored.push({ move: moveToUci(m), score: -val });\n      }\n      scored.sort((a, b) => b.score - a.score);\n      return scored.slice(0, n);\n    }\n  }\n\n  ChessEngine.WHITE = WHITE;\n  ChessEngine.BLACK = BLACK;\n  ChessEngine.MATE = MATE;\n  ChessEngine.moveToUci = moveToUci;\n  ChessEngine.uciToMove = uciToMove;\n  return ChessEngine;\n});\n";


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
