(function (root) {
  'use strict';

  class ChessSound {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.realm = 'parlor';
    }

    setRealm(realmId) {
      this.realm = realmId === 'festival' ? 'festival' : 'parlor';
    }

    _ensureCtx() {
      if (this.muted) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    _tone(freq, duration, type = 'sine', gainVal = 0.14, delay = 0, freqEnd = null) {
      const ctx = this._ensureCtx();
      if (!ctx) return;
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (freqEnd !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(gainVal, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    }

    playMove() {
      if (this.realm === 'festival') {
        // Tight electronic rim / sub blip
        this._tone(240, 0.065, 'sine', 0.14, 0, 110);
        this._tone(660, 0.04, 'triangle', 0.055, 0, 440);
        return;
      }
      // Soft wooden thud
      this._tone(190, 0.075, 'triangle', 0.16, 0, 95);
      this._tone(420, 0.03, 'sine', 0.05, 0, 180);
    }

    playCapture(capturedType = 'p') {
      const heavy = capturedType === 'q' || capturedType === 'r';
      if (this.realm === 'festival') {
        // Act 1 (0.00s): 808 Bass drop + neon laser synth zap
        this._tone(heavy ? 150 : 185, heavy ? 0.34 : 0.24, 'sine', heavy ? 0.32 : 0.25, 0, 38);
        this._tone(heavy ? 1320 : 1080, 0.11, 'sawtooth', 0.08, 0, 240);
        this._tone(880, 0.08, 'square', 0.05, 0.05, 310);

        // Act 2 (0.28s): Detuned record-scratch / synth stagger wobble
        this._tone(heavy ? 310 : 370, 0.38, 'sawtooth', 0.065, 0.26, 130);
        this._tone(heavy ? 245 : 295, 0.34, 'triangle', 0.06, 0.34, 115);

        // Act 3 (~0.98s): Main-stage kick-drum slam + electronic bounce
        const collapseDelay = heavy ? 1.12 : 0.98;
        this._tone(heavy ? 125 : 150, 0.18, 'sine', heavy ? 0.28 : 0.22, collapseDelay, 36);
        this._tone(heavy ? 160 : 190, 0.08, 'triangle', 0.1, collapseDelay + 0.16, 70);

        // Act 4 (~1.24s): Dreamy festival synth chord rising to heaven
        const soulDelay = heavy ? 1.36 : 1.22;
        this._tone(587.33, 0.32, 'triangle', 0.055, soulDelay, 739.99);
        this._tone(880.0, 0.36, 'sine', 0.05, soulDelay + 0.12, 1174.66);
        this._tone(1174.66, 0.34, 'sine', 0.035, soulDelay + 0.22, 1479.98);
        return;
      }

      // Multi-beat theatrical death soundscape synced to the 4-act animation
      // Act 1 (0.00s): Fatal strike impact & metallic slash
      this._tone(heavy ? 165 : 230, heavy ? 0.16 : 0.12, 'triangle', heavy ? 0.28 : 0.23, 0, 58);
      this._tone(heavy ? 920 : 760, 0.09, 'sawtooth', 0.085, 0.005, 190);
      this._tone(heavy ? 540 : 460, 0.07, 'square', 0.055, 0.055, 140);

      // Act 2 (0.28s): Dramatic descending stagger groan
      this._tone(heavy ? 240 : 300, 0.42, 'sawtooth', 0.065, 0.26, heavy ? 110 : 145);
      this._tone(heavy ? 185 : 225, 0.36, 'triangle', 0.07, 0.34, 95);

      // Act 3 (~0.98s): Heavy collapse slam + wooden bounce
      const collapseDelay = heavy ? 1.12 : 0.98;
      this._tone(heavy ? 115 : 145, 0.13, 'triangle', heavy ? 0.24 : 0.18, collapseDelay, 42);
      this._tone(heavy ? 95 : 120, 0.08, 'triangle', 0.11, collapseDelay + 0.17, 55);

      // Act 4 (~1.25s): Ghostly spirit ascending shimmer
      const soulDelay = heavy ? 1.38 : 1.24;
      this._tone(523.25, 0.26, 'sine', 0.055, soulDelay, 659.25);
      this._tone(783.99, 0.34, 'sine', 0.045, soulDelay + 0.14, 1046.5);
    }

    playCastle() {
      if (this.realm === 'festival') {
        this._tone(330, 0.09, 'triangle', 0.12, 0);
        this._tone(493.88, 0.11, 'triangle', 0.12, 0.08);
        return;
      }
      this.playMove();
      this._tone(220, 0.075, 'triangle', 0.15, 0.09, 105);
    }

    playCheck() {
      if (this.realm === 'festival') {
        // Stadium synth brass stab
        this._tone(587.33, 0.14, 'sawtooth', 0.09, 0);
        this._tone(880, 0.2, 'triangle', 0.11, 0.05);
        this._tone(1174.66, 0.18, 'sine', 0.08, 0.08);
        return;
      }
      this._tone(587.33, 0.12, 'sine', 0.14, 0);
      this._tone(880, 0.18, 'triangle', 0.12, 0.07);
    }

    playPromote() {
      if (this.realm === 'festival') {
        this._tone(440, 0.1, 'sawtooth', 0.08, 0);
        this._tone(554.37, 0.1, 'sawtooth', 0.08, 0.07);
        this._tone(659.25, 0.12, 'triangle', 0.11, 0.14);
        this._tone(880, 0.24, 'triangle', 0.13, 0.21);
        return;
      }
      this._tone(523.25, 0.1, 'triangle', 0.13, 0);
      this._tone(659.25, 0.1, 'triangle', 0.13, 0.07);
      this._tone(783.99, 0.18, 'triangle', 0.14, 0.14);
    }

    playRealmSwitch(realmId) {
      if (realmId === 'festival') {
        // Electric synth power chord entry sting
        this._tone(220, 0.18, 'sawtooth', 0.07, 0);
        this._tone(329.63, 0.2, 'triangle', 0.08, 0.05);
        this._tone(440, 0.24, 'triangle', 0.09, 0.1);
        this._tone(659.25, 0.28, 'sine', 0.08, 0.15);
      } else {
        this._tone(210, 0.08, 'triangle', 0.14, 0, 110);
        this._tone(330, 0.1, 'sine', 0.09, 0.08, 220);
      }
    }

    playGameOver(playerWon) {
      if (this.realm === 'festival') {
        if (playerWon === true) {
          // Encore main-stage synth fanfare
          this._tone(523.25, 0.16, 'sawtooth', 0.08, 0);
          this._tone(659.25, 0.16, 'triangle', 0.11, 0.1);
          this._tone(783.99, 0.18, 'triangle', 0.12, 0.2);
          this._tone(1046.5, 0.42, 'triangle', 0.15, 0.3);
          this._tone(523.25, 0.42, 'sine', 0.12, 0.3);
        } else if (playerWon === false) {
          // Amp power-down sweep
          this._tone(440, 0.22, 'sawtooth', 0.08, 0, 260);
          this._tone(260, 0.38, 'triangle', 0.12, 0.18, 95);
        } else {
          this._tone(440, 0.18, 'triangle', 0.1, 0);
          this._tone(523.25, 0.24, 'sine', 0.1, 0.16);
        }
        return;
      }
      if (playerWon === true) {
        this._tone(523.25, 0.16, 'triangle', 0.14, 0);
        this._tone(659.25, 0.16, 'triangle', 0.14, 0.1);
        this._tone(783.99, 0.18, 'triangle', 0.14, 0.2);
        this._tone(1046.5, 0.35, 'triangle', 0.16, 0.3);
      } else if (playerWon === false) {
        this._tone(392.0, 0.18, 'triangle', 0.14, 0);
        this._tone(349.23, 0.18, 'triangle', 0.14, 0.14);
        this._tone(293.66, 0.34, 'triangle', 0.15, 0.28);
      } else {
        this._tone(440, 0.18, 'sine', 0.12, 0);
        this._tone(440, 0.24, 'sine', 0.12, 0.18);
      }
    }

    toggleMute() {
      this.muted = !this.muted;
      return this.muted;
    }
  }

  root.ChessSound = ChessSound;
})(typeof self !== 'undefined' ? self : this);
