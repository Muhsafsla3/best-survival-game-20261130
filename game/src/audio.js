// audio.js — tiny WebAudio synth for game sounds. No audio files: every
// effect is an oscillator + gain envelope. Created lazily on first input so
// browsers allow it, and silent until then.
export function createAudio() {
  let ctx = null;
  let master = null;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.16;
      master.connect(ctx.destination);
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function tone(freq, dur, type, vol, slideTo) {
    const c = ensure();
    if (!c || !master) return;
    if (c.state === 'suspended') c.resume();
    const t0 = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(vol || 0.5, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noiseBurst(dur, vol, low) {
    const c = ensure();
    if (!c || !master) return;
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    src.buffer = buf;
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = low || 900;
    const g = c.createGain();
    g.gain.value = vol || 0.4;
    src.connect(filter);
    filter.connect(g);
    g.connect(master);
    src.start();
  }

  return {
    unlock() { ensure(); },
    chop() { noiseBurst(0.09, 0.5, 700); tone(140, 0.08, 'triangle', 0.4, 70); },
    mine() { tone(320, 0.07, 'square', 0.25, 180); noiseBurst(0.06, 0.3, 1400); },
    pickup() { tone(660, 0.09, 'sine', 0.45, 990); },
    craft() { tone(440, 0.1, 'triangle', 0.4); setTimeout(() => tone(660, 0.12, 'triangle', 0.4), 90); },
    fire() { noiseBurst(0.25, 0.3, 500); tone(220, 0.2, 'sawtooth', 0.15, 110); },
    hurt() { tone(180, 0.18, 'sawtooth', 0.5, 60); },
    wolfHit() { tone(240, 0.1, 'square', 0.35, 120); },
    growl() { tone(70, 0.5, 'sawtooth', 0.3, 45); },
    eat() { tone(520, 0.08, 'sine', 0.4, 700); tone(780, 0.1, 'sine', 0.35, 900); },
    dodge() { noiseBurst(0.12, 0.25, 1200); },
    day() { tone(523, 0.15, 'sine', 0.3); setTimeout(() => tone(659, 0.2, 'sine', 0.3), 120); },
    over() { tone(330, 0.4, 'triangle', 0.4, 110); setTimeout(() => tone(220, 0.6, 'triangle', 0.35, 80), 300); },
  };
}
