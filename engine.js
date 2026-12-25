/* Alds Chess Engine — self-contained JavaScript chess engine (v1.1.6)
 * Works in Node (CommonJS) and browsers/Web Workers (global ChessEngine).
 * Board square index: a1 = 0 ... h8 = 63, file = sq & 7, rank = sq >> 3.
 *
 * Search : negamax alpha-beta, iterative deepening + aspiration windows,
 *          transposition table (2-key + age/depth replacement), quiescence
 *          (stand pat, delta pruning, SEE), move ordering (TT, MVV-LVA,
 *          killers, history, countermove), null move, LMR, futility, razoring,
 *          reverse futility, SEE pruning, check extension, singular extension,
 *          soft/hard time management.
 * Eval   : tapered mg/eg (phase), material + PST, mobility, pawn structure
 *          (doubled/isolated/passed/connected), king safety + pawn shield,
 *          bishop pair, rook on open/semi-open file, tempo.
 * Semua angka tuning ada di params.h. Struktur NNUE disiapkan di params.nnue,
 * implementasinya belum diaktifkan (evaluasi klasik tetap dipakai).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports && typeof window === 'undefined') {
    module.exports = factory(require('./params.h'));
  } else {
    root.ChessEngine = factory(root.ALDS_PARAMS);
  }
})(typeof self !== 'undefined' ? self : this, function (PARAMS) {
  'use strict';

  PARAMS = PARAMS || {};
  const MAT = PARAMS.material || {};
  const PST = PARAMS.pst || {};
  const EV = PARAMS.eval || {};
  const SEARCH = PARAMS.search || {};
  const EXT = SEARCH.extensions || {};
  const PRUNE = SEARCH.pruning || {};
  const TIME = SEARCH.time || {};
  const NULLM = SEARCH.nullMove || {};
  const QCFG = SEARCH.quiescence || {};
  const NNUE_CFG = PARAMS.nnue || {};

  const WHITE = 0, BLACK = 1;
  const EMPTY = 0;
  const PAWN = 1, KNIGHT = 2, BISHOP = 3, ROOK = 4, QUEEN = 5, KING = 6;

  const MATE = 100000;
  const INF = 1000000;
  const EXACT = 0, LOWER = 1, UPPER = 2;

  const PIECE_VALUE = MAT.mg || [0, 100, 320, 330, 500, 900, 0];
  const PIECE_VALUE_EG = MAT.eg || PIECE_VALUE;
  const SEE_VALUE = MAT.see || [0, 100, 320, 330, 500, 900, 20000];
  const PHASE_WEIGHT = MAT.phaseWeight || [0, 0, 1, 1, 2, 4, 0];
  const MAX_PHASE = MAT.maxPhase || 24;
  const PROMO_ORDER = [QUEEN, ROOK, BISHOP, KNIGHT];

  const PST_MG = [null, PST.pawnMg, PST.knightMg, PST.bishopMg, PST.rookMg, PST.queenMg, PST.kingMg];
  const PST_EG = [null, PST.pawnEg, PST.knightEg, PST.bishopEg, PST.rookEg, PST.queenEg, PST.kingEg];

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

      const ttSize = opts.ttSize || SEARCH.ttSizeDefault || (1 << 19);
      this.ttSize = ttSize;
      this.ttMask = ttSize - 1;
      this.ttKey = new Int32Array(ttSize);
      this.ttKeyLo = new Int32Array(ttSize);
      this.ttScore = new Int32Array(ttSize);
      this.ttDepth = new Int8Array(ttSize);
      this.ttFlag = new Uint8Array(ttSize);
      this.ttMove = new Int32Array(ttSize);
      this.ttUsed = new Uint8Array(ttSize);
      this.ttAge = new Uint8Array(ttSize);
      this.ttCurAge = 1;

      this.killers = new Int32Array(128 * 2);
      this.history = new Int32Array(8 * 64 * 64);
      this.countermove = new Int32Array(64 * 64);

      this.nodes = 0;
      this.deadline = Infinity;
      this.softDeadline = Infinity;
      this.stopped = false;
      this.maxDepthReached = 0;
      this.onInfo = null;

      // NNUE scaffold: cabang evaluasi disiapkan, implementasi belum aktif.
      this.nnue = {
        enabled: !!NNUE_CFG.enabled,
        loaded: false,
        config: NNUE_CFG,
        accumulator: new Int16Array(NNUE_CFG.accumulatorSize || 256),
        hooks: null
      };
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
      this.zCastleLo[0] = 0; this.zCastleHi[0] = 0;
      this.zEpLo[0] = 0; this.zEpHi[0] = 0;
      this.zSideLo = rnd();
      this.zSideHi = rnd();
    }

    clearTT() {
      this.ttUsed.fill(0);
      this.ttKey.fill(0);
      this.ttKeyLo.fill(0);
      this.ttMove.fill(0);
      this.ttAge.fill(0);
      this.ttCurAge = 1;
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
      if (by === WHITE) {
        if (f > 0 && sq >= 9 && b[sq - 9] === PAWN) return true;
        if (f < 7 && sq >= 7 && b[sq - 7] === PAWN) return true;
      } else {
        if (f < 7 && sq + 9 < 64 && b[sq + 9] === PAWN + 8) return true;
        if (f > 0 && sq + 7 < 64 && b[sq + 7] === PAWN + 8) return true;
      }
      const kn = KNIGHT_MOVES[sq];
      const knP = (by << 3) | KNIGHT;
      for (let i = 0; i < kn.length; i++) if (b[kn[i]] === knP) return true;
      const km = KING_MOVES[sq];
      const kP = (by << 3) | KING;
      for (let i = 0; i < km.length; i++) if (b[km[i]] === kP) return true;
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

      let rights = this.castling;
      if (type === KING) rights &= us === WHITE ? ~3 : ~12;
      if (from === 7 || to === 7) rights &= ~1;
      if (from === 0 || to === 0) rights &= ~2;
      if (from === 63 || to === 63) rights &= ~4;
      if (from === 56 || to === 56) rights &= ~8;
      this.castling = rights;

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

    _makeNull() {
      const u = {
        nullMove: true,
        castling: this.castling, ep: this.ep, half: this.half, full: this.full,
        hashLo: this.hashLo, hashHi: this.hashHi,
        k0: this.kingPos[0], k1: this.kingPos[1]
      };
      this.undoStack.push(u);
      let lo = this.hashLo, hi = this.hashHi;
      if (this.ep >= 0) { lo ^= this.zEpLo[this.ep + 1]; hi ^= this.zEpHi[this.ep + 1]; }
      this.ep = -1;
      this.half++;
      this.side ^= 1;
      if (this.side === WHITE) this.full++;
      lo ^= this.zSideLo; hi ^= this.zSideHi;
      this.hashLo = lo; this.hashHi = hi;
      this.posHistory.push(hi);
    }

    _unmakeNull() {
      const u = this.undoStack.pop();
      this.posHistory.pop();
      this.side ^= 1;
      this.castling = u.castling;
      this.ep = u.ep;
      this.half = u.half;
      this.full = u.full;
      this.hashLo = u.hashLo; this.hashHi = u.hashHi;
      this.kingPos[0] = u.k0; this.kingPos[1] = u.k1;
    }

    _make(move) { this.makeMove(move); }
    _unmake() { this.unmakeMove(); }

    isRepetition() {
      const h = this.hashHi;
      const hist = this.posHistory;
      for (let i = hist.length - 2; i >= 0; i--) {
        if (hist[i] === h) return true;
      }
      return false;
    }

    // -----------------------------------------------------------------------
    // Static exchange evaluation (SEE)
    // -----------------------------------------------------------------------
    _leastAttacker(b, sq, side) {
      const f = sq & 7;
      // pawns (lowest value first)
      if (side === WHITE) {
        if (f > 0 && sq >= 9 && b[sq - 9] === PAWN) return sq - 9;
        if (f < 7 && sq >= 7 && b[sq - 7] === PAWN) return sq - 7;
      } else {
        if (f < 7 && sq + 9 < 64 && b[sq + 9] === PAWN + 8) return sq + 9;
        if (f > 0 && sq + 7 < 64 && b[sq + 7] === PAWN + 8) return sq + 7;
      }
      const base = side << 3;
      const kp = base | KNIGHT;
      const kn = KNIGHT_MOVES[sq];
      for (let i = 0; i < kn.length; i++) if (b[kn[i]] === kp) return kn[i];

      let bestSq = -1, bestVal = 1000;
      const bp = base | BISHOP, rp = base | ROOK, qp = base | QUEEN;
      const r = sq >> 3;
      // diagonal rays
      for (let d = 0; d < 4; d++) {
        let ff = f + BISHOP_DIRS[d][0], rr = r + BISHOP_DIRS[d][1];
        while (ff >= 0 && ff < 8 && rr >= 0 && rr < 8) {
          const s = rr * 8 + ff, p = b[s];
          if (p) {
            if (p === bp) { if (3 < bestVal) { bestVal = 3; bestSq = s; } }
            else if (p === qp) { if (5 < bestVal) { bestVal = 5; bestSq = s; } }
            break;
          }
          ff += BISHOP_DIRS[d][0]; rr += BISHOP_DIRS[d][1];
        }
      }
      // orthogonal rays
      for (let d = 0; d < 4; d++) {
        let ff = f + ROOK_DIRS[d][0], rr = r + ROOK_DIRS[d][1];
        while (ff >= 0 && ff < 8 && rr >= 0 && rr < 8) {
          const s = rr * 8 + ff, p = b[s];
          if (p) {
            if (p === rp) { if (4 < bestVal) { bestVal = 4; bestSq = s; } }
            else if (p === qp) { if (5 < bestVal) { bestVal = 5; bestSq = s; } }
            break;
          }
          ff += ROOK_DIRS[d][0]; rr += ROOK_DIRS[d][1];
        }
      }
      const kpKing = base | KING;
      const km = KING_MOVES[sq];
      for (let i = 0; i < km.length; i++) if (b[km[i]] === kpKing) {
        if (6 < bestVal) { bestVal = 6; bestSq = km[i]; }
      }
      return bestSq;
    }

    _seeExchange(b, to, side) {
      const attSq = this._leastAttacker(b, to, side);
      if (attSq < 0) return 0;
      const att = b[attSq];
      const victim = b[to];
      const victimVal = victim ? SEE_VALUE[victim & 7] : 0;
      b[attSq] = 0; b[to] = att;
      const gain = victimVal - this._seeExchange(b, to, side ^ 1);
      b[to] = victim; b[attSq] = att;
      return gain > 0 ? gain : 0;
    }

    see(move) {
      const b = this.board;
      const from = move & 63, to = (move >> 6) & 63, promo = (move >> 12) & 7;
      const piece = b[from];
      if (!piece) return 0;
      const us = piece >> 3;
      let victim = b[to];
      let victimSq = to;
      if (!victim && (piece & 7) === PAWN && to === this.ep && (from & 7) !== (to & 7)) {
        victimSq = to + (us === WHITE ? -8 : 8);
        victim = b[victimSq];
      }
      if (!victim && !promo) return 0;
      const nb = b.slice();
      let gain = 0;
      if (victim) { gain += SEE_VALUE[victim & 7]; nb[victimSq] = 0; }
      if (promo) gain += SEE_VALUE[promo] - SEE_VALUE[PAWN];
      nb[from] = 0;
      nb[to] = promo ? ((us << 3) | promo) : piece;
      return gain - this._seeExchange(nb, to, us ^ 1);
    }

    // -----------------------------------------------------------------------
    // Evaluation (tapered mg/eg). Semua koefisien dari params.h.
    // -----------------------------------------------------------------------
    evaluate() {
      if (this.nnue && this.nnue.enabled && this.nnue.loaded) {
        const nn = this._nnueEvaluate();
        if (typeof nn === 'number') return nn;
      }
      const b = this.board;
      const E = EV;
      const pawnCfg = E.pawn || {};
      const rookCfg = E.rook || {};
      const kingCfg = E.king || {};

      let mg = 0, eg = 0, phase = 0;
      const wPawnFiles = [0, 0, 0, 0, 0, 0, 0, 0];
      const bPawnFiles = [0, 0, 0, 0, 0, 0, 0, 0];
      const wPawns = [];
      const bPawns = [];
      const wRooks = [];
      const bRooks = [];
      let wBishops = 0, bBishops = 0;
      const kingDanger = [0, 0];

      const wKing = this.kingPos[WHITE];
      const bKing = this.kingPos[BLACK];

      for (let sq = 0; sq < 64; sq++) {
        const p = b[sq];
        if (!p) continue;
        const type = p & 7;
        const color = p >> 3;
        const sign = color === WHITE ? 1 : -1;
        const idx = color === WHITE ? sq : sq ^ 56;
        const mgTable = PST_MG[type];
        const egTable = PST_EG[type];
        mg += sign * ((PIECE_VALUE[type] || 0) + (mgTable ? mgTable[idx] : 0));
        eg += sign * ((PIECE_VALUE_EG[type] || 0) + (egTable ? egTable[idx] : 0));
        phase += PHASE_WEIGHT[type];

        const f = sq & 7, r = sq >> 3;

        if (type === PAWN) {
          if (color === WHITE) { wPawnFiles[f]++; wPawns.push(sq); }
          else { bPawnFiles[f]++; bPawns.push(sq); }
        } else if (type === BISHOP) {
          if (color === WHITE) wBishops++; else bBishops++;
        } else if (type === ROOK) {
          if (color === WHITE) wRooks.push(sq); else bRooks.push(sq);
        }

        // mobility (non-pawn, non-king)
        if (type >= KNIGHT && type <= QUEEN) {
          let mob = 0;
          if (type === KNIGHT) {
            const list = KNIGHT_MOVES[sq];
            for (let i = 0; i < list.length; i++) {
              const t = b[list[i]];
              if (!t || (t >> 3) !== color) mob++;
            }
          } else if (type === KING) {
            // tidak dihitung
          } else {
            const dirs = type === BISHOP ? BISHOP_DIRS : type === ROOK ? ROOK_DIRS : QUEEN_DIRS;
            for (let d = 0; d < dirs.length; d++) {
              let ff = f + dirs[d][0], rr = r + dirs[d][1];
              while (ff >= 0 && ff < 8 && rr >= 0 && rr < 8) {
                const t = b[rr * 8 + ff];
                if (t) {
                  if ((t >> 3) !== color) mob++;
                  break;
                }
                mob++;
                ff += dirs[d][0]; rr += dirs[d][1];
              }
            }
          }
          const cap = Math.max(0, Math.min(mob, E.mobilityCap || 16));
          const mmg = (E.mobilityMg && E.mobilityMg[type]) || 0;
          const meg = (E.mobilityEg && E.mobilityEg[type]) || 0;
          mg += sign * cap * mmg;
          eg += sign * cap * meg;

          // king danger: piece presence near enemy king
          const ek = color === WHITE ? bKing : wKing;
          if (ek >= 0) {
            const ef = ek & 7, er = ek >> 3;
            if (Math.abs(f - ef) <= 2 && Math.abs(r - er) <= 2) {
              const wgt = (kingCfg.ringAttackWeight && kingCfg.ringAttackWeight[type]) || 0;
              kingDanger[color ^ 1] += wgt;
            }
          }
        }
      }

      // bishop pair
      if (wBishops >= 2) { mg += E.bishopPairMg || 0; eg += E.bishopPairEg || 0; }
      if (bBishops >= 2) { mg -= E.bishopPairMg || 0; eg -= E.bishopPairEg || 0; }

      // pawn structure
      const pMg = pawnCfg.passedMg || [0, 0, 0, 0, 0, 0, 0, 0];
      const pEg = pawnCfg.passedEg || [0, 0, 0, 0, 0, 0, 0, 0];
      for (let color = 0; color < 2; color++) {
        const sign = color === WHITE ? 1 : -1;
        const files = color === WHITE ? wPawnFiles : bPawnFiles;
        const eFiles = color === WHITE ? bPawnFiles : wPawnFiles;
        const ownPawns = color === WHITE ? wPawns : bPawns;
        const enemyPawns = color === WHITE ? bPawns : wPawns;
        const dir = color === WHITE ? 8 : -8;
        // doubled & isolated
        for (let f = 0; f < 8; f++) {
          const n = files[f];
          if (!n) continue;
          if (n > 1) {
            mg -= sign * (n - 1) * (pawnCfg.doubledMg || 0);
            eg -= sign * (n - 1) * (pawnCfg.doubledEg || 0);
          }
          const leftEmpty = f === 0 || files[f - 1] === 0;
          const rightEmpty = f === 7 || files[f + 1] === 0;
          if (leftEmpty && rightEmpty) {
            mg -= sign * n * (pawnCfg.isolatedMg || 0);
            eg -= sign * n * (pawnCfg.isolatedEg || 0);
          }
        }
        // passed & connected
        for (let i = 0; i < ownPawns.length; i++) {
          const sq = ownPawns[i];
          const f = sq & 7, r = sq >> 3;
          let blocked = false;
          for (let j = 0; j < enemyPawns.length; j++) {
            const ep = enemyPawns[j];
            const ef = ep & 7, er = ep >> 3;
            if (Math.abs(ef - f) <= 1 && (color === WHITE ? er > r : er < r)) { blocked = true; break; }
          }
          if (!blocked) {
            const relRank = color === WHITE ? r : 7 - r;
            let bmg = pMg[relRank] || 0, beg = pEg[relRank] || 0;
            const ahead = sq + dir;
            if (ahead >= 0 && ahead < 64 && b[ahead] !== 0) {
              const fac = pawnCfg.passedBlockedFactor !== undefined ? pawnCfg.passedBlockedFactor : 0.5;
              bmg *= fac; beg *= fac;
            }
            mg += sign * bmg; eg += sign * beg;
          }
          // connected: pawn tetangga di file sebelah, rank sama atau +/-1
          let connected = false;
          for (let j = 0; j < ownPawns.length; j++) {
            if (j === i) continue;
            const osq = ownPawns[j];
            const of = osq & 7, or = osq >> 3;
            if (Math.abs(of - f) === 1 && Math.abs(or - r) <= 1) { connected = true; break; }
          }
          if (connected) {
            mg += sign * (pawnCfg.connectedMg || 0);
            eg += sign * (pawnCfg.connectedEg || 0);
          }
        }
      }

      // rooks: open/semi-open file + 7th rank
      for (let color = 0; color < 2; color++) {
        const sign = color === WHITE ? 1 : -1;
        const rooks = color === WHITE ? wRooks : bRooks;
        const ownFiles = color === WHITE ? wPawnFiles : bPawnFiles;
        const enemyFiles = color === WHITE ? bPawnFiles : wPawnFiles;
        for (let i = 0; i < rooks.length; i++) {
          const sq = rooks[i];
          const f = sq & 7, r = sq >> 3;
          if (ownFiles[f] === 0) {
            if (enemyFiles[f] === 0) {
              mg += sign * (rookCfg.openFileMg || 0);
              eg += sign * (rookCfg.openFileEg || 0);
            } else {
              mg += sign * (rookCfg.semiOpenFileMg || 0);
              eg += sign * (rookCfg.semiOpenFileEg || 0);
            }
          }
          if ((color === WHITE && r === 6) || (color === BLACK && r === 1)) {
            mg += sign * (rookCfg.seventhRankMg || 0);
            eg += sign * (rookCfg.seventhRankEg || 0);
          }
        }
      }

      // king safety: ring attacks + pawn shield + open files near king
      for (let color = 0; color < 2; color++) {
        const k = this.kingPos[color];
        if (k < 0) continue;
        const sign = color === WHITE ? 1 : -1;
        const kf = k & 7, kr = k >> 3;
        const danger = Math.min(kingCfg.ringAttackCap || 60,
          Math.round(kingDanger[color] * (kingCfg.ringAttackScale || 3) / 2));
        mg -= sign * danger;

        const ownFiles = color === WHITE ? wPawnFiles : bPawnFiles;
        const dir = color === WHITE ? 8 : -8;
        let shield = 0;
        for (let df = -1; df <= 1; df++) {
          const f = kf + df;
          if (f < 0 || f > 7) continue;
          for (let step = 1; step <= 2; step++) {
            const rr = kr + (color === WHITE ? step : -step);
            if (rr < 0 || rr > 7) break;
            if (b[rr * 8 + f] === ((color << 3) | PAWN)) { shield++; break; }
          }
          if (ownFiles[f] === 0) {
            mg -= sign * (kingCfg.openFileNearKingMg || 0);
            eg -= sign * (kingCfg.openFileNearKingEg || 0);
          }
        }
        mg += sign * shield * (kingCfg.pawnShieldMg || 0);
        eg += sign * shield * (kingCfg.pawnShieldEg || 0);
      }

      // tapered evaluation
      if (phase > MAX_PHASE) phase = MAX_PHASE;
      if (phase < 0) phase = 0;
      let score = (mg * phase + eg * (MAX_PHASE - phase)) / MAX_PHASE;
      const tempo = E.tempo || 0;
      if (this.side === WHITE) score += tempo; else score -= tempo;
      const whiteScore = Math.round(score);
      return this.side === WHITE ? whiteScore : -whiteScore;
    }

    // NNUE scaffold — belum implementsi; dipanggil hanya kalau enabled & loaded.
    loadNnueWeights(weights) {
      // Tahap berikutnya: parse weights, isi accumulator, set hooks.
      return false;
    }
    _nnueEvaluate() {
      return null;
    }

    // -----------------------------------------------------------------------
    // Time + TT
    // -----------------------------------------------------------------------
    _timeUp() {
      return Date.now() >= this.deadline;
    }

    _probeTT(depth, alpha, beta, ply) {
      const idx = this.hashLo & this.ttMask;
      if (!this.ttUsed[idx]) return null;
      if (this.ttKey[idx] !== this.hashHi || this.ttKeyLo[idx] !== this.hashLo) return null;
      const move = this.ttMove[idx];
      const ttDepth = this.ttDepth[idx];
      let sc = this.ttScore[idx];
      if (sc > MATE - 1000) sc -= ply;
      else if (sc < -MATE + 1000) sc += ply;
      const flag = this.ttFlag[idx];
      if (ttDepth >= depth) {
        if (flag === EXACT) return { hit: true, score: sc, move, flag, ttDepth };
        if (flag === LOWER && sc >= beta) return { hit: true, score: sc, move, flag, ttDepth };
        if (flag === UPPER && sc <= alpha) return { hit: true, score: sc, move, flag, ttDepth };
      }
      return { hit: false, score: sc, move, flag, ttDepth };
    }

    _storeTT(depth, score, flag, move, ply) {
      const idx = this.hashLo & this.ttMask;
      if (this.ttUsed[idx] && (this.ttKey[idx] !== this.hashHi || this.ttKeyLo[idx] !== this.hashLo)) {
        const oldDepth = this.ttDepth[idx];
        const oldAge = this.ttAge[idx];
        const margin = SEARCH.ttReplaceDepthMargin !== undefined ? SEARCH.ttReplaceDepthMargin : 3;
        if (oldAge === this.ttCurAge && oldDepth > depth + margin && this.ttFlag[idx] !== EXACT) return;
      }
      let ts = score;
      if (ts > MATE - 1000) ts += ply;
      else if (ts < -MATE + 1000) ts -= ply;
      this.ttUsed[idx] = 1;
      this.ttKey[idx] = this.hashHi;
      this.ttKeyLo[idx] = this.hashLo;
      this.ttScore[idx] = ts;
      this.ttDepth[idx] = depth;
      this.ttFlag[idx] = flag;
      this.ttMove[idx] = move;
      this.ttAge[idx] = this.ttCurAge;
    }

    _orderMoves(moves, ttMove, ply, prevMove) {
      const b = this.board;
      const n = moves.length;
      if (n < 2) return moves;
      const scored = new Array(n);
      const k1 = this.killers[ply * 2], k2 = this.killers[ply * 2 + 1];
      const cmIdx = prevMove ? (((prevMove & 63) * 64) + ((prevMove >> 6) & 63)) : 0;
      const counter = prevMove ? this.countermove[cmIdx] : 0;
      for (let i = 0; i < n; i++) {
        const m = moves[i];
        let s;
        if (m === ttMove) {
          s = 10000000;
        } else {
          const from = m & 63, to = (m >> 6) & 63, promo = (m >> 12) & 7;
          const piece = b[from];
          let captured = b[to];
          if (!captured && piece && (piece & 7) === PAWN && to === this.ep && (from & 7) !== (to & 7)) {
            captured = ((this.side ^ 1) << 3) | PAWN;
          }
          if (captured || promo) {
            const victimVal = captured ? SEE_VALUE[captured & 7] : 0;
            const attackerVal = piece ? SEE_VALUE[piece & 7] : 0;
            s = 2000000 + victimVal * 16 - attackerVal + (promo ? SEE_VALUE[promo] : 0);
            if (!promo && victimVal < attackerVal && this.see(m) < 0) s -= 800000;
          } else if (m === k1) {
            s = 1500000;
          } else if (m === k2) {
            s = 1400000;
          } else if (m === counter) {
            s = 1300000;
          } else {
            const histIdx = (piece ? (piece & 7) : PAWN) * 4096 + from * 64 + to;
            s = Math.min(this.history[histIdx], SEARCH.historyMax || 500000);
          }
        }
        scored[i] = [s, m];
      }
      scored.sort((a, b2) => b2[0] - a[0]);
      for (let i = 0; i < n; i++) moves[i] = scored[i][1];
      return moves;
    }

    _hasNonPawnMaterial(color) {
      const b = this.board;
      for (let sq = 0; sq < 64; sq++) {
        const p = b[sq];
        if (!p || (p >> 3) !== color) continue;
        const t = p & 7;
        if (t >= KNIGHT && t <= QUEEN) return true;
      }
      return false;
    }

    // -----------------------------------------------------------------------
    // Quiescence: stand pat, delta pruning, SEE pruning
    // -----------------------------------------------------------------------
    quiescence(alpha, beta, ply) {
      if (this.stopped) return 0;
      if ((++this.nodes & 2047) === 0 && this._timeUp()) { this.stopped = true; return 0; }
      if (ply > (QCFG.maxPly || 80)) return this.evaluate();

      const us = this.side;
      const inCheck = this.inCheck(us);
      let bestScore = -INF;
      let stand = -INF;
      if (!inCheck) {
        stand = this.evaluate();
        if (stand >= beta) return stand;
        if (stand > alpha) alpha = stand;
        bestScore = stand;
      }

      const pseudo = this.generatePseudoMoves();
      const moves = [];
      const deltaMargin = QCFG.deltaMargin !== undefined ? QCFG.deltaMargin : 180;
      for (let i = 0; i < pseudo.length; i++) {
        const m = pseudo[i];
        const from = m & 63, to = (m >> 6) & 63, promo = (m >> 12) & 7;
        const mover = this.board[from];
        let captured = this.board[to];
        if (!captured && mover && (mover & 7) === PAWN && to === this.ep && (from & 7) !== (to & 7)) {
          captured = ((us ^ 1) << 3) | PAWN;
        }
        if (inCheck) {
          moves.push(m);
        } else {
          if (!captured && !promo) continue;
          // delta pruning
          if (stand + (captured ? SEE_VALUE[captured & 7] : 0) +
              (promo ? SEE_VALUE[promo] : 0) + deltaMargin < alpha) continue;
          moves.push(m);
        }
      }
      if (moves.length > 1) this._orderMoves(moves, 0, ply, 0);

      let legal = 0;
      for (let i = 0; i < moves.length; i++) {
        const m = moves[i];
        const promo = (m >> 12) & 7;
        if (!inCheck && QCFG.seePruning && !promo && this.see(m) < 0) continue;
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
      if (bestScore === -INF) return inCheck ? -MATE + ply : stand;
      return bestScore;
    }

    // -----------------------------------------------------------------------
    // Negamax alpha-beta with modern pruning/reductions/extensions
    // -----------------------------------------------------------------------
    negamax(depth, alpha, beta, ply, prevMove) {
      if (this.stopped) return 0;
      if ((++this.nodes & 2047) === 0 && this._timeUp()) { this.stopped = true; return 0; }
      if (ply > (SEARCH.maxPly || 96)) return this.evaluate();
      if (ply > 0 && (this.isRepetition() || this.half >= 100)) return 0;

      const us = this.side;
      const inCheck = this.inCheck(us);
      const checkExt = EXT.checkExtension !== undefined ? EXT.checkExtension : 1;
      if (inCheck && ply < (EXT.checkExtensionMaxPly || 40)) depth += checkExt;
      if (depth <= 0) return this.quiescence(alpha, beta, ply);

      const alphaOrig = alpha;
      const probe = this._probeTT(depth, alpha, beta, ply);
      const ttMove = probe ? probe.move : 0;
      if (probe && probe.hit) return probe.score;

      let staticEval = 0;
      if (!inCheck) {
        staticEval = this.evaluate();

        // Reverse futility pruning
        const rfDepth = PRUNE.reverseFutilityDepth !== undefined ? PRUNE.reverseFutilityDepth : 6;
        if (depth <= rfDepth && Math.abs(beta) < MATE - 1000 &&
            staticEval - (PRUNE.reverseFutilityMargin || 80) * depth >= beta) {
          return staticEval;
        }

        // Razoring
        const razDepth = PRUNE.razoringDepth !== undefined ? PRUNE.razoringDepth : 3;
        if (depth <= razDepth && Math.abs(alpha) < MATE - 1000 &&
            staticEval + (PRUNE.razoringMargin || 250) * depth < alpha) {
          const q = this.quiescence(alpha, beta, ply);
          if (this.stopped) return 0;
          if (q < alpha) return q;
        }

        // Null move pruning
        const nullMinDepth = NULLM.minDepth !== undefined ? NULLM.minDepth : 3;
        if (depth >= nullMinDepth && staticEval >= beta && this._hasNonPawnMaterial(us)) {
          const baseR = NULLM.baseReduction !== undefined ? NULLM.baseReduction : 2;
          const div = NULLM.depthDivisor || 6;
          let R = baseR + Math.floor(depth / div);
          if (R > depth - 1) R = depth - 1;
          if (R < 1) R = 1;
          this._makeNull();
          const score = -this.negamax(depth - 1 - R, -beta, -beta + 1, ply + 1, 0);
          this._unmakeNull();
          if (this.stopped) return 0;
          if (score >= beta) return score >= MATE - 1000 ? beta : score;
        }
      }

      const moves = this._orderMoves(this.generatePseudoMoves(), ttMove, ply, prevMove);

      // Singular extension (ringan: hanya kalau TT lower bound & depth tinggi)
      let singularExt = 0;
      const singMin = EXT.singularMinDepth !== undefined ? EXT.singularMinDepth : 8;
      if (ttMove && depth >= singMin && !inCheck && probe && probe.flag === LOWER &&
          probe.ttDepth >= depth - 3 && Math.abs(probe.score) < MATE - 1000) {
        const seDepth = Math.max(1, (depth - 1) >> 1);
        const threshold = probe.score - (EXT.singularMargin || 50);
        let refuted = false;
        for (let i = 0; i < moves.length; i++) {
          const sm = moves[i];
          if (sm === ttMove) continue;
          this._make(sm);
          if (this.isAttacked(this.kingPos[us], us ^ 1)) { this._unmake(); continue; }
          const sc = -this.negamax(seDepth, -INF, -threshold, ply + 1, sm);
          this._unmake();
          if (this.stopped) return 0;
          if (-sc >= threshold) { refuted = true; break; }
        }
        if (!refuted) singularExt = 1;
      }

      let bestScore = -INF;
      let bestMove = 0;
      let legal = 0;
      const futDepth = PRUNE.futilityDepth !== undefined ? PRUNE.futilityDepth : 3;
      const futMargin = PRUNE.futilityMargin || 100;
      const seeCapMargin = PRUNE.seeCaptureMargin || 50;
      const lmrMinDepth = PRUNE.lmrMinDepth !== undefined ? PRUNE.lmrMinDepth : 3;
      const lmrMinMove = PRUNE.lmrMinMove !== undefined ? PRUNE.lmrMinMove : 3;
      const lmrDiv = PRUNE.lmrDivisor || 1.9;

      for (let i = 0; i < moves.length; i++) {
        const m = moves[i];
        const from = m & 63, to = (m >> 6) & 63, promo = (m >> 12) & 7;
        const mover = this.board[from];
        let captured = this.board[to];
        if (!captured && mover && (mover & 7) === PAWN && to === this.ep && (from & 7) !== (to & 7)) {
          captured = ((us ^ 1) << 3) | PAWN;
        }
        const isQuiet = !captured && !promo;

        if (!inCheck && legal > 0 && depth <= futDepth && isQuiet &&
            Math.abs(alpha) < MATE - 1000 && staticEval + futMargin * depth + 80 <= alpha) {
          continue;
        }

        this._make(m);
        if (this.isAttacked(this.kingPos[us], us ^ 1)) { this._unmake(); continue; }
        legal++;
        const givesCheck = this.inCheck(us ^ 1);

        if (!inCheck && depth <= 4 && legal > 1 && !isQuiet && !givesCheck &&
            Math.abs(alpha) < MATE - 1000 && this.see(m) < -seeCapMargin * depth) {
          this._unmake();
          continue;
        }

        let childDepth = depth - 1;
        if (m === ttMove && singularExt) childDepth++;
        let score;
        if (legal === 1) {
          score = -this.negamax(childDepth, -beta, -alpha, ply + 1, m);
        } else {
          let reduction = 0;
          if (depth >= lmrMinDepth && legal >= lmrMinMove && isQuiet && !inCheck && !givesCheck && childDepth >= 2) {
            reduction = Math.floor((Math.log(depth) * Math.log(legal)) / lmrDiv);
            if (reduction < 1) reduction = 1;
            if (reduction > childDepth - 1) reduction = childDepth - 1;
          }
          score = -this.negamax(childDepth - reduction, -alpha - 1, -alpha, ply + 1, m);
          if (!this.stopped && reduction > 0 && score > alpha) {
            score = -this.negamax(childDepth, -alpha - 1, -alpha, ply + 1, m);
          }
          if (!this.stopped && score > alpha && score < beta) {
            score = -this.negamax(childDepth, -beta, -alpha, ply + 1, m);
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
          if (isQuiet) {
            this.killers[ply * 2 + 1] = this.killers[ply * 2];
            this.killers[ply * 2] = m;
            const histIdx = (mover ? (mover & 7) : PAWN) * 4096 + from * 64 + to;
            const add = depth * depth;
            this.history[histIdx] = Math.min(SEARCH.historyMax || 500000, this.history[histIdx] + add);
            if (prevMove) {
              const cmIdx = ((prevMove & 63) * 64) + ((prevMove >> 6) & 63);
              this.countermove[cmIdx] = m;
            }
          }
          break;
        }
      }

      if (legal === 0) return inCheck ? -MATE + ply : 0;
      if (bestScore === -INF) bestScore = staticEval;

      let flag = EXACT;
      if (bestScore <= alphaOrig) flag = UPPER;
      else if (bestScore >= beta) flag = LOWER;
      this._storeTT(depth, bestScore, flag, bestMove, ply);
      return bestScore;
    }

    _searchRoot(depth, alpha, beta, rootMoves, prevMove) {
      const alphaOrig = alpha;
      let bestScore = -INF;
      let bestMove = 0;
      let searched = 0;
      const scoredMoves = [];
      for (let i = 0; i < rootMoves.length; i++) {
        const m = rootMoves[i];
        this._make(m);
        let score;
        if (searched === 0) {
          score = -this.negamax(depth - 1, -beta, -alpha, 1, m);
        } else {
          score = -this.negamax(depth - 1, -alpha - 1, -alpha, 1, m);
          if (!this.stopped && score > alpha && score < beta) {
            score = -this.negamax(depth - 1, -beta, -alpha, 1, m);
          }
        }
        this._unmake();
        if (this.stopped) return { stopped: true, bestMove, bestScore, searched, scoredMoves };
        searched++;
        scoredMoves.push({ m, score });
        if (score > bestScore) { bestScore = score; bestMove = m; }
        if (score > alpha) alpha = score;
        if (alpha >= beta) break;
      }
      let flag = EXACT;
      if (bestScore <= alphaOrig) flag = UPPER;
      else if (bestScore >= beta) flag = LOWER;
      return { stopped: false, bestMove, bestScore, searched, flag, scoredMoves };
    }

    // Susun maksimal n saran dari root move search yang sama. bestMove selalu
    // ditaruh pertama; langkah yang belum punya skor search diberi skor statis.
    _rootSuggestions(rootMoves, scoredMoves, bestMove, bestScore, n) {
      const scores = {};
      if (scoredMoves) {
        for (let i = 0; i < scoredMoves.length; i++) scores[scoredMoves[i].m] = scoredMoves[i].score;
      }
      const out = [];
      const seen = {};
      const add = (m, sc) => {
        if (!m || seen[m] || out.length >= n) return;
        seen[m] = true;
        out.push({ move: moveToUci(m), score: typeof sc === 'number' && isFinite(sc) ? sc : 0 });
      };
      if (bestMove) add(bestMove, bestScore);
      const rest = [];
      for (let i = 0; i < rootMoves.length; i++) {
        const m = rootMoves[i];
        if (seen[m]) continue;
        let sc;
        if (Object.prototype.hasOwnProperty.call(scores, m)) sc = scores[m];
        else {
          this._make(m);
          sc = -this.evaluate();
          this._unmake();
        }
        rest.push({ m, score: sc });
      }
      rest.sort((a, b) => b.score - a.score);
      for (let i = 0; i < rest.length && out.length < n; i++) add(rest[i].m, rest[i].score);
      return out;
    }

    _mateFromScore(score) {
      if (score > MATE - 1000) return Math.ceil((MATE - score) / 2);
      if (score < -MATE + 1000) return -Math.ceil((MATE + score) / 2);
      return 0;
    }

    search(fen, opts = {}) {
      this.loadFen(fen);
      const movetime = opts.movetime !== undefined ? opts.movetime : 1000;
      const depthLimit = opts.depth && opts.depth > 0 ? opts.depth : 64;
      const start = Date.now();
      const minTime = TIME.minMoveTime || 10;
      if (movetime > minTime) {
        this.deadline = start + Math.max(1, Math.floor(movetime * (TIME.hardLimitFactor || 0.96)));
        this.softDeadline = start + Math.max(1, Math.floor(movetime * (TIME.softLimitFactor || 0.58)));
      } else if (movetime > 0) {
        this.deadline = start + movetime;
        this.softDeadline = start + movetime;
      } else {
        this.deadline = Infinity;
        this.softDeadline = Infinity;
      }
      this.stopped = false;
      this.nodes = 0;
      this.onInfo = opts.onInfo || null;
      this.killers.fill(0);
      this.history.fill(0);
      this.countermove.fill(0);
      this.maxDepthReached = 0;
      this.ttCurAge = (this.ttCurAge + 1) & 0x3f;
      if (this.ttCurAge === 0) { this.ttCurAge = 1; }

      const rootMoves = this._orderMoves(this.generateLegalMoves(), 0, 0, 0);
      if (rootMoves.length === 0) {
        const inChk = this.inCheck(this.side);
        return {
          bestMove: null, bestMoveInt: 0,
          score: inChk ? -MATE : 0,
          mate: 0, depth: 0, nodes: this.nodes, time: 0,
          suggestions: []
        };
      }
      if (rootMoves.length === 1) {
        // Hanya satu langkah legal: langsung kembalikan, kecuali butuh skor.
      }

      let bestMoveInt = rootMoves[0];
      let bestScore = 0;
      let completedDepth = 0;
      let prevScore = 0;
      let suggestions = this._rootSuggestions(rootMoves, null, bestMoveInt, 0, 3);
      const asp = SEARCH.aspiration || { enabled: true, initialDelta: 25, maxDelta: 500 };

      for (let depth = 1; depth <= depthLimit; depth++) {
        if (completedDepth > 0 && Date.now() >= this.softDeadline) break;
        let alpha = -INF, beta = INF;
        if (asp.enabled && depth >= 4 && Math.abs(prevScore) < MATE - 1000) {
          alpha = Math.max(-INF, prevScore - (asp.initialDelta || 25));
          beta = Math.min(INF, prevScore + (asp.initialDelta || 25));
        }
        let res = null;
        let delta = asp.initialDelta || 25;
        for (let tries = 0; tries < 8; tries++) {
          res = this._searchRoot(depth, alpha, beta, rootMoves, 0);
          if (res.stopped) break;
          if (res.bestScore <= alpha && alpha > -INF) {
            delta = Math.min(asp.maxDelta || 500, delta * 2);
            alpha = Math.max(-INF, alpha - delta);
            continue;
          }
          if (res.bestScore >= beta && beta < INF) {
            delta = Math.min(asp.maxDelta || 500, delta * 2);
            beta = Math.min(INF, beta + delta);
            continue;
          }
          break;
        }
        if (!res || res.stopped) break;
        completedDepth = depth;
        bestMoveInt = res.bestMove || bestMoveInt;
        bestScore = res.bestScore;
        prevScore = bestScore;
        this.maxDepthReached = depth;
        this._storeTT(depth, bestScore, EXACT, bestMoveInt, 0);

        const pos = rootMoves.indexOf(bestMoveInt);
        if (pos > 0) { rootMoves.splice(pos, 1); rootMoves.unshift(bestMoveInt); }
        suggestions = this._rootSuggestions(rootMoves, res.scoredMoves, bestMoveInt, bestScore, 3);

        const info = {
          depth: depth,
          score: bestScore,
          mate: this._mateFromScore(bestScore),
          bestMove: moveToUci(bestMoveInt),
          bestMoveInt: bestMoveInt,
          nodes: this.nodes,
          time: Date.now() - start,
          nps: Math.round(this.nodes / Math.max(1, (Date.now() - start) / 1000))
        };
        if (this.onInfo) this.onInfo(info);
        if (Math.abs(bestScore) > MATE - 1000) break;
        if (Date.now() >= this.softDeadline) break;
      }

      if (!completedDepth) {
        // Waktu habis sebelum depth 1 selesai; tetap kasih langkah legal pertama.
        bestScore = 0;
      }
      return {
        bestMove: moveToUci(bestMoveInt), bestMoveInt,
        score: bestScore, mate: this._mateFromScore(bestScore),
        depth: completedDepth, nodes: this.nodes, time: Date.now() - start,
        suggestions: suggestions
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

    // Top-N saran langkah (default 3). Skor dari sudut pandang pemain yang jalan.
    topMoves(fen, opts = {}, n = 3) {
      this.loadFen(fen);
      this.stopped = false;
      const depthLimit = (opts && opts.depth && opts.depth > 0) ? opts.depth : 4;
      const movetime = opts && opts.movetime !== undefined ? opts.movetime : 0;
      const start = Date.now();
      if (movetime > 0) {
        this.deadline = start + Math.max(1, Math.floor(movetime * (TIME.hardLimitFactor || 0.96)));
        this.softDeadline = start + Math.max(1, Math.floor(movetime * (TIME.softLimitFactor || 0.58)));
      } else {
        this.deadline = Infinity;
        this.softDeadline = Infinity;
      }
      this.nodes = 0;
      this.killers.fill(0);
      this.history.fill(0);
      this.countermove.fill(0);
      this.ttCurAge = (this.ttCurAge + 1) & 0x3f;
      if (this.ttCurAge === 0) this.ttCurAge = 1;

      let rootMoves = this.generateLegalMoves();
      if (!rootMoves.length) return [];
      rootMoves = this._orderMoves(rootMoves, 0, 0, 0);

      // Skor statis cepat untuk semua langkah root: jaminan selalu ada
      // peringkat/saran yang masuk akal walau waktu habis sebelum depth 1 selesai.
      const quick = rootMoves.map(m => {
        this._make(m);
        const val = -this.evaluate();
        this._unmake();
        return { m, score: val };
      });
      quick.sort((a, b) => b.score - a.score);
      let order = quick.map(x => x.m);
      let results = quick.slice(0, n).map(x => ({ move: moveToUci(x.m), score: x.score }));

      for (let depth = 1; depth <= depthLimit; depth++) {
        if (Date.now() >= this.softDeadline) break;
        const iter = [];
        let aborted = false;
        for (let i = 0; i < order.length; i++) {
          const m = order[i];
          this._make(m);
          const val = -this.negamax(depth - 1, -INF, INF, 1, m);
          this._unmake();
          if (this.stopped) { aborted = true; break; }
          iter.push({ m, score: val });
        }
        if (aborted || !iter.length) break;
        iter.sort((a, b) => b.score - a.score);
        order = iter.map(x => x.m);
        results = iter.slice(0, n).map(x => ({ move: moveToUci(x.m), score: x.score }));
        if (Date.now() >= this.softDeadline) break;
        if (results.length && Math.abs(results[0].score) > MATE - 1000) break;
      }
      return results;
    }
  }

  ChessEngine.WHITE = WHITE;
  ChessEngine.BLACK = BLACK;
  ChessEngine.MATE = MATE;
  ChessEngine.PARAMS = PARAMS;
  ChessEngine.moveToUci = moveToUci;
  ChessEngine.uciToMove = uciToMove;
  return ChessEngine;
});
