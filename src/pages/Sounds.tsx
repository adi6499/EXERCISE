import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { FlaskConical, Headphones, Pause, Play, Volume1, Volume2, X } from 'lucide-react';
import { SCIENCE, getSound, type SoundId } from '../data/sounds';
import { Soundscape } from '../lib/soundscape';
import { getAudioContext, keepScreenOn, primeAudio } from '../lib/device';
import { clock, toKey } from '../lib/dates';
import { saveMindSession } from '../db/repo';
import { useSettings } from '../hooks/data';
import { Button, IconButton, Segmented, Sheet, TONE_VAR, cx } from '../components/ui';
import { StatusLayer } from '../components/Layout';

const TIMERS = [0, 10, 20, 30, 60];
const VOL_KEY = 'fitmate-sound-volume';

function readVolume(): number {
  try {
    const v = Number(localStorage.getItem(VOL_KEY));
    return Number.isFinite(v) && v > 0 && v <= 1 ? v : 0.7;
  } catch {
    return 0.7;
  }
}

export default function Sounds() {
  const { id = '' } = useParams();
  const sound = getSound(id);
  const settings = useSettings();
  const navigate = useNavigate();
  const [state, setState] = useState<'idle' | 'playing' | 'paused' | 'ending' | 'ended'>('idle');
  const [minutes, setMinutes] = useState<number>(sound?.defaultMinutes ?? 10);
  const [volume, setVolume] = useState(readVolume);
  const [scienceOpen, setScienceOpen] = useState(false);
  const scape = useRef<Soundscape | null>(null);
  const circle = useRef<HTMLDivElement>(null);
  const elapsedText = useRef<HTMLSpanElement>(null);
  const bpmText = useRef<HTMLSpanElement>(null);
  const startedAt = useRef(0);
  const savedRef = useRef(false);
  const minutesRef = useRef(minutes);
  minutesRef.current = minutes;

  const save = useCallback(async (completed: boolean) => {
    const s = scape.current;
    if (!s || savedRef.current || !sound) return;
    const seconds = Math.round(s.elapsed());
    if (seconds < 60) return;
    savedRef.current = true;
    try {
      await saveMindSession({
        date: toKey(new Date(startedAt.current)),
        startedAt: startedAt.current,
        durationSec: seconds,
        kind: 'sound',
        programId: `sound-${sound.id}`,
        title: sound.name,
        completed,
      });
    } catch {
      /* nothing to do */
    }
  }, [sound]);

  const play = useCallback(() => {
    if (!sound) return;
    primeAudio();
    if (scape.current && state === 'paused') {
      void scape.current.resume();
      setState('playing');
      return;
    }
    const s = Soundscape.start(sound.id as SoundId, volume);
    if (!s) return;
    scape.current = s;
    if (import.meta.env.DEV) (window as unknown as { __fitmateSound?: Soundscape }).__fitmateSound = s; // dev-only check hook
    startedAt.current = Date.now();
    savedRef.current = false;
    setState('playing');
  }, [sound, state, volume]);

  const pause = useCallback(() => {
    if (!scape.current) return;
    void scape.current.pause();
    setState('paused');
  }, []);

  // start straight away when we arrived from a tap (audio already unlocked)
  useEffect(() => {
    if (!sound) return;
    if (getAudioContext()?.state === 'running') play();
    return () => {
      void save(false);
      scape.current?.kill();
      scape.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // keep the screen on while it plays (phones stop web audio when the screen locks)
  useEffect(() => {
    if (state !== 'playing' || settings?.keepAwake === false) return;
    keepScreenOn(true);
    return () => keepScreenOn(false);
  }, [state, settings?.keepAwake]);

  // lock-screen / headset controls where supported
  useEffect(() => {
    if (!sound || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({ title: sound.name, artist: 'FitMate · Calm', artwork: [{ src: './pwa-512x512.png', sizes: '512x512', type: 'image/png' }] });
      navigator.mediaSession.setActionHandler('play', play);
      navigator.mediaSession.setActionHandler('pause', pause);
      navigator.mediaSession.playbackState = state === 'playing' ? 'playing' : 'paused';
    } catch {
      /* not supported */
    }
  }, [sound, state, play, pause]);

  // animation + timer
  useEffect(() => {
    if (state !== 'playing' && state !== 'ending') return;
    let raf = 0;
    const tick = () => {
      const s = scape.current;
      if (s) {
        const p = s.phase();
        const breath = 0.5 - 0.5 * Math.cos(2 * Math.PI * p);
        if (circle.current) circle.current.style.transform = `scale(${(0.52 + 0.4 * breath).toFixed(4)})`;
        const el = s.elapsed();
        const total = minutesRef.current * 60;
        if (elapsedText.current) elapsedText.current.textContent = total ? `${clock(Math.max(0, total - el))} left` : clock(el);
        const bpm = s.bpm();
        if (bpmText.current && bpm) bpmText.current.textContent = `${Math.round(bpm)} beats a minute${bpm > 50.5 ? ' · slowing' : ''}`;
        if (total && el >= total && state === 'playing') {
          setState('ending');
          void save(true);
          void s.stop(8).then(() => setState('ended'));
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [state, save]);

  if (!sound) {
    return (
      <div className="grid min-h-dvh place-items-center p-6 text-center">
        <div>
          <p className="t-title3">Sound not found</p>
          <Button className="mt-4" onClick={() => navigate('/mind', { replace: true })}>
            Back to Mind
          </Button>
        </div>
      </div>
    );
  }

  const tone = TONE_VAR[sound.tone];
  const playing = state === 'playing';
  const close = () => {
    void save(false);
    scape.current?.kill();
    scape.current = null;
    const idx = (window.history.state as { idx?: number } | null)?.idx;
    if (typeof idx === 'number' && idx > 0) navigate(-1);
    else navigate('/mind', { replace: true });
  };

  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <header className="pt-safe">
        <div className="px-safe mx-auto flex h-14 max-w-3xl items-center gap-2 sm:px-6">
          <IconButton label="Close" tone="filled" className="size-10" onClick={close}>
            <X className="size-5" strokeWidth={2.6} />
          </IconButton>
          <div className="min-w-0 flex-1 text-center">
            <p className="t-headline truncate">{sound.name}</p>
            <p className="t-cap tabular text-ink2">
              <span ref={elapsedText}>{minutes ? `${clock(minutes * 60)} left` : 'Until you stop'}</span>
            </p>
          </div>
          <IconButton label="The science" tone="filled" className="size-10" onClick={() => setScienceOpen(true)}>
            <FlaskConical className="size-[18px]" />
          </IconButton>
        </div>
      </header>

      <main className="px-safe mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center gap-6 py-4 sm:px-6 short:flex-row short:gap-10">
        <button
          type="button"
          onClick={playing ? pause : play}
          aria-label={playing ? 'Pause' : 'Play'}
          className="relative grid aspect-square w-[min(74vw,44dvh,380px)] place-items-center short:w-[min(40vw,60dvh)]"
        >
          <div className="absolute inset-0 rounded-full border-2" style={{ borderColor: `color-mix(in srgb, ${tone} 25%, transparent)` }} aria-hidden />
          <div
            ref={circle}
            className={cx('absolute inset-0 rounded-full will-change-transform', !playing && 'transition-transform duration-700')}
            style={{ transform: 'scale(0.62)', background: `color-mix(in srgb, ${tone} 20%, transparent)`, opacity: playing ? 1 : 0.7 }}
            aria-hidden
          >
            <div className="absolute inset-[14%] rounded-full" style={{ background: `color-mix(in srgb, ${tone} 36%, transparent)` }} />
            <div className="absolute inset-[30%] rounded-full" style={{ background: `color-mix(in srgb, ${tone} 68%, transparent)` }} />
          </div>
          {!playing && (
            <span className="relative grid size-20 place-items-center rounded-full bg-white/90 text-black shadow-lg">
              <Play className="ml-1 size-9 fill-current" />
            </span>
          )}
        </button>

        <div className="w-full max-w-md text-center">
          <h1 className="t-title1">{sound.name}</h1>
          <p className="t-callout mt-1 text-ink2">{state === 'ended' ? 'Finished — notice how you feel.' : playing ? 'Let your breath follow the circle. Nothing else to do.' : sound.tagline}</p>
          {sound.id === 'drift' && (
            <p className="t-foot tabular mt-2" style={{ color: tone }}>
              <span ref={bpmText}>60 beats a minute · slowing</span>
            </p>
          )}
          {sound.headphones && (
            <p className="t-foot mt-2 inline-flex items-center gap-1.5 rounded-full bg-card2 px-3 py-1 text-ink2">
              <Headphones className="size-4" aria-hidden /> Use headphones
            </p>
          )}

          <div className="mt-6 space-y-4 text-left">
            <div>
              <p className="t-foot mb-1.5 px-1 font-medium text-ink2">Sleep timer</p>
              <Segmented label="Timer" value={minutes} onChange={setMinutes} options={TIMERS.map((m) => ({ value: m, label: m ? `${m} min` : 'Off' }))} />
            </div>
            <label className="flex items-center gap-3 px-1">
              <Volume1 className="size-5 shrink-0 text-ink2" aria-hidden />
              <input
                type="range"
                min={0.05}
                max={1}
                step={0.01}
                value={volume}
                aria-label="Volume"
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setVolume(v);
                  scape.current?.setVolume(v);
                  try {
                    localStorage.setItem(VOL_KEY, String(v));
                  } catch {
                    /* ignore */
                  }
                }}
                className="h-11 w-full cursor-pointer"
                style={{ accentColor: tone }}
              />
              <Volume2 className="size-5 shrink-0 text-ink2" aria-hidden />
            </label>
          </div>
        </div>
      </main>

      <footer className="flex flex-col items-center gap-2 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        {state === 'ended' ? (
          <div className="flex w-full max-w-sm gap-2 px-6">
            <Button variant="secondary" size="lg" block onClick={() => { scape.current = null; setState('idle'); play(); }}>
              Play again
            </Button>
            <Button size="lg" block onClick={() => navigate('/mind', { replace: true })}>
              Done
            </Button>
          </div>
        ) : (
          <button
            type="button"
            onClick={playing ? pause : play}
            disabled={state === 'ending'}
            aria-label={playing ? 'Pause' : 'Play'}
            className={cx('press grid size-[68px] place-items-center rounded-full', playing ? 'bg-card2 text-ink' : 'bg-accent text-on-accent')}
          >
            {playing ? <Pause className="size-7 fill-current" /> : <Play className="ml-0.5 size-7 fill-current" />}
          </button>
        )}
        <p className="t-cap max-w-xs px-6 text-center text-ink3">Keep FitMate open — phones pause web sounds when the screen locks. The screen stays on while it plays.</p>
      </footer>

      <Sheet open={scienceOpen} onClose={() => setScienceOpen(false)} title="The science">
        <div className="space-y-4">
          <div className="rounded-[14px] p-3" style={{ background: `color-mix(in srgb, ${tone} 14%, transparent)` }}>
            <p className="t-headline">{sound.name}</p>
            <p className="t-sub mt-1 text-ink2">{sound.about}</p>
          </div>
          {SCIENCE.map((s) => (
            <div key={s.title}>
              <p className="t-headline">{s.title}</p>
              <p className="t-sub mt-1 text-ink2">{s.text}</p>
            </div>
          ))}
        </div>
      </Sheet>
      <StatusLayer />
    </div>
  );
}
