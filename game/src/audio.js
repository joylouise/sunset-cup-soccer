// Sunset Cup — sound: every effect is synthesised with WebAudio, so the game
// ships no audio files and never touches the network. The context is created
// lazily on the first user gesture (browsers require that) and every call is
// guarded, so a silent environment simply stays silent.

export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function tone(freq, dur, type, vol, slideTo) {
    const c = ensure();
    if (!c || muted) return;
    try {
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, c.currentTime);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, c.currentTime + dur);
      gain.gain.setValueAtTime(vol, c.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
      osc.connect(gain);
      gain.connect(master);
      osc.start();
      osc.stop(c.currentTime + dur);
    } catch { /* sound is decoration, never fatal */ }
  }

  function noise(dur, vol, filterFreq, sweepTo) {
    const c = ensure();
    if (!c || muted) return;
    try {
      const len = Math.max(1, Math.floor(c.sampleRate * dur));
      const buf = c.createBuffer(1, len, c.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = c.createBufferSource();
      src.buffer = buf;
      const filter = c.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(filterFreq, c.currentTime);
      if (sweepTo) filter.frequency.exponentialRampToValueAtTime(sweepTo, c.currentTime + dur);
      const gain = c.createGain();
      gain.gain.setValueAtTime(vol, c.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      src.start();
    } catch { /* sound is decoration, never fatal */ }
  }

  return {
    unlock() { ensure(); if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {}); },
    toggleMute() { muted = !muted; return muted; },
    isMuted() { return muted; },
    // A boot thump when the ball is struck.
    kick(power) {
      tone(150 + power * 60, 0.09, 'sine', 0.5);
      noise(0.07, 0.35, 900, 300);
    },
    // A softer tap for a pass.
    pass() {
      tone(210, 0.06, 'sine', 0.3);
      noise(0.05, 0.2, 1400, 500);
    },
    // The crowd swells when a goal goes in: rising noise plus a happy chirp.
    cheer() {
      noise(1.6, 0.5, 700, 1800);
      tone(660, 0.5, 'triangle', 0.08, 990);
      tone(880, 0.4, 'triangle', 0.06, 1170);
    },
    // A short groan when the visitors score.
    groan() { noise(0.9, 0.3, 500, 240); },
    // Referee's whistle: two blasts for a goal, three for full time.
    whistle(blasts) {
      const c = ensure();
      if (!c || muted) return;
      for (let i = 0; i < blasts; i++) {
        setTimeout(() => tone(2350, 0.28, 'square', 0.12), i * 340);
        setTimeout(() => tone(2450, 0.28, 'square', 0.1), i * 340 + 60);
      }
    },
    click() { tone(520, 0.05, 'triangle', 0.2); },
  };
}
