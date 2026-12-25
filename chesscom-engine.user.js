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

/* ===== Alds Chess Engine (embedded copy: params.h + engine.js) ===== */
/* Alds Chess Engine — central tuning parameters (v1.1.6)
 * Semua angka evaluasi & search ada di file ini biar gampang dituning.
 * Formatnya JavaScript valid (UMD) walau namanya params.h, jadi bisa dipakai
 * langsung oleh engine.js di Node maupun di-inline ke userscript oleh build.js.
 * Square index: a1 = 0 ... h8 = 63 (sudut putih di bawah).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports && typeof window === 'undefined') module.exports = factory();
  else root.ALDS_PARAMS = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const P = {
    version: '1.1.6',

    // -----------------------------------------------------------------------
    // Material (mg / eg, centipawn)
    // -----------------------------------------------------------------------
    material: {
      mg: [0, 100, 320, 330, 500, 900, 0],
      eg: [0, 120, 330, 340, 520, 950, 0],
      // Dipakai untuk SEE / move ordering (tetap, bukan bagian eval tapered)
      see: [0, 100, 320, 330, 500, 900, 20000],
      phaseWeight: [0, 0, 1, 1, 2, 4, 0],
      maxPhase: 24
    },

    // -----------------------------------------------------------------------
    // Piece-square tables (a1=0..h8=63, dari sudut putih)
    // -----------------------------------------------------------------------
    pst: {
      pawnMg: [
          0,   0,   0,   0,   0,   0,   0,   0,
         98, 134,  61,  95,  68, 126,  34, -11,
         -6,   7,  26,  31,  65,  56,  25, -20,
        -14,  13,   6,  21,  23,  12,  17, -23,
        -27,  -2,  -5,  12,  17,   6,  10, -25,
        -26,  -4,  -4, -10,   3,   3,  33, -12,
        -35,  -1, -20, -23, -15,  24,  38, -22,
          0,   0,   0,   0,   0,   0,   0,   0
      ],
      pawnEg: [
          0,   0,   0,   0,   0,   0,   0,   0,
        178, 173, 158, 134, 147, 132, 165, 187,
         94, 100,  85,  67,  56,  53,  82,  84,
         32,  24,  13,   5,  -2,   4,  17,  17,
         13,   9,   3,  -4, -20, -13,   4,  -1,
          4,   7,  -6,   1,   0,  -5,  -1,  -8,
         13,   8,   8,  10,  13,   0,   2,  -7,
          0,   0,   0,   0,   0,   0,   0,   0
      ],
      knightMg: [
       -167, -89, -34, -49,  61, -97, -15, -107,
        -73, -41,  72,  36,  23,  62,   7,  -17,
        -47,  60,  37,  65,  84, 129,  73,   44,
         -9,  17,  19,  53,  37,  69,  18,   22,
        -13,   4,  16,  13,  28,  19,  21,   -8,
        -23,  -9,  12,  10,  19,  17,  25,  -16,
        -29, -53, -12,  -3,  -1,  18, -14,  -19,
       -105, -21, -58, -33, -17, -28, -19,  -23
      ],
      knightEg: [
        -58, -38, -13, -28, -31, -27, -63, -99,
        -25,  -8, -25,  -2,  -9, -25, -24, -52,
        -24, -20,  10,   9,  -1,  -9, -19, -41,
        -17,   3,  22,  22,  22,  11,   8, -18,
        -18,  -6,  16,  25,  16,  17,   4, -18,
        -23,  -3,  -1,  15,  10,  -3, -20, -22,
        -42, -20, -10,  -5,  -2, -20, -23, -44,
        -29, -51, -23, -15, -22, -18, -50, -64
      ],
      bishopMg: [
        -29,   4, -82, -37, -25, -42,   7,  -8,
        -26,  16, -18, -13,  30,  59,  18, -47,
        -16,  37,  43,  40,  35,  50,  37,  -2,
         -4,   5,  19,  50,  37,  37,   7,  -2,
         -6,  13,  13,  26,  34,  12,  10,   4,
          0,  15,  15,  15,  14,  27,  18,  10,
          4,  15,  16,   0,   7,  21,  33,   1,
        -33,  -3, -14, -21, -13, -12, -39, -21
      ],
      bishopEg: [
        -53,  -5,  -8, -23, -15, -22, -14, -24,
        -15,  -1,   8,   8,   4,   1,  -5,  -3,
          0,   1,   1,   3,   1,  -1,  -3,   1,
         -2,  -1,   3,   2,   2,   7,   7,   4,
         -1,   3,   3,   6,   3,   3,   2,   3,
          0,   4,   1,   1,   2,   4,   2,   2,
          1,   3,   2,   1,   1,   1,   2,   3,
        -23,  -5, -10, -11,  -7,  -9, -12, -14
      ],
      rookMg: [
         32,  42,  32,  51,  63,   9,  31,  43,
         27,  32,  58,  62,  80,  67,  26,  44,
         -5,  19,  26,  36,  17,  45,  61,  16,
        -24, -11,   7,  26,  24,  35,  -8, -20,
        -36, -26, -12,  -1,   9,  -7,   6, -23,
        -45, -25, -16, -17,   3,   0,  -5, -33,
        -44, -16, -20,  -9,  -1,  11,  -6, -71,
        -19, -13,   1,  17,  16,   7, -37, -26
      ],
      rookEg: [
         13,  10,  18,  15,  12,  12,   8,   5,
         11,  13,  13,  11,  -3,   3,   8,   3,
          7,   7,   7,   5,   4,  -3,  -5,  -3,
          4,   3,  13,   1,   2,   1,  -1,   2,
          3,   5,   8,   4,  -5,  -6,  -8, -11,
         -4,   0,  -5,  -1,  -7, -12,  -8, -16,
         -6,  -6,   0,   2,  -9,  -9, -11,  -3,
         -9,   2,   3,  -1,  -5, -13,   4, -20
      ],
      queenMg: [
        -28,   0,  29,  12,  59,  44,  43,  45,
        -24, -39,  -5,   1, -16,  57,  28,  54,
        -13, -17,   7,   8,  29,  56,  47,  57,
        -27, -27, -16, -16,  -1,  17,  -2,   1,
         -9, -26,  -9, -10,  -2,  -4,   3,  -3,
        -14,   2, -11,  -2,  -5,   2,  14,   5,
        -35,  -8,  11,   2,   8,  15,  -3,   1,
         -1, -18,  -9,  10, -15, -25, -31, -50
      ],
      queenEg: [
         -9,  22,  22,  27,  27,  19,  10,  20,
        -17,  20,  32,  41,  58,  25,  30,   0,
        -20,   6,   9,  49,  47,  35,  19,   9,
          3,  22,  24,  45,  57,  40,  57,  36,
        -18,  28,  19,  47,  31,  34,  39,  23,
        -16, -27,  15,   6,   9,  17,  10,   5,
        -22, -23, -30, -16, -16, -23, -36, -32,
        -33, -28, -22, -43,  -5, -32, -20, -41
      ],
      kingMg: [
        -65,  23,  16, -15, -56, -34,   2,  13,
         29,  -1, -20,  -7,  -8,  -4, -38, -29,
         -9,  24,   2, -16, -20,   6,  22, -22,
        -17, -20, -12, -27, -30, -25, -14, -36,
        -49,  -1, -27, -39, -46, -44, -33, -51,
        -14, -14, -22, -46, -44, -30, -15, -27,
          1,   7,  -8, -64, -43, -16,   9,   8,
        -15,  36,  12, -54,   8, -28,  24,  14
      ],
      kingEg: [
        -74, -35, -18, -18, -11,  15,   4, -17,
        -12,  17,  14,  17,  17,  38,  23,  11,
         10,  17,  23,  15,  20,  45,  44,  13,
         -8,  22,  24,  27,  26,  33,  26,   3,
        -18,  -4,  21,  24,  27,  23,   9, -11,
        -19,  -3,  11,  21,  23,  16,   7,  -9,
        -27, -11,   4,  13,  14,   4,  -5, -17,
        -53, -34, -21, -11, -28, -14, -24, -43
      ]
    },

    // -----------------------------------------------------------------------
    // Evaluasi posisi (semua mg/eg, centipawn)
    // -----------------------------------------------------------------------
    eval: {
      tempo: 10,                    // bonus giliran jalan (mg)
      bishopPairMg: 25,
      bishopPairEg: 45,

      mobilityMg: [0, 4, 3, 2, 1, 0, 0],   // per piece type (0..6)
      mobilityEg: [0, 3, 3, 4, 2, 0, 0],
      mobilityCap: 16,

      pawn: {
        doubledMg: 12,
        doubledEg: 24,
        isolatedMg: 14,
        isolatedEg: 18,
        connectedMg: 8,
        connectedEg: 10,
        // Bonus pion passed by relative rank (0..7, rank dari sudut pion sendiri)
        passedMg: [0, 5, 12, 22, 42, 68, 100, 0],
        passedEg: [0, 12, 24, 46, 78, 126, 190, 0],
        passedBlockedFactor: 0.5,
        shelterRankPenalty: 24         // kalau pion perisai udah maju jauh
      },

      rook: {
        openFileMg: 26,
        openFileEg: 12,
        semiOpenFileMg: 13,
        semiOpenFileEg: 7,
        seventhRankMg: 18,
        seventhRankEg: 12
      },

      king: {
        // Bobot serangan piece musuh ke ring sekitar raja (mg)
        ringAttackWeight: [0, 0, 4, 3, 2, 5, 0],
        ringAttackScale: 3,            // dikali jumlah attacker / 2
        ringAttackCap: 60,
        pawnShieldMg: 12,
        pawnShieldEg: 4,
        openFileNearKingMg: 18,
        openFileNearKingEg: 6,
        kingZoneFiles: 3              // file di kiri/kanan raja yang dicek
      },

      bishopPairMobilityBonus: 0,
      scaleEndgame: {
        // Faktor tambahan saat sudah tidak ada pion (endgame murni)
        noPawns: 1.0,
        oppositeBishops: 1.0
      }
    },

    // -----------------------------------------------------------------------
    // Search & time management
    // -----------------------------------------------------------------------
    search: {
      ttSizeDefault: 1 << 19,
      ttReplaceDepthMargin: 3,
      maxPly: 96,
      aspiration: { enabled: true, initialDelta: 25, maxDelta: 500 },
      time: {
        softLimitFactor: 0.58,   // mulai berhenti di antara iterasi setelah 58% waktu
        hardLimitFactor: 0.96,   // batas mutlak (dicek di dalam search)
        minMoveTime: 10          // ms; di bawah ini dianggap tanpa batas waktu
      },
      nullMove: {
        minDepth: 3,
        baseReduction: 2,
        depthDivisor: 6,
        evalMargin: 0
      },
      pruning: {
        reverseFutilityDepth: 6,
        reverseFutilityMargin: 80,
        razoringDepth: 3,
        razoringMargin: 250,
        futilityDepth: 3,
        futilityMargin: 100,
        seeCaptureMargin: 50,
        seeQuietMargin: 0,
        lmrMinDepth: 3,
        lmrMinMove: 3,
        lmrQuietOnly: true,
        lmrDivisor: 1.9
      },
      extensions: {
        checkExtension: 1,
        checkExtensionMaxPly: 40,
        singularMinDepth: 8,
        singularMargin: 50
      },
      quiescence: {
        maxPly: 80,
        deltaMargin: 180,
        seePruning: true
      },
      historyMax: 500000
    },

    // -----------------------------------------------------------------------
    // Struktur NNUE — disiapkan untuk tahap berikutnya, BELUM diimplementasi.
    // Engine masih memakai evaluasi klasik (tapered eval + PST di atas).
    // -----------------------------------------------------------------------
    nnue: {
      enabled: false,
      version: 0,
      architecture: '768x256x2x32x1 (HalfKP-like, rencana)',
      inputFeatures: 768,
      accumulatorSize: 256,
      hiddenSize: 32,
      outputBuckets: 8,
      quantization: { scale: 400, qa: 255, qb: 64 },
      weightsUrl: null,
      weightsLoaded: false,
      // Hook yang nanti diisi: { init(), addPiece(), removePiece(), evaluate() }
      hooks: null
    }
  };

  // Tabel di atas ditulis urutan rank 8 -> rank 1 (standar referensi tuning).
  // Engine memakai a1 = 0, jadi balik urutan rank-nya sekali di sini.
  function flipRanks(a) {
    const out = new Array(64);
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) out[r * 8 + f] = a[(7 - r) * 8 + f];
    }
    return out;
  }
  for (const k of Object.keys(P.pst)) P.pst[k] = flipRanks(P.pst[k]);

  return P;
});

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

/* ===== Engine source string for Web Worker ===== */
const ENGINE_SOURCE = "/* Alds Chess Engine — central tuning parameters (v1.1.6)\n * Semua angka evaluasi & search ada di file ini biar gampang dituning.\n * Formatnya JavaScript valid (UMD) walau namanya params.h, jadi bisa dipakai\n * langsung oleh engine.js di Node maupun di-inline ke userscript oleh build.js.\n * Square index: a1 = 0 ... h8 = 63 (sudut putih di bawah).\n */\n(function (root, factory) {\n  if (typeof module === 'object' && module.exports && typeof window === 'undefined') module.exports = factory();\n  else root.ALDS_PARAMS = factory();\n})(typeof self !== 'undefined' ? self : this, function () {\n  'use strict';\n\n  const P = {\n    version: '1.1.6',\n\n    // -----------------------------------------------------------------------\n    // Material (mg / eg, centipawn)\n    // -----------------------------------------------------------------------\n    material: {\n      mg: [0, 100, 320, 330, 500, 900, 0],\n      eg: [0, 120, 330, 340, 520, 950, 0],\n      // Dipakai untuk SEE / move ordering (tetap, bukan bagian eval tapered)\n      see: [0, 100, 320, 330, 500, 900, 20000],\n      phaseWeight: [0, 0, 1, 1, 2, 4, 0],\n      maxPhase: 24\n    },\n\n    // -----------------------------------------------------------------------\n    // Piece-square tables (a1=0..h8=63, dari sudut putih)\n    // -----------------------------------------------------------------------\n    pst: {\n      pawnMg: [\n          0,   0,   0,   0,   0,   0,   0,   0,\n         98, 134,  61,  95,  68, 126,  34, -11,\n         -6,   7,  26,  31,  65,  56,  25, -20,\n        -14,  13,   6,  21,  23,  12,  17, -23,\n        -27,  -2,  -5,  12,  17,   6,  10, -25,\n        -26,  -4,  -4, -10,   3,   3,  33, -12,\n        -35,  -1, -20, -23, -15,  24,  38, -22,\n          0,   0,   0,   0,   0,   0,   0,   0\n      ],\n      pawnEg: [\n          0,   0,   0,   0,   0,   0,   0,   0,\n        178, 173, 158, 134, 147, 132, 165, 187,\n         94, 100,  85,  67,  56,  53,  82,  84,\n         32,  24,  13,   5,  -2,   4,  17,  17,\n         13,   9,   3,  -4, -20, -13,   4,  -1,\n          4,   7,  -6,   1,   0,  -5,  -1,  -8,\n         13,   8,   8,  10,  13,   0,   2,  -7,\n          0,   0,   0,   0,   0,   0,   0,   0\n      ],\n      knightMg: [\n       -167, -89, -34, -49,  61, -97, -15, -107,\n        -73, -41,  72,  36,  23,  62,   7,  -17,\n        -47,  60,  37,  65,  84, 129,  73,   44,\n         -9,  17,  19,  53,  37,  69,  18,   22,\n        -13,   4,  16,  13,  28,  19,  21,   -8,\n        -23,  -9,  12,  10,  19,  17,  25,  -16,\n        -29, -53, -12,  -3,  -1,  18, -14,  -19,\n       -105, -21, -58, -33, -17, -28, -19,  -23\n      ],\n      knightEg: [\n        -58, -38, -13, -28, -31, -27, -63, -99,\n        -25,  -8, -25,  -2,  -9, -25, -24, -52,\n        -24, -20,  10,   9,  -1,  -9, -19, -41,\n        -17,   3,  22,  22,  22,  11,   8, -18,\n        -18,  -6,  16,  25,  16,  17,   4, -18,\n        -23,  -3,  -1,  15,  10,  -3, -20, -22,\n        -42, -20, -10,  -5,  -2, -20, -23, -44,\n        -29, -51, -23, -15, -22, -18, -50, -64\n      ],\n      bishopMg: [\n        -29,   4, -82, -37, -25, -42,   7,  -8,\n        -26,  16, -18, -13,  30,  59,  18, -47,\n        -16,  37,  43,  40,  35,  50,  37,  -2,\n         -4,   5,  19,  50,  37,  37,   7,  -2,\n         -6,  13,  13,  26,  34,  12,  10,   4,\n          0,  15,  15,  15,  14,  27,  18,  10,\n          4,  15,  16,   0,   7,  21,  33,   1,\n        -33,  -3, -14, -21, -13, -12, -39, -21\n      ],\n      bishopEg: [\n        -53,  -5,  -8, -23, -15, -22, -14, -24,\n        -15,  -1,   8,   8,   4,   1,  -5,  -3,\n          0,   1,   1,   3,   1,  -1,  -3,   1,\n         -2,  -1,   3,   2,   2,   7,   7,   4,\n         -1,   3,   3,   6,   3,   3,   2,   3,\n          0,   4,   1,   1,   2,   4,   2,   2,\n          1,   3,   2,   1,   1,   1,   2,   3,\n        -23,  -5, -10, -11,  -7,  -9, -12, -14\n      ],\n      rookMg: [\n         32,  42,  32,  51,  63,   9,  31,  43,\n         27,  32,  58,  62,  80,  67,  26,  44,\n         -5,  19,  26,  36,  17,  45,  61,  16,\n        -24, -11,   7,  26,  24,  35,  -8, -20,\n        -36, -26, -12,  -1,   9,  -7,   6, -23,\n        -45, -25, -16, -17,   3,   0,  -5, -33,\n        -44, -16, -20,  -9,  -1,  11,  -6, -71,\n        -19, -13,   1,  17,  16,   7, -37, -26\n      ],\n      rookEg: [\n         13,  10,  18,  15,  12,  12,   8,   5,\n         11,  13,  13,  11,  -3,   3,   8,   3,\n          7,   7,   7,   5,   4,  -3,  -5,  -3,\n          4,   3,  13,   1,   2,   1,  -1,   2,\n          3,   5,   8,   4,  -5,  -6,  -8, -11,\n         -4,   0,  -5,  -1,  -7, -12,  -8, -16,\n         -6,  -6,   0,   2,  -9,  -9, -11,  -3,\n         -9,   2,   3,  -1,  -5, -13,   4, -20\n      ],\n      queenMg: [\n        -28,   0,  29,  12,  59,  44,  43,  45,\n        -24, -39,  -5,   1, -16,  57,  28,  54,\n        -13, -17,   7,   8,  29,  56,  47,  57,\n        -27, -27, -16, -16,  -1,  17,  -2,   1,\n         -9, -26,  -9, -10,  -2,  -4,   3,  -3,\n        -14,   2, -11,  -2,  -5,   2,  14,   5,\n        -35,  -8,  11,   2,   8,  15,  -3,   1,\n         -1, -18,  -9,  10, -15, -25, -31, -50\n      ],\n      queenEg: [\n         -9,  22,  22,  27,  27,  19,  10,  20,\n        -17,  20,  32,  41,  58,  25,  30,   0,\n        -20,   6,   9,  49,  47,  35,  19,   9,\n          3,  22,  24,  45,  57,  40,  57,  36,\n        -18,  28,  19,  47,  31,  34,  39,  23,\n        -16, -27,  15,   6,   9,  17,  10,   5,\n        -22, -23, -30, -16, -16, -23, -36, -32,\n        -33, -28, -22, -43,  -5, -32, -20, -41\n      ],\n      kingMg: [\n        -65,  23,  16, -15, -56, -34,   2,  13,\n         29,  -1, -20,  -7,  -8,  -4, -38, -29,\n         -9,  24,   2, -16, -20,   6,  22, -22,\n        -17, -20, -12, -27, -30, -25, -14, -36,\n        -49,  -1, -27, -39, -46, -44, -33, -51,\n        -14, -14, -22, -46, -44, -30, -15, -27,\n          1,   7,  -8, -64, -43, -16,   9,   8,\n        -15,  36,  12, -54,   8, -28,  24,  14\n      ],\n      kingEg: [\n        -74, -35, -18, -18, -11,  15,   4, -17,\n        -12,  17,  14,  17,  17,  38,  23,  11,\n         10,  17,  23,  15,  20,  45,  44,  13,\n         -8,  22,  24,  27,  26,  33,  26,   3,\n        -18,  -4,  21,  24,  27,  23,   9, -11,\n        -19,  -3,  11,  21,  23,  16,   7,  -9,\n        -27, -11,   4,  13,  14,   4,  -5, -17,\n        -53, -34, -21, -11, -28, -14, -24, -43\n      ]\n    },\n\n    // -----------------------------------------------------------------------\n    // Evaluasi posisi (semua mg/eg, centipawn)\n    // -----------------------------------------------------------------------\n    eval: {\n      tempo: 10,                    // bonus giliran jalan (mg)\n      bishopPairMg: 25,\n      bishopPairEg: 45,\n\n      mobilityMg: [0, 4, 3, 2, 1, 0, 0],   // per piece type (0..6)\n      mobilityEg: [0, 3, 3, 4, 2, 0, 0],\n      mobilityCap: 16,\n\n      pawn: {\n        doubledMg: 12,\n        doubledEg: 24,\n        isolatedMg: 14,\n        isolatedEg: 18,\n        connectedMg: 8,\n        connectedEg: 10,\n        // Bonus pion passed by relative rank (0..7, rank dari sudut pion sendiri)\n        passedMg: [0, 5, 12, 22, 42, 68, 100, 0],\n        passedEg: [0, 12, 24, 46, 78, 126, 190, 0],\n        passedBlockedFactor: 0.5,\n        shelterRankPenalty: 24         // kalau pion perisai udah maju jauh\n      },\n\n      rook: {\n        openFileMg: 26,\n        openFileEg: 12,\n        semiOpenFileMg: 13,\n        semiOpenFileEg: 7,\n        seventhRankMg: 18,\n        seventhRankEg: 12\n      },\n\n      king: {\n        // Bobot serangan piece musuh ke ring sekitar raja (mg)\n        ringAttackWeight: [0, 0, 4, 3, 2, 5, 0],\n        ringAttackScale: 3,            // dikali jumlah attacker / 2\n        ringAttackCap: 60,\n        pawnShieldMg: 12,\n        pawnShieldEg: 4,\n        openFileNearKingMg: 18,\n        openFileNearKingEg: 6,\n        kingZoneFiles: 3              // file di kiri/kanan raja yang dicek\n      },\n\n      bishopPairMobilityBonus: 0,\n      scaleEndgame: {\n        // Faktor tambahan saat sudah tidak ada pion (endgame murni)\n        noPawns: 1.0,\n        oppositeBishops: 1.0\n      }\n    },\n\n    // -----------------------------------------------------------------------\n    // Search & time management\n    // -----------------------------------------------------------------------\n    search: {\n      ttSizeDefault: 1 << 19,\n      ttReplaceDepthMargin: 3,\n      maxPly: 96,\n      aspiration: { enabled: true, initialDelta: 25, maxDelta: 500 },\n      time: {\n        softLimitFactor: 0.58,   // mulai berhenti di antara iterasi setelah 58% waktu\n        hardLimitFactor: 0.96,   // batas mutlak (dicek di dalam search)\n        minMoveTime: 10          // ms; di bawah ini dianggap tanpa batas waktu\n      },\n      nullMove: {\n        minDepth: 3,\n        baseReduction: 2,\n        depthDivisor: 6,\n        evalMargin: 0\n      },\n      pruning: {\n        reverseFutilityDepth: 6,\n        reverseFutilityMargin: 80,\n        razoringDepth: 3,\n        razoringMargin: 250,\n        futilityDepth: 3,\n        futilityMargin: 100,\n        seeCaptureMargin: 50,\n        seeQuietMargin: 0,\n        lmrMinDepth: 3,\n        lmrMinMove: 3,\n        lmrQuietOnly: true,\n        lmrDivisor: 1.9\n      },\n      extensions: {\n        checkExtension: 1,\n        checkExtensionMaxPly: 40,\n        singularMinDepth: 8,\n        singularMargin: 50\n      },\n      quiescence: {\n        maxPly: 80,\n        deltaMargin: 180,\n        seePruning: true\n      },\n      historyMax: 500000\n    },\n\n    // -----------------------------------------------------------------------\n    // Struktur NNUE — disiapkan untuk tahap berikutnya, BELUM diimplementasi.\n    // Engine masih memakai evaluasi klasik (tapered eval + PST di atas).\n    // -----------------------------------------------------------------------\n    nnue: {\n      enabled: false,\n      version: 0,\n      architecture: '768x256x2x32x1 (HalfKP-like, rencana)',\n      inputFeatures: 768,\n      accumulatorSize: 256,\n      hiddenSize: 32,\n      outputBuckets: 8,\n      quantization: { scale: 400, qa: 255, qb: 64 },\n      weightsUrl: null,\n      weightsLoaded: false,\n      // Hook yang nanti diisi: { init(), addPiece(), removePiece(), evaluate() }\n      hooks: null\n    }\n  };\n\n  // Tabel di atas ditulis urutan rank 8 -> rank 1 (standar referensi tuning).\n  // Engine memakai a1 = 0, jadi balik urutan rank-nya sekali di sini.\n  function flipRanks(a) {\n    const out = new Array(64);\n    for (let r = 0; r < 8; r++) {\n      for (let f = 0; f < 8; f++) out[r * 8 + f] = a[(7 - r) * 8 + f];\n    }\n    return out;\n  }\n  for (const k of Object.keys(P.pst)) P.pst[k] = flipRanks(P.pst[k]);\n\n  return P;\n});\n\n/* Alds Chess Engine — self-contained JavaScript chess engine (v1.1.6)\n * Works in Node (CommonJS) and browsers/Web Workers (global ChessEngine).\n * Board square index: a1 = 0 ... h8 = 63, file = sq & 7, rank = sq >> 3.\n *\n * Search : negamax alpha-beta, iterative deepening + aspiration windows,\n *          transposition table (2-key + age/depth replacement), quiescence\n *          (stand pat, delta pruning, SEE), move ordering (TT, MVV-LVA,\n *          killers, history, countermove), null move, LMR, futility, razoring,\n *          reverse futility, SEE pruning, check extension, singular extension,\n *          soft/hard time management.\n * Eval   : tapered mg/eg (phase), material + PST, mobility, pawn structure\n *          (doubled/isolated/passed/connected), king safety + pawn shield,\n *          bishop pair, rook on open/semi-open file, tempo.\n * Semua angka tuning ada di params.h. Struktur NNUE disiapkan di params.nnue,\n * implementasinya belum diaktifkan (evaluasi klasik tetap dipakai).\n */\n(function (root, factory) {\n  if (typeof module === 'object' && module.exports && typeof window === 'undefined') {\n    module.exports = factory(require('./params.h'));\n  } else {\n    root.ChessEngine = factory(root.ALDS_PARAMS);\n  }\n})(typeof self !== 'undefined' ? self : this, function (PARAMS) {\n  'use strict';\n\n  PARAMS = PARAMS || {};\n  const MAT = PARAMS.material || {};\n  const PST = PARAMS.pst || {};\n  const EV = PARAMS.eval || {};\n  const SEARCH = PARAMS.search || {};\n  const EXT = SEARCH.extensions || {};\n  const PRUNE = SEARCH.pruning || {};\n  const TIME = SEARCH.time || {};\n  const NULLM = SEARCH.nullMove || {};\n  const QCFG = SEARCH.quiescence || {};\n  const NNUE_CFG = PARAMS.nnue || {};\n\n  const WHITE = 0, BLACK = 1;\n  const EMPTY = 0;\n  const PAWN = 1, KNIGHT = 2, BISHOP = 3, ROOK = 4, QUEEN = 5, KING = 6;\n\n  const MATE = 100000;\n  const INF = 1000000;\n  const EXACT = 0, LOWER = 1, UPPER = 2;\n\n  const PIECE_VALUE = MAT.mg || [0, 100, 320, 330, 500, 900, 0];\n  const PIECE_VALUE_EG = MAT.eg || PIECE_VALUE;\n  const SEE_VALUE = MAT.see || [0, 100, 320, 330, 500, 900, 20000];\n  const PHASE_WEIGHT = MAT.phaseWeight || [0, 0, 1, 1, 2, 4, 0];\n  const MAX_PHASE = MAT.maxPhase || 24;\n  const PROMO_ORDER = [QUEEN, ROOK, BISHOP, KNIGHT];\n\n  const PST_MG = [null, PST.pawnMg, PST.knightMg, PST.bishopMg, PST.rookMg, PST.queenMg, PST.kingMg];\n  const PST_EG = [null, PST.pawnEg, PST.knightEg, PST.bishopEg, PST.rookEg, PST.queenEg, PST.kingEg];\n\n  const KNIGHT_MOVES = [];\n  const KING_MOVES = [];\n  for (let sq = 0; sq < 64; sq++) {\n    const f = sq & 7, r = sq >> 3;\n    const kn = [];\n    for (const [df, dr] of [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]]) {\n      const nf = f + df, nr = r + dr;\n      if (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) kn.push(nr * 8 + nf);\n    }\n    KNIGHT_MOVES.push(kn);\n    const km = [];\n    for (let df = -1; df <= 1; df++) for (let dr = -1; dr <= 1; dr++) {\n      if (!df && !dr) continue;\n      const nf = f + df, nr = r + dr;\n      if (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) km.push(nr * 8 + nf);\n    }\n    KING_MOVES.push(km);\n  }\n\n  const BISHOP_DIRS = [[1, 1], [1, -1], [-1, 1], [-1, -1]];\n  const ROOK_DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];\n  const QUEEN_DIRS = BISHOP_DIRS.concat(ROOK_DIRS);\n\n  function sqName(sq) {\n    return String.fromCharCode(97 + (sq & 7)) + ((sq >> 3) + 1);\n  }\n  function parseSq(s) {\n    return (s.charCodeAt(1) - 49) * 8 + (s.charCodeAt(0) - 97);\n  }\n  function encodeMove(from, to, promo) {\n    return from | (to << 6) | ((promo || 0) << 12);\n  }\n  function moveFrom(m) { return m & 63; }\n  function moveTo(m) { return (m >> 6) & 63; }\n  function movePromo(m) { return (m >> 12) & 7; }\n  function moveToUci(m) {\n    const p = movePromo(m);\n    return sqName(moveFrom(m)) + sqName(moveTo(m)) + (p ? 'nbrq'[p - 2] : '');\n  }\n  function uciToMove(uci) {\n    const from = parseSq(uci.slice(0, 2));\n    const to = parseSq(uci.slice(2, 4));\n    let promo = 0;\n    if (uci.length > 4) promo = { n: KNIGHT, b: BISHOP, r: ROOK, q: QUEEN }[uci[4].toLowerCase()] || 0;\n    return encodeMove(from, to, promo);\n  }\n\n  class ChessEngine {\n    constructor(opts = {}) {\n      this.board = new Int8Array(64);\n      this.side = WHITE;\n      this.castling = 0;\n      this.ep = -1;\n      this.half = 0;\n      this.full = 1;\n      this.kingPos = [4, 60];\n      this.undoStack = [];\n      this.posHistory = [];\n\n      this.hashLo = 0;\n      this.hashHi = 0;\n      this._initZobrist();\n\n      const ttSize = opts.ttSize || SEARCH.ttSizeDefault || (1 << 19);\n      this.ttSize = ttSize;\n      this.ttMask = ttSize - 1;\n      this.ttKey = new Int32Array(ttSize);\n      this.ttKeyLo = new Int32Array(ttSize);\n      this.ttScore = new Int32Array(ttSize);\n      this.ttDepth = new Int8Array(ttSize);\n      this.ttFlag = new Uint8Array(ttSize);\n      this.ttMove = new Int32Array(ttSize);\n      this.ttUsed = new Uint8Array(ttSize);\n      this.ttAge = new Uint8Array(ttSize);\n      this.ttCurAge = 1;\n\n      this.killers = new Int32Array(128 * 2);\n      this.history = new Int32Array(8 * 64 * 64);\n      this.countermove = new Int32Array(64 * 64);\n\n      this.nodes = 0;\n      this.deadline = Infinity;\n      this.softDeadline = Infinity;\n      this.stopped = false;\n      this.maxDepthReached = 0;\n      this.onInfo = null;\n\n      // NNUE scaffold: cabang evaluasi disiapkan, implementasi belum aktif.\n      this.nnue = {\n        enabled: !!NNUE_CFG.enabled,\n        loaded: false,\n        config: NNUE_CFG,\n        accumulator: new Int16Array(NNUE_CFG.accumulatorSize || 256),\n        hooks: null\n      };\n    }\n\n    _initZobrist() {\n      let s = 0x9e3779b9 | 0;\n      const rnd = () => {\n        s ^= s << 13; s |= 0;\n        s ^= s >>> 17;\n        s ^= s << 5; s |= 0;\n        return s | 0;\n      };\n      const n = (count) => {\n        const a = new Int32Array(count), b = new Int32Array(count);\n        for (let i = 0; i < count; i++) { a[i] = rnd(); b[i] = rnd(); }\n        return [a, b];\n      };\n      [this.zPieceLo, this.zPieceHi] = n(15 * 64);\n      [this.zCastleLo, this.zCastleHi] = n(16);\n      [this.zEpLo, this.zEpHi] = n(65);\n      this.zCastleLo[0] = 0; this.zCastleHi[0] = 0;\n      this.zEpLo[0] = 0; this.zEpHi[0] = 0;\n      this.zSideLo = rnd();\n      this.zSideHi = rnd();\n    }\n\n    clearTT() {\n      this.ttUsed.fill(0);\n      this.ttKey.fill(0);\n      this.ttKeyLo.fill(0);\n      this.ttMove.fill(0);\n      this.ttAge.fill(0);\n      this.ttCurAge = 1;\n    }\n\n    reset() {\n      this.board.fill(0);\n      this.board[0] = ROOK; this.board[1] = KNIGHT; this.board[2] = BISHOP;\n      this.board[3] = QUEEN; this.board[4] = KING; this.board[5] = BISHOP;\n      this.board[6] = KNIGHT; this.board[7] = ROOK;\n      for (let i = 8; i < 16; i++) { this.board[i] = PAWN; this.board[i + 40] = PAWN + 8; }\n      this.board[56] = ROOK + 8; this.board[57] = KNIGHT + 8; this.board[58] = BISHOP + 8;\n      this.board[59] = QUEEN + 8; this.board[60] = KING + 8; this.board[61] = BISHOP + 8;\n      this.board[62] = KNIGHT + 8; this.board[63] = ROOK + 8;\n      this.side = WHITE; this.castling = 15; this.ep = -1; this.half = 0; this.full = 1;\n      this.kingPos = [4, 60];\n      this.undoStack.length = 0;\n      this._recomputeHash();\n      this.posHistory = [this.hashHi];\n    }\n\n    _recomputeHash() {\n      let lo = 0, hi = 0;\n      for (let sq = 0; sq < 64; sq++) {\n        const p = this.board[sq];\n        if (p) { lo ^= this.zPieceLo[p * 64 + sq]; hi ^= this.zPieceHi[p * 64 + sq]; }\n      }\n      if (this.side === BLACK) { lo ^= this.zSideLo; hi ^= this.zSideHi; }\n      lo ^= this.zCastleLo[this.castling]; hi ^= this.zCastleHi[this.castling];\n      if (this.ep >= 0) { lo ^= this.zEpLo[this.ep + 1]; hi ^= this.zEpHi[this.ep + 1]; }\n      this.hashLo = lo; this.hashHi = hi;\n    }\n\n    loadFen(fen) {\n      if (typeof fen !== 'string') throw new Error('Invalid FEN');\n      const parts = fen.trim().split(/\\s+/);\n      if (parts.length < 4) throw new Error('Invalid FEN');\n      this.board.fill(0);\n      const ranks = parts[0].split('/');\n      if (ranks.length !== 8) throw new Error('Invalid FEN board');\n      for (let r = 0; r < 8; r++) {\n        let f = 0;\n        const row = ranks[r];\n        for (let i = 0; i < row.length; i++) {\n          const c = row[i];\n          if (c >= '1' && c <= '8') { f += +c; continue; }\n          if (f > 7) throw new Error('Invalid FEN rank');\n          let p = 0;\n          switch (c.toLowerCase()) {\n            case 'p': p = PAWN; break;\n            case 'n': p = KNIGHT; break;\n            case 'b': p = BISHOP; break;\n            case 'r': p = ROOK; break;\n            case 'q': p = QUEEN; break;\n            case 'k': p = KING; break;\n            default: throw new Error('Invalid FEN piece');\n          }\n          if (c === c.toLowerCase()) p += 8;\n          this.board[(7 - r) * 8 + f] = p;\n          f++;\n        }\n        if (f !== 8) throw new Error('Invalid FEN row');\n      }\n      this.side = parts[1] === 'b' ? BLACK : WHITE;\n      this.castling = 0;\n      if (parts[2] !== '-') {\n        if (parts[2].includes('K')) this.castling |= 1;\n        if (parts[2].includes('Q')) this.castling |= 2;\n        if (parts[2].includes('k')) this.castling |= 4;\n        if (parts[2].includes('q')) this.castling |= 8;\n      }\n      this.ep = -1;\n      if (parts[3] !== '-') this.ep = parseSq(parts[3]);\n      this.half = parts[4] !== undefined ? parseInt(parts[4], 10) || 0 : 0;\n      this.full = parts[5] !== undefined ? parseInt(parts[5], 10) || 1 : 1;\n      this.kingPos = [-1, -1];\n      for (let sq = 0; sq < 64; sq++) {\n        const p = this.board[sq];\n        if ((p & 7) === KING) this.kingPos[p >> 3] = sq;\n      }\n      this.undoStack.length = 0;\n      this._recomputeHash();\n      this.posHistory = [this.hashHi];\n    }\n\n    getFen() {\n      let out = '';\n      for (let r = 7; r >= 0; r--) {\n        let empty = 0;\n        for (let f = 0; f < 8; f++) {\n          const p = this.board[r * 8 + f];\n          if (!p) { empty++; continue; }\n          if (empty) { out += empty; empty = 0; }\n          const chars = '.pnbrqk';\n          let ch = chars[p & 7];\n          if ((p >> 3) === WHITE) ch = ch.toUpperCase();\n          out += ch;\n        }\n        if (empty) out += empty;\n        if (r) out += '/';\n      }\n      let cast = '';\n      if (this.castling & 1) cast += 'K';\n      if (this.castling & 2) cast += 'Q';\n      if (this.castling & 4) cast += 'k';\n      if (this.castling & 8) cast += 'q';\n      return out + ' ' + (this.side === WHITE ? 'w' : 'b') + ' ' + (cast || '-') +\n        ' ' + (this.ep >= 0 ? sqName(this.ep) : '-') + ' ' + this.half + ' ' + this.full;\n    }\n\n    isAttacked(sq, by) {\n      const b = this.board;\n      const f = sq & 7;\n      if (by === WHITE) {\n        if (f > 0 && sq >= 9 && b[sq - 9] === PAWN) return true;\n        if (f < 7 && sq >= 7 && b[sq - 7] === PAWN) return true;\n      } else {\n        if (f < 7 && sq + 9 < 64 && b[sq + 9] === PAWN + 8) return true;\n        if (f > 0 && sq + 7 < 64 && b[sq + 7] === PAWN + 8) return true;\n      }\n      const kn = KNIGHT_MOVES[sq];\n      const knP = (by << 3) | KNIGHT;\n      for (let i = 0; i < kn.length; i++) if (b[kn[i]] === knP) return true;\n      const km = KING_MOVES[sq];\n      const kP = (by << 3) | KING;\n      for (let i = 0; i < km.length; i++) if (b[km[i]] === kP) return true;\n      const rq = (by << 3) | ROOK, qq = (by << 3) | QUEEN, bq = (by << 3) | BISHOP;\n      for (let d = 0; d < 4; d++) {\n        const df = ROOK_DIRS[d][0], dr = ROOK_DIRS[d][1];\n        let ff = f + df, rr = (sq >> 3) + dr;\n        while (ff >= 0 && ff < 8 && rr >= 0 && rr < 8) {\n          const p = b[rr * 8 + ff];\n          if (p) {\n            if (p === rq || p === qq) return true;\n            break;\n          }\n          ff += df; rr += dr;\n        }\n      }\n      for (let d = 0; d < 4; d++) {\n        const df = BISHOP_DIRS[d][0], dr = BISHOP_DIRS[d][1];\n        let ff = f + df, rr = (sq >> 3) + dr;\n        while (ff >= 0 && ff < 8 && rr >= 0 && rr < 8) {\n          const p = b[rr * 8 + ff];\n          if (p) {\n            if (p === bq || p === qq) return true;\n            break;\n          }\n          ff += df; rr += dr;\n        }\n      }\n      return false;\n    }\n\n    inCheck(color) {\n      return this.isAttacked(this.kingPos[color], color ^ 1);\n    }\n\n    generatePseudoMoves() {\n      const moves = [];\n      const b = this.board;\n      const us = this.side;\n      const opp = us ^ 1;\n      const dir = us === WHITE ? 8 : -8;\n      const startRank = us === WHITE ? 1 : 6;\n      const promoRank = us === WHITE ? 7 : 0;\n\n      for (let sq = 0; sq < 64; sq++) {\n        const piece = b[sq];\n        if (!piece || (piece >> 3) !== us) continue;\n        const type = piece & 7;\n        const f = sq & 7, r = sq >> 3;\n\n        if (type === PAWN) {\n          const one = sq + dir;\n          if (one >= 0 && one < 64 && b[one] === 0) {\n            if ((one >> 3) === promoRank) {\n              for (let i = 0; i < 4; i++) moves.push(encodeMove(sq, one, PROMO_ORDER[i]));\n            } else {\n              moves.push(encodeMove(sq, one, 0));\n              if (r === startRank) {\n                const two = sq + dir * 2;\n                if (b[two] === 0) moves.push(encodeMove(sq, two, 0));\n              }\n            }\n          }\n          for (let df = -1; df <= 1; df += 2) {\n            const nf = f + df;\n            if (nf < 0 || nf > 7) continue;\n            const to = sq + dir + df;\n            if (to < 0 || to >= 64) continue;\n            const target = b[to];\n            if (target && (target >> 3) === opp) {\n              if ((to >> 3) === promoRank) {\n                for (let i = 0; i < 4; i++) moves.push(encodeMove(sq, to, PROMO_ORDER[i]));\n              } else moves.push(encodeMove(sq, to, 0));\n            } else if (to === this.ep && target === 0) {\n              moves.push(encodeMove(sq, to, 0));\n            }\n          }\n        } else if (type === KNIGHT) {\n          const list = KNIGHT_MOVES[sq];\n          for (let i = 0; i < list.length; i++) {\n            const to = list[i], t = b[to];\n            if (!t || (t >> 3) === opp) moves.push(encodeMove(sq, to, 0));\n          }\n        } else if (type === BISHOP || type === ROOK || type === QUEEN) {\n          const dirs = type === BISHOP ? BISHOP_DIRS : type === ROOK ? ROOK_DIRS : QUEEN_DIRS;\n          for (let d = 0; d < dirs.length; d++) {\n            let ff = f + dirs[d][0], rr = r + dirs[d][1];\n            while (ff >= 0 && ff < 8 && rr >= 0 && rr < 8) {\n              const to = rr * 8 + ff, t = b[to];\n              if (!t) moves.push(encodeMove(sq, to, 0));\n              else {\n                if ((t >> 3) === opp) moves.push(encodeMove(sq, to, 0));\n                break;\n              }\n              ff += dirs[d][0]; rr += dirs[d][1];\n            }\n          }\n        } else if (type === KING) {\n          const list = KING_MOVES[sq];\n          for (let i = 0; i < list.length; i++) {\n            const to = list[i], t = b[to];\n            if (!t || (t >> 3) === opp) moves.push(encodeMove(sq, to, 0));\n          }\n          if (us === WHITE && sq === 4) {\n            if ((this.castling & 1) && b[5] === 0 && b[6] === 0 && b[7] === ROOK &&\n                !this.isAttacked(4, BLACK) && !this.isAttacked(5, BLACK) && !this.isAttacked(6, BLACK)) {\n              moves.push(encodeMove(4, 6, 0));\n            }\n            if ((this.castling & 2) && b[3] === 0 && b[2] === 0 && b[1] === 0 && b[0] === ROOK &&\n                !this.isAttacked(4, BLACK) && !this.isAttacked(3, BLACK) && !this.isAttacked(2, BLACK)) {\n              moves.push(encodeMove(4, 2, 0));\n            }\n          } else if (us === BLACK && sq === 60) {\n            if ((this.castling & 4) && b[61] === 0 && b[62] === 0 && b[63] === ROOK + 8 &&\n                !this.isAttacked(60, WHITE) && !this.isAttacked(61, WHITE) && !this.isAttacked(62, WHITE)) {\n              moves.push(encodeMove(60, 62, 0));\n            }\n            if ((this.castling & 8) && b[59] === 0 && b[58] === 0 && b[57] === 0 && b[56] === ROOK + 8 &&\n                !this.isAttacked(60, WHITE) && !this.isAttacked(59, WHITE) && !this.isAttacked(58, WHITE)) {\n              moves.push(encodeMove(60, 58, 0));\n            }\n          }\n        }\n      }\n      return moves;\n    }\n\n    generateLegalMoves() {\n      const pseudo = this.generatePseudoMoves();\n      const legal = [];\n      const us = this.side;\n      for (let i = 0; i < pseudo.length; i++) {\n        const m = pseudo[i];\n        this.makeMove(m);\n        if (!this.isAttacked(this.kingPos[us], us ^ 1)) legal.push(m);\n        this.unmakeMove();\n      }\n      return legal;\n    }\n\n    makeMove(move) {\n      const from = move & 63, to = (move >> 6) & 63;\n      let promo = (move >> 12) & 7;\n      const b = this.board;\n      const us = this.side;\n      const piece = b[from];\n      const type = piece & 7;\n\n      const u = {\n        move,\n        captured: 0, capturedSq: -1,\n        castling: this.castling, ep: this.ep, half: this.half, full: this.full,\n        hashLo: this.hashLo, hashHi: this.hashHi,\n        k0: this.kingPos[0], k1: this.kingPos[1],\n        movedPiece: piece\n      };\n      this.undoStack.push(u);\n\n      let lo = this.hashLo, hi = this.hashHi;\n      lo ^= this.zPieceLo[piece * 64 + from]; hi ^= this.zPieceHi[piece * 64 + from];\n      lo ^= this.zCastleLo[this.castling]; hi ^= this.zCastleHi[this.castling];\n      if (this.ep >= 0) { lo ^= this.zEpLo[this.ep + 1]; hi ^= this.zEpHi[this.ep + 1]; }\n\n      let captured = b[to];\n      let capturedSq = to;\n      if (type === PAWN && to === this.ep && (from & 7) !== (to & 7) && captured === 0) {\n        capturedSq = to + (us === WHITE ? -8 : 8);\n        captured = b[capturedSq];\n      }\n      if (captured) {\n        b[capturedSq] = 0;\n        lo ^= this.zPieceLo[captured * 64 + capturedSq]; hi ^= this.zPieceHi[captured * 64 + capturedSq];\n      }\n      u.captured = captured;\n      u.capturedSq = capturedSq;\n\n      b[from] = 0;\n      if (type === PAWN && ((us === WHITE && (to >> 3) === 7) || (us === BLACK && (to >> 3) === 0))) {\n        if (!promo || promo < KNIGHT || promo > QUEEN) promo = QUEEN;\n      } else promo = 0;\n      const placed = promo ? ((us << 3) | promo) : piece;\n      b[to] = placed;\n      lo ^= this.zPieceLo[placed * 64 + to]; hi ^= this.zPieceHi[placed * 64 + to];\n\n      if (type === KING) this.kingPos[us] = to;\n\n      if (type === KING && Math.abs(to - from) === 2) {\n        let rf, rt;\n        if (to === 6) { rf = 7; rt = 5; }\n        else if (to === 2) { rf = 0; rt = 3; }\n        else if (to === 62) { rf = 63; rt = 61; }\n        else { rf = 56; rt = 59; }\n        const rook = b[rf];\n        b[rf] = 0; b[rt] = rook;\n        lo ^= this.zPieceLo[rook * 64 + rf]; hi ^= this.zPieceHi[rook * 64 + rf];\n        lo ^= this.zPieceLo[rook * 64 + rt]; hi ^= this.zPieceHi[rook * 64 + rt];\n      }\n\n      let rights = this.castling;\n      if (type === KING) rights &= us === WHITE ? ~3 : ~12;\n      if (from === 7 || to === 7) rights &= ~1;\n      if (from === 0 || to === 0) rights &= ~2;\n      if (from === 63 || to === 63) rights &= ~4;\n      if (from === 56 || to === 56) rights &= ~8;\n      this.castling = rights;\n\n      this.ep = -1;\n      if (type === PAWN && Math.abs(to - from) === 16) this.ep = (from + to) >> 1;\n\n      if (type === PAWN || captured) this.half = 0; else this.half++;\n      if (us === BLACK) this.full++;\n      this.side = us ^ 1;\n\n      lo ^= this.zSideLo; hi ^= this.zSideHi;\n      lo ^= this.zCastleLo[this.castling]; hi ^= this.zCastleHi[this.castling];\n      if (this.ep >= 0) { lo ^= this.zEpLo[this.ep + 1]; hi ^= this.zEpHi[this.ep + 1]; }\n      this.hashLo = lo; this.hashHi = hi;\n      this.posHistory.push(hi);\n    }\n\n    unmakeMove() {\n      const u = this.undoStack.pop();\n      this.posHistory.pop();\n      const move = u.move;\n      const from = move & 63, to = (move >> 6) & 63;\n      const b = this.board;\n      const us = this.side ^ 1;\n\n      const placed = b[to];\n      const type = placed & 7;\n      if (type === KING && Math.abs(to - from) === 2) {\n        let rf, rt;\n        if (to === 6) { rf = 7; rt = 5; }\n        else if (to === 2) { rf = 0; rt = 3; }\n        else if (to === 62) { rf = 63; rt = 61; }\n        else { rf = 56; rt = 59; }\n        b[rt] = 0;\n        b[rf] = (us << 3) | ROOK;\n      }\n      b[to] = 0;\n      if (u.captured) b[u.capturedSq] = u.captured;\n      b[from] = u.movedPiece;\n\n      this.side = us;\n      this.castling = u.castling;\n      this.ep = u.ep;\n      this.half = u.half;\n      this.full = u.full;\n      this.hashLo = u.hashLo; this.hashHi = u.hashHi;\n      this.kingPos[0] = u.k0; this.kingPos[1] = u.k1;\n    }\n\n    _makeNull() {\n      const u = {\n        nullMove: true,\n        castling: this.castling, ep: this.ep, half: this.half, full: this.full,\n        hashLo: this.hashLo, hashHi: this.hashHi,\n        k0: this.kingPos[0], k1: this.kingPos[1]\n      };\n      this.undoStack.push(u);\n      let lo = this.hashLo, hi = this.hashHi;\n      if (this.ep >= 0) { lo ^= this.zEpLo[this.ep + 1]; hi ^= this.zEpHi[this.ep + 1]; }\n      this.ep = -1;\n      this.half++;\n      this.side ^= 1;\n      if (this.side === WHITE) this.full++;\n      lo ^= this.zSideLo; hi ^= this.zSideHi;\n      this.hashLo = lo; this.hashHi = hi;\n      this.posHistory.push(hi);\n    }\n\n    _unmakeNull() {\n      const u = this.undoStack.pop();\n      this.posHistory.pop();\n      this.side ^= 1;\n      this.castling = u.castling;\n      this.ep = u.ep;\n      this.half = u.half;\n      this.full = u.full;\n      this.hashLo = u.hashLo; this.hashHi = u.hashHi;\n      this.kingPos[0] = u.k0; this.kingPos[1] = u.k1;\n    }\n\n    _make(move) { this.makeMove(move); }\n    _unmake() { this.unmakeMove(); }\n\n    isRepetition() {\n      const h = this.hashHi;\n      const hist = this.posHistory;\n      for (let i = hist.length - 2; i >= 0; i--) {\n        if (hist[i] === h) return true;\n      }\n      return false;\n    }\n\n    // -----------------------------------------------------------------------\n    // Static exchange evaluation (SEE)\n    // -----------------------------------------------------------------------\n    _leastAttacker(b, sq, side) {\n      const f = sq & 7;\n      // pawns (lowest value first)\n      if (side === WHITE) {\n        if (f > 0 && sq >= 9 && b[sq - 9] === PAWN) return sq - 9;\n        if (f < 7 && sq >= 7 && b[sq - 7] === PAWN) return sq - 7;\n      } else {\n        if (f < 7 && sq + 9 < 64 && b[sq + 9] === PAWN + 8) return sq + 9;\n        if (f > 0 && sq + 7 < 64 && b[sq + 7] === PAWN + 8) return sq + 7;\n      }\n      const base = side << 3;\n      const kp = base | KNIGHT;\n      const kn = KNIGHT_MOVES[sq];\n      for (let i = 0; i < kn.length; i++) if (b[kn[i]] === kp) return kn[i];\n\n      let bestSq = -1, bestVal = 1000;\n      const bp = base | BISHOP, rp = base | ROOK, qp = base | QUEEN;\n      const r = sq >> 3;\n      // diagonal rays\n      for (let d = 0; d < 4; d++) {\n        let ff = f + BISHOP_DIRS[d][0], rr = r + BISHOP_DIRS[d][1];\n        while (ff >= 0 && ff < 8 && rr >= 0 && rr < 8) {\n          const s = rr * 8 + ff, p = b[s];\n          if (p) {\n            if (p === bp) { if (3 < bestVal) { bestVal = 3; bestSq = s; } }\n            else if (p === qp) { if (5 < bestVal) { bestVal = 5; bestSq = s; } }\n            break;\n          }\n          ff += BISHOP_DIRS[d][0]; rr += BISHOP_DIRS[d][1];\n        }\n      }\n      // orthogonal rays\n      for (let d = 0; d < 4; d++) {\n        let ff = f + ROOK_DIRS[d][0], rr = r + ROOK_DIRS[d][1];\n        while (ff >= 0 && ff < 8 && rr >= 0 && rr < 8) {\n          const s = rr * 8 + ff, p = b[s];\n          if (p) {\n            if (p === rp) { if (4 < bestVal) { bestVal = 4; bestSq = s; } }\n            else if (p === qp) { if (5 < bestVal) { bestVal = 5; bestSq = s; } }\n            break;\n          }\n          ff += ROOK_DIRS[d][0]; rr += ROOK_DIRS[d][1];\n        }\n      }\n      const kpKing = base | KING;\n      const km = KING_MOVES[sq];\n      for (let i = 0; i < km.length; i++) if (b[km[i]] === kpKing) {\n        if (6 < bestVal) { bestVal = 6; bestSq = km[i]; }\n      }\n      return bestSq;\n    }\n\n    _seeExchange(b, to, side) {\n      const attSq = this._leastAttacker(b, to, side);\n      if (attSq < 0) return 0;\n      const att = b[attSq];\n      const victim = b[to];\n      const victimVal = victim ? SEE_VALUE[victim & 7] : 0;\n      b[attSq] = 0; b[to] = att;\n      const gain = victimVal - this._seeExchange(b, to, side ^ 1);\n      b[to] = victim; b[attSq] = att;\n      return gain > 0 ? gain : 0;\n    }\n\n    see(move) {\n      const b = this.board;\n      const from = move & 63, to = (move >> 6) & 63, promo = (move >> 12) & 7;\n      const piece = b[from];\n      if (!piece) return 0;\n      const us = piece >> 3;\n      let victim = b[to];\n      let victimSq = to;\n      if (!victim && (piece & 7) === PAWN && to === this.ep && (from & 7) !== (to & 7)) {\n        victimSq = to + (us === WHITE ? -8 : 8);\n        victim = b[victimSq];\n      }\n      if (!victim && !promo) return 0;\n      const nb = b.slice();\n      let gain = 0;\n      if (victim) { gain += SEE_VALUE[victim & 7]; nb[victimSq] = 0; }\n      if (promo) gain += SEE_VALUE[promo] - SEE_VALUE[PAWN];\n      nb[from] = 0;\n      nb[to] = promo ? ((us << 3) | promo) : piece;\n      return gain - this._seeExchange(nb, to, us ^ 1);\n    }\n\n    // -----------------------------------------------------------------------\n    // Evaluation (tapered mg/eg). Semua koefisien dari params.h.\n    // -----------------------------------------------------------------------\n    evaluate() {\n      if (this.nnue && this.nnue.enabled && this.nnue.loaded) {\n        const nn = this._nnueEvaluate();\n        if (typeof nn === 'number') return nn;\n      }\n      const b = this.board;\n      const E = EV;\n      const pawnCfg = E.pawn || {};\n      const rookCfg = E.rook || {};\n      const kingCfg = E.king || {};\n\n      let mg = 0, eg = 0, phase = 0;\n      const wPawnFiles = [0, 0, 0, 0, 0, 0, 0, 0];\n      const bPawnFiles = [0, 0, 0, 0, 0, 0, 0, 0];\n      const wPawns = [];\n      const bPawns = [];\n      const wRooks = [];\n      const bRooks = [];\n      let wBishops = 0, bBishops = 0;\n      const kingDanger = [0, 0];\n\n      const wKing = this.kingPos[WHITE];\n      const bKing = this.kingPos[BLACK];\n\n      for (let sq = 0; sq < 64; sq++) {\n        const p = b[sq];\n        if (!p) continue;\n        const type = p & 7;\n        const color = p >> 3;\n        const sign = color === WHITE ? 1 : -1;\n        const idx = color === WHITE ? sq : sq ^ 56;\n        const mgTable = PST_MG[type];\n        const egTable = PST_EG[type];\n        mg += sign * ((PIECE_VALUE[type] || 0) + (mgTable ? mgTable[idx] : 0));\n        eg += sign * ((PIECE_VALUE_EG[type] || 0) + (egTable ? egTable[idx] : 0));\n        phase += PHASE_WEIGHT[type];\n\n        const f = sq & 7, r = sq >> 3;\n\n        if (type === PAWN) {\n          if (color === WHITE) { wPawnFiles[f]++; wPawns.push(sq); }\n          else { bPawnFiles[f]++; bPawns.push(sq); }\n        } else if (type === BISHOP) {\n          if (color === WHITE) wBishops++; else bBishops++;\n        } else if (type === ROOK) {\n          if (color === WHITE) wRooks.push(sq); else bRooks.push(sq);\n        }\n\n        // mobility (non-pawn, non-king)\n        if (type >= KNIGHT && type <= QUEEN) {\n          let mob = 0;\n          if (type === KNIGHT) {\n            const list = KNIGHT_MOVES[sq];\n            for (let i = 0; i < list.length; i++) {\n              const t = b[list[i]];\n              if (!t || (t >> 3) !== color) mob++;\n            }\n          } else if (type === KING) {\n            // tidak dihitung\n          } else {\n            const dirs = type === BISHOP ? BISHOP_DIRS : type === ROOK ? ROOK_DIRS : QUEEN_DIRS;\n            for (let d = 0; d < dirs.length; d++) {\n              let ff = f + dirs[d][0], rr = r + dirs[d][1];\n              while (ff >= 0 && ff < 8 && rr >= 0 && rr < 8) {\n                const t = b[rr * 8 + ff];\n                if (t) {\n                  if ((t >> 3) !== color) mob++;\n                  break;\n                }\n                mob++;\n                ff += dirs[d][0]; rr += dirs[d][1];\n              }\n            }\n          }\n          const cap = Math.max(0, Math.min(mob, E.mobilityCap || 16));\n          const mmg = (E.mobilityMg && E.mobilityMg[type]) || 0;\n          const meg = (E.mobilityEg && E.mobilityEg[type]) || 0;\n          mg += sign * cap * mmg;\n          eg += sign * cap * meg;\n\n          // king danger: piece presence near enemy king\n          const ek = color === WHITE ? bKing : wKing;\n          if (ek >= 0) {\n            const ef = ek & 7, er = ek >> 3;\n            if (Math.abs(f - ef) <= 2 && Math.abs(r - er) <= 2) {\n              const wgt = (kingCfg.ringAttackWeight && kingCfg.ringAttackWeight[type]) || 0;\n              kingDanger[color ^ 1] += wgt;\n            }\n          }\n        }\n      }\n\n      // bishop pair\n      if (wBishops >= 2) { mg += E.bishopPairMg || 0; eg += E.bishopPairEg || 0; }\n      if (bBishops >= 2) { mg -= E.bishopPairMg || 0; eg -= E.bishopPairEg || 0; }\n\n      // pawn structure\n      const pMg = pawnCfg.passedMg || [0, 0, 0, 0, 0, 0, 0, 0];\n      const pEg = pawnCfg.passedEg || [0, 0, 0, 0, 0, 0, 0, 0];\n      for (let color = 0; color < 2; color++) {\n        const sign = color === WHITE ? 1 : -1;\n        const files = color === WHITE ? wPawnFiles : bPawnFiles;\n        const eFiles = color === WHITE ? bPawnFiles : wPawnFiles;\n        const ownPawns = color === WHITE ? wPawns : bPawns;\n        const enemyPawns = color === WHITE ? bPawns : wPawns;\n        const dir = color === WHITE ? 8 : -8;\n        // doubled & isolated\n        for (let f = 0; f < 8; f++) {\n          const n = files[f];\n          if (!n) continue;\n          if (n > 1) {\n            mg -= sign * (n - 1) * (pawnCfg.doubledMg || 0);\n            eg -= sign * (n - 1) * (pawnCfg.doubledEg || 0);\n          }\n          const leftEmpty = f === 0 || files[f - 1] === 0;\n          const rightEmpty = f === 7 || files[f + 1] === 0;\n          if (leftEmpty && rightEmpty) {\n            mg -= sign * n * (pawnCfg.isolatedMg || 0);\n            eg -= sign * n * (pawnCfg.isolatedEg || 0);\n          }\n        }\n        // passed & connected\n        for (let i = 0; i < ownPawns.length; i++) {\n          const sq = ownPawns[i];\n          const f = sq & 7, r = sq >> 3;\n          let blocked = false;\n          for (let j = 0; j < enemyPawns.length; j++) {\n            const ep = enemyPawns[j];\n            const ef = ep & 7, er = ep >> 3;\n            if (Math.abs(ef - f) <= 1 && (color === WHITE ? er > r : er < r)) { blocked = true; break; }\n          }\n          if (!blocked) {\n            const relRank = color === WHITE ? r : 7 - r;\n            let bmg = pMg[relRank] || 0, beg = pEg[relRank] || 0;\n            const ahead = sq + dir;\n            if (ahead >= 0 && ahead < 64 && b[ahead] !== 0) {\n              const fac = pawnCfg.passedBlockedFactor !== undefined ? pawnCfg.passedBlockedFactor : 0.5;\n              bmg *= fac; beg *= fac;\n            }\n            mg += sign * bmg; eg += sign * beg;\n          }\n          // connected: pawn tetangga di file sebelah, rank sama atau +/-1\n          let connected = false;\n          for (let j = 0; j < ownPawns.length; j++) {\n            if (j === i) continue;\n            const osq = ownPawns[j];\n            const of = osq & 7, or = osq >> 3;\n            if (Math.abs(of - f) === 1 && Math.abs(or - r) <= 1) { connected = true; break; }\n          }\n          if (connected) {\n            mg += sign * (pawnCfg.connectedMg || 0);\n            eg += sign * (pawnCfg.connectedEg || 0);\n          }\n        }\n      }\n\n      // rooks: open/semi-open file + 7th rank\n      for (let color = 0; color < 2; color++) {\n        const sign = color === WHITE ? 1 : -1;\n        const rooks = color === WHITE ? wRooks : bRooks;\n        const ownFiles = color === WHITE ? wPawnFiles : bPawnFiles;\n        const enemyFiles = color === WHITE ? bPawnFiles : wPawnFiles;\n        for (let i = 0; i < rooks.length; i++) {\n          const sq = rooks[i];\n          const f = sq & 7, r = sq >> 3;\n          if (ownFiles[f] === 0) {\n            if (enemyFiles[f] === 0) {\n              mg += sign * (rookCfg.openFileMg || 0);\n              eg += sign * (rookCfg.openFileEg || 0);\n            } else {\n              mg += sign * (rookCfg.semiOpenFileMg || 0);\n              eg += sign * (rookCfg.semiOpenFileEg || 0);\n            }\n          }\n          if ((color === WHITE && r === 6) || (color === BLACK && r === 1)) {\n            mg += sign * (rookCfg.seventhRankMg || 0);\n            eg += sign * (rookCfg.seventhRankEg || 0);\n          }\n        }\n      }\n\n      // king safety: ring attacks + pawn shield + open files near king\n      for (let color = 0; color < 2; color++) {\n        const k = this.kingPos[color];\n        if (k < 0) continue;\n        const sign = color === WHITE ? 1 : -1;\n        const kf = k & 7, kr = k >> 3;\n        const danger = Math.min(kingCfg.ringAttackCap || 60,\n          Math.round(kingDanger[color] * (kingCfg.ringAttackScale || 3) / 2));\n        mg -= sign * danger;\n\n        const ownFiles = color === WHITE ? wPawnFiles : bPawnFiles;\n        const dir = color === WHITE ? 8 : -8;\n        let shield = 0;\n        for (let df = -1; df <= 1; df++) {\n          const f = kf + df;\n          if (f < 0 || f > 7) continue;\n          for (let step = 1; step <= 2; step++) {\n            const rr = kr + (color === WHITE ? step : -step);\n            if (rr < 0 || rr > 7) break;\n            if (b[rr * 8 + f] === ((color << 3) | PAWN)) { shield++; break; }\n          }\n          if (ownFiles[f] === 0) {\n            mg -= sign * (kingCfg.openFileNearKingMg || 0);\n            eg -= sign * (kingCfg.openFileNearKingEg || 0);\n          }\n        }\n        mg += sign * shield * (kingCfg.pawnShieldMg || 0);\n        eg += sign * shield * (kingCfg.pawnShieldEg || 0);\n      }\n\n      // tapered evaluation\n      if (phase > MAX_PHASE) phase = MAX_PHASE;\n      if (phase < 0) phase = 0;\n      let score = (mg * phase + eg * (MAX_PHASE - phase)) / MAX_PHASE;\n      const tempo = E.tempo || 0;\n      if (this.side === WHITE) score += tempo; else score -= tempo;\n      const whiteScore = Math.round(score);\n      return this.side === WHITE ? whiteScore : -whiteScore;\n    }\n\n    // NNUE scaffold — belum implementsi; dipanggil hanya kalau enabled & loaded.\n    loadNnueWeights(weights) {\n      // Tahap berikutnya: parse weights, isi accumulator, set hooks.\n      return false;\n    }\n    _nnueEvaluate() {\n      return null;\n    }\n\n    // -----------------------------------------------------------------------\n    // Time + TT\n    // -----------------------------------------------------------------------\n    _timeUp() {\n      return Date.now() >= this.deadline;\n    }\n\n    _probeTT(depth, alpha, beta, ply) {\n      const idx = this.hashLo & this.ttMask;\n      if (!this.ttUsed[idx]) return null;\n      if (this.ttKey[idx] !== this.hashHi || this.ttKeyLo[idx] !== this.hashLo) return null;\n      const move = this.ttMove[idx];\n      const ttDepth = this.ttDepth[idx];\n      let sc = this.ttScore[idx];\n      if (sc > MATE - 1000) sc -= ply;\n      else if (sc < -MATE + 1000) sc += ply;\n      const flag = this.ttFlag[idx];\n      if (ttDepth >= depth) {\n        if (flag === EXACT) return { hit: true, score: sc, move, flag, ttDepth };\n        if (flag === LOWER && sc >= beta) return { hit: true, score: sc, move, flag, ttDepth };\n        if (flag === UPPER && sc <= alpha) return { hit: true, score: sc, move, flag, ttDepth };\n      }\n      return { hit: false, score: sc, move, flag, ttDepth };\n    }\n\n    _storeTT(depth, score, flag, move, ply) {\n      const idx = this.hashLo & this.ttMask;\n      if (this.ttUsed[idx] && (this.ttKey[idx] !== this.hashHi || this.ttKeyLo[idx] !== this.hashLo)) {\n        const oldDepth = this.ttDepth[idx];\n        const oldAge = this.ttAge[idx];\n        const margin = SEARCH.ttReplaceDepthMargin !== undefined ? SEARCH.ttReplaceDepthMargin : 3;\n        if (oldAge === this.ttCurAge && oldDepth > depth + margin && this.ttFlag[idx] !== EXACT) return;\n      }\n      let ts = score;\n      if (ts > MATE - 1000) ts += ply;\n      else if (ts < -MATE + 1000) ts -= ply;\n      this.ttUsed[idx] = 1;\n      this.ttKey[idx] = this.hashHi;\n      this.ttKeyLo[idx] = this.hashLo;\n      this.ttScore[idx] = ts;\n      this.ttDepth[idx] = depth;\n      this.ttFlag[idx] = flag;\n      this.ttMove[idx] = move;\n      this.ttAge[idx] = this.ttCurAge;\n    }\n\n    _orderMoves(moves, ttMove, ply, prevMove) {\n      const b = this.board;\n      const n = moves.length;\n      if (n < 2) return moves;\n      const scored = new Array(n);\n      const k1 = this.killers[ply * 2], k2 = this.killers[ply * 2 + 1];\n      const cmIdx = prevMove ? (((prevMove & 63) * 64) + ((prevMove >> 6) & 63)) : 0;\n      const counter = prevMove ? this.countermove[cmIdx] : 0;\n      for (let i = 0; i < n; i++) {\n        const m = moves[i];\n        let s;\n        if (m === ttMove) {\n          s = 10000000;\n        } else {\n          const from = m & 63, to = (m >> 6) & 63, promo = (m >> 12) & 7;\n          const piece = b[from];\n          let captured = b[to];\n          if (!captured && piece && (piece & 7) === PAWN && to === this.ep && (from & 7) !== (to & 7)) {\n            captured = ((this.side ^ 1) << 3) | PAWN;\n          }\n          if (captured || promo) {\n            const victimVal = captured ? SEE_VALUE[captured & 7] : 0;\n            const attackerVal = piece ? SEE_VALUE[piece & 7] : 0;\n            s = 2000000 + victimVal * 16 - attackerVal + (promo ? SEE_VALUE[promo] : 0);\n            if (!promo && victimVal < attackerVal && this.see(m) < 0) s -= 800000;\n          } else if (m === k1) {\n            s = 1500000;\n          } else if (m === k2) {\n            s = 1400000;\n          } else if (m === counter) {\n            s = 1300000;\n          } else {\n            const histIdx = (piece ? (piece & 7) : PAWN) * 4096 + from * 64 + to;\n            s = Math.min(this.history[histIdx], SEARCH.historyMax || 500000);\n          }\n        }\n        scored[i] = [s, m];\n      }\n      scored.sort((a, b2) => b2[0] - a[0]);\n      for (let i = 0; i < n; i++) moves[i] = scored[i][1];\n      return moves;\n    }\n\n    _hasNonPawnMaterial(color) {\n      const b = this.board;\n      for (let sq = 0; sq < 64; sq++) {\n        const p = b[sq];\n        if (!p || (p >> 3) !== color) continue;\n        const t = p & 7;\n        if (t >= KNIGHT && t <= QUEEN) return true;\n      }\n      return false;\n    }\n\n    // -----------------------------------------------------------------------\n    // Quiescence: stand pat, delta pruning, SEE pruning\n    // -----------------------------------------------------------------------\n    quiescence(alpha, beta, ply) {\n      if (this.stopped) return 0;\n      if ((++this.nodes & 2047) === 0 && this._timeUp()) { this.stopped = true; return 0; }\n      if (ply > (QCFG.maxPly || 80)) return this.evaluate();\n\n      const us = this.side;\n      const inCheck = this.inCheck(us);\n      let bestScore = -INF;\n      let stand = -INF;\n      if (!inCheck) {\n        stand = this.evaluate();\n        if (stand >= beta) return stand;\n        if (stand > alpha) alpha = stand;\n        bestScore = stand;\n      }\n\n      const pseudo = this.generatePseudoMoves();\n      const moves = [];\n      const deltaMargin = QCFG.deltaMargin !== undefined ? QCFG.deltaMargin : 180;\n      for (let i = 0; i < pseudo.length; i++) {\n        const m = pseudo[i];\n        const from = m & 63, to = (m >> 6) & 63, promo = (m >> 12) & 7;\n        const mover = this.board[from];\n        let captured = this.board[to];\n        if (!captured && mover && (mover & 7) === PAWN && to === this.ep && (from & 7) !== (to & 7)) {\n          captured = ((us ^ 1) << 3) | PAWN;\n        }\n        if (inCheck) {\n          moves.push(m);\n        } else {\n          if (!captured && !promo) continue;\n          // delta pruning\n          if (stand + (captured ? SEE_VALUE[captured & 7] : 0) +\n              (promo ? SEE_VALUE[promo] : 0) + deltaMargin < alpha) continue;\n          moves.push(m);\n        }\n      }\n      if (moves.length > 1) this._orderMoves(moves, 0, ply, 0);\n\n      let legal = 0;\n      for (let i = 0; i < moves.length; i++) {\n        const m = moves[i];\n        const promo = (m >> 12) & 7;\n        if (!inCheck && QCFG.seePruning && !promo && this.see(m) < 0) continue;\n        this._make(m);\n        if (this.isAttacked(this.kingPos[us], us ^ 1)) { this._unmake(); continue; }\n        legal++;\n        const score = -this.quiescence(-beta, -alpha, ply + 1);\n        this._unmake();\n        if (this.stopped) return 0;\n        if (score > bestScore) bestScore = score;\n        if (score > alpha) alpha = score;\n        if (alpha >= beta) break;\n      }\n      if (inCheck && legal === 0) return -MATE + ply;\n      if (bestScore === -INF) return inCheck ? -MATE + ply : stand;\n      return bestScore;\n    }\n\n    // -----------------------------------------------------------------------\n    // Negamax alpha-beta with modern pruning/reductions/extensions\n    // -----------------------------------------------------------------------\n    negamax(depth, alpha, beta, ply, prevMove) {\n      if (this.stopped) return 0;\n      if ((++this.nodes & 2047) === 0 && this._timeUp()) { this.stopped = true; return 0; }\n      if (ply > (SEARCH.maxPly || 96)) return this.evaluate();\n      if (ply > 0 && (this.isRepetition() || this.half >= 100)) return 0;\n\n      const us = this.side;\n      const inCheck = this.inCheck(us);\n      const checkExt = EXT.checkExtension !== undefined ? EXT.checkExtension : 1;\n      if (inCheck && ply < (EXT.checkExtensionMaxPly || 40)) depth += checkExt;\n      if (depth <= 0) return this.quiescence(alpha, beta, ply);\n\n      const alphaOrig = alpha;\n      const probe = this._probeTT(depth, alpha, beta, ply);\n      const ttMove = probe ? probe.move : 0;\n      if (probe && probe.hit) return probe.score;\n\n      let staticEval = 0;\n      if (!inCheck) {\n        staticEval = this.evaluate();\n\n        // Reverse futility pruning\n        const rfDepth = PRUNE.reverseFutilityDepth !== undefined ? PRUNE.reverseFutilityDepth : 6;\n        if (depth <= rfDepth && Math.abs(beta) < MATE - 1000 &&\n            staticEval - (PRUNE.reverseFutilityMargin || 80) * depth >= beta) {\n          return staticEval;\n        }\n\n        // Razoring\n        const razDepth = PRUNE.razoringDepth !== undefined ? PRUNE.razoringDepth : 3;\n        if (depth <= razDepth && Math.abs(alpha) < MATE - 1000 &&\n            staticEval + (PRUNE.razoringMargin || 250) * depth < alpha) {\n          const q = this.quiescence(alpha, beta, ply);\n          if (this.stopped) return 0;\n          if (q < alpha) return q;\n        }\n\n        // Null move pruning\n        const nullMinDepth = NULLM.minDepth !== undefined ? NULLM.minDepth : 3;\n        if (depth >= nullMinDepth && staticEval >= beta && this._hasNonPawnMaterial(us)) {\n          const baseR = NULLM.baseReduction !== undefined ? NULLM.baseReduction : 2;\n          const div = NULLM.depthDivisor || 6;\n          let R = baseR + Math.floor(depth / div);\n          if (R > depth - 1) R = depth - 1;\n          if (R < 1) R = 1;\n          this._makeNull();\n          const score = -this.negamax(depth - 1 - R, -beta, -beta + 1, ply + 1, 0);\n          this._unmakeNull();\n          if (this.stopped) return 0;\n          if (score >= beta) return score >= MATE - 1000 ? beta : score;\n        }\n      }\n\n      const moves = this._orderMoves(this.generatePseudoMoves(), ttMove, ply, prevMove);\n\n      // Singular extension (ringan: hanya kalau TT lower bound & depth tinggi)\n      let singularExt = 0;\n      const singMin = EXT.singularMinDepth !== undefined ? EXT.singularMinDepth : 8;\n      if (ttMove && depth >= singMin && !inCheck && probe && probe.flag === LOWER &&\n          probe.ttDepth >= depth - 3 && Math.abs(probe.score) < MATE - 1000) {\n        const seDepth = Math.max(1, (depth - 1) >> 1);\n        const threshold = probe.score - (EXT.singularMargin || 50);\n        let refuted = false;\n        for (let i = 0; i < moves.length; i++) {\n          const sm = moves[i];\n          if (sm === ttMove) continue;\n          this._make(sm);\n          if (this.isAttacked(this.kingPos[us], us ^ 1)) { this._unmake(); continue; }\n          const sc = -this.negamax(seDepth, -INF, -threshold, ply + 1, sm);\n          this._unmake();\n          if (this.stopped) return 0;\n          if (-sc >= threshold) { refuted = true; break; }\n        }\n        if (!refuted) singularExt = 1;\n      }\n\n      let bestScore = -INF;\n      let bestMove = 0;\n      let legal = 0;\n      const futDepth = PRUNE.futilityDepth !== undefined ? PRUNE.futilityDepth : 3;\n      const futMargin = PRUNE.futilityMargin || 100;\n      const seeCapMargin = PRUNE.seeCaptureMargin || 50;\n      const lmrMinDepth = PRUNE.lmrMinDepth !== undefined ? PRUNE.lmrMinDepth : 3;\n      const lmrMinMove = PRUNE.lmrMinMove !== undefined ? PRUNE.lmrMinMove : 3;\n      const lmrDiv = PRUNE.lmrDivisor || 1.9;\n\n      for (let i = 0; i < moves.length; i++) {\n        const m = moves[i];\n        const from = m & 63, to = (m >> 6) & 63, promo = (m >> 12) & 7;\n        const mover = this.board[from];\n        let captured = this.board[to];\n        if (!captured && mover && (mover & 7) === PAWN && to === this.ep && (from & 7) !== (to & 7)) {\n          captured = ((us ^ 1) << 3) | PAWN;\n        }\n        const isQuiet = !captured && !promo;\n\n        if (!inCheck && legal > 0 && depth <= futDepth && isQuiet &&\n            Math.abs(alpha) < MATE - 1000 && staticEval + futMargin * depth + 80 <= alpha) {\n          continue;\n        }\n\n        this._make(m);\n        if (this.isAttacked(this.kingPos[us], us ^ 1)) { this._unmake(); continue; }\n        legal++;\n        const givesCheck = this.inCheck(us ^ 1);\n\n        if (!inCheck && depth <= 4 && legal > 1 && !isQuiet && !givesCheck &&\n            Math.abs(alpha) < MATE - 1000 && this.see(m) < -seeCapMargin * depth) {\n          this._unmake();\n          continue;\n        }\n\n        let childDepth = depth - 1;\n        if (m === ttMove && singularExt) childDepth++;\n        let score;\n        if (legal === 1) {\n          score = -this.negamax(childDepth, -beta, -alpha, ply + 1, m);\n        } else {\n          let reduction = 0;\n          if (depth >= lmrMinDepth && legal >= lmrMinMove && isQuiet && !inCheck && !givesCheck && childDepth >= 2) {\n            reduction = Math.floor((Math.log(depth) * Math.log(legal)) / lmrDiv);\n            if (reduction < 1) reduction = 1;\n            if (reduction > childDepth - 1) reduction = childDepth - 1;\n          }\n          score = -this.negamax(childDepth - reduction, -alpha - 1, -alpha, ply + 1, m);\n          if (!this.stopped && reduction > 0 && score > alpha) {\n            score = -this.negamax(childDepth, -alpha - 1, -alpha, ply + 1, m);\n          }\n          if (!this.stopped && score > alpha && score < beta) {\n            score = -this.negamax(childDepth, -beta, -alpha, ply + 1, m);\n          }\n        }\n        this._unmake();\n        if (this.stopped) return 0;\n\n        if (score > bestScore) {\n          bestScore = score;\n          bestMove = m;\n        }\n        if (score > alpha) alpha = score;\n        if (alpha >= beta) {\n          if (isQuiet) {\n            this.killers[ply * 2 + 1] = this.killers[ply * 2];\n            this.killers[ply * 2] = m;\n            const histIdx = (mover ? (mover & 7) : PAWN) * 4096 + from * 64 + to;\n            const add = depth * depth;\n            this.history[histIdx] = Math.min(SEARCH.historyMax || 500000, this.history[histIdx] + add);\n            if (prevMove) {\n              const cmIdx = ((prevMove & 63) * 64) + ((prevMove >> 6) & 63);\n              this.countermove[cmIdx] = m;\n            }\n          }\n          break;\n        }\n      }\n\n      if (legal === 0) return inCheck ? -MATE + ply : 0;\n      if (bestScore === -INF) bestScore = staticEval;\n\n      let flag = EXACT;\n      if (bestScore <= alphaOrig) flag = UPPER;\n      else if (bestScore >= beta) flag = LOWER;\n      this._storeTT(depth, bestScore, flag, bestMove, ply);\n      return bestScore;\n    }\n\n    _searchRoot(depth, alpha, beta, rootMoves, prevMove) {\n      const alphaOrig = alpha;\n      let bestScore = -INF;\n      let bestMove = 0;\n      let searched = 0;\n      const scoredMoves = [];\n      for (let i = 0; i < rootMoves.length; i++) {\n        const m = rootMoves[i];\n        this._make(m);\n        let score;\n        if (searched === 0) {\n          score = -this.negamax(depth - 1, -beta, -alpha, 1, m);\n        } else {\n          score = -this.negamax(depth - 1, -alpha - 1, -alpha, 1, m);\n          if (!this.stopped && score > alpha && score < beta) {\n            score = -this.negamax(depth - 1, -beta, -alpha, 1, m);\n          }\n        }\n        this._unmake();\n        if (this.stopped) return { stopped: true, bestMove, bestScore, searched, scoredMoves };\n        searched++;\n        scoredMoves.push({ m, score });\n        if (score > bestScore) { bestScore = score; bestMove = m; }\n        if (score > alpha) alpha = score;\n        if (alpha >= beta) break;\n      }\n      let flag = EXACT;\n      if (bestScore <= alphaOrig) flag = UPPER;\n      else if (bestScore >= beta) flag = LOWER;\n      return { stopped: false, bestMove, bestScore, searched, flag, scoredMoves };\n    }\n\n    // Susun maksimal n saran dari root move search yang sama. bestMove selalu\n    // ditaruh pertama; langkah yang belum punya skor search diberi skor statis.\n    _rootSuggestions(rootMoves, scoredMoves, bestMove, bestScore, n) {\n      const scores = {};\n      if (scoredMoves) {\n        for (let i = 0; i < scoredMoves.length; i++) scores[scoredMoves[i].m] = scoredMoves[i].score;\n      }\n      const out = [];\n      const seen = {};\n      const add = (m, sc) => {\n        if (!m || seen[m] || out.length >= n) return;\n        seen[m] = true;\n        out.push({ move: moveToUci(m), score: typeof sc === 'number' && isFinite(sc) ? sc : 0 });\n      };\n      if (bestMove) add(bestMove, bestScore);\n      const rest = [];\n      for (let i = 0; i < rootMoves.length; i++) {\n        const m = rootMoves[i];\n        if (seen[m]) continue;\n        let sc;\n        if (Object.prototype.hasOwnProperty.call(scores, m)) sc = scores[m];\n        else {\n          this._make(m);\n          sc = -this.evaluate();\n          this._unmake();\n        }\n        rest.push({ m, score: sc });\n      }\n      rest.sort((a, b) => b.score - a.score);\n      for (let i = 0; i < rest.length && out.length < n; i++) add(rest[i].m, rest[i].score);\n      return out;\n    }\n\n    _mateFromScore(score) {\n      if (score > MATE - 1000) return Math.ceil((MATE - score) / 2);\n      if (score < -MATE + 1000) return -Math.ceil((MATE + score) / 2);\n      return 0;\n    }\n\n    search(fen, opts = {}) {\n      this.loadFen(fen);\n      const movetime = opts.movetime !== undefined ? opts.movetime : 1000;\n      const depthLimit = opts.depth && opts.depth > 0 ? opts.depth : 64;\n      const start = Date.now();\n      const minTime = TIME.minMoveTime || 10;\n      if (movetime > minTime) {\n        this.deadline = start + Math.max(1, Math.floor(movetime * (TIME.hardLimitFactor || 0.96)));\n        this.softDeadline = start + Math.max(1, Math.floor(movetime * (TIME.softLimitFactor || 0.58)));\n      } else if (movetime > 0) {\n        this.deadline = start + movetime;\n        this.softDeadline = start + movetime;\n      } else {\n        this.deadline = Infinity;\n        this.softDeadline = Infinity;\n      }\n      this.stopped = false;\n      this.nodes = 0;\n      this.onInfo = opts.onInfo || null;\n      this.killers.fill(0);\n      this.history.fill(0);\n      this.countermove.fill(0);\n      this.maxDepthReached = 0;\n      this.ttCurAge = (this.ttCurAge + 1) & 0x3f;\n      if (this.ttCurAge === 0) { this.ttCurAge = 1; }\n\n      const rootMoves = this._orderMoves(this.generateLegalMoves(), 0, 0, 0);\n      if (rootMoves.length === 0) {\n        const inChk = this.inCheck(this.side);\n        return {\n          bestMove: null, bestMoveInt: 0,\n          score: inChk ? -MATE : 0,\n          mate: 0, depth: 0, nodes: this.nodes, time: 0,\n          suggestions: []\n        };\n      }\n      if (rootMoves.length === 1) {\n        // Hanya satu langkah legal: langsung kembalikan, kecuali butuh skor.\n      }\n\n      let bestMoveInt = rootMoves[0];\n      let bestScore = 0;\n      let completedDepth = 0;\n      let prevScore = 0;\n      let suggestions = this._rootSuggestions(rootMoves, null, bestMoveInt, 0, 3);\n      const asp = SEARCH.aspiration || { enabled: true, initialDelta: 25, maxDelta: 500 };\n\n      for (let depth = 1; depth <= depthLimit; depth++) {\n        if (completedDepth > 0 && Date.now() >= this.softDeadline) break;\n        let alpha = -INF, beta = INF;\n        if (asp.enabled && depth >= 4 && Math.abs(prevScore) < MATE - 1000) {\n          alpha = Math.max(-INF, prevScore - (asp.initialDelta || 25));\n          beta = Math.min(INF, prevScore + (asp.initialDelta || 25));\n        }\n        let res = null;\n        let delta = asp.initialDelta || 25;\n        for (let tries = 0; tries < 8; tries++) {\n          res = this._searchRoot(depth, alpha, beta, rootMoves, 0);\n          if (res.stopped) break;\n          if (res.bestScore <= alpha && alpha > -INF) {\n            delta = Math.min(asp.maxDelta || 500, delta * 2);\n            alpha = Math.max(-INF, alpha - delta);\n            continue;\n          }\n          if (res.bestScore >= beta && beta < INF) {\n            delta = Math.min(asp.maxDelta || 500, delta * 2);\n            beta = Math.min(INF, beta + delta);\n            continue;\n          }\n          break;\n        }\n        if (!res || res.stopped) break;\n        completedDepth = depth;\n        bestMoveInt = res.bestMove || bestMoveInt;\n        bestScore = res.bestScore;\n        prevScore = bestScore;\n        this.maxDepthReached = depth;\n        this._storeTT(depth, bestScore, EXACT, bestMoveInt, 0);\n\n        const pos = rootMoves.indexOf(bestMoveInt);\n        if (pos > 0) { rootMoves.splice(pos, 1); rootMoves.unshift(bestMoveInt); }\n        suggestions = this._rootSuggestions(rootMoves, res.scoredMoves, bestMoveInt, bestScore, 3);\n\n        const info = {\n          depth: depth,\n          score: bestScore,\n          mate: this._mateFromScore(bestScore),\n          bestMove: moveToUci(bestMoveInt),\n          bestMoveInt: bestMoveInt,\n          nodes: this.nodes,\n          time: Date.now() - start,\n          nps: Math.round(this.nodes / Math.max(1, (Date.now() - start) / 1000))\n        };\n        if (this.onInfo) this.onInfo(info);\n        if (Math.abs(bestScore) > MATE - 1000) break;\n        if (Date.now() >= this.softDeadline) break;\n      }\n\n      if (!completedDepth) {\n        // Waktu habis sebelum depth 1 selesai; tetap kasih langkah legal pertama.\n        bestScore = 0;\n      }\n      return {\n        bestMove: moveToUci(bestMoveInt), bestMoveInt,\n        score: bestScore, mate: this._mateFromScore(bestScore),\n        depth: completedDepth, nodes: this.nodes, time: Date.now() - start,\n        suggestions: suggestions\n      };\n    }\n\n    perft(depth) {\n      if (depth === 0) return 1;\n      const moves = this.generatePseudoMoves();\n      const us = this.side;\n      let nodes = 0;\n      for (let i = 0; i < moves.length; i++) {\n        const m = moves[i];\n        this._make(m);\n        if (!this.isAttacked(this.kingPos[us], us ^ 1)) {\n          nodes += depth === 1 ? 1 : this.perft(depth - 1);\n        }\n        this._unmake();\n      }\n      return nodes;\n    }\n\n    // Top-N saran langkah (default 3). Skor dari sudut pandang pemain yang jalan.\n    topMoves(fen, opts = {}, n = 3) {\n      this.loadFen(fen);\n      this.stopped = false;\n      const depthLimit = (opts && opts.depth && opts.depth > 0) ? opts.depth : 4;\n      const movetime = opts && opts.movetime !== undefined ? opts.movetime : 0;\n      const start = Date.now();\n      if (movetime > 0) {\n        this.deadline = start + Math.max(1, Math.floor(movetime * (TIME.hardLimitFactor || 0.96)));\n        this.softDeadline = start + Math.max(1, Math.floor(movetime * (TIME.softLimitFactor || 0.58)));\n      } else {\n        this.deadline = Infinity;\n        this.softDeadline = Infinity;\n      }\n      this.nodes = 0;\n      this.killers.fill(0);\n      this.history.fill(0);\n      this.countermove.fill(0);\n      this.ttCurAge = (this.ttCurAge + 1) & 0x3f;\n      if (this.ttCurAge === 0) this.ttCurAge = 1;\n\n      let rootMoves = this.generateLegalMoves();\n      if (!rootMoves.length) return [];\n      rootMoves = this._orderMoves(rootMoves, 0, 0, 0);\n\n      // Skor statis cepat untuk semua langkah root: jaminan selalu ada\n      // peringkat/saran yang masuk akal walau waktu habis sebelum depth 1 selesai.\n      const quick = rootMoves.map(m => {\n        this._make(m);\n        const val = -this.evaluate();\n        this._unmake();\n        return { m, score: val };\n      });\n      quick.sort((a, b) => b.score - a.score);\n      let order = quick.map(x => x.m);\n      let results = quick.slice(0, n).map(x => ({ move: moveToUci(x.m), score: x.score }));\n\n      for (let depth = 1; depth <= depthLimit; depth++) {\n        if (Date.now() >= this.softDeadline) break;\n        const iter = [];\n        let aborted = false;\n        for (let i = 0; i < order.length; i++) {\n          const m = order[i];\n          this._make(m);\n          const val = -this.negamax(depth - 1, -INF, INF, 1, m);\n          this._unmake();\n          if (this.stopped) { aborted = true; break; }\n          iter.push({ m, score: val });\n        }\n        if (aborted || !iter.length) break;\n        iter.sort((a, b) => b.score - a.score);\n        order = iter.map(x => x.m);\n        results = iter.slice(0, n).map(x => ({ move: moveToUci(x.m), score: x.score }));\n        if (Date.now() >= this.softDeadline) break;\n        if (results.length && Math.abs(results[0].score) > MATE - 1000) break;\n      }\n      return results;\n    }\n  }\n\n  ChessEngine.WHITE = WHITE;\n  ChessEngine.BLACK = BLACK;\n  ChessEngine.MATE = MATE;\n  ChessEngine.PARAMS = PARAMS;\n  ChessEngine.moveToUci = moveToUci;\n  ChessEngine.uciToMove = uciToMove;\n  return ChessEngine;\n});\n";


(function () {
  'use strict';

  const PANEL_ID = 'tts-engine-panel';
  const ARROW_ID = 'tts-engine-arrow';
  const SETTINGS_KEY = 'tts_chesscom_engine_settings_v1';
  const POLL_MS = 280;
  const ENGINE_VERSION = '1.1.6';
  const LOGO_URI = 'data:image/png;base64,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';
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
