(function (global) {
  let audioCtx = null;
  let muted = false;

  function getCtx() {
    if (muted) return null;
    const Ctx = global.AudioContext || global.webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtx) {
      audioCtx = new Ctx();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playTone(freq, startOffset, duration, type, gainVal) {
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime + (startOffset || 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal || 0.16, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  const PRESETS = {
    click() {
      playTone(660, 0, 0.07, 'sine', 0.12);
    },
    select() {
      playTone(523.25, 0, 0.08, 'triangle', 0.15);
      playTone(783.99, 0.05, 0.1, 'triangle', 0.14);
    },
    tick() {
      playTone(880, 0, 0.05, 'sine', 0.08);
    },
    'round-start'() {
      playTone(440, 0, 0.12, 'triangle', 0.14);
      playTone(554.37, 0.09, 0.12, 'triangle', 0.14);
      playTone(659.25, 0.18, 0.22, 'triangle', 0.18);
    },
    correct() {
      playTone(523.25, 0, 0.12, 'triangle', 0.18);
      playTone(659.25, 0.08, 0.12, 'triangle', 0.18);
      playTone(783.99, 0.16, 0.14, 'triangle', 0.18);
      playTone(1046.5, 0.24, 0.34, 'triangle', 0.2);
    },
    wrong() {
      playTone(220, 0, 0.16, 'sawtooth', 0.09);
      playTone(185, 0.14, 0.24, 'sawtooth', 0.09);
    },
    victory() {
      const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
      const times = [0, 0.1, 0.2, 0.3, 0.44, 0.56];
      notes.forEach((n, i) => {
        playTone(n, times[i], i === notes.length - 1 ? 0.45 : 0.14, 'triangle', 0.18);
      });
    },
  };

  // Unlock AudioContext on first user interaction
  if (typeof document !== 'undefined') {
    const unlock = () => {
      getCtx();
      document.removeEventListener('pointerdown', unlock);
    };
    document.addEventListener('pointerdown', unlock, { once: true });
  }

  global.LHVSound = {
    play(name) {
      if (muted) return;
      const fn = PRESETS[name];
      if (fn) {
        try {
          fn();
        } catch {
          // ignore audio errors
        }
      }
    },
    setMuted(isMuted) {
      muted = Boolean(isMuted);
    },
    isMuted() {
      return muted;
    },
  };
})(window);
