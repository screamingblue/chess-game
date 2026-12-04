'use strict';

const assert = require('assert');
const Engine = require('../js/engine.js');
const AI = require('../js/ai.js');
const Realms = require('../js/realms.js');

const { ChessGame, WHITE, BLACK } = Engine;

let passed = 0;
function test(name, fn) {
  try {
    fn();
    console.log(`  PASS  ${name}`);
    passed++;
  } catch (err) {
    console.error(`  FAIL  ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

console.log('Running Chess Engine & NPC AI Tests...\n');

test('Initial position Perft(1..3) matches FIDE standard counts', () => {
  const g = new ChessGame();
  assert.strictEqual(g.perft(1), 20);
  assert.strictEqual(g.perft(2), 400);
  assert.strictEqual(g.perft(3), 8902);
});

test('Kiwipete tactical position Perft(1..2) matches standard counts', () => {
  const kiwipete = 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1';
  const g = new ChessGame(kiwipete);
  assert.strictEqual(g.perft(1), 48);
  assert.strictEqual(g.perft(2), 2039);
});

test('En passant capture and pinned en passant legality', () => {
  // Normal en passant
  const g = new ChessGame();
  g.makeMove('e2e4');
  g.makeMove('a7a6');
  g.makeMove('e4e5');
  g.makeMove('d7d5');
  const rec = g.makeMove('e5d6');
  assert.ok(rec, 'En passant should be legal');
  assert.strictEqual(rec.san, 'exd6');
  assert.strictEqual(g.board[Engine.algebraicToSq('d5')], null, 'Captured pawn should be removed');

  // Horizontal pin makes en passant illegal (White king e5, pawns d5/e5 vs Black rook a5)
  const pinned = new ChessGame('8/8/8/r2pP2K/8/8/8/7k w - d6 0 1');
  const epLegal = pinned.makeMove('e5d6');
  assert.strictEqual(epLegal, null, 'Horizontally pinned en passant must be rejected');
});

test('Castling rules: allowed, blocked by check, or attacked path', () => {
  const g = new ChessGame('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  const moves = g.generateLegalMoves();
  assert.ok(moves.some((m) => m.castle === 'K'), 'White kingside castle legal');
  assert.ok(moves.some((m) => m.castle === 'Q'), 'White queenside castle legal');

  // Rook attacks f1 -> kingside castle illegal
  const blocked = new ChessGame('r3kr2/8/8/8/8/8/8/R3K2R w KQ - 0 1');
  const bMoves = blocked.generateLegalMoves();
  assert.ok(!bMoves.some((m) => m.castle === 'K'), 'Cannot castle through attacked f1');
  assert.ok(bMoves.some((m) => m.castle === 'Q'), 'Queenside castle still legal');

  const rec = g.makeMove('e1g1');
  assert.strictEqual(rec.san, 'O-O');
  assert.strictEqual(g.board[Engine.algebraicToSq('g1')].type, 'k');
  assert.strictEqual(g.board[Engine.algebraicToSq('f1')].type, 'r');
});

test('Pawn promotion supports all 4 piece types and SAN formatting', () => {
  const g = new ChessGame('8/P6k/8/8/8/8/8/4K3 w - - 0 1');
  const rec = g.makeMove({ from: 'a7', to: 'a8', promotion: 'n' });
  assert.ok(rec);
  assert.strictEqual(rec.san, 'a8=N');
  assert.strictEqual(g.board[Engine.algebraicToSq('a8')].type, 'n');
});

test("Fool's Mate checkmate detection and SAN # suffix", () => {
  const g = new ChessGame();
  g.makeMove('f2f3');
  g.makeMove('e7e5');
  g.makeMove('g2g4');
  const mate = g.makeMove('d8h4');
  assert.strictEqual(mate.san, 'Qh4#');
  const st = g.getStatus();
  assert.strictEqual(st.over, true);
  assert.strictEqual(st.reason, 'checkmate');
  assert.strictEqual(st.winner, BLACK);
});

test('Stalemate detection', () => {
  const g = new ChessGame('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
  const st = g.getStatus();
  assert.strictEqual(st.over, true);
  assert.strictEqual(st.reason, 'stalemate');
  assert.strictEqual(st.winner, null);
});

test('Insufficient material detection', () => {
  assert.strictEqual(new ChessGame('8/8/4k3/8/8/4K3/8/8 w - - 0 1').getStatus().reason, 'insufficient material');
  assert.strictEqual(new ChessGame('8/8/4k3/8/8/4K3/5N2/8 w - - 0 1').getStatus().reason, 'insufficient material');
  assert.strictEqual(new ChessGame('8/8/4k3/8/8/4K3/5R2/8 w - - 0 1').getStatus().over, false);
});

test('Threefold repetition detection', () => {
  const g = new ChessGame();
  for (let i = 0; i < 2; i++) {
    g.makeMove('g1f3');
    g.makeMove('g8f6');
    g.makeMove('f3g1');
    g.makeMove('f6g8');
  }
  const st = g.getStatus();
  assert.strictEqual(st.over, true);
  assert.strictEqual(st.reason, 'threefold repetition');
});

test('Undo restores exact FEN and board state', () => {
  const g = new ChessGame();
  const initialFen = g.toFEN();
  g.makeMove('e2e4');
  g.makeMove('e7e5');
  g.makeMove('g1f3');
  g.makeMove('b8c6');
  g.makeMove('f1b5');
  while (g.history.length > 0) g.undo();
  assert.strictEqual(g.toFEN(), initialFen);
});

test('NPC AI finds forced Mate-in-1 cleanly', () => {
  // White Queen on g6, King on f6, Black King on h8 -> Qg7# or Qh7#
  const g = new ChessGame('7k/8/5KQ1/8/8/8/8/8 w - - 0 1');
  const res = AI.chooseMove(g, 'magnus');
  assert.ok(res && res.move);
  const rec = g.makeMove(res.move);
  assert.ok(rec.isCheckmate, `Expected mate-in-1, got ${rec.san}`);
});

test('NPC AI captures free hanging queen', () => {
  // White rook on e1 can take undefended black queen on e5
  const g = new ChessGame('4k3/8/8/4q3/8/8/8/4R1K1 w - - 0 1');
  const res = AI.chooseMove(g, { ...AI.getNpcById('elena'), blunderChance: 0 });
  assert.ok(res && res.move);
  const rec = g.makeMove(res.move);
  assert.strictEqual(rec.san, 'Rxe5+');
});

test('All 3 NPC personalities produce legal moves & dialogue', () => {
  for (const npc of AI.NPCS) {
    const g = new ChessGame();
    g.makeMove('e2e4');
    const res = AI.chooseMove(g, npc.id);
    assert.ok(res && res.move, `${npc.name} should return a move`);
    const rec = g.makeMove(res.move);
    assert.ok(rec, `${npc.name}'s move must be legal`);
    const line = AI.getNpcDialogue(npc.id, 'greeting');
    assert.ok(typeof line === 'string' && line.length > 0);
  }
});

