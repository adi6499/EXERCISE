/* ------------------------------------------------------------------
 * Calm soundscapes, synthesised live with the Web Audio API.
 * No audio files, nothing downloaded — works offline.
 *
 * "Slow Drift" follows the published recipe of the 2011 "Weightless"
 * study (original music, same ideas): a pulse that slows from 60 to
 * 50 beats per minute over 8 minutes, long sustained chords, a low
 * hum, soft whooshes and chimes that never form a repeating melody.
 * ------------------------------------------------------------------ */
import type { SoundId } from '../data/sounds';
import { getAudioContext } from './device';

export const DRIFT_START_BPM = 60;
export const DRIFT_END_BPM = 50;
export const DRIFT_SLOW_SECONDS = 480;

/** Tempo of Slow Drift `t` seconds after it starts. */
export function driftBpm(t: number): number {
  const p = Math.min(1, Math.max(0, t) / DRIFT_SLOW_SECONDS);
  return DRIFT_START_BPM - (DRIFT_START_BPM - DRIFT_END_BPM) * p;
}

/** Warm, unresolved chords in D (maj9 · m9 · maj9 · 6/9) — they float rather than "go" anywhere. */
const CHORDS = [
  [146.83, 185.0, 220.0, 277.18, 329.63],
  [123.47, 146.83, 185.0, 220.0, 277.18],
  [98.0, 123.47, 146.83, 185.0, 220.0],
  [110.0, 164.81, 246.94, 277.18, 329.63],
];
/** High pentatonic notes for chimes — any order sounds peaceful, so there is no melody to follow. */
const CHIMES = [587.33, 659.25, 739.99, 880.0, 987.77, 1174.66];

/** Per-sound loudness trim so every soundscape plays at about the same level. */
const TRIM: Record<SoundId, number> = { drift: 1, ocean: 1.5, rain: 1.45, brown: 0.58, theta: 1.05 };

type NoiseKind = 'white' | 'pink' | 'brown';
const noiseCache = new WeakMap<BaseAudioContext, Partial<Record<NoiseKind, AudioBuffer>>>();

function noise(c: BaseAudioContext, kind: NoiseKind, seconds = 9): AudioBuffer {
  const cache = noiseCache.get(c) ?? {};
  const hit = cache[kind];
  if (hit) return hit;
  const len = Math.floor(c.sampleRate * seconds);
  const buf = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === 'white') d[i] = w * 0.5;
      else if (kind === 'pink') {
        // Paul Kellet's refined pink-noise filter
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856;
        b4 = 0.55 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.016898;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
        b6 = w * 0.115926;
      } else {
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.5;
      }
    }
    // cross-fade the ends so the loop has no click
    const fade = Math.floor(c.sampleRate * 0.25);
    for (let i = 0; i < fade; i++) {
      const g = i / fade;
      d[i] = d[i] * g + d[len - fade + i] * (1 - g);
    }
  }
  const trimmed = c.createBuffer(2, len - Math.floor(c.sampleRate * 0.25), c.sampleRate);
  for (let ch = 0; ch < 2; ch++) trimmed.copyToChannel(buf.getChannelData(ch).subarray(0, trimmed.length), ch);
  cache[kind] = trimmed;
  noiseCache.set(c, cache);
  return trimmed;
}

function impulse(c: BaseAudioContext, seconds = 5, decay = 2.6): AudioBuffer {
  const len = Math.floor(c.sampleRate * seconds);
  const buf = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
  }
  return buf;
}

export class Soundscape {
  readonly id: SoundId;
  private c: AudioContext;
  private master: GainNode;
  private bus: GainNode;
  private live = new Set<AudioScheduledSourceNode>();
  private timer = 0;
  private t0 = 0;
  private nextBeat = 0;
  private beatIndex = 0;
  private nextChime = 0;
  private lastChime = -1;
  private nextWave = 0;
  private cycleStarts: { at: number; len: number }[] = [];
  private stopped = false;
  private volume = 0.8;
  private nodes: Record<string, AudioNode> = {};
  private analyser: AnalyserNode | null = null;

