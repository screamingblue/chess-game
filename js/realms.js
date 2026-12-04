(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ChessRealms = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const REALMS = [
    {
      id: 'parlor',
      name: "Grandmaster's Parlor",
      shortName: 'Parlor',
      icon: '♞',
      subtitle: 'Classic Chess against AI Personalities',
      description: 'Warm walnut chessboard, classic acoustic wood SFX, and theatrical crimson takedowns.',
      fxMode: 'parlor',
      lastWords: {
        p: ['AVENGE ME!', 'NOOO!', 'I WAS ALMOST A QUEEN!', 'ARGH!', 'TELL MY ROOK...'],
        n: ['NEIGHHH!', 'UNHORSED!', 'ET TU?!', 'MY STEED!'],
        b: ['HERESY!', 'FORGIVE ME!', 'THE DIAGONAL...!', 'MERCY!'],
        r: ['THE WALLS FALL!', 'CRUMBLING!', 'BREACHED!', 'NOOO!'],
        q: ['MY CROWN!!', 'TREASON!!', 'IMPOSSIBLE!!', 'AVENGE THE QUEEN!!'],
      },
      particlePalette: {
        w: ['#d62828', '#ff594d', '#f8f4ea', '#d9a34a'],
        b: ['#d62828', '#ff4d4d', '#323640', '#d9a34a'],
      },
      majorPrefix: '☠',
      confettiNotes: null,
    },
    {
      id: 'festival',
      name: 'Music Festival',
      shortName: 'Music Festival',
      icon: '🎸',
      subtitle: 'Main Stage Neon Chess · Drop the Beat',
      description: 'Electric main-stage arena with sweeping spotlights, neon confetti takedowns, and synth bass-drop audio.',
      fxMode: 'festival',
      lastWords: {
        p: ['STAGE DIVE!!', 'CROWD SURFED!', 'OUT OF TUNE!', 'MIC DROP!', 'NO ENCORE!'],
        n: ['MOSH PIT!!', 'BASS DROPPED!', 'HEADBANGED!', 'FEEDBACK!!'],
        b: ['OFF KEY!!', 'AMP BLOWN!', 'LOST THE BEAT!', 'STATIC!!'],
        r: ['SPEAKER BLOWN!!', 'SUBWOOFER DOWN!', 'STAGE COLLAPSE!', 'BLACKOUT!!'],
        q: ['HEADLINER DOWN!!', 'SOLD OUT!!', 'FINAL ENCORE!!', 'CURTAIN CALL!!'],
      },
      particlePalette: {
        w: ['#ff3ec9', '#2df2ff', '#ffe45e', '#a855ff'],
        b: ['#ff3ec9', '#2df2ff', '#ff7b3d', '#38f9a5'],
      },
      majorPrefix: '⚡',
      confettiNotes: ['♪', '♫', '★', '✦'],
    },
  ];

  function getRealmById(id) {
    return REALMS.find((r) => r.id === id) || REALMS[0];
  }

  function pickLastWords(realmId, pieceType) {
    const realm = getRealmById(realmId);
    const pool = (realm.lastWords && realm.lastWords[pieceType]) || realm.lastWords.p;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  return {
    REALMS,
    getRealmById,
    pickLastWords,
  };
});