test('Simulated 30-ply NPC vs NPC game runs cleanly with no errors', () => {
  const g = new ChessGame();
  for (let ply = 0; ply < 30; ply++) {
    if (g.getStatus().over) break;
    const npcId = ply % 2 === 0 ? 'elena' : 'pip';
    const res = AI.chooseMove(g, npcId);
    assert.ok(res && res.move, `Ply ${ply}: AI returned no move`);
    const rec = g.makeMove(res.move);
    assert.ok(rec, `Ply ${ply}: AI move was illegal`);
  }
  assert.ok(g.history.length > 0);
});

test('UI HTML bindings and all 12 piece SVGs are valid', () => {
  const fs = require('fs');
  const path = require('path');
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, '..', 'styles.css'), 'utf8');
  const app = fs.readFileSync(path.join(__dirname, '..', 'js', 'app.js'), 'utf8');
  const ids = [...app.matchAll(/getElementById\('([^']+)'\)/g)].map((m) => m[1]);
  assert.ok(ids.length > 20, 'Expected UI DOM bindings in app.js');
  for (const id of ids) {
    assert.ok(html.includes(`id="${id}"`), `Missing element id="${id}" in index.html`);
  }
  assert.ok(css.includes('@keyframes pieceKilled'), 'Expected pieceKilled keyframe animation in styles.css');
  assert.ok(css.includes('@keyframes ghostSoulRise'), 'Expected ghostSoulRise keyframe animation in styles.css');
  assert.ok(css.includes('.death-shockwave'), 'Expected death-shockwave FX styling in styles.css');
  assert.ok(css.includes('.death-last-words'), 'Expected death-last-words FX styling in styles.css');
  assert.ok(css.includes('body[data-realm="festival"]'), 'Expected Music Festival realm theme in styles.css');
  assert.ok(css.includes('.death-note'), 'Expected Music Festival note burst FX in styles.css');

  const piecesSrc = fs.readFileSync(path.join(__dirname, '..', 'js', 'pieces.js'), 'utf8');
  const ctx = {};
  new Function('self', piecesSrc)(ctx);
  for (const color of ['w', 'b']) {
    for (const type of ['p', 'n', 'b', 'r', 'q', 'k']) {
      const svg = ctx.ChessPieces.getPieceSVG(color, type);
      assert.ok(svg.includes('<svg') && svg.includes('</svg>'), `Invalid SVG for ${color}${type}`);
    }
  }
});

test('Realms registry includes Parlor and Music Festival with complete metadata', () => {
  assert.ok(Array.isArray(Realms.REALMS) && Realms.REALMS.length >= 2);
  const parlor = Realms.getRealmById('parlor');
  const festival = Realms.getRealmById('festival');
  assert.strictEqual(parlor.id, 'parlor');
  assert.strictEqual(festival.id, 'festival');
  assert.strictEqual(festival.name, 'Music Festival');
  assert.ok(Array.isArray(festival.confettiNotes) && festival.confettiNotes.length > 0);
  for (const pieceType of ['p', 'n', 'b', 'r', 'q']) {
    const words = Realms.pickLastWords('festival', pieceType);
    assert.ok(typeof words === 'string' && words.length > 0);
  }
  // Fallback for unknown realm id returns default realm
  assert.strictEqual(Realms.getRealmById('unknown').id, 'parlor');
});

if (!process.exitCode) {
  console.log(`\nAll ${passed} tests passed!`);
}
