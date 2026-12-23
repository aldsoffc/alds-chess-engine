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
