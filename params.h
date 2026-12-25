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
