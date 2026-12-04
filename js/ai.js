(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./engine.js'));
  } else {
    root.ChessAI = factory(root.ChessEngine);
  }
})(typeof self !== 'undefined' ? self : this, function (Engine) {
  'use strict';

  const { WHITE, BLACK, PAWN, KNIGHT, BISHOP, ROOK, QUEEN, KING, sqToAlgebraic } = Engine;

  const PIECE_VALUES = {
    p: 100,
    n: 320,
    b: 330,
    r: 500,
    q: 900,
    k: 20000,
  };

  const MATE_SCORE = 100000;
  const INF = 1000000;

  // Piece-Square Tables (from White's perspective, index 0 = a8 .. 63 = h1)
  const PST_PAWN = [
     0,  0,  0,  0,  0,  0,  0,  0,
    50, 50, 50, 50, 50, 50, 50, 50,
    12, 12, 22, 32, 32, 22, 12, 12,
     6,  6, 12, 27, 27, 12,  6,  6,
     0,  0,  4, 24, 24,  4,  0,  0,
     5, -4, -8,  2,  2, -8, -4,  5,
     5, 10, 10,-20,-20, 10, 10,  5,
     0,  0,  0,  0,  0,  0,  0,  0,
  ];

  const PST_KNIGHT = [
   -50,-40,-30,-30,-30,-30,-40,-50,
   -40,-20,  0,  4,  4,  0,-20,-40,
   -30,  4, 12, 16, 16, 12,  4,-30,
   -30,  6, 16, 22, 22, 16,  6,-30,
   -30,  4, 16, 22, 22, 16,  4,-30,
   -30,  6, 12, 16, 16, 12,  6,-30,
   -40,-20,  0,  6,  6,  0,-20,-40,
   -50,-40,-30,-30,-30,-30,-40,-50,
  ];

  const PST_BISHOP = [
   -20,-10,-10,-10,-10,-10,-10,-20,
   -10,  0,  0,  0,  0,  0,  0,-10,
   -10,  0,  8, 12, 12,  8,  0,-10,
   -10,  6,  8, 12, 12,  8,  6,-10,
   -10,  0, 12, 12, 12, 12,  0,-10,
   -10, 10, 10, 12, 12, 10, 10,-10,
   -10,  6,  0,  0,  0,  0,  6,-10,
   -20,-10,-10,-10,-10,-10,-10,-20,
  ];

  const PST_ROOK = [
     0,  0,  2,  5,  5,  2,  0,  0,
     8, 12, 12, 12, 12, 12, 12,  8,
    -5,  0,  0,  0,  0,  0,  0, -5,
    -5,  0,  0,  0,  0,  0,  0, -5,
    -5,  0,  0,  0,  0,  0,  0, -5,
    -5,  0,  0,  0,  0,  0,  0, -5,
    -5,  0,  0,  0,  0,  0,  0, -5,
     0,  0,  2,  8,  8,  4,  0,  0,
  ];

  const PST_QUEEN = [
   -20,-10,-10, -5, -5,-10,-10,-20,
   -10,  0,  0,  0,  0,  0,  0,-10,
   -10,  0,  5,  5,  5,  5,  0,-10,
    -5,  0,  5,  6,  6,  5,  0, -5,
     0,  0,  5,  6,  6,  5,  0, -5,
   -10,  5,  5,  5,  5,  5,  0,-10,
   -10,  0,  5,  0,  0,  0,  0,-10,
   -20,-10,-10, -5, -5,-10,-10,-20,
  ];

  const PST_KING_MID = [
   -30,-40,-40,-50,-50,-40,-40,-30,
   -30,-40,-40,-50,-50,-40,-40,-30,
   -30,-40,-40,-50,-50,-40,-40,-30,
   -30,-40,-40,-50,-50,-40,-40,-30,
   -20,-30,-30,-40,-40,-30,-30,-20,
   -10,-20,-20,-20,-20,-20,-20,-10,
    20, 22,  0,  0,  0,  0, 22, 20,
    20, 32, 12,  0,  0, 12, 32, 20,
  ];

  const PST_KING_END = [
   -40,-30,-20,-15,-15,-20,-30,-40,
   -25,-15, -5,  0,  0, -5,-15,-25,
   -20, -5, 15, 22, 22, 15, -5,-20,
   -15,  0, 22, 30, 30, 22,  0,-15,
   -15,  0, 22, 30, 30, 22,  0,-15,
   -20, -5, 15, 22, 22, 15, -5,-20,
   -25,-15, -5,  0,  0, -5,-15,-25,
   -40,-30,-20,-15,-15,-20,-30,-40,
  ];

  const PST_MAP = {
    p: PST_PAWN,
    n: PST_KNIGHT,
    b: PST_BISHOP,
    r: PST_ROOK,
    q: PST_QUEEN,
  };

  function mirrorSq(sq) {
    return (7 - (sq >> 3)) * 8 + (sq & 7);
  }

  // Curated Opening Book (keyed by space-separated UCI moves)
  const OPENING_BOOK = {
    '': ['e2e4', 'd2d4', 'c2c4', 'g1f3'],
    'e2e4': ['e7e5', 'c7c5', 'e7e6', 'c7c6', 'd7d5'],
    'e2e4 e7e5': ['g1f3', 'f1c4', 'b1c3'],
    'e2e4 e7e5 g1f3': ['b8c6', 'g8f6'],
    'e2e4 e7e5 g1f3 b8c6': ['f1b5', 'f1c4', 'd2d4'],
    'e2e4 e7e5 g1f3 b8c6 f1c4': ['f8c5', 'g8f6'],
    'e2e4 e7e5 g1f3 b8c6 f1b5': ['a7a6', 'g8f6'],
    'e2e4 c7c5': ['g1f3', 'b1c3', 'c2c3'],
    'e2e4 c7c5 g1f3': ['d7d6', 'b8c6', 'e7e6'],
    'e2e4 c7c5 g1f3 d7d6': ['d2d4'],
    'e2e4 e7e6': ['d2d4'],
    'e2e4 e7e6 d2d4': ['d7d5'],
    'e2e4 c7c6': ['d2d4'],
    'e2e4 c7c6 d2d4': ['d7d5'],
    'e2e4 d7d5': ['e4d5'],
    'e2e4 d7d5 e4d5': ['d8d5', 'g8f6'],
    'd2d4': ['d7d5', 'g8f6', 'e7e6'],
    'd2d4 d7d5': ['c2c4', 'g1f3', 'c1f4'],
    'd2d4 d7d5 c2c4': ['e7e6', 'c7c6', 'd5c4'],
    'd2d4 d7d5 c2c4 e7e6': ['b1c3', 'g1f3'],
    'd2d4 g8f6': ['c2c4', 'g1f3', 'c1f4'],
    'd2d4 g8f6 c2c4': ['e7e6', 'g7g6'],
    'd2d4 g8f6 c2c4 g7g6': ['b1c3', 'g1f3'],
    'd2d4 g8f6 c2c4 g7g6 b1c3': ['f8g7', 'd7d5'],
    'c2c4': ['e7e5', 'g8f6', 'c7c5'],
    'g1f3': ['d7d5', 'g8f6', 'c7c5'],
  };

  // NPC Personalities
  const NPCS = [
    {
      id: 'pip',
      name: 'Pip',
      title: 'Tavern Apprentice',
      rating: 800,
      badge: 'Beginner',
      accent: '#58b368',
      bio: 'Enthusiastic learner who plays fast, loves knights, and occasionally leaves a piece hanging.',
      depth: 2,
      quiescence: false,
      noise: 115,
      blunderChance: 0.2,
      bookProb: 0.35,
      timeBudgetMs: 250,
      avatar: `<svg viewBox="0 0 64 64" aria-hidden="true">
        <defs><linearGradient id="pipBg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#2e593c"/><stop offset="100%" stop-color="#193022"/></linearGradient></defs>
        <rect width="64" height="64" rx="14" fill="url(#pipBg)"/>
        <circle cx="32" cy="27" r="13" fill="#f3cfa8"/>
        <path d="M18 24c2-10 26-10 28 0-4-4-24-4-28 0z" fill="#c96b3b"/>
        <path d="M16 56c2-11 10-16 16-16s14 5 16 16z" fill="#4f9b5e"/>
        <circle cx="27" cy="27" r="2" fill="#231f20"/>
        <circle cx="37" cy="27" r="2" fill="#231f20"/>
        <path d="M27 33q5 4 10 0" fill="none" stroke="#80422b" stroke-width="2.2" stroke-linecap="round"/>
      </svg>`,
      lines: {
        greeting: [
          "Hi! I'm Pip. Let's have a fun game—I've been practicing my knight forks!",
          "Ready when you are! Promise not to go too hard on me?",
          "Ooh, a fresh board! Let's see if I remember how the horsey moves.",
        ],
        playerMove: [
          "Ooh, interesting move! Let me think...",
          "Wait, why did you put that there? Hmm!",
          "Nice! Let me try this one.",
          "Okay, okay, I think I have a plan!",
        ],
        npcCapture: [
          "Aha! Got one! Did you mean to leave that there?",
          "Ooh, free snack! Thanks!",
          "Yes! My practice is paying off!",
        ],
        playerCapture: [
          "Hey! I liked that piece!",
          "Oops... I definitely didn't see that coming.",
          "Aw man, nice capture! I'll be more careful.",
        ],
        npcCheck: [
          "Check! Wait—is that actually good? I hope so!",
          "Check! Look out for your king!",
        ],
        playerCheck: [
          "Whoa, check! My king needs to run!",
          "Yikes! Let me get out of check!",
        ],
        castle: [
          "Tucking the king away nice and cozy!",
          "Ooh, castling! That always looks so fancy.",
        ],
        promotion: [
          "A brand new queen?! That's awesome!",
          "Promotion! Things just got spicy!",
        ],
        undo: [
          "Sure, take it back! Friendly game rules!",
          "No problem! Do-overs are totally allowed.",
        ],
        hint: [
          "Peeking at a hint? Hey, I won't tell anyone!",
          "Good call asking for a tip—chess is tricky!",
        ],
        npcWin: [
          "Wait—I actually won?! Woo-hoo! Rematch?",
          "Checkmate! I can't believe that worked! Good game!",
        ],
        playerWin: [
          "Checkmate! You totally outplayed me—well done!",
          "GG! You're really good at this. Can we play again?",
        ],
        draw: [
          "A draw! Honestly, I'm pretty happy with that!",
          "Stalemate or draw—we're evenly matched!",
        ],
        thinking: ["Hmm, let me see...", "Thinking really hard..."],
      },
    },
    {
      id: 'elena',
      name: 'Elena',
      title: 'Club Tactician',
      rating: 1450,
      badge: 'Intermediate',
      accent: '#d49b4b',
      bio: 'Sharp club player who knows solid openings, spots 2-3 move tactics, and loves a lively skirmish.',
      depth: 3,
      quiescence: true,
      noise: 20,
      blunderChance: 0.02,
      bookProb: 0.85,
      timeBudgetMs: 550,
      avatar: `<svg viewBox="0 0 64 64" aria-hidden="true">
        <defs><linearGradient id="elenaBg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#5d3f22"/><stop offset="100%" stop-color="#2b1c10"/></linearGradient></defs>
        <rect width="64" height="64" rx="14" fill="url(#elenaBg)"/>
        <path d="M16 32c0-15 8-20 16-20s16 5 16 20l-2 10H18z" fill="#2c1d18"/>
        <circle cx="32" cy="27" r="12" fill="#eec4a0"/>
        <path d="M18 56c2-11 9-16 14-16s12 5 14 16z" fill="#b97b2f"/>
        <rect x="23" y="24" width="7" height="5" rx="2" fill="none" stroke="#3b2c26" stroke-width="1.6"/>
        <rect x="34" y="24" width="7" height="5" rx="2" fill="none" stroke="#3b2c26" stroke-width="1.6"/>
        <line x1="30" y1="26.5" x2="34" y2="26.5" stroke="#3b2c26" stroke-width="1.6"/>
        <circle cx="26.5" cy="26.5" r="1.4" fill="#231f20"/>
        <circle cx="37.5" cy="26.5" r="1.4" fill="#231f20"/>
        <path d="M28 33q4 2.8 8 0" fill="none" stroke="#8b4d3b" stroke-width="1.8" stroke-linecap="round"/>
      </svg>`,
      lines: {
        greeting: [
          "Welcome to the board. I'm Elena—let's see what opening you prefer.",
          "Good to see you! Keep an eye on your center squares.",
          "A sharp game makes the evening. Make your move!",
        ],
        playerMove: [
          "Solid choice. Let's keep the tension up.",
          "Interesting idea—let's see how it holds up.",
          "I like the ambition. Here's my answer.",
          "Developing smoothly. Let's push back.",
        ],
        npcCapture: [
          "I'll gladly take that off the board.",
          "Tactics first! That square was mine.",
          "A clean trade—or better yet, a free piece.",
        ],
        playerCapture: [
          "Sharp eyes! I'll have to work for compensation now.",
          "Nicely spotted. Let's see how I answer.",
          "Fair capture—now the lines open up!",
        ],
        npcCheck: [
          "Check! Keep your king safe.",
          "Check. Let's disrupt your coordination.",
        ],
        playerCheck: [
          "Check! Good pressure—let me sidestep that.",
          "Nicely timed check. Dealing with it now.",
        ],
        castle: [
          "King safety first—smart textbook chess.",
          "Castled and connected. Now the middlegame begins!",
        ],
        promotion: [
          "A pawn reaches the eighth rank—game changer!",
          "Fresh firepower on the board!",
        ],
        undo: [
          "Takeback granted—let's see the sharper line you spotted.",
          "Sure thing! Every club player loves a second look.",
        ],
        hint: [
          "A second opinion never hurts. See the tactic?",
          "Using the coach's eye! Let's see if you play it.",
        ],
        npcWin: [
          "Checkmate! That was a really fun battle. Care for a rematch?",
          "Got there in the end! You had some tricky ideas—well played.",
        ],
        playerWin: [
          "Checkmate! Bravo—you out-calculated me cleanly.",
          "Well played! You earned that victory. Rematch?",
        ],
        draw: [
          "A hard-fought draw! Neither side gave an inch.",
          "Honors even. Shall we play a decider?",
        ],
        thinking: ["Calculating variations...", "Checking the tactics..."],
      },
    },
    {
      id: 'magnus',
      name: 'Magnus',
      title: 'Parlor Grandmaster',
      rating: 2000,
      badge: 'Challenging',
      accent: '#c95c5c',
      bio: 'Composed strategist with deep alpha-beta calculation, tactical quiescence search, and ruthless endgame precision.',
      depth: 4,
      quiescence: true,
      noise: 0,
      blunderChance: 0,
      bookProb: 1.0,
      timeBudgetMs: 950,
      avatar: `<svg viewBox="0 0 64 64" aria-hidden="true">
        <defs><linearGradient id="magBg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#4d1e28"/><stop offset="100%" stop-color="#1b0b10"/></linearGradient></defs>
        <rect width="64" height="64" rx="14" fill="url(#magBg)"/>
        <circle cx="32" cy="27" r="12.5" fill="#e6c3a5"/>
        <path d="M19 23c1-10 25-10 26 0-3-3-7-5-13-5s-10 2-13 5z" fill="#4a4d57"/>
        <path d="M23 35c3 4 15 4 18 0-2 5-16 5-18 0z" fill="#4a4d57"/>
        <path d="M15 56c2-11 9-16 17-16s15 5 17 16z" fill="#252834"/>
        <path d="M29 40l3 7 3-7z" fill="#c95c5c"/>
        <line x1="23" y1="24" x2="29" y2="25" stroke="#2f323a" stroke-width="2" stroke-linecap="round"/>
        <line x1="41" y1="24" x2="35" y2="25" stroke="#2f323a" stroke-width="2" stroke-linecap="round"/>
        <circle cx="26.5" cy="27.5" r="1.7" fill="#181a20"/>
        <circle cx="37.5" cy="27.5" r="1.7" fill="#181a20"/>
        <line x1="28" y1="33.5" x2="36" y2="33.5" stroke="#6c4538" stroke-width="1.8" stroke-linecap="round"/>
      </svg>`,
      lines: {
        greeting: [
          "I am Magnus. Play with precision—every tempo matters.",
          "Sit down. Let us see how deeply you can calculate.",
          "The board never lies. Begin whenever you are ready.",
        ],
        playerMove: [
          "Interesting. Not my first choice, yet playable.",
          "The position sharpens.",
          "We are entering concrete territory.",
          "A quiet move. Let us test its foundation.",
        ],
        npcCapture: [
          "Material tells in the endgame.",
          "That piece was overextended.",
          "Precision rewarded.",
        ],
        playerCapture: [
          "Accurate. You saw the tactic.",
          "A worthy exchange—but look closely at the resulting structure.",
          "Well spotted. The game remains complex.",
        ],
        npcCheck: [
          "Check. Your king lacks shelter.",
          "Check. Every tempo counts.",
        ],
        playerCheck: [
          "Check. Easily parried.",
          "A forcing move. Let us see your follow-up.",
        ],
        castle: [
          "Sound king safety. Now the real struggle begins.",
          "Castled. The rooks enter the conversation.",
        ],
        promotion: [
          "A passed pawn fulfilled its destiny.",
          "Decisive transformation on the eighth rank.",
        ],
        undo: [
          "Rewinding the clock? Very well—show me the improvement.",
          "A grandmaster studies variations too. Try again.",
        ],
        hint: [
          "Consulting an oracle? Wise players verify their intuition.",
          "Use every tool at your disposal—I will not hold back.",
        ],
        npcWin: [
          "Checkmate. The initiative proved decisive. Another game?",
          "Checkmate. You fought well—let us analyze and play again.",
        ],
        playerWin: [
          "Checkmate. Impressive calculation—you truly outplayed me.",
          "I tip my king. A master-class performance.",
        ],
        draw: [
          "A draw—clean defense from both sides.",
          "Balanced to the very last move. Respect.",
        ],
        thinking: ["Evaluating deep lines...", "Calculating forcing sequences..."],
      },
    },
  ];

  const lastLineByNpc = new Map();

  function getNpcById(id) {
    return NPCS.find((n) => n.id === id) || NPCS[1];
  }

  function getNpcDialogue(npcId, event) {
    const npc = getNpcById(npcId);
    const pool = (npc.lines && npc.lines[event]) || npc.lines.playerMove;
    if (!pool || pool.length === 0) return '';
    const prev = lastLineByNpc.get(npcId);
    const candidates = pool.length > 1 ? pool.filter((l) => l !== prev) : pool;
    const line = candidates[Math.floor(Math.random() * candidates.length)];
    lastLineByNpc.set(npcId, line);
    return line;
  }

  function evaluate(game) {
    let whiteScore = 0;
    let blackScore = 0;
    let whiteBishops = 0;
    let blackBishops = 0;
    let nonPawnMaterial = 0;
    let whiteKingSq = -1;
    let blackKingSq = -1;

    const board = game.board;
    for (let sq = 0; sq < 64; sq++) {
      const p = board[sq];
      if (!p) continue;
      if (p.type === KING) {
        if (p.color === WHITE) whiteKingSq = sq;
        else blackKingSq = sq;
        continue;
      }

      const val = PIECE_VALUES[p.type];
      if (p.type !== PAWN) nonPawnMaterial += val;

      const pst = PST_MAP[p.type];
      if (p.color === WHITE) {
        whiteScore += val + pst[sq];
        if (p.type === BISHOP) whiteBishops++;
      } else {
        blackScore += val + pst[mirrorSq(sq)];
        if (p.type === BISHOP) blackBishops++;
      }
    }

    // Endgame phase interpolation (0 = opening/mid, 1 = pure endgame)
    const maxNonPawn = 6200; // approx 2Q + 4R + 4B + 4N
    const endgameWeight = Math.max(0, Math.min(1, 1 - nonPawnMaterial / maxNonPawn));
    const midWeight = 1 - endgameWeight;

    if (whiteKingSq !== -1) {
      whiteScore += Math.round(
        PST_KING_MID[whiteKingSq] * midWeight + PST_KING_END[whiteKingSq] * endgameWeight
      );
    }
    if (blackKingSq !== -1) {
      const mSq = mirrorSq(blackKingSq);
      blackScore += Math.round(
        PST_KING_MID[mSq] * midWeight + PST_KING_END[mSq] * endgameWeight
      );
    }

    // Bishop pair bonus
    if (whiteBishops >= 2) whiteScore += 30;
    if (blackBishops >= 2) blackScore += 30;

    const total = whiteScore - blackScore;
    return game.turn === WHITE ? total : -total;
  }

  function moveKey(m) {
    return (m.from << 7) | m.to | (m.promotion ? m.promotion.charCodeAt(0) << 14 : 0);
  }

  function scoreMoveForOrdering(m, pvKey) {
    if (pvKey && moveKey(m) === pvKey) return 100000;
    let score = 0;
    if (m.captured) {
      score += 10000 + PIECE_VALUES[m.captured] * 10 - PIECE_VALUES[m.piece];
    }
    if (m.promotion) {
      score += 8000 + PIECE_VALUES[m.promotion];
    }
    if (m.castle) {
      score += 500;
    }
    // Slight preference for central destination squares
    const r = m.to >> 3;
    const c = m.to & 7;
    if (r >= 2 && r <= 5 && c >= 2 && c <= 5) {
      score += 20;
    }
    return score;
  }

  function orderMoves(moves, pvKey) {
    if (moves.length <= 1) return moves;
    return moves.sort((a, b) => scoreMoveForOrdering(b, pvKey) - scoreMoveForOrdering(a, pvKey));
  }

  function chooseMove(game, npcOrOptions = 'elena') {
    const npc = typeof npcOrOptions === 'string' ? getNpcById(npcOrOptions) : npcOrOptions;
    const legalMoves = game.generateLegalMoves();
    if (legalMoves.length === 0) return null;
    if (legalMoves.length === 1) {
      return { move: legalMoves[0], score: 0, book: false, nodes: 1, depth: 1 };
    }

    // Check opening book
    const bookProb = npc.bookProb !== undefined ? npc.bookProb : 0.7;
    if (game.history.length <= 10 && Math.random() < bookProb) {
      const key = game.history.map((h) => h.uci).join(' ');
      const bookEntries = OPENING_BOOK[key];
      if (bookEntries && bookEntries.length > 0) {
        const shuffled = bookEntries.slice().sort(() => Math.random() - 0.5);
        for (const uci of shuffled) {
          const match = legalMoves.find(
            (m) => sqToAlgebraic(m.from) + sqToAlgebraic(m.to) + (m.promotion || '') === uci
          );
          if (match) {
            return { move: match, score: 0, book: true, nodes: 0, depth: 0 };
          }
        }
      }
    }

    // Beginner occasional friendly blunder (picks a non-suicidal or semi-random move)
    if (npc.blunderChance && Math.random() < npc.blunderChance) {
      const randomMove = legalMoves[Math.floor(Math.random() * legalMoves.length)];
      return { move: randomMove, score: 0, book: false, nodes: 1, depth: 1 };
    }

    const maxDepth = npc.depth || 3;
    const useQuiescence = npc.quiescence !== false;
    const timeBudgetMs = npc.timeBudgetMs || 650;
    const startTime = Date.now();
    let aborted = false;
    let nodes = 0;

    function checkTime() {
      if ((nodes & 1023) === 0 && Date.now() - startTime > timeBudgetMs) {
        aborted = true;
      }
      return aborted;
    }

    function quiescence(alpha, beta, qDepth) {
      nodes++;
      if (checkTime()) return 0;

      const standPat = evaluate(game);
      if (standPat >= beta) return beta;
      if (standPat > alpha) alpha = standPat;
      if (qDepth <= 0) return alpha;

      const captures = orderMoves(game.generateLegalMoves(true), 0);
      for (let i = 0; i < captures.length; i++) {
        const m = captures[i];
        const st = game._applyMoveFast(m);
        const score = -quiescence(-beta, -alpha, qDepth - 1);
        game._unapplyMoveFast(m, st);

        if (aborted) return 0;
        if (score >= beta) return beta;
        if (score > alpha) alpha = score;
      }
      return alpha;
    }

    function negamax(depth, alpha, beta, ply) {
      nodes++;
      if (checkTime()) return 0;

      if (game.isFiftyMoveRule() || game.isInsufficientMaterial()) {
        return 0;
      }

      const moves = game.generateLegalMoves();
      if (moves.length === 0) {
        if (game.inCheck(game.turn)) {
          return -MATE_SCORE + ply;
        }
        return 0; // Stalemate
      }

      if (depth <= 0) {
        return useQuiescence ? quiescence(alpha, beta, 5) : evaluate(game);
      }

      orderMoves(moves, 0);

      let best = -INF;
      for (let i = 0; i < moves.length; i++) {
        const m = moves[i];
        const st = game._applyMoveFast(m);
        // Penalize repeating an already-seen position if we're not losing
        let score;
        const posKey = game.positionKey();
        if ((game.positionCounts.get(posKey) || 0) >= 2) {
          score = 0;
        } else {
          score = -negamax(depth - 1, -beta, -alpha, ply + 1);
        }
        game._unapplyMoveFast(m, st);

        if (aborted) return 0;
        if (score > best) best = score;
        if (score > alpha) alpha = score;
        if (alpha >= beta) break;
      }
      return best;
    }

    // Iterative deepening from depth 1 to maxDepth
    const noise = npc.noise || 0;
    let bestMove = legalMoves[0];
    let bestScore = -INF;
    let completedDepth = 0;
    let pvKey = 0;
    let scoredRootMoves = [];

    for (let d = 1; d <= maxDepth; d++) {
      const ordered = orderMoves(legalMoves.slice(), pvKey);
      let iterBestMove = ordered[0];
      let iterBestScore = -INF;
      const beta = INF;
      const iterScores = [];

      for (let i = 0; i < ordered.length; i++) {
        const m = ordered[i];
        // Widen root alpha by `noise` so only moves genuinely within `noise` cp get exact scores,
        // while inferior moves fail low strictly below `iterBestScore - noise`.
        const searchAlpha = iterBestScore === -INF ? -INF : iterBestScore - noise - 1;
        const st = game._applyMoveFast(m);
        let score;
        const posKey = game.positionKey();
        if ((game.positionCounts.get(posKey) || 0) >= 2) {
          score = 0;
        } else {
          score = -negamax(d - 1, -beta, -searchAlpha, 1);
        }
        game._unapplyMoveFast(m, st);

        if (aborted) break;

        const isExact = score > searchAlpha;
        if (isExact) {
          iterScores.push({ move: m, score });
        }
        if (score > iterBestScore) {
          iterBestScore = score;
          iterBestMove = m;
        }
      }

      if (!aborted) {
        bestMove = iterBestMove;
        bestScore = iterBestScore;
        pvKey = moveKey(bestMove);
        completedDepth = d;
        scoredRootMoves = iterScores;
        // Stop early if forced mate found
        if (Math.abs(bestScore) > MATE_SCORE - 50) break;
      } else {
        break;
      }
    }

    // Apply controlled personality noise only among exact-scored moves near the best move
    if (noise > 0 && scoredRootMoves.length > 1 && Math.abs(bestScore) < MATE_SCORE - 100) {
      const candidates = scoredRootMoves.filter((item) => item.score >= bestScore - noise);
      if (candidates.length > 1) {
        let noisyBest = bestMove;
        let noisyBestVal = -INF;
        for (const item of candidates) {
          const jitter = (Math.random() - 0.5) * noise;
          if (item.score + jitter > noisyBestVal) {
            noisyBestVal = item.score + jitter;
            noisyBest = item.move;
          }
        }
        bestMove = noisyBest;
      }
    }

    return {
      move: bestMove,
      score: bestScore,
      book: false,
      nodes,
      depth: completedDepth,
    };
  }

  return {
    NPCS,
    getNpcById,
    getNpcDialogue,
    evaluate,
    chooseMove,
    PIECE_VALUES,
  };
});
