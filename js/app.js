(function () {
  'use strict';

  const { ChessGame, WHITE, BLACK, FILES, RANKS, QUEEN, ROOK, BISHOP, KNIGHT, opposite } = window.ChessEngine;
  const { NPCS, getNpcById, getNpcDialogue, chooseMove, evaluate } = window.ChessAI;
  const { REALMS, getRealmById, pickLastWords } = window.ChessRealms;
  const { getPieceSVG } = window.ChessPieces;
  const sound = new window.ChessSound();

  function loadSavedRealm() {
    try {
      const saved = window.localStorage && window.localStorage.getItem('chess_realm');
      return saved ? getRealmById(saved).id : REALMS[0].id;
    } catch (_) {
      return REALMS[0].id;
    }
  }

  function saveRealm(realmId) {
    try {
      if (window.localStorage) window.localStorage.setItem('chess_realm', realmId);
    } catch (_) {}
  }

  // Application State
  const state = {
    game: new ChessGame(),
    realmId: loadSavedRealm(),
    playerColor: WHITE,
    sidePref: 'w', // 'w' | 'b' | 'random'
    flipped: false,
    npcId: 'elena',
    selectedSq: -1,
    legalTargets: [],
    hintMove: null,
    pendingPromotion: null, // { from, to }
    npcThinking: false,
    npcTimer: null,
    resignedWinner: null,
    drag: null,
    fxTimers: [],
  };

  // DOM References
  const els = {
    brandCrest: document.getElementById('brand-crest'),
    brandTitle: document.getElementById('brand-title'),
    brandSubtitle: document.getElementById('brand-subtitle'),
    realmSwitcher: document.getElementById('realm-switcher'),
    boardStage: document.getElementById('board-stage'),
    board: document.getElementById('board'),
    fxLayer: document.getElementById('fx-layer'),
    dragGhost: document.getElementById('drag-ghost'),
    promoOverlay: document.getElementById('promo-overlay'),
    promoChoices: document.getElementById('promo-choices'),
    btnPromoCancel: document.getElementById('btn-promo-cancel'),
    gameoverOverlay: document.getElementById('gameover-overlay'),
    gameoverBadge: document.getElementById('gameover-badge'),
    gameoverTitle: document.getElementById('gameover-title'),
    gameoverQuote: document.getElementById('gameover-quote'),
    btnRematch: document.getElementById('btn-rematch'),
    btnReview: document.getElementById('btn-review'),

    topStrip: document.getElementById('top-strip'),
    topAvatar: document.getElementById('top-avatar'),
    topName: document.getElementById('top-name'),
    topBadge: document.getElementById('top-badge'),
    topTurn: document.getElementById('top-turn'),
    topCaptured: document.getElementById('top-captured'),
    topMat: document.getElementById('top-mat'),

    bottomStrip: document.getElementById('bottom-strip'),
    bottomAvatar: document.getElementById('bottom-avatar'),
    bottomName: document.getElementById('bottom-name'),
    bottomBadge: document.getElementById('bottom-badge'),
    bottomTurn: document.getElementById('bottom-turn'),
    bottomCaptured: document.getElementById('bottom-captured'),
    bottomMat: document.getElementById('bottom-mat'),

    evalFill: document.getElementById('eval-fill'),
    statusChip: document.getElementById('status-chip'),
    npcSelector: document.getElementById('npc-selector'),
    npcPortrait: document.getElementById('npc-portrait'),
    npcActiveName: document.getElementById('npc-active-name'),
    npcActiveTitle: document.getElementById('npc-active-title'),
    npcSpeech: document.getElementById('npc-speech'),
    thinkingDots: document.getElementById('thinking-dots'),
    thinkingLabel: document.getElementById('thinking-label'),

    moveList: document.getElementById('move-list'),
    moveCount: document.getElementById('move-count'),
    toast: document.getElementById('toast'),

    btnSound: document.getElementById('btn-sound'),
    soundIcon: document.getElementById('sound-icon'),
    btnFlip: document.getElementById('btn-flip'),
    btnNewTop: document.getElementById('btn-new-top'),
    btnUndo: document.getElementById('btn-undo'),
    btnHint: document.getElementById('btn-hint'),
    btnResign: document.getElementById('btn-resign'),
    btnCopyPgn: document.getElementById('btn-copy-pgn'),
  };

  let toastTimer = null;
  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.remove('visible'), 2200);
  }

  function currentRealm() {
    return getRealmById(state.realmId);
  }

  function applyRealm(realmId, announce = false) {
    const realm = getRealmById(realmId);
    state.realmId = realm.id;
    document.body.dataset.realm = realm.id;
    sound.setRealm(realm.id);
    saveRealm(realm.id);

    if (els.brandCrest) els.brandCrest.textContent = realm.icon;
    if (els.brandTitle) els.brandTitle.textContent = realm.name;
    if (els.brandSubtitle) els.brandSubtitle.textContent = realm.subtitle;
    document.title = `${realm.name} — Chess vs NPC`;

    renderRealmSwitcher();
    if (announce) {
      sound.playRealmSwitch(realm.id);
      showToast(`Realm: ${realm.icon} ${realm.name}`);
    }
  }

  function renderRealmSwitcher() {
    if (!els.realmSwitcher) return;
    els.realmSwitcher.innerHTML = '';
    for (const realm of REALMS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      const active = realm.id === state.realmId;
      btn.className = 'realm-pill' + (active ? ' active' : '');
      btn.dataset.realmId = realm.id;
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', String(active));
      btn.title = realm.description;
      btn.innerHTML = `<span class="realm-pill-icon" aria-hidden="true">${realm.icon}</span><span>${realm.shortName}</span>`;
      btn.addEventListener('click', () => {
        if (state.realmId === realm.id) return;
        applyRealm(realm.id, true);
      });
      els.realmSwitcher.appendChild(btn);
    }
  }

  function currentNpc() {
    return getNpcById(state.npcId);
  }

  function npcColor() {
    return opposite(state.playerColor);
  }

  function isGameOver() {
    return state.resignedWinner !== null || state.game.getStatus().over;
  }

  function isPlayerTurn() {
    return !isGameOver() && !state.npcThinking && state.game.turn === state.playerColor;
  }

  function setNpcSpeech(text) {
    els.npcSpeech.textContent = text;
  }

  function setThinking(active) {
    state.npcThinking = active;
    els.thinkingDots.hidden = !active;
    if (active) {
      els.thinkingLabel.textContent = getNpcDialogue(state.npcId, 'thinking');
    }
    updateStatusChip();
  }

  function renderNpcSelector() {
    els.npcSelector.innerHTML = '';
    for (const npc of NPCS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'npc-card' + (npc.id === state.npcId ? ' selected' : '');
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', String(npc.id === state.npcId));
      btn.innerHTML = `
        <div class="npc-card-avatar">${npc.avatar}</div>
        <span class="npc-card-name">${npc.name}</span>
        <span class="npc-card-meta">${npc.badge} · ${npc.rating}</span>
      `;
      btn.title = npc.bio;
      btn.addEventListener('click', () => {
        if (state.npcId === npc.id) return;
        state.npcId = npc.id;
        renderNpcSelector();
        updateNpcHeader();
        setNpcSpeech(getNpcDialogue(state.npcId, 'greeting'));
        renderPlayerStrips();
        showToast(`Now playing against ${npc.name} (${npc.badge})`);
      });
      els.npcSelector.appendChild(btn);
    }
  }

  function updateNpcHeader() {
    const npc = currentNpc();
    els.npcPortrait.innerHTML = npc.avatar;
    els.npcActiveName.textContent = npc.name;
    els.npcActiveTitle.textContent = `${npc.title} · ~${npc.rating}`;
  }

  function updateStatusChip() {
    els.statusChip.className = 'status-chip';
    if (state.resignedWinner !== null) {
      els.statusChip.textContent = state.resignedWinner === state.playerColor ? 'Victory' : 'Resigned';
      return;
    }
    const status = state.game.getStatus();
    if (status.over) {
      if (status.winner === state.playerColor) {
        els.statusChip.textContent = 'You Won!';
      } else if (status.winner === npcColor()) {
        els.statusChip.textContent = `${currentNpc().name} Won`;
        els.statusChip.classList.add('check');
      } else {
        els.statusChip.textContent = 'Draw';
      }
      return;
    }
    if (state.npcThinking) {
      els.statusChip.textContent = `${currentNpc().name} thinking…`;
      els.statusChip.classList.add('thinking');
      return;
    }
    if (status.inCheck) {
      els.statusChip.textContent = state.game.turn === state.playerColor ? 'You are in Check!' : 'Check!';
      els.statusChip.classList.add('check');
      return;
    }
    els.statusChip.textContent = state.game.turn === state.playerColor ? 'Your Turn' : `${currentNpc().name}'s Turn`;
  }

  function updateEvalBar() {
    // Convert centipawns from White's perspective into a smooth 5%..95% fill height
    let whiteCp = evaluate(state.game);
    if (state.game.turn === BLACK) whiteCp = -whiteCp;
    const status = state.game.getStatus();
    if (status.over && status.winner) {
      whiteCp = status.winner === WHITE ? 2000 : -2000;
    }
    const clamped = Math.max(-1000, Math.min(1000, whiteCp));
    let whitePct = 50 + (clamped / 1000) * 45;
    // Flip bar if Black is at the bottom so "bottom advantage" rises from bottom
    const bottomColor = state.flipped ? BLACK : WHITE;
    const fillPct = bottomColor === WHITE ? whitePct : 100 - whitePct;
    els.evalFill.style.height = `${Math.max(4, Math.min(96, fillPct))}%`;
  }

  function renderCapturedList(container, pieceTypes, pieceColor) {
    container.innerHTML = '';
    for (const t of pieceTypes) {
      const span = document.createElement('span');
      span.className = 'captured-mini';
      span.innerHTML = getPieceSVG(pieceColor, t);
      container.appendChild(span);
    }
  }

  function renderPlayerStrips() {
    const npc = currentNpc();
    const bottomColor = state.flipped ? BLACK : WHITE;
    const topColor = opposite(bottomColor);
    const caps = state.game.getCapturedPieces();
    const over = isGameOver();

    function fillStrip(color, avatarEl, nameEl, badgeEl, turnEl, capEl, matEl, stripEl) {
      const isHuman = color === state.playerColor;
      if (isHuman) {
        avatarEl.innerHTML = color === WHITE ? '♔' : '♚';
        nameEl.textContent = 'You';
        badgeEl.textContent = color === WHITE ? 'White' : 'Black';
      } else {
        avatarEl.innerHTML = npc.avatar;
        nameEl.textContent = npc.name;
        badgeEl.textContent = `${npc.badge} · ${npc.rating}`;
      }

      const active = !over && state.game.turn === color;
      turnEl.hidden = !active;
      turnEl.textContent = isHuman ? 'Your Move' : 'Thinking';
      stripEl.classList.toggle('active-turn', active);

      const capturedList = color === WHITE ? caps.capturedByWhite : caps.capturedByBlack;
      renderCapturedList(capEl, capturedList, opposite(color));

      const adv = color === WHITE ? caps.materialDiff : -caps.materialDiff;
      matEl.textContent = adv > 0 ? `+${adv}` : '';
    }

    fillStrip(
      topColor,
      els.topAvatar,
      els.topName,
      els.topBadge,
      els.topTurn,
      els.topCaptured,
      els.topMat,
      els.topStrip
    );
    fillStrip(
      bottomColor,
      els.bottomAvatar,
      els.bottomName,
      els.bottomBadge,
      els.bottomTurn,
      els.bottomCaptured,
      els.bottomMat,
      els.bottomStrip
    );
  }

  function renderMoveHistory() {
    const hist = state.game.history;
    els.moveCount.textContent = `${hist.length} ${hist.length === 1 ? 'ply' : 'plies'}`;
    if (hist.length === 0) {
      els.moveList.innerHTML = '<div class="empty-history">Make the opening move to begin.</div>';
      return;
    }

    let html = '';
    for (let i = 0; i < hist.length; i += 2) {
      const num = Math.floor(i / 2) + 1;
      const wMove = hist[i];
      const bMove = hist[i + 1];
      const wLatest = i === hist.length - 1 ? ' latest' : '';
      const bLatest = i + 1 === hist.length - 1 ? ' latest' : '';
      html += `
        <div class="move-row">
          <span class="move-num">${num}.</span>
          <span class="move-san${wLatest}">${wMove.san}</span>
          <span class="move-san${bLatest}">${bMove ? bMove.san : ''}</span>
        </div>
      `;
    }
    els.moveList.innerHTML = html;
    els.moveList.scrollTop = els.moveList.scrollHeight;
  }

  function renderButtons() {
    const canUndo = !state.npcThinking && state.game.history.length > 0 && state.resignedWinner === null;
    els.btnUndo.disabled = !canUndo;
    els.btnHint.disabled = !isPlayerTurn();
    els.btnResign.disabled = isGameOver() || state.npcThinking;
  }

  function renderBoard() {
    els.board.innerHTML = '';

    const lastRecord = state.game.history.length > 0 ? state.game.history[state.game.history.length - 1] : null;
    const status = state.game.getStatus();
    const checkedKingSq = status.inCheck ? state.game.findKing(state.game.turn) : -1;

    const targetMap = new Map();
    for (const m of state.legalTargets) {
      targetMap.set(m.to, m);
    }

    for (let viewRow = 0; viewRow < 8; viewRow++) {
      for (let viewCol = 0; viewCol < 8; viewCol++) {
        const boardRow = state.flipped ? 7 - viewRow : viewRow;
        const boardCol = state.flipped ? 7 - viewCol : viewCol;
        const sq = boardRow * 8 + boardCol;
        const isLight = (boardRow + boardCol) % 2 === 0;
        const piece = state.game.board[sq];

        const sqEl = document.createElement('div');
        sqEl.className = 'square ' + (isLight ? 'light' : 'dark');
        sqEl.dataset.sq = String(sq);
        sqEl.setAttribute('role', 'gridcell');
        sqEl.setAttribute('aria-label', `${FILES[boardCol]}${RANKS[boardRow]}`);

        if (lastRecord && (sq === lastRecord.move.from || sq === lastRecord.move.to)) {
          sqEl.classList.add('last-move');
        }
        if (sq === state.selectedSq) {
          sqEl.classList.add('selected');
        }
        if (state.hintMove) {
          if (sq === state.hintMove.from) sqEl.classList.add('hint-from');
          if (sq === state.hintMove.to) sqEl.classList.add('hint-to');
        }
        if (sq === checkedKingSq) {
          sqEl.classList.add('in-check');
        }
        if (piece && piece.color === state.playerColor && isPlayerTurn()) {
          sqEl.classList.add('playable');
        }

        // Edge coordinates
        if (viewCol === 0) {
          const rankEl = document.createElement('span');
          rankEl.className = 'coord coord-rank';
          rankEl.textContent = RANKS[boardRow];
          sqEl.appendChild(rankEl);
        }
        if (viewRow === 7) {
          const fileEl = document.createElement('span');
          fileEl.className = 'coord coord-file';
          fileEl.textContent = FILES[boardCol];
          sqEl.appendChild(fileEl);
        }

        // Piece SVG
        if (piece) {
          const wrap = document.createElement('div');
          wrap.className = 'piece-wrap';
          wrap.innerHTML = getPieceSVG(piece.color, piece.type);
          sqEl.appendChild(wrap);
        }

        // Legal target markers
        if (targetMap.has(sq)) {
          const marker = document.createElement('div');
          const move = targetMap.get(sq);
          marker.className = move.captured ? 'legal-ring' : 'legal-dot';
          sqEl.appendChild(marker);
        }

        els.board.appendChild(sqEl);
      }
    }
  }

  function renderAll() {
    renderBoard();
    renderPlayerStrips();
    renderMoveHistory();
    updateStatusChip();
    updateEvalBar();
    renderButtons();
  }

  function selectSquare(sq) {
    state.selectedSq = sq;
    state.legalTargets = sq === -1 ? [] : state.game.getLegalMovesFrom(sq);
    renderBoard();
  }

  function clearSelection() {
    state.selectedSq = -1;
    state.legalTargets = [];
  }

  function clearDeathFx() {
    for (const id of state.fxTimers) clearTimeout(id);
    state.fxTimers = [];
    if (els.fxLayer) els.fxLayer.innerHTML = '';
    if (els.boardStage) {
      els.boardStage.classList.remove('impact-shake', 'impact-shake-heavy');
    }
  }

  function getSquareCenterRel(sq) {
    const stageRect = els.boardStage.getBoundingClientRect();
    const sqEl = els.board.querySelector(`.square[data-sq="${sq}"]`);
    if (!sqEl) return null;
    const r = sqEl.getBoundingClientRect();
    return {
      left: r.left - stageRect.left,
      top: r.top - stageRect.top,
      width: r.width,
      height: r.height,
      cx: r.left - stageRect.left + r.width / 2,
      cy: r.top - stageRect.top + r.height / 2,
    };
  }

  function spawnCaptureDeathAnimation(captureInfo) {
    if (!captureInfo || !els.fxLayer || !els.boardStage) return;

    const { fromPos, victimPos, victimColor, victimType, attackerToSq } = captureInfo;
    if (!victimPos) return;

    const realm = currentRealm();
    const isFestival = realm.fxMode === 'festival';
    const stageRect = els.boardStage.getBoundingClientRect();
    const isHeavy = victimType === 'q' || victimType === 'r';
    const isMedium = victimType === 'b' || victimType === 'n';
    const durationMs = isHeavy ? 2050 : 1820;
    const durationStr = `${(durationMs / 1000).toFixed(2)}s`;

    // Direction vector from attacker to victim so the slain piece staggers away from the blow
    let dx = fromPos ? victimPos.cx - fromPos.cx : 0;
    let dy = fromPos ? victimPos.cy - fromPos.cy : 1;
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;

    // Keep the dramatic knockback/collapse comfortably inside the board bounds even on edge/corner squares
    const rawKnock = victimPos.width * (isHeavy ? 0.56 : 0.44);
    const pad = victimPos.width * 0.12;
    const minKbX = pad - victimPos.left;
    const maxKbX = stageRect.width - victimPos.width - pad - victimPos.left;
    const minKbY = pad - victimPos.top;
    const maxKbY = stageRect.height - victimPos.height - pad - victimPos.top;

    let kbX = Math.round(Math.max(minKbX, Math.min(maxKbX, dx * rawKnock)));
    let kbY = Math.round(Math.max(minKbY, Math.min(maxKbY, dy * rawKnock)));
    // If corner-clamped to ~0, stagger slightly toward board center so the fall is fully visible
    if (Math.hypot(kbX, kbY) < victimPos.width * 0.18) {
      const toCenterX = stageRect.width / 2 - victimPos.cx;
      const toCenterY = stageRect.height / 2 - victimPos.cy;
      const cLen = Math.hypot(toCenterX, toCenterY) || 1;
      kbX = Math.round((toCenterX / cLen) * victimPos.width * 0.36);
      kbY = Math.round((toCenterY / cLen) * victimPos.height * 0.36);
    }

    const fallDir = kbX === 0 ? (Math.random() < 0.5 ? -1 : 1) : Math.sign(kbX);
    const slashAngle = Math.atan2(dy, dx) * (180 / Math.PI);
    const collapseCx = victimPos.cx + kbX;
    const collapseCy = victimPos.cy + kbY + victimPos.height * 0.16;

    const createdNodes = [];

    // 1. Dramatic spotlight flash centered on the kill
    const vignette = document.createElement('div');
    vignette.className = 'death-vignette';
    vignette.style.setProperty('--vx', `${Math.round((victimPos.cx / stageRect.width) * 100)}%`);
    vignette.style.setProperty('--vy', `${Math.round((victimPos.cy / stageRect.height) * 100)}%`);
    els.fxLayer.appendChild(vignette);
    createdNodes.push(vignette);

    // 2. Impact shockwave ring (bass wave in festival realm)
    const ring = document.createElement('div');
    ring.className = 'death-shockwave';
    ring.style.left = `${victimPos.cx}px`;
    ring.style.top = `${victimPos.cy}px`;
    ring.style.width = `${victimPos.width * (isHeavy ? 1.25 : 1.0)}px`;
    ring.style.height = `${victimPos.height * (isHeavy ? 1.25 : 1.0)}px`;
    els.fxLayer.appendChild(ring);
    createdNodes.push(ring);

    // 3. Double X-slash (laser cross in festival realm) across the struck piece
    const slash1 = document.createElement('div');
    slash1.className = 'death-slash';
    slash1.style.left = `${victimPos.cx}px`;
    slash1.style.top = `${victimPos.cy}px`;
    slash1.style.width = `${victimPos.width * (isHeavy ? 1.45 : 1.15)}px`;
    slash1.style.setProperty('--slash-angle', `${slashAngle}deg`);
    els.fxLayer.appendChild(slash1);
    createdNodes.push(slash1);

    const slash2 = document.createElement('div');
    slash2.className = 'death-slash cross';
    slash2.style.left = `${victimPos.cx}px`;
    slash2.style.top = `${victimPos.cy}px`;
    slash2.style.width = `${victimPos.width * (isHeavy ? 1.3 : 1.0)}px`;
    slash2.style.setProperty('--slash-angle', `${slashAngle + 78}deg`);
    els.fxLayer.appendChild(slash2);
    createdNodes.push(slash2);

    // 4. Spreading pool / neon stage glow where the piece collapses
    const puddle = document.createElement('div');
    puddle.className = 'death-puddle';
    puddle.style.left = `${collapseCx}px`;
    puddle.style.top = `${collapseCy + victimPos.height * 0.14}px`;
    puddle.style.width = `${victimPos.width * (isHeavy ? 1.25 : 1.0)}px`;
    puddle.style.height = `${victimPos.height * (isHeavy ? 1.0 : 0.8)}px`;
    puddle.style.setProperty('--death-dur', durationStr);
    els.fxLayer.appendChild(puddle);
    createdNodes.push(puddle);

    // 5. Dust / stage fog puff on floor collapse
    const dust = document.createElement('div');
    dust.className = 'death-dust';
    dust.style.left = `${collapseCx + fallDir * victimPos.width * 0.22}px`;
    dust.style.top = `${collapseCy + victimPos.height * 0.08}px`;
    dust.style.width = `${victimPos.width * 0.95}px`;
    dust.style.height = `${victimPos.height * 0.65}px`;
    dust.style.setProperty('--death-dur', durationStr);
    els.fxLayer.appendChild(dust);
    createdNodes.push(dust);

    // 6. The slain piece performing its 4-act stagger, collapse, bounce, and demise
    const slain = document.createElement('div');
    slain.className = 'death-piece';
    slain.style.left = `${victimPos.left}px`;
    slain.style.top = `${victimPos.top}px`;
    slain.style.width = `${victimPos.width}px`;
    slain.style.height = `${victimPos.height}px`;
    slain.style.setProperty('--kb-x', `${kbX}px`);
    slain.style.setProperty('--kb-y', `${kbY}px`);
    slain.style.setProperty('--fall-dir', String(fallDir));
    slain.style.setProperty('--death-dur', durationStr);
    slain.innerHTML = getPieceSVG(victimColor, victimType);
    els.fxLayer.appendChild(slain);
    createdNodes.push(slain);

    // 7. Ghostly soul + halo floating out of the fallen piece
    const soul = document.createElement('div');
    soul.className = 'death-ghost-soul';
    soul.style.left = `${victimPos.left + kbX}px`;
    soul.style.top = `${victimPos.top + kbY}px`;
    soul.style.width = `${victimPos.width}px`;
    soul.style.height = `${victimPos.height}px`;
    soul.style.setProperty('--death-dur', durationStr);
    soul.innerHTML = `<span class="soul-halo"></span>${getPieceSVG(victimColor, victimType)}`;
    els.fxLayer.appendChild(soul);
    createdNodes.push(soul);

    // 8. Burst of shards / festival confetti & floating musical notes
    const shardCount = isHeavy ? (isFestival ? 22 : 18) : isMedium ? 14 : 10;
    const palette = realm.particlePalette[victimColor] || realm.particlePalette.w;

    for (let i = 0; i < shardCount; i++) {
      const shard = document.createElement('div');
      const isDroplet = !isFestival && i % 2 === 0;
      shard.className = 'death-shard' + (isDroplet ? ' droplet' : '');
      const angle = (Math.PI * 2 * i) / shardCount + (Math.random() - 0.5) * 0.45;
      const dist = victimPos.width * (0.45 + Math.random() * (isHeavy ? 0.9 : 0.65));
      const sx = Math.round(Math.cos(angle) * dist + kbX * 0.45);
      const sy = Math.round(Math.sin(angle) * dist + victimPos.height * 0.25);
      const size = 4 + Math.round(Math.random() * (isHeavy ? 6.5 : 4.5));

      shard.style.left = `${victimPos.cx}px`;
      shard.style.top = `${victimPos.cy}px`;
      shard.style.width = `${size}px`;
      shard.style.height = `${isDroplet ? size : Math.max(3, Math.round(size * (isFestival ? 0.55 : 0.65)))}px`;
      shard.style.background = isDroplet ? '#dc2f2f' : palette[i % palette.length];
      shard.style.setProperty('--sx', `${sx}px`);
      shard.style.setProperty('--sy', `${sy}px`);
      shard.style.setProperty('--srot', `${Math.round((Math.random() - 0.5) * 540)}deg`);
      shard.style.setProperty('--shard-dur', `${(0.5 + Math.random() * 0.38).toFixed(2)}s`);
      els.fxLayer.appendChild(shard);
      createdNodes.push(shard);
    }

    if (realm.confettiNotes && realm.confettiNotes.length > 0) {
      const noteCount = isHeavy ? 8 : 5;
      for (let i = 0; i < noteCount; i++) {
        const note = document.createElement('div');
        note.className = 'death-note';
        note.textContent = realm.confettiNotes[i % realm.confettiNotes.length];
        const angle = -Math.PI / 2 + (i - (noteCount - 1) / 2) * 0.42 + (Math.random() - 0.5) * 0.2;
        const dist = victimPos.width * (0.75 + Math.random() * 0.55);
        note.style.left = `${victimPos.cx}px`;
        note.style.top = `${victimPos.cy}px`;
        note.style.color = palette[i % palette.length];
        note.style.setProperty('--nx', `${Math.round(Math.cos(angle) * dist)}px`);
        note.style.setProperty('--ny', `${Math.round(Math.sin(angle) * dist - 14)}px`);
        note.style.setProperty('--nrot', `${Math.round((Math.random() - 0.5) * 50)}deg`);
        note.style.setProperty('--ndur', `${(0.85 + Math.random() * 0.45).toFixed(2)}s`);
        els.fxLayer.appendChild(note);
        createdNodes.push(note);
      }
    }

    // 9. Theatrical dramatic last-words callout above the struck piece
    const words = document.createElement('div');
    words.className = 'death-last-words' + (isHeavy ? ' major' : '');
    const phrase = pickLastWords(realm.id, victimType);
    words.textContent = isHeavy ? `${realm.majorPrefix} ${phrase}` : phrase;
    const wordsLeft = Math.max(66, Math.min(stageRect.width - 66, victimPos.cx + kbX * 0.45));
    const wordsTop = Math.max(36, victimPos.cy);
    words.style.left = `${wordsLeft}px`;
    words.style.top = `${wordsTop}px`;
    els.fxLayer.appendChild(words);
    createdNodes.push(words);

    // 10. Board recoil shake on initial blow + secondary thud when the piece hits the floor
    const shakeClass = isHeavy ? 'impact-shake-heavy' : 'impact-shake';
    els.boardStage.classList.remove('impact-shake', 'impact-shake-heavy');
    void els.boardStage.offsetWidth;
    els.boardStage.classList.add(shakeClass);

    const floorThudTimer = setTimeout(() => {
      if (!els.boardStage) return;
      els.boardStage.classList.remove('impact-shake', 'impact-shake-heavy');
      void els.boardStage.offsetWidth;
      els.boardStage.classList.add('impact-shake');
    }, Math.round(durationMs * 0.55));
    state.fxTimers.push(floorThudTimer);

    const attackerSqEl = els.board.querySelector(`.square[data-sq="${attackerToSq}"]`);
    if (attackerSqEl) {
      attackerSqEl.classList.add('attacker-strike');
    }

    const cleanupTimer = setTimeout(() => {
      clearTimeout(floorThudTimer);
      for (const n of createdNodes) {
        if (n.parentNode) n.parentNode.removeChild(n);
      }
      els.boardStage.classList.remove('impact-shake', 'impact-shake-heavy');
    }, durationMs + 120);
    state.fxTimers.push(cleanupTimer);
  }

  function playMoveSound(record) {
    const status = state.game.getStatus();
    if (status.over) {
      const playerWon = status.winner === null ? null : status.winner === state.playerColor;
      sound.playGameOver(playerWon);
    } else if (record.givesCheck) {
      sound.playCheck();
    } else if (record.move.promotion) {
      sound.playPromote();
    } else if (record.move.castle) {
      sound.playCastle();
    } else if (record.move.captured) {
      sound.playCapture(record.move.captured);
    } else {
      sound.playMove();
    }
  }

  function showGameOverModal(customReason = null) {
    const npc = currentNpc();
    let badge = 'Game Over';
    let title = 'Draw';
    let quote = '';

    if (state.resignedWinner !== null) {
      badge = 'Resignation';
      title = `${npc.name} Wins`;
      quote = getNpcDialogue(state.npcId, 'npcWin');
      sound.playGameOver(false);
    } else {
      const status = state.game.getStatus();
      badge = status.reason ? status.reason.replace(/\b\w/g, (c) => c.toUpperCase()) : 'Game Over';
      if (status.winner === state.playerColor) {
        title = 'You Win!';
        quote = getNpcDialogue(state.npcId, 'playerWin');
      } else if (status.winner === npcColor()) {
        title = `${npc.name} Wins`;
        quote = getNpcDialogue(state.npcId, 'npcWin');
      } else {
        title = "It's a Draw";
        quote = getNpcDialogue(state.npcId, 'draw');
      }
    }

    setNpcSpeech(quote);
    els.gameoverBadge.textContent = customReason || badge;
    els.gameoverTitle.textContent = title;
    els.gameoverQuote.textContent = `“${quote}”`;
    els.gameoverOverlay.hidden = false;
  }

  function pickDialogueForMove(record, byPlayer) {
    if (record.move.promotion) return getNpcDialogue(state.npcId, 'promotion');
    if (record.givesCheck) {
      return getNpcDialogue(state.npcId, byPlayer ? 'playerCheck' : 'npcCheck');
    }
    if (record.move.castle) return getNpcDialogue(state.npcId, 'castle');
    if (record.move.captured) {
      return getNpcDialogue(state.npcId, byPlayer ? 'playerCapture' : 'npcCapture');
    }
    return getNpcDialogue(state.npcId, 'playerMove');
  }

  function executeMove(from, to, promotion) {
    // Capture screen positions BEFORE applying the move so the slain piece animates from its exact square
    const preFromPos = getSquareCenterRel(from);
    const preToPos = getSquareCenterRel(to);

    const record = state.game.makeMove({ from, to, promotion });
    if (!record) return false;

    let captureInfo = null;
    if (record.move.captured) {
      const victimSq = record.move.isEnPassant
        ? (record.move.color === WHITE ? record.move.to + 8 : record.move.to - 8)
        : record.move.to;
      const victimPos = victimSq === to ? preToPos : getSquareCenterRel(victimSq);
      captureInfo = {
        fromPos: preFromPos,
        victimPos,
        victimColor: opposite(record.move.color),
        victimType: record.move.captured,
        attackerToSq: record.move.to,
      };
    }

    const byPlayer = record.move.color === state.playerColor;
    state.hintMove = null;
    clearSelection();
    playMoveSound(record);
    renderAll();

    if (captureInfo) {
      spawnCaptureDeathAnimation(captureInfo);
    }

    const status = state.game.getStatus();
    if (status.over) {
      if (captureInfo) {
        setTimeout(() => {
          if (isGameOver()) showGameOverModal();
        }, 1450);
      } else {
        showGameOverModal();
      }
      return true;
    }

    if (byPlayer) {
      // React to dramatic player moves right away, then let NPC think
      if (record.givesCheck || record.move.captured || record.move.castle || record.move.promotion) {
        setNpcSpeech(pickDialogueForMove(record, true));
      }
      scheduleNpcTurn(captureInfo ? 1150 : 0);
    } else {
      setNpcSpeech(pickDialogueForMove(record, false));
    }

    return true;
  }

  function openPromotionPicker(from, to) {
    state.pendingPromotion = { from, to };
    els.promoChoices.innerHTML = '';
    const pieces = [
      { type: QUEEN, label: 'Queen' },
      { type: ROOK, label: 'Rook' },
      { type: BISHOP, label: 'Bishop' },
      { type: KNIGHT, label: 'Knight' },
    ];
    for (const item of pieces) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'promo-btn';
      btn.title = item.label;
      btn.setAttribute('aria-label', `Promote to ${item.label}`);
      btn.innerHTML = getPieceSVG(state.playerColor, item.type);
      btn.addEventListener('click', () => {
        const pending = state.pendingPromotion;
        state.pendingPromotion = null;
        els.promoOverlay.hidden = true;
        if (pending) {
          executeMove(pending.from, pending.to, item.type);
        }
      });
      els.promoChoices.appendChild(btn);
    }
    els.promoOverlay.hidden = false;
  }

  function tryPlayerMove(from, to) {
    const matching = state.game.getLegalMovesFrom(from).filter((m) => m.to === to);
    if (matching.length === 0) return false;
    if (matching.some((m) => m.promotion)) {
      openPromotionPicker(from, to);
      return true;
    }
    return executeMove(from, to, undefined);
  }

  function scheduleNpcTurn(extraDelay = 0) {
    if (isGameOver() || state.game.turn !== npcColor()) return;
    clearTimeout(state.npcTimer);
    setThinking(true);
    renderButtons();

    // Small human-like thinking pause (+ beat to enjoy a dramatic capture death scene)
    const baseDelay = (state.npcId === 'pip' ? 320 : state.npcId === 'elena' ? 420 : 480) + extraDelay;
    state.npcTimer = setTimeout(() => {
      if (isGameOver() || state.game.turn !== npcColor()) {
        setThinking(false);
        return;
      }
      const result = chooseMove(state.game, currentNpc());
      setThinking(false);
      if (result && result.move) {
        executeMove(result.move.from, result.move.to, result.move.promotion);
      } else {
        renderAll();
      }
    }, baseDelay);
  }

  function startNewGame() {
    clearTimeout(state.npcTimer);
    clearDeathFx();
    state.npcThinking = false;
    state.resignedWinner = null;
    state.pendingPromotion = null;
    state.hintMove = null;
    els.promoOverlay.hidden = true;
    els.gameoverOverlay.hidden = true;
    els.thinkingDots.hidden = true;

    if (state.sidePref === 'random') {
      state.playerColor = Math.random() < 0.5 ? WHITE : BLACK;
    } else {
      state.playerColor = state.sidePref;
    }
    state.flipped = state.playerColor === BLACK;

    state.game.reset();
    clearSelection();
    setNpcSpeech(getNpcDialogue(state.npcId, 'greeting'));
    renderAll();

    if (state.game.turn === npcColor()) {
      scheduleNpcTurn();
    }
  }

  function handleUndo() {
    if (state.npcThinking || state.game.history.length === 0 || state.resignedWinner !== null) return;
    clearDeathFx();
    els.gameoverOverlay.hidden = true;
    state.hintMove = null;
    clearSelection();

    // Undo back to the player's previous turn
    if (state.game.turn === state.playerColor) {
      // Undo NPC's reply AND player's move (if 2 plies exist)
      state.game.undo();
      if (state.game.turn !== state.playerColor && state.game.history.length > 0) {
        state.game.undo();
      }
    } else {
      state.game.undo();
    }

    setNpcSpeech(getNpcDialogue(state.npcId, 'undo'));
    renderAll();

    if (state.game.turn === npcColor() && !isGameOver()) {
      scheduleNpcTurn();
    }
  }

  function handleHint() {
    if (!isPlayerTurn()) return;
    const suggestion = chooseMove(state.game, {
      depth: 3,
      quiescence: true,
      noise: 0,
      bookProb: 0.9,
      timeBudgetMs: 450,
    });
    if (suggestion && suggestion.move) {
      state.hintMove = { from: suggestion.move.from, to: suggestion.move.to };
      selectSquare(suggestion.move.from);
      setNpcSpeech(getNpcDialogue(state.npcId, 'hint'));
      const fromAlg = FILES[suggestion.move.from & 7] + RANKS[suggestion.move.from >> 3];
      const toAlg = FILES[suggestion.move.to & 7] + RANKS[suggestion.move.to >> 3];
      showToast(`Hint: Try ${fromAlg} → ${toAlg}`);
    }
  }

  function handleResign() {
    if (isGameOver() || state.npcThinking) return;
    state.resignedWinner = npcColor();
    clearSelection();
    renderAll();
    showGameOverModal('Resignation');
  }

  function handleCopyPgn() {
    const npc = currentNpc();
    const whiteName = state.playerColor === WHITE ? 'You' : `${npc.name} (${npc.rating})`;
    const blackName = state.playerColor === BLACK ? 'You' : `${npc.name} (${npc.rating})`;
    const pgn = state.game.toPGN(whiteName, blackName);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(pgn).then(
        () => showToast('PGN copied to clipboard!'),
        () => showToast('Could not access clipboard')
      );
    } else {
      showToast('Clipboard unavailable in this browser');
    }
  }

  // Pointer-based Click + Drag-and-Drop on the Board
  function sqFromPoint(clientX, clientY) {
    const rect = els.board.getBoundingClientRect();
    if (
      clientX < rect.left ||
      clientX >= rect.right ||
      clientY < rect.top ||
      clientY >= rect.bottom
    ) {
      return -1;
    }
    const viewCol = Math.floor(((clientX - rect.left) / rect.width) * 8);
    const viewRow = Math.floor(((clientY - rect.top) / rect.height) * 8);
    if (viewCol < 0 || viewCol > 7 || viewRow < 0 || viewRow > 7) return -1;
    const boardRow = state.flipped ? 7 - viewRow : viewRow;
    const boardCol = state.flipped ? 7 - viewCol : viewCol;
    return boardRow * 8 + boardCol;
  }

  function setDragHover(sq) {
    const prev = els.board.querySelector('.square.drag-over');
    if (prev) prev.classList.remove('drag-over');
    if (sq !== -1 && state.legalTargets.some((m) => m.to === sq)) {
      const targetEl = els.board.querySelector(`.square[data-sq="${sq}"]`);
      if (targetEl) targetEl.classList.add('drag-over');
    }
  }

  function cleanupDrag() {
    els.dragGhost.hidden = true;
    els.dragGhost.innerHTML = '';
    setDragHover(-1);
    const src = els.board.querySelector('.piece-wrap.dragging-source');
    if (src) src.classList.remove('dragging-source');
    state.drag = null;
  }

  els.board.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !isPlayerTurn()) return;
    const sq = sqFromPoint(e.clientX, e.clientY);
    if (sq === -1) return;

    // If a piece is already selected and user taps a legal destination, move immediately
    if (state.selectedSq !== -1 && state.legalTargets.some((m) => m.to === sq)) {
      tryPlayerMove(state.selectedSq, sq);
      return;
    }

    const piece = state.game.board[sq];
    if (piece && piece.color === state.playerColor) {
      const wasSelected = state.selectedSq === sq;
      selectSquare(sq);
      const squareSize = els.board.getBoundingClientRect().width / 8;
      state.drag = {
        fromSq: sq,
        piece,
        startX: e.clientX,
        startY: e.clientY,
        active: false,
        wasSelected,
        size: squareSize * 0.9,
      };
      try {
        els.board.setPointerCapture(e.pointerId);
      } catch (_) {}
    } else {
      clearSelection();
      renderBoard();
    }
  });

  els.board.addEventListener('pointermove', (e) => {
    if (!state.drag) return;
    const dx = e.clientX - state.drag.startX;
    const dy = e.clientY - state.drag.startY;
    if (!state.drag.active && Math.hypot(dx, dy) > 5) {
      state.drag.active = true;
      els.dragGhost.innerHTML = getPieceSVG(state.drag.piece.color, state.drag.piece.type);
      els.dragGhost.style.width = `${state.drag.size}px`;
      els.dragGhost.style.height = `${state.drag.size}px`;
      els.dragGhost.hidden = false;
      const srcEl = els.board.querySelector(`.square[data-sq="${state.drag.fromSq}"] .piece-wrap`);
      if (srcEl) srcEl.classList.add('dragging-source');
    }
    if (state.drag.active) {
      els.dragGhost.style.left = `${e.clientX}px`;
      els.dragGhost.style.top = `${e.clientY}px`;
      const overSq = sqFromPoint(e.clientX, e.clientY);
      setDragHover(overSq);
    }
  });

  els.board.addEventListener('pointerup', (e) => {
    if (!state.drag) return;
    const dragInfo = state.drag;
    cleanupDrag();

    const dropSq = sqFromPoint(e.clientX, e.clientY);
    if (dragInfo.active) {
      if (dropSq !== -1 && dropSq !== dragInfo.fromSq) {
        if (!tryPlayerMove(dragInfo.fromSq, dropSq)) {
          renderBoard();
        }
      }
    } else if (dragInfo.wasSelected && dropSq === dragInfo.fromSq) {
      // Clicking the already-selected square deselects it
      clearSelection();
      renderBoard();
    }
  });

  els.board.addEventListener('pointercancel', () => {
    if (state.drag) {
      cleanupDrag();
      renderBoard();
    }
  });

  // UI Button Bindings
  els.btnPromoCancel.addEventListener('click', () => {
    state.pendingPromotion = null;
    els.promoOverlay.hidden = true;
  });

  els.btnRematch.addEventListener('click', startNewGame);
  els.btnReview.addEventListener('click', () => {
    els.gameoverOverlay.hidden = true;
  });

  els.btnNewTop.addEventListener('click', startNewGame);
  els.btnUndo.addEventListener('click', handleUndo);
  els.btnHint.addEventListener('click', handleHint);
  els.btnResign.addEventListener('click', handleResign);
  els.btnCopyPgn.addEventListener('click', handleCopyPgn);

  els.btnFlip.addEventListener('click', () => {
    state.flipped = !state.flipped;
    renderBoard();
    renderPlayerStrips();
    updateEvalBar();
  });

  els.btnSound.addEventListener('click', () => {
    const muted = sound.toggleMute();
    els.soundIcon.textContent = muted ? '🔇' : '🔊';
    showToast(muted ? 'Sound muted' : 'Sound enabled');
  });

  document.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.seg-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.sidePref = btn.dataset.side;
      startNewGame();
    });
  });

  // Keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const key = e.key.toLowerCase();
    if (key === 'z') handleUndo();
    else if (key === 'h') handleHint();
    else if (key === 'f') {
      state.flipped = !state.flipped;
      renderBoard();
      renderPlayerStrips();
      updateEvalBar();
    } else if (key === 'n') {
      startNewGame();
    } else if (key === 'escape') {
      if (!els.promoOverlay.hidden) {
        state.pendingPromotion = null;
        els.promoOverlay.hidden = true;
      } else {
        clearSelection();
        renderBoard();
      }
    }
  });

  // Initialize
  applyRealm(state.realmId, false);
  renderNpcSelector();
  updateNpcHeader();
  startNewGame();
})();