  private constructor(id: SoundId, c: AudioContext) {
    this.id = id;
    this.c = c;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 3;
    comp.attack.value = 0.02;
    comp.release.value = 0.4;
    comp.connect(c.destination);
    this.master = c.createGain();
    this.master.gain.value = 0;
    this.master.connect(comp);
    try {
      this.analyser = c.createAnalyser();
      this.analyser.fftSize = 1024;
      comp.connect(this.analyser);
    } catch {
      this.analyser = null;
    }
    // dry + reverb bus
    this.bus = c.createGain();
    const dry = c.createGain();
    dry.gain.value = 0.75;
    const wet = c.createGain();
    wet.gain.value = id === 'drift' ? 0.6 : 0.25;
    const verb = c.createConvolver();
    verb.buffer = impulse(c, id === 'drift' ? 5.5 : 3);
    this.bus.connect(dry).connect(this.master);
    this.bus.connect(verb).connect(wet).connect(this.master);
  }

  /** Create and start a soundscape. Call from a tap (needed to unlock audio on iPhone). */
  static start(id: SoundId, volume = 0.8): Soundscape | null {
    const c = getAudioContext();
    if (!c) return null;
    if (c.state === 'suspended') void c.resume();
    const s = new Soundscape(id, c);
    s.volume = volume;
    s.begin();
    return s;
  }

  private track<T extends AudioScheduledSourceNode>(n: T): T {
    this.live.add(n);
    n.addEventListener('ended', () => this.live.delete(n));
    return n;
  }

  private loop(kind: NoiseKind): AudioBufferSourceNode {
    const src = this.track(this.c.createBufferSource());
    src.buffer = noise(this.c, kind);
    src.loop = true;
    // start at a random point so two layers never line up
    src.start(this.c.currentTime, Math.random() * (src.buffer.duration - 1));
    return src;
  }

  private filter(type: BiquadFilterType, freq: number, q = 0.7): BiquadFilterNode {
    const f = this.c.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    return f;
  }

  private gain(v: number): GainNode {
    const g = this.c.createGain();
    g.gain.value = v;
    return g;
  }

  private begin() {
    const c = this.c;
    const now = c.currentTime;
    this.t0 = now + 0.05;
    this.nextBeat = this.t0;
    this.nextChime = this.t0 + 6;
    this.nextWave = this.t0;

    switch (this.id) {
      case 'drift': {
        // low hum that slowly breathes
        const hum = this.gain(0.0);
        hum.connect(this.bus);
        for (const [f, g] of [
          [73.42, 0.06],
          [110.0, 0.035],
          [146.83, 0.025],
        ] as const) {
          const o = this.track(c.createOscillator());
          o.type = 'sine';
          o.frequency.value = f;
          const og = this.gain(g);
          o.connect(og).connect(hum);
          o.start(now);
        }
        hum.gain.setValueAtTime(0, now);
        hum.gain.linearRampToValueAtTime(1, now + 6);
        const lfo = this.track(c.createOscillator());
        lfo.frequency.value = 0.045;
        const lfoAmt = this.gain(0.25);
        lfo.connect(lfoAmt).connect(hum.gain);
        lfo.start(now);
        const pad = this.filter('lowpass', 1100, 0.3);
        pad.connect(this.bus);
        this.nodes.pad = pad;
        break;
      }
      case 'ocean': {
        const waves = this.gain(0.2);
        this.loop('brown').connect(this.filter('lowpass', 480)).connect(waves).connect(this.master);
        const foam = this.gain(0.02);
        this.loop('pink').connect(this.filter('highpass', 1400)).connect(this.filter('lowpass', 6000)).connect(foam).connect(this.bus);
        this.nodes.waves = waves;
        this.nodes.foam = foam;
        break;
      }
      case 'rain': {
        const rain = this.gain(0.42);
        this.loop('pink').connect(this.filter('highpass', 650)).connect(this.filter('lowpass', 7500)).connect(rain).connect(this.bus);
        const rumble = this.gain(0.28);
        this.loop('brown').connect(this.filter('lowpass', 170)).connect(rumble).connect(this.master);
        const lfo = this.track(c.createOscillator());
        lfo.frequency.value = 0.06;
        const amt = this.gain(0.06);
        lfo.connect(amt).connect(rain.gain);
        lfo.start(now);
        break;
      }
      case 'brown': {
        this.loop('brown').connect(this.filter('lowpass', 650)).connect(this.gain(0.8)).connect(this.master);
        break;
      }
      case 'theta': {
        // 196 Hz left, 202 Hz right → a 6 Hz binaural beat (theta)
        const merger = c.createChannelMerger(2);
        merger.connect(this.master);
        for (const [f, ch] of [
          [196, 0],
          [202, 1],
        ] as const) {
          const o = this.track(c.createOscillator());
          o.type = 'sine';
          o.frequency.value = f;
          o.connect(this.gain(0.1)).connect(merger, 0, ch);
          o.start(now);
        }
        const pad = this.filter('lowpass', 700, 0.3);
        pad.connect(this.bus);
        for (const f of [98.0, 146.83, 220.0]) {
          const o = this.track(c.createOscillator());
          o.type = 'triangle';
          o.frequency.value = f;
          o.connect(this.gain(0.022)).connect(pad);
          o.start(now);
        }
        this.loop('pink').connect(this.filter('lowpass', 1800)).connect(this.gain(0.05)).connect(this.master);
        break;
      }
    }

    // fade in
    this.master.gain.setValueAtTime(0, now);
    this.master.gain.linearRampToValueAtTime(this.volume * TRIM[this.id], now + 4);

    this.schedule();
    // schedule well ahead so it keeps flowing even if the browser slows timers in the background
    this.timer = window.setInterval(() => this.schedule(), 500);
  }

