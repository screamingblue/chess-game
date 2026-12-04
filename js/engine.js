(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ChessEngine = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const WHITE = 'w';
  const BLACK = 'b';
  const EMPTY = null;

  const PAWN = 'p';
  const KNIGHT = 'n';
  const BISHOP = 'b';
  const ROOK = 'r';
  const QUEEN = 'q';
  const KING = 'k';

  const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

  const INITIAL_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

  const KNIGHT_OFFSETS = [
    [-2, -1], [-2, 1], [-1, -2], [-1, 2],
    [1, -2], [1, 2], [2, -1], [2, 1],
  ];

  const KING_OFFSETS = [
    [-1, -1], [-1, 0], [-1, 1],
    [0, -1],           [0, 1],
    [1, -1],  [1, 0],  [1, 1],
  ];

  const BISHOP_DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  const ROOK_DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const QUEEN_DIRS = [...BISHOP_DIRS, ...ROOK_DIRS];

  function opposite(color) {
    return color === WHITE ? BLACK : WHITE;
  }

  function inBounds(r, c) {
    return r >= 0 && r < 8 && c >= 0 && c < 8;
  }

  function sqIndex(r, c) {
    return r * 8 + c;
  }

  function sqCoords(sq) {
    return [sq >> 3, sq & 7];
  }

  function sqToAlgebraic(sq) {
    const r = sq >> 3;
    const c = sq & 7;
    return FILES[c] + RANKS[r];
  }

  function algebraicToSq(str) {
    if (!str || str.length !== 2) return -1;
    const c = FILES.indexOf(str[0]);
    const r = RANKS.indexOf(str[1]);
    if (c === -1 || r === -1) return -1;
    return r * 8 + c;
  }

  class ChessGame {
    constructor(fen = INITIAL_FEN) {
      this.board = new Array(64).fill(EMPTY);
      this.turn = WHITE;
      this.castling = { wK: true, wQ: true, bK: true, bQ: true };
      this.epSquare = -1;
      this.halfmoveClock = 0;
      this.fullmoveNumber = 1;
      this.history = [];
      this.positionCounts = new Map();
      this.loadFEN(fen);
    }

    reset() {
      this.loadFEN(INITIAL_FEN);
    }

    clone() {
      const copy = new ChessGame(this.toFEN());
      copy.positionCounts = new Map(this.positionCounts);
      return copy;
    }

    loadFEN(fen) {
      const parts = fen.trim().split(/\s+/);
      if (parts.length < 4) {
        throw new Error('Invalid FEN: ' + fen);
      }

      this.board = new Array(64).fill(EMPTY);
      const rows = parts[0].split('/');
      if (rows.length !== 8) {
        throw new Error('Invalid FEN board: ' + fen);
      }

      for (let r = 0; r < 8; r++) {
        let c = 0;
        for (const ch of rows[r]) {
          if (ch >= '1' && ch <= '8') {
            c += parseInt(ch, 10);
          } else {
            const color = ch === ch.toUpperCase() ? WHITE : BLACK;
            const type = ch.toLowerCase();
            if (!'pnbrqk'.includes(type) || c >= 8) {
              throw new Error('Invalid FEN piece: ' + ch);
            }
            this.board[r * 8 + c] = { type, color };
            c++;
          }
        }
        if (c !== 8) {
          throw new Error('Invalid FEN rank length at row ' + r);
        }
      }

      this.turn = parts[1] === BLACK ? BLACK : WHITE;

      const castlingStr = parts[2];
      this.castling = {
        wK: castlingStr.includes('K'),
        wQ: castlingStr.includes('Q'),
        bK: castlingStr.includes('k'),
        bQ: castlingStr.includes('q'),
      };

      this.epSquare = parts[3] === '-' ? -1 : algebraicToSq(parts[3]);
      this.halfmoveClock = parts[4] ? parseInt(parts[4], 10) || 0 : 0;
      this.fullmoveNumber = parts[5] ? parseInt(parts[5], 10) || 1 : 1;

      this.history = [];
      this.positionCounts = new Map();
      this._recordPosition();
    }

    positionKey() {
      let key = '';
      for (let i = 0; i < 64; i++) {
        const p = this.board[i];
        if (!p) {
          key += '.';
        } else {
          key += p.color === WHITE ? p.type.toUpperCase() : p.type;
        }
      }
      const c =
        (this.castling.wK ? 'K' : '') +
        (this.castling.wQ ? 'Q' : '') +
        (this.castling.bK ? 'k' : '') +
        (this.castling.bQ ? 'q' : '');
      // Only include en passant square in repetition key if an ep capture is actually pseudo-legal
      let epPart = '-';
      if (this.epSquare !== -1) {
        const [er, ec] = sqCoords(this.epSquare);
        const pawnRow = this.turn === WHITE ? er + 1 : er - 1;
        for (const dc of [-1, 1]) {
          const pc = ec + dc;
          if (inBounds(pawnRow, pc)) {
            const p = this.board[sqIndex(pawnRow, pc)];
            if (p && p.color === this.turn && p.type === PAWN) {
              epPart = String(this.epSquare);
              break;
            }
          }
        }
      }
      return `${key}|${this.turn}|${c || '-'}|${epPart}`;
    }

    _recordPosition() {
      const key = this.positionKey();
      this.positionCounts.set(key, (this.positionCounts.get(key) || 0) + 1);
      return key;
    }

    _unrecordPosition(key) {
      const count = this.positionCounts.get(key) || 0;
      if (count <= 1) {
        this.positionCounts.delete(key);
      } else {
        this.positionCounts.set(key, count - 1);
      }
    }

    toFEN() {
      let fen = '';
      for (let r = 0; r < 8; r++) {
        let empty = 0;
        for (let c = 0; c < 8; c++) {
          const p = this.board[r * 8 + c];
          if (!p) {
            empty++;
          } else {
            if (empty > 0) {
              fen += empty;
              empty = 0;
            }
            fen += p.color === WHITE ? p.type.toUpperCase() : p.type;
          }
        }
        if (empty > 0) fen += empty;
        if (r < 7) fen += '/';
      }
      const castling =
        (this.castling.wK ? 'K' : '') +
        (this.castling.wQ ? 'Q' : '') +
        (this.castling.bK ? 'k' : '') +
        (this.castling.bQ ? 'q' : '') || '-';
      const ep = this.epSquare === -1 ? '-' : sqToAlgebraic(this.epSquare);
      return `${fen} ${this.turn} ${castling} ${ep} ${this.halfmoveClock} ${this.fullmoveNumber}`;
    }

    findKing(color) {
      for (let i = 0; i < 64; i++) {
        const p = this.board[i];
        if (p && p.color === color && p.type === KING) return i;
      }
      return -1;
    }

    isSquareAttacked(sq, byColor) {
      const r = sq >> 3;
      const c = sq & 7;

      // Pawn attacks
      const pawnRow = byColor === WHITE ? r + 1 : r - 1;
      if (pawnRow >= 0 && pawnRow < 8) {
        if (c > 0) {
          const p = this.board[pawnRow * 8 + (c - 1)];
          if (p && p.color === byColor && p.type === PAWN) return true;
        }
        if (c < 7) {
          const p = this.board[pawnRow * 8 + (c + 1)];
          if (p && p.color === byColor && p.type === PAWN) return true;
        }
      }

      // Knight attacks
      for (let i = 0; i < KNIGHT_OFFSETS.length; i++) {
        const nr = r + KNIGHT_OFFSETS[i][0];
        const nc = c + KNIGHT_OFFSETS[i][1];
        if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
          const p = this.board[nr * 8 + nc];
          if (p && p.color === byColor && p.type === KNIGHT) return true;
        }
      }

      // King attacks
      for (let i = 0; i < KING_OFFSETS.length; i++) {
        const kr = r + KING_OFFSETS[i][0];
        const kc = c + KING_OFFSETS[i][1];
        if (kr >= 0 && kr < 8 && kc >= 0 && kc < 8) {
          const p = this.board[kr * 8 + kc];
          if (p && p.color === byColor && p.type === KING) return true;
        }
      }

      // Bishop / Queen diagonal attacks
      for (let d = 0; d < BISHOP_DIRS.length; d++) {
        let nr = r + BISHOP_DIRS[d][0];
        let nc = c + BISHOP_DIRS[d][1];
        while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
          const p = this.board[nr * 8 + nc];
          if (p) {
            if (p.color === byColor && (p.type === BISHOP || p.type === QUEEN)) return true;
            break;
          }
          nr += BISHOP_DIRS[d][0];
          nc += BISHOP_DIRS[d][1];
        }
      }

      // Rook / Queen orthogonal attacks
      for (let d = 0; d < ROOK_DIRS.length; d++) {
        let nr = r + ROOK_DIRS[d][0];
        let nc = c + ROOK_DIRS[d][1];
        while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
          const p = this.board[nr * 8 + nc];
          if (p) {
            if (p.color === byColor && (p.type === ROOK || p.type === QUEEN)) return true;
            break;
          }
          nr += ROOK_DIRS[d][0];
          nc += ROOK_DIRS[d][1];
        }
      }

      return false;
    }

    inCheck(color = this.turn) {
      const kSq = this.findKing(color);
      if (kSq === -1) return false;
      return this.isSquareAttacked(kSq, opposite(color));
    }

    generatePseudoLegalMoves(color = this.turn, capturesOnly = false) {
      const moves = [];
      const opp = opposite(color);

      for (let sq = 0; sq < 64; sq++) {
        const piece = this.board[sq];
        if (!piece || piece.color !== color) continue;

        const r = sq >> 3;
        const c = sq & 7;

        if (piece.type === PAWN) {
          const dir = color === WHITE ? -1 : 1;
          const startRank = color === WHITE ? 6 : 1;
          const promoRank = color === WHITE ? 0 : 7;
          const nextR = r + dir;

          // Forward pushes
          if (!capturesOnly && inBounds(nextR, c) && !this.board[nextR * 8 + c]) {
            const to = nextR * 8 + c;
            if (nextR === promoRank) {
              for (const promo of [QUEEN, ROOK, BISHOP, KNIGHT]) {
                moves.push({ from: sq, to, piece: PAWN, color, promotion: promo });
              }
            } else {
              moves.push({ from: sq, to, piece: PAWN, color });
              // Double push
              if (r === startRank) {
                const doubleR = r + 2 * dir;
                if (!this.board[doubleR * 8 + c]) {
                  moves.push({
                    from: sq,
                    to: doubleR * 8 + c,
                    piece: PAWN,
                    color,
                    isDoublePush: true,
                  });
                }
              }
            }
          } else if (capturesOnly && nextR === promoRank && inBounds(nextR, c) && !this.board[nextR * 8 + c]) {
            // Include queen promotions in quiescence search
            moves.push({ from: sq, to: nextR * 8 + c, piece: PAWN, color, promotion: QUEEN });
          }

          // Diagonal captures & en passant
          for (const dc of [-1, 1]) {
            const nc = c + dc;
            if (!inBounds(nextR, nc)) continue;
            const to = nextR * 8 + nc;
            const target = this.board[to];
            if (target && target.color === opp) {
              if (nextR === promoRank) {
                for (const promo of [QUEEN, ROOK, BISHOP, KNIGHT]) {
                  moves.push({ from: sq, to, piece: PAWN, color, captured: target.type, promotion: promo });
                }
              } else {
                moves.push({ from: sq, to, piece: PAWN, color, captured: target.type });
              }
            } else if (to === this.epSquare) {
              moves.push({
                from: sq,
                to,
                piece: PAWN,
                color,
                captured: PAWN,
                isEnPassant: true,
              });
            }
          }
        } else if (piece.type === KNIGHT) {
          for (let i = 0; i < KNIGHT_OFFSETS.length; i++) {
            const nr = r + KNIGHT_OFFSETS[i][0];
            const nc = c + KNIGHT_OFFSETS[i][1];
            if (!inBounds(nr, nc)) continue;
            const to = nr * 8 + nc;
            const target = this.board[to];
            if (!target) {
              if (!capturesOnly) moves.push({ from: sq, to, piece: KNIGHT, color });
            } else if (target.color === opp) {
              moves.push({ from: sq, to, piece: KNIGHT, color, captured: target.type });
            }
          }
        } else if (piece.type === BISHOP || piece.type === ROOK || piece.type === QUEEN) {
          const dirs =
            piece.type === BISHOP ? BISHOP_DIRS :
            piece.type === ROOK ? ROOK_DIRS : QUEEN_DIRS;
          for (let d = 0; d < dirs.length; d++) {
            let nr = r + dirs[d][0];
            let nc = c + dirs[d][1];
            while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
              const to = nr * 8 + nc;
              const target = this.board[to];
              if (!target) {
                if (!capturesOnly) moves.push({ from: sq, to, piece: piece.type, color });
              } else {
                if (target.color === opp) {
                  moves.push({ from: sq, to, piece: piece.type, color, captured: target.type });
                }
                break;
              }
              nr += dirs[d][0];
              nc += dirs[d][1];
            }
          }
        } else if (piece.type === KING) {
          for (let i = 0; i < KING_OFFSETS.length; i++) {
            const nr = r + KING_OFFSETS[i][0];
            const nc = c + KING_OFFSETS[i][1];
            if (!inBounds(nr, nc)) continue;
            const to = nr * 8 + nc;
            const target = this.board[to];
            if (!target) {
              if (!capturesOnly) moves.push({ from: sq, to, piece: KING, color });
            } else if (target.color === opp) {
              moves.push({ from: sq, to, piece: KING, color, captured: target.type });
            }
          }

          // Castling
          if (!capturesOnly) {
            if (color === WHITE && sq === 60) {
              if (
                this.castling.wK &&
                !this.board[61] &&
                !this.board[62] &&
                this.board[63] &&
                this.board[63].color === WHITE &&
                this.board[63].type === ROOK &&
                !this.isSquareAttacked(60, BLACK) &&
                !this.isSquareAttacked(61, BLACK) &&
                !this.isSquareAttacked(62, BLACK)
              ) {
                moves.push({ from: 60, to: 62, piece: KING, color, castle: 'K' });
              }
              if (
                this.castling.wQ &&
                !this.board[59] &&
                !this.board[58] &&
                !this.board[57] &&
                this.board[56] &&
                this.board[56].color === WHITE &&
                this.board[56].type === ROOK &&
                !this.isSquareAttacked(60, BLACK) &&
                !this.isSquareAttacked(59, BLACK) &&
                !this.isSquareAttacked(58, BLACK)
              ) {
                moves.push({ from: 60, to: 58, piece: KING, color, castle: 'Q' });
              }
            } else if (color === BLACK && sq === 4) {
              if (
                this.castling.bK &&
                !this.board[5] &&
                !this.board[6] &&
                this.board[7] &&
                this.board[7].color === BLACK &&
                this.board[7].type === ROOK &&
                !this.isSquareAttacked(4, WHITE) &&
                !this.isSquareAttacked(5, WHITE) &&
                !this.isSquareAttacked(6, WHITE)
              ) {
                moves.push({ from: 4, to: 6, piece: KING, color, castle: 'k' });
              }
              if (
                this.castling.bQ &&
                !this.board[3] &&
                !this.board[2] &&
                !this.board[1] &&
                this.board[0] &&
                this.board[0].color === BLACK &&
                this.board[0].type === ROOK &&
                !this.isSquareAttacked(4, WHITE) &&
                !this.isSquareAttacked(3, WHITE) &&
                !this.isSquareAttacked(2, WHITE)
              ) {
                moves.push({ from: 4, to: 2, piece: KING, color, castle: 'q' });
              }
            }
          }
        }
      }

      return moves;
    }

    generateLegalMoves(capturesOnly = false) {
      const color = this.turn;
      const pseudo = this.generatePseudoLegalMoves(color, capturesOnly);
      const legal = [];
      for (let i = 0; i < pseudo.length; i++) {
        const m = pseudo[i];
        const undoState = this._applyMoveFast(m);
        if (!this.inCheck(color)) {
          legal.push(m);
        }
        this._unapplyMoveFast(m, undoState);
      }
      return legal;
    }

    getLegalMovesFrom(sq) {
      return this.generateLegalMoves().filter((m) => m.from === sq);
    }

    // Fast internal move/unmove for search & legality checks (skips SAN & positionCounts)
    _applyMoveFast(move) {
      const state = {
        capturedPiece: this.board[move.to],
        epCapturedSq: -1,
        epCapturedPiece: null,
        castling: { ...this.castling },
        epSquare: this.epSquare,
        halfmoveClock: this.halfmoveClock,
        fullmoveNumber: this.fullmoveNumber,
        turn: this.turn,
      };

      const movingPiece = this.board[move.from];
      this.board[move.from] = EMPTY;

      if (move.isEnPassant) {
        const capSq = move.color === WHITE ? move.to + 8 : move.to - 8;
        state.epCapturedSq = capSq;
        state.epCapturedPiece = this.board[capSq];
        this.board[capSq] = EMPTY;
      }

      this.board[move.to] = move.promotion
        ? { type: move.promotion, color: move.color }
        : movingPiece;

      if (move.castle) {
        if (move.castle === 'K') {
          this.board[61] = this.board[63];
          this.board[63] = EMPTY;
        } else if (move.castle === 'Q') {
          this.board[59] = this.board[56];
          this.board[56] = EMPTY;
        } else if (move.castle === 'k') {
          this.board[5] = this.board[7];
          this.board[7] = EMPTY;
        } else if (move.castle === 'q') {
          this.board[3] = this.board[0];
          this.board[0] = EMPTY;
        }
      }

      // Update castling rights
      if (move.from === 60 || move.to === 60) {
        this.castling.wK = false;
        this.castling.wQ = false;
      }
      if (move.from === 4 || move.to === 4) {
        this.castling.bK = false;
        this.castling.bQ = false;
      }
      if (move.from === 63 || move.to === 63) this.castling.wK = false;
      if (move.from === 56 || move.to === 56) this.castling.wQ = false;
      if (move.from === 7 || move.to === 7) this.castling.bK = false;
      if (move.from === 0 || move.to === 0) this.castling.bQ = false;

      // Update en passant square
      if (move.isDoublePush) {
        this.epSquare = move.color === WHITE ? move.from - 8 : move.from + 8;
      } else {
        this.epSquare = -1;
      }

      // Clocks
      if (move.piece === PAWN || move.captured) {
        this.halfmoveClock = 0;
      } else {
        this.halfmoveClock++;
      }

      if (this.turn === BLACK) {
        this.fullmoveNumber++;
      }
      this.turn = opposite(this.turn);

      return state;
    }

    _unapplyMoveFast(move, state) {
      this.turn = state.turn;
      this.castling = state.castling;
      this.epSquare = state.epSquare;
      this.halfmoveClock = state.halfmoveClock;
      this.fullmoveNumber = state.fullmoveNumber;

      this.board[move.from] = { type: move.piece, color: move.color };
      this.board[move.to] = state.capturedPiece;

      if (state.epCapturedSq !== -1) {
        this.board[state.epCapturedSq] = state.epCapturedPiece;
      }

      if (move.castle) {
        if (move.castle === 'K') {
          this.board[63] = this.board[61];
          this.board[61] = EMPTY;
        } else if (move.castle === 'Q') {
          this.board[56] = this.board[59];
          this.board[59] = EMPTY;
        } else if (move.castle === 'k') {
          this.board[7] = this.board[5];
          this.board[5] = EMPTY;
        } else if (move.castle === 'q') {
          this.board[0] = this.board[3];
          this.board[3] = EMPTY;
        }
      }
    }

    _formatSAN(move, allLegalMoves) {
      if (move.castle) {
        return move.castle.toUpperCase() === 'K' ? 'O-O' : 'O-O-O';
      }

      let san = '';
      if (move.piece !== PAWN) {
        san += move.piece.toUpperCase();
        // Disambiguation
        const ambiguous = allLegalMoves.filter(
          (m) =>
            m.from !== move.from &&
            m.to === move.to &&
            m.piece === move.piece
        );
        if (ambiguous.length > 0) {
          const sameFile = ambiguous.some((m) => (m.from & 7) === (move.from & 7));
          const sameRank = ambiguous.some((m) => (m.from >> 3) === (move.from >> 3));
          if (!sameFile) {
            san += FILES[move.from & 7];
          } else if (!sameRank) {
            san += RANKS[move.from >> 3];
          } else {
            san += sqToAlgebraic(move.from);
          }
        }
      } else if (move.captured) {
        san += FILES[move.from & 7];
      }

      if (move.captured) {
        san += 'x';
      }

      san += sqToAlgebraic(move.to);

      if (move.promotion) {
        san += '=' + move.promotion.toUpperCase();
      }

      return san;
    }

    makeMove(moveInput) {
      const legalMoves = this.generateLegalMoves();
      let chosen = null;

      if (typeof moveInput === 'string') {
        // UCI string like "e2e4" or "e7e8q"
        const from = algebraicToSq(moveInput.slice(0, 2));
        const to = algebraicToSq(moveInput.slice(2, 4));
        const promo = moveInput.length >= 5 ? moveInput[4].toLowerCase() : undefined;
        chosen = legalMoves.find(
          (m) => m.from === from && m.to === to && (!promo || m.promotion === promo)
        );
      } else if (moveInput && typeof moveInput === 'object') {
        const from = typeof moveInput.from === 'string' ? algebraicToSq(moveInput.from) : moveInput.from;
        const to = typeof moveInput.to === 'string' ? algebraicToSq(moveInput.to) : moveInput.to;
        const promo = moveInput.promotion ? moveInput.promotion.toLowerCase() : undefined;
        chosen = legalMoves.find(
          (m) => m.from === from && m.to === to && (m.promotion || undefined) === (promo || (m.promotion ? QUEEN : undefined))
        );
        if (!chosen && !promo) {
          chosen = legalMoves.find((m) => m.from === from && m.to === to);
        }
      }

      if (!chosen) return null;

      let san = this._formatSAN(chosen, legalMoves);
      const undoState = this._applyMoveFast(chosen);
      const posKey = this._recordPosition();

      const givesCheck = this.inCheck(this.turn);
      const oppHasMoves = this.generateLegalMoves().length > 0;
      if (givesCheck) {
        san += oppHasMoves ? '+' : '#';
      }

      const record = {
        move: { ...chosen },
        san,
        uci: sqToAlgebraic(chosen.from) + sqToAlgebraic(chosen.to) + (chosen.promotion || ''),
        undoState,
        posKey,
        givesCheck,
        isCheckmate: givesCheck && !oppHasMoves,
      };
      this.history.push(record);
      return record;
    }

    undo() {
      if (this.history.length === 0) return null;
      const record = this.history.pop();
      this._unrecordPosition(record.posKey);
      this._unapplyMoveFast(record.move, record.undoState);
      return record;
    }

    isThreefoldRepetition() {
      const key = this.positionKey();
      return (this.positionCounts.get(key) || 0) >= 3;
    }

    isFiftyMoveRule() {
      return this.halfmoveClock >= 100;
    }

    isInsufficientMaterial() {
      const pieces = [];
      for (let sq = 0; sq < 64; sq++) {
        const p = this.board[sq];
        if (!p || p.type === KING) continue;
        pieces.push({ ...p, sq, lightSquare: ((sq >> 3) + (sq & 7)) % 2 === 0 });
      }
      if (pieces.length === 0) return true; // K vs K
      if (pieces.length === 1) {
        return pieces[0].type === BISHOP || pieces[0].type === KNIGHT; // K+B vs K or K+N vs K
      }
      if (pieces.length === 2) {
        // K+B vs K+B on same color square
        if (
          pieces[0].type === BISHOP &&
          pieces[1].type === BISHOP &&
          pieces[0].color !== pieces[1].color &&
          pieces[0].lightSquare === pieces[1].lightSquare
        ) {
          return true;
        }
      }
      return false;
    }

    getStatus() {
      const legalMoves = this.generateLegalMoves();
      const inCheck = this.inCheck(this.turn);

      if (legalMoves.length === 0) {
        if (inCheck) {
          return {
            over: true,
            result: this.turn === WHITE ? '0-1' : '1-0',
            winner: opposite(this.turn),
            reason: 'checkmate',
            inCheck: true,
          };
        }
        return {
          over: true,
          result: '1/2-1/2',
          winner: null,
          reason: 'stalemate',
          inCheck: false,
        };
      }

      if (this.isThreefoldRepetition()) {
        return {
          over: true,
          result: '1/2-1/2',
          winner: null,
          reason: 'threefold repetition',
          inCheck,
        };
      }

      if (this.isFiftyMoveRule()) {
        return {
          over: true,
          result: '1/2-1/2',
          winner: null,
          reason: '50-move rule',
          inCheck,
        };
      }

      if (this.isInsufficientMaterial()) {
        return {
          over: true,
          result: '1/2-1/2',
          winner: null,
          reason: 'insufficient material',
          inCheck,
        };
      }

      return {
        over: false,
        result: '*',
        winner: null,
        reason: null,
        inCheck,
      };
    }

    getCapturedPieces() {
      const startCounts = { p: 8, n: 2, b: 2, r: 2, q: 1 };
      const current = {
        w: { p: 0, n: 0, b: 0, r: 0, q: 0 },
        b: { p: 0, n: 0, b: 0, r: 0, q: 0 },
      };
      for (let i = 0; i < 64; i++) {
        const p = this.board[i];
        if (p && p.type !== KING) {
          current[p.color][p.type]++;
        }
      }
      const order = [QUEEN, ROOK, BISHOP, KNIGHT, PAWN];
      const values = { p: 1, n: 3, b: 3, r: 5, q: 9 };
      // Pieces captured BY white are missing black pieces
      const capturedByWhite = [];
      const capturedByBlack = [];
      let whiteMat = 0;
      let blackMat = 0;

      for (const t of order) {
        whiteMat += current.w[t] * values[t];
        blackMat += current.b[t] * values[t];
        const missingBlack = Math.max(0, startCounts[t] - current.b[t]);
        const missingWhite = Math.max(0, startCounts[t] - current.w[t]);
        for (let i = 0; i < missingBlack; i++) capturedByWhite.push(t);
        for (let i = 0; i < missingWhite; i++) capturedByBlack.push(t);
      }

      return {
        capturedByWhite,
        capturedByBlack,
        materialDiff: whiteMat - blackMat,
      };
    }

    toPGN(whiteName = 'Player', blackName = 'NPC') {
      const status = this.getStatus();
      const lines = [
        `[Event "Grandmaster's Parlor"]`,
        `[White "${whiteName}"]`,
        `[Black "${blackName}"]`,
        `[Result "${status.result}"]`,
        '',
      ];
      let movesStr = '';
      for (let i = 0; i < this.history.length; i++) {
        if (i % 2 === 0) {
          movesStr += `${Math.floor(i / 2) + 1}. `;
        }
        movesStr += this.history[i].san + ' ';
      }
      if (status.result !== '*') {
        movesStr += status.result;
      }
      lines.push(movesStr.trim());
      return lines.join('\n');
    }

    perft(depth) {
      if (depth === 0) return 1;
      const moves = this.generateLegalMoves();
      if (depth === 1) return moves.length;
      let nodes = 0;
      for (let i = 0; i < moves.length; i++) {
        const st = this._applyMoveFast(moves[i]);
        nodes += this.perft(depth - 1);
        this._unapplyMoveFast(moves[i], st);
      }
      return nodes;
    }
  }

  return {
    ChessGame,
    WHITE,
    BLACK,
    PAWN,
    KNIGHT,
    BISHOP,
    ROOK,
    QUEEN,
    KING,
    FILES,
    RANKS,
    INITIAL_FEN,
    opposite,
    sqIndex,
    sqCoords,
    sqToAlgebraic,
    algebraicToSq,
  };
});
