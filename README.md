# Grandmaster's Parlor — Chess vs NPC

A zero-dependency browser chess game featuring three distinct AI NPC personalities, complete chess rules, drag-and-drop + click-to-move controls, Web Audio sound effects, and live tactical hints.

## Quick Start

- **Instant Play:** Open `index.html` directly in any modern browser (Chrome, Edge, Firefox, Safari) — no build step or server required.
- **Or serve locally:**
  ```powershell
  python -m http.server 8000
  ```
  Then open `http://localhost:8000`.

## NPC Opponents

| NPC | Difficulty | Approx. Rating | Playstyle |
| --- | --- | --- | --- |
| **Pip** | Beginner | ~800 | Friendly apprentice who plays fast and occasionally blunders |
| **Elena** | Intermediate | ~1450 | Club tactician with opening book + 3-ply alpha-beta & quiescence search |
| **Magnus** | Challenging | ~2000 | Parlor Grandmaster with 4-ply iterative deepening, MVV-LVA move ordering, and endgame evaluation |

## Features

- Full FIDE chess rules: castling (kingside & queenside), en passant, pawn promotion picker, check, checkmate, stalemate, threefold repetition, 50-move rule, and insufficient material draws.
- Drag-and-drop and click-to-move support with legal move highlights, last-move trail, check glow, and evaluation bar.
- Reactive NPC commentary for captures, checks, castling, promotions, undos, hints, and game outcomes.
- Play as White, Black, or Random; Undo (`Z`), Hint (`H`), Flip Board (`F`), New Game (`N`), Copy PGN, and synthesized Web Audio sound effects.

## Running Tests

```powershell
node tests/chess.test.js
```
