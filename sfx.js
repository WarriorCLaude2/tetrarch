// Board sounds made with Web Audio (no sound files). sfx('move'|'capture'|'check'|'castle'|'start'|'end'|'illegal'|'notify').
(function () {
  let ctx = null;
  const on = () => localStorage.getItem('tt-sound') !== 'off';
  function ac() { if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); return ctx; }
  // Wooden knock: a short band-passed noise burst plus a quick low thump.
  function knock(t, pitch = 1, vol = 0.5) {
    const c = ac(), len = 0.09, buf = c.createBuffer(1, c.sampleRate * len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 6);
    const n = c.createBufferSource(); n.buffer = buf;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500 * pitch; bp.Q.value = 2.5;
    const g = c.createGain(); g.gain.value = vol;
    n.connect(bp).connect(g).connect(c.destination); n.start(t);
    const o = c.createOscillator(), og = c.createGain();
    o.frequency.setValueAtTime(220 * pitch, t); o.frequency.exponentialRampToValueAtTime(90 * pitch, t + 0.08);
    og.gain.setValueAtTime(vol * 0.9, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    o.connect(og).connect(c.destination); o.start(t); o.stop(t + 0.12);
  }
  function tone(t, f, dur, vol = 0.18, type = 'sine') {
    const c = ac(), o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  const SOUNDS = {
    move: t => knock(t),
    capture: t => { knock(t, 1.25, 0.6); knock(t + 0.05, 0.8, 0.45); },
    castle: t => { knock(t, 1); knock(t + 0.11, 0.9); },
    check: t => { knock(t); tone(t + 0.02, 880, 0.18, 0.12, 'triangle'); },
    start: t => { tone(t, 523, 0.18); tone(t + 0.12, 784, 0.3); },
    end: t => { tone(t, 784, 0.2); tone(t + 0.14, 659, 0.2); tone(t + 0.28, 523, 0.45); },
    illegal: t => tone(t, 140, 0.14, 0.12, 'square'),
    notify: t => { tone(t, 988, 0.12, 0.1); tone(t + 0.1, 1319, 0.2, 0.1); },
  };
  window.sfx = name => { try { if (on() && SOUNDS[name]) SOUNDS[name](ac().currentTime + 0.01); } catch {} };
  window.sfxToggle = () => { localStorage.setItem('tt-sound', on() ? 'off' : 'on'); return on(); };
  window.sfxOn = on;
})();
