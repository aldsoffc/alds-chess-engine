#!/usr/bin/env node
'use strict';

// Simple CLI: analyze a FEN with the built-in engine.
// Usage: node analyze.js "FEN" [movetime_ms] [depth]
//        node analyze.js --perft

const ChessEngine = require('./engine.js');

const args = process.argv.slice(2);

if (args[0] === '--perft') {
  const cases = [
    ['rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', [20, 400, 8902, 197281]],
    ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [48, 2039, 97862]],
    ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812, 43238]],
    ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', [6, 264, 9467, 422333]],
    ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', [44, 1486, 62379]]
  ];
  const e = new ChessEngine();
  let ok = true;
  for (const [fen, expected] of cases) {
    e.loadFen(fen);
    for (let d = 1; d <= expected.length; d++) {
      const t = Date.now();
      const n = e.perft(d);
      const pass = n === expected[d - 1];
      if (!pass) ok = false;
      console.log((pass ? 'OK  ' : 'FAIL') + ' d' + d + ' ' + n + (pass ? '' : ' (expected ' + expected[d - 1] + ')') + ' ' + (Date.now() - t) + 'ms');
    }
  }
  process.exit(ok ? 0 : 1);
}

const fen = args[0] || 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const movetime = parseInt(args[1], 10) || 1000;
const depth = parseInt(args[2], 10) || 0;

const engine = new ChessEngine();
const result = engine.search(fen, {
  movetime: movetime,
  depth: depth,
  onInfo: function (info) {
    console.log(
      'info depth ' + info.depth +
      ' score ' + (info.mate ? 'mate ' + info.mate : 'cp ' + info.score) +
      ' nodes ' + info.nodes +
      ' time ' + info.time + 'ms' +
      ' pv ' + info.bestMove
    );
  }
});
console.log('bestmove ' + result.bestMove + ' (score ' + result.score + ', mate ' + result.mate + ', depth ' + result.depth + ', nodes ' + result.nodes + ', ' + result.time + 'ms)');
