// Sound from oscillators and filtered noise — no audio files. An engine
// that follows the throttle, wind that follows the speed, and little
// signatures for a ring cleared, a parcel away, a splash and a job done.
// Everything is guarded: no AudioContext, no sound, no errors.

export function createAudio() {
  let ctx = null;
  let engineGain = null;
  let engineOsc = null;
  let engineSub = null;
  let windGain = null;

  function start() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return;
    }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      const master = ctx.createGain();
      master.gain.value = 0.55;
      master.connect(ctx.destination);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 52;
      engineSub = ctx.createOscillator();
      engineSub.type = 'sine';
      engineSub.frequency.value = 26;
      engineOsc.connect(filter);
      engineSub.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(master);
      engineOsc.start();
      engineSub.start();

      const noise = ctx.createBufferSource();
      const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      noise.buffer = buffer;
      noise.loop = true;
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 640;
      band.Q.value = 0.6;
      windGain = ctx.createGain();
      windGain.gain.value = 0;
      noise.connect(band);
      band.connect(windGain);
      windGain.connect(master);
      noise.start();
      ctx._master = master;
      ctx._filter = filter;
    } catch {
      ctx = null;
    }
  }

  function blip(freq, at, dur, type = 'sine', vol = 0.16) {
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    const t0 = ctx.currentTime + at;
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(ctx._master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  return {
    start,
    setEngine(rpm01, speed01) {
      if (!ctx || !engineGain) return;
      const t = ctx.currentTime;
      engineOsc.frequency.setTargetAtTime(52 + rpm01 * 88, t, 0.08);
      engineSub.frequency.setTargetAtTime(26 + rpm01 * 44, t, 0.08);
      ctx._filter.frequency.setTargetAtTime(320 + rpm01 * 780, t, 0.1);
      engineGain.gain.setTargetAtTime(rpm01 * 0.13, t, 0.09);
      windGain.gain.setTargetAtTime(Math.min(0.11, speed01 * speed01 * 0.16), t, 0.15);
    },
    ring() {
      blip(1318, 0, 0.16);
      blip(1760, 0.07, 0.22);
    },
    drop() {
      blip(520, 0, 0.2, 'triangle', 0.14);
      blip(233, 0.09, 0.3, 'triangle', 0.12);
    },
    thud(strength) {
      if (!ctx) return;
      blip(64, 0, 0.28, 'sine', Math.min(0.5, 0.2 + strength * 0.3));
    },
    success() {
      blip(659, 0, 0.18);
      blip(784, 0.11, 0.18);
      blip(880, 0.22, 0.2);
      blip(1318, 0.33, 0.34);
    },
    fail() {
      blip(392, 0, 0.22, 'triangle', 0.14);
      blip(311, 0.14, 0.3, 'triangle', 0.14);
      blip(233, 0.3, 0.42, 'triangle', 0.12);
    },
  };
}