  private schedule() {
    if (this.stopped) return;
    const until = this.c.currentTime + 12;
    if (this.id === 'drift') this.scheduleDrift(until);
    else if (this.id === 'ocean') this.scheduleWaves(until);
    else this.scheduleBreathCycles(until, 10);
  }

  /* ---------- Slow Drift ---------- */
  private scheduleDrift(until: number) {
    while (this.nextBeat < until) {
      const t = this.nextBeat;
      const beat = 60 / driftBpm(t - this.t0);
      this.pulse(t);
      if (this.beatIndex % 8 === 0) {
        this.cycleStarts.push({ at: t, len: beat * 8 });
        if (this.cycleStarts.length > 8) this.cycleStarts.shift();
        this.chord(t, CHORDS[(this.beatIndex / 8) % CHORDS.length], beat * 8);
        this.whoosh(t, beat * 8);
      }
      this.beatIndex++;
      this.nextBeat += beat;
    }
    while (this.nextChime < until) {
      this.chime(this.nextChime);
      this.nextChime += (60 / driftBpm(this.nextChime - this.t0)) * (3 + Math.random() * 7);
    }
  }

  private pulse(t: number) {
    // a soft, low "heartbeat" — felt more than heard
    const c = this.c;
    const o = this.track(c.createOscillator());
    o.type = 'sine';
    o.frequency.setValueAtTime(68, t);
    o.frequency.exponentialRampToValueAtTime(46, t + 0.45);
    const g = this.gain(0);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.11, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.85);
    o.connect(g).connect(this.filter('lowpass', 220)).connect(this.master);
    o.start(t);
    o.stop(t + 0.9);
  }

  private chord(t: number, freqs: number[], dur: number) {
    const c = this.c;
    const pad = this.nodes.pad;
    const end = t + dur + 5;
    for (const f of freqs) {
      for (const detune of [-5, 5]) {
        const o = this.track(c.createOscillator());
        o.type = 'triangle';
        o.frequency.value = f;
        o.detune.value = detune;
        const g = this.gain(0);
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(0.022, t + 3.5);
        g.gain.setValueAtTime(0.022, t + dur);
        g.gain.linearRampToValueAtTime(0, end);
        o.connect(g).connect(pad);
        o.start(t);
        o.stop(end + 0.1);
      }
    }
  }

  private whoosh(t: number, dur: number) {
    // a slow "breath" of air through a sweeping filter
    const c = this.c;
    const src = this.track(c.createBufferSource());
    src.buffer = noise(c, 'pink');
    const bp = this.filter('bandpass', 350, 0.9);
    bp.frequency.setValueAtTime(350, t);
    bp.frequency.linearRampToValueAtTime(1100, t + dur * 0.45);
    bp.frequency.linearRampToValueAtTime(320, t + dur);
    const g = this.gain(0);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.07, t + dur * 0.45);
    g.gain.linearRampToValueAtTime(0, t + dur);
    src.connect(bp).connect(g).connect(this.bus);
    src.start(t, Math.random() * 3);
    src.stop(t + dur + 0.1);
  }

  private chime(t: number) {
    const c = this.c;
    let i = Math.floor(Math.random() * CHIMES.length);
    if (i === this.lastChime) i = (i + 2) % CHIMES.length;
    this.lastChime = i;
    const f = CHIMES[i];
    const out = this.gain(1);
    if (typeof c.createStereoPanner === 'function') {
      const p = c.createStereoPanner();
      p.pan.value = Math.random() * 1.2 - 0.6;
      out.connect(p).connect(this.bus);
    } else out.connect(this.bus);
    for (const [m, a] of [
      [1, 1],
      [2.0, 0.28],
      [3.01, 0.1],
    ] as const) {
      const o = this.track(c.createOscillator());
      o.type = 'sine';
      o.frequency.value = f * m;
      const g = this.gain(0);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.02 * a, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 5.5);
      o.connect(g).connect(out);
      o.start(t);
      o.stop(t + 5.6);
    }
  }

  /* ---------- Ocean ---------- */
  private scheduleWaves(until: number) {
    const waves = this.nodes.waves as GainNode;
    const foam = this.nodes.foam as GainNode;
    while (this.nextWave < until) {
      const t = this.nextWave;
      const dur = 6 + Math.random() * 6;
      const peak = 0.45 + Math.random() * 0.35;
      waves.gain.setValueAtTime(0.16, t);
      waves.gain.linearRampToValueAtTime(peak, t + dur * 0.42);
      waves.gain.linearRampToValueAtTime(0.14, t + dur);
      foam.gain.setValueAtTime(0.015, t);
      foam.gain.linearRampToValueAtTime(0.13 * peak, t + dur * 0.5);
      foam.gain.linearRampToValueAtTime(0.012, t + dur);
      this.cycleStarts.push({ at: t, len: dur });
      if (this.cycleStarts.length > 8) this.cycleStarts.shift();
      this.nextWave = t + dur;
    }
  }

  private scheduleBreathCycles(until: number, len: number) {
    while (this.nextWave < until) {
      this.cycleStarts.push({ at: this.nextWave, len });
      if (this.cycleStarts.length > 8) this.cycleStarts.shift();
      this.nextWave += len;
    }
  }

  /* ---------- controls ---------- */

  /** 0..1 position in the current slow "breath" of the sound (for the on-screen circle). */
  phase(): number {
    const now = this.c.currentTime;
    let cur = this.cycleStarts[0];
    for (const cs of this.cycleStarts) if (cs.at <= now) cur = cs;
    if (!cur) return 0;
    return Math.min(1, Math.max(0, (now - cur.at) / cur.len));
  }

  /** Seconds of sound played (pauses excluded). */
  elapsed(): number {
    return Math.max(0, this.c.currentTime - this.t0);
  }

  /** Loudness right now, 0..1 (RMS of the output). */
  level(): number {
    if (!this.analyser) return 0;
    const d = new Float32Array(this.analyser.fftSize);
    this.analyser.getFloatTimeDomainData(d);
    let sum = 0;
    for (let i = 0; i < d.length; i++) sum += d[i] * d[i];
    return Math.sqrt(sum / d.length);
  }

  /** Current tempo (Slow Drift only). */
  bpm(): number | undefined {
    return this.id === 'drift' ? driftBpm(this.elapsed()) : undefined;
  }

  setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.c.state !== 'running') return;
    this.master.gain.cancelScheduledValues(this.c.currentTime);
    this.master.gain.setTargetAtTime(this.volume * TRIM[this.id], this.c.currentTime, 0.08);
  }

  async pause(): Promise<void> {
    const t = this.c.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setValueAtTime(this.master.gain.value, t);
    this.master.gain.linearRampToValueAtTime(0, t + 0.6);
    await new Promise((r) => window.setTimeout(r, 650));
    try {
      await this.c.suspend();
    } catch {
      /* ignore */
    }
  }

  async resume(): Promise<void> {
    try {
      await this.c.resume();
    } catch {
      /* ignore */
    }
    const t = this.c.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setValueAtTime(0, t);
    this.master.gain.linearRampToValueAtTime(this.volume * TRIM[this.id], t + 1.5);
  }

  /** Fade out gently, then release everything. */
  async stop(fadeSeconds = 4): Promise<void> {
    if (this.stopped) return;
    this.stopped = true;
    window.clearInterval(this.timer);
    try {
      if (this.c.state === 'suspended') await this.c.resume();
    } catch {
      /* ignore */
    }
    const t = this.c.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setValueAtTime(this.master.gain.value, t);
    this.master.gain.linearRampToValueAtTime(0, t + fadeSeconds);
    await new Promise((r) => window.setTimeout(r, fadeSeconds * 1000 + 120));
    for (const n of this.live) {
      try {
        n.stop();
      } catch {
        /* already stopped */
      }
    }
    this.live.clear();
    try {
      this.master.disconnect();
    } catch {
      /* ignore */
    }
  }

  /** Immediate stop (leaving the screen). */
  kill() {
    void this.stop(0.25);
  }
}
