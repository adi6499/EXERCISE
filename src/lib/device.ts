/* Small device helpers — every one is guarded so a missing API never breaks the app. */

let audioCtx: AudioContext | null = null;

function ctx(): AudioContext | null {
  try {
    if (!audioCtx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      audioCtx = new AC();
    }
    if (audioCtx.state === 'suspended') void audioCtx.resume();
    return audioCtx;
  } catch {
    return null;
  }
}

/** Unlock audio on the first user gesture (required by iOS Safari). */
export function primeAudio(): void {
  ctx();
}

/** The shared audio context (created on first use). */
export function getAudioContext(): AudioContext | null {
  return ctx();
}

/** Soft sine "ping". */
export function beep(freq = 880, ms = 140, volume = 0.18): void {
  const c = ctx();
  if (!c) return;
  try {
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const t = c.currentTime;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
    osc.connect(gain).connect(c.destination);
    osc.start(t);
    osc.stop(t + ms / 1000 + 0.02);
  } catch {
    /* ignore */
  }
}

export function vibrate(pattern: number | number[]): void {
  try {
    if ('vibrate' in navigator) navigator.vibrate(pattern);
  } catch {
    /* ignore */
  }
}

/* ---------- Calm sounds (generated, no audio files) ---------- */

/** A soft tone that glides between two pitches — rising for breathing in, falling for breathing out. */
export function glide(from: number, to: number, ms: number, volume = 0.07): void {
  const c = ctx();
  if (!c) return;
  try {
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'sine';
    const t = c.currentTime;
    const dur = Math.max(0.2, ms / 1000);
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + dur);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + Math.min(0.6, dur / 3));
    gain.gain.setValueAtTime(volume, t + dur * 0.7);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(c.destination);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  } catch {
    /* ignore */
  }
}

/** A singing-bowl-like bell: a few sine partials with a long, gentle decay. */
export function bell(freq = 432, seconds = 3.5, volume = 0.16): void {
  const c = ctx();
  if (!c) return;
  try {
    const t = c.currentTime;
    const master = c.createGain();
    master.gain.setValueAtTime(0.0001, t);
    master.gain.exponentialRampToValueAtTime(volume, t + 0.02);
    master.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    master.connect(c.destination);
    for (const [mult, amp] of [
      [1, 1],
      [2.01, 0.35],
      [2.76, 0.18],
      [5.4, 0.06],
    ]) {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sine';
      o.frequency.value = freq * mult;
      g.gain.value = amp;
      o.connect(g).connect(master);
      o.start(t);
      o.stop(t + seconds + 0.1);
    }
  } catch {
    /* ignore */
  }
}

/* ---------- Spoken guidance (device voice, works offline on most phones) ---------- */

export function canSpeak(): boolean {
  try {
    return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
  } catch {
    return false;
  }
}

export function speak(text: string, rate = 0.9): void {
  if (!canSpeak()) return;
  try {
    const s = window.speechSynthesis;
    s.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = rate;
    u.pitch = 0.95;
    u.volume = 0.9;
    const voices = s.getVoices();
    const lang = (navigator.language || 'en').slice(0, 2);
    const voice = voices.find((v) => v.localService && v.lang.startsWith(lang)) ?? voices.find((v) => v.lang.startsWith(lang));
    if (voice) u.voice = voice;
    s.speak(u);
  } catch {
    /* ignore */
  }
}

export function stopSpeaking(): void {
  try {
    window.speechSynthesis?.cancel();
  } catch {
    /* ignore */
  }
}

/* ---------- Screen wake lock (keeps the screen on during a workout) ---------- */
let lock: WakeLockSentinel | null = null;
let wanted = false;

async function acquire(): Promise<void> {
  try {
    if (!('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
    lock = await navigator.wakeLock.request('screen');
    lock.addEventListener('release', () => {
      lock = null;
    });
  } catch {
    lock = null;
  }
}

function onVisibility(): void {
  if (wanted && document.visibilityState === 'visible' && !lock) void acquire();
}

export function keepScreenOn(on: boolean): void {
  wanted = on;
  if (on) {
    document.addEventListener('visibilitychange', onVisibility);
    void acquire();
  } else {
    document.removeEventListener('visibilitychange', onVisibility);
    try {
      void lock?.release();
    } catch {
      /* ignore */
    }
    lock = null;
  }
}

/* ---------- Platform ---------- */
export function isIOS(): boolean {
  const ua = navigator.userAgent || '';
  return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function isStandalone(): boolean {
  try {
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as unknown as { standalone?: boolean }).standalone === true
    );
  } catch {
    return false;
  }
}

/** Download a text/blob as a file without any server. */
export function downloadFile(name: string, content: string | Blob, type = 'application/json'): void {
  const blob = typeof content === 'string' ? new Blob([content], { type }) : content;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function readFileText(file: File): Promise<string> {
  if (typeof file.text === 'function') return file.text();
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result ?? ''));
    r.onerror = () => reject(r.error ?? new Error('Could not read file'));
    r.readAsText(file);
  });
}
