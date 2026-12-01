import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { CircleCheck, MessageCircle, MessageCircleOff, Pause, Play, Volume2, VolumeX, X } from 'lucide-react';
import { GROUNDING_STEPS, getProgram, getTechnique, stepsSeconds, type BreathPhase, type BreathTechnique, type GuidedStep } from '../data/mind';
import type { MindKind, MoodValue } from '../data/types';
import { circleScale, cyclesFor, cycleSeconds, phaseAt, calmStreak } from '../engine/mind';
import { saveMindSession, updateMindSession, updateSettings } from '../db/repo';
import { useMindSessions, useSettings } from '../hooks/data';
import { bell, canSpeak, glide, keepScreenOn, primeAudio, speak, stopSpeaking, vibrate } from '../lib/device';
import { clock, todayKey, toKey } from '../lib/dates';
import { Button, IconButton, Sheet, TONE_VAR, cx, type Tone } from '../components/ui';
import { MoodPicker, moodLabel } from '../components/MoodPicker';
import { StatusLayer } from '../components/Layout';

type Segment =
  | { kind: 'breath'; tech: BreathTechnique; cycles: number; seconds: number }
  | { kind: 'timer'; seconds: number; interval: number }
  | { kind: 'steps'; steps: GuidedStep[]; seconds: number }
  | { kind: 'grounding'; seconds: number };

interface Plan {
  id: string;
  title: string;
  kind: MindKind;
  tone: Tone;
  segments: Segment[];
  total: number;
}

export function buildPlan(id: string, minutes: number, interval = 0): Plan | null {
  const tech = getTechnique(id);
  if (tech) {
    const cycles = cyclesFor(tech, minutes);
    const seconds = cycles * cycleSeconds(tech);
    return { id, title: tech.name, kind: 'breathing', tone: tech.tone, segments: [{ kind: 'breath', tech, cycles, seconds }], total: seconds };
  }
  const p = getProgram(id);
  if (!p) return null;
  const segments: Segment[] = [];
  if (p.kind === 'meditation') segments.push({ kind: 'timer', seconds: Math.max(1, minutes) * 60, interval: interval * 60 });
  if (p.breathFirst) {
    const t = getTechnique(p.breathFirst.techniqueId)!;
    const cycles = cyclesFor(t, p.breathFirst.minutes);
    segments.push({ kind: 'breath', tech: t, cycles, seconds: cycles * cycleSeconds(t) });
  }
  if (p.steps) segments.push({ kind: 'steps', steps: p.steps, seconds: stepsSeconds(p.steps) });
  if (p.kind === 'grounding') segments.push({ kind: 'grounding', seconds: Infinity });
  const total = segments.reduce((s, x) => s + (Number.isFinite(x.seconds) ? x.seconds : 0), 0);
  return { id, title: p.title, kind: p.kind, tone: p.tone, segments, total };
}

function locate(plan: Plan, t: number): { index: number; segT: number } {
  let acc = 0;
  for (let i = 0; i < plan.segments.length; i++) {
    const len = plan.segments[i].seconds;
    if (t < acc + len || i === plan.segments.length - 1) return { index: i, segT: t - acc };
    acc += len;
  }
  return { index: 0, segT: t };
}

const spoken = (p: BreathPhase) => p.label.replace(' · ', ', through the ').replace('Sip in more', 'Sip in a little more');

/** Each visit (including "Again") gets a fresh session. */
export default function CalmRoute() {
  const loc = useLocation();
  return <Calm key={loc.key} />;
}

function Calm() {
  const { id = '' } = useParams();
  const [params] = useSearchParams();
  const minutes = Math.max(1, Math.min(60, Number(params.get('min')) || 0)) || undefined;
  const interval = Number(params.get('interval')) || 0;
  const moodBefore = (Number(params.get('mood')) || undefined) as MoodValue | undefined;
  const settings = useSettings();
  const sessions = useMindSessions();
  const navigate = useNavigate();
  const location = useLocation();

  const plan = useMemo(() => {
    const t = getTechnique(id);
    const p = getProgram(id);
    return buildPlan(id, minutes ?? t?.defaultMinutes ?? p?.defaultMinutes ?? 5, interval);
  }, [id, minutes, interval]);

  const [phase, setPhase] = useState<'ready' | 'run' | 'done'>('ready');
  const [lead, setLead] = useState(3);
  const [paused, setPaused] = useState(false);
  const [endOpen, setEndOpen] = useState(false);
  const [label, setLabel] = useState<{ big: string; hint?: string; sub?: string; segIndex: number; step?: number; cue?: GuidedStep['cue'] }>({ big: 'Get ready', segIndex: 0 });
  const [ground, setGround] = useState({ step: 0, filled: 0 });
  const [saved, setSaved] = useState<{ id: number; seconds: number; cycles: number } | null>(null);
  const [after, setAfter] = useState<MoodValue | undefined>();

  const elapsed = useRef(0);
  const lastKey = useRef('');
  const lastBell = useRef('');
  const circle = useRef<HTMLDivElement>(null);
  const countdown = useRef<HTMLSpanElement>(null);
  const remainingRef = useRef<HTMLSpanElement>(null);
  const stepBar = useRef<HTMLDivElement>(null);
  const startedAt = useRef(Date.now());

  const sound = settings?.sound ?? true;
  const voice = !!settings?.voice && canSpeak();
  const buzz = settings?.vibration ?? true;
  const opts = useRef({ sound, voice, buzz });
  opts.current = { sound, voice, buzz };

  // keep the screen awake; stop any voice when leaving
  useEffect(() => {
    if (settings?.keepAwake !== false) keepScreenOn(true);
    return () => {
      keepScreenOn(false);
      stopSpeaking();
    };
  }, [settings?.keepAwake]);

  // 3-2-1 lead-in
  useEffect(() => {
    if (phase !== 'ready' || !plan) return;
    if (lead === 3 && plan.kind === 'meditation' && opts.current.sound) bell(432, 4);
    if (lead === 3 && opts.current.voice) speak(plan.kind === 'grounding' ? "Let's begin" : 'Get comfortable. We begin in three');
    if (lead <= 0) {
      startedAt.current = Date.now();
      setPhase('run');
      return;
    }
    const t = window.setTimeout(() => setLead((l) => l - 1), 1000);
    return () => window.clearTimeout(t);
  }, [lead, phase, plan]);

  const finish = useCallback(
    async (completed: boolean) => {
      if (!plan) return;
      setPhase('done');
      stopSpeaking();
      if (opts.current.sound) bell(432, 4.5);
      if (opts.current.buzz) vibrate([60, 80, 60]);
      const seconds = Math.round(elapsed.current);
      let cycles = 0;
      let acc = 0;
      for (const s of plan.segments) {
        if (s.kind === 'breath') cycles += Math.min(s.cycles, Math.floor(Math.max(0, elapsed.current - acc) / cycleSeconds(s.tech)));
        acc += Number.isFinite(s.seconds) ? s.seconds : 0;
      }
      if (seconds < 20 && !completed) return;
      try {
        const sid = await saveMindSession({
          date: toKey(new Date(startedAt.current)),
          startedAt: startedAt.current,
          durationSec: seconds,
          kind: plan.kind,
          programId: plan.id,
          title: plan.title,
          completed,
          cycles: cycles || undefined,
          moodBefore,
        });
        setSaved({ id: sid, seconds, cycles });
      } catch {
        /* the session still ends; nothing else to do */
      }
    },
    [plan, moodBefore],
  );

  // the clock: advances only while running and not paused
  useEffect(() => {
    if (phase !== 'run' || paused || !plan) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      elapsed.current += dt;
      const t = elapsed.current;
      if (Number.isFinite(plan.total) && plan.total > 0 && t >= plan.total && plan.segments[plan.segments.length - 1].kind !== 'grounding') {
        void finish(true);
        return;
      }
      const { index, segT } = locate(plan, t);
      const seg = plan.segments[index];
      if (remainingRef.current && plan.total) remainingRef.current.textContent = `${clock(Math.max(0, plan.total - t))} left`;

      if (seg.kind === 'breath') {
        const st = phaseAt(seg.tech, segT, seg.cycles);
        const scale = circleScale(seg.tech, st);
        if (circle.current) circle.current.style.transform = `scale(${scale.toFixed(4)})`;
        if (countdown.current) countdown.current.textContent = String(Math.max(1, Math.ceil(st.remaining)));
        const key = `${index}:${st.cycle}:${st.index}`;
        if (key !== lastKey.current) {
          lastKey.current = key;
          cue(st.phase);
          setLabel({ big: st.phase.label, hint: st.phase.hint, sub: `Breath ${st.cycle + 1} of ${seg.cycles}`, segIndex: index });
        }
      } else if (seg.kind === 'timer') {
        const scale = 0.62 + 0.1 * Math.sin((2 * Math.PI * segT) / 10);
        if (circle.current) circle.current.style.transform = `scale(${scale.toFixed(4)})`;
        if (countdown.current) countdown.current.textContent = clock(Math.max(0, seg.seconds - segT));
        const key = `${index}:timer`;
        if (key !== lastKey.current) {
          lastKey.current = key;
          setLabel({ big: 'Rest in the breath', hint: 'When your mind wanders, gently come back', segIndex: index });
        }
        if (seg.interval > 0) {
          const n = Math.floor(segT / seg.interval);
          const bk = `${index}:bell:${n}`;
          if (n > 0 && bk !== lastBell.current) {
            lastBell.current = bk;
            if (opts.current.sound) bell(528, 3, 0.1);
          }
        }
      } else if (seg.kind === 'steps') {
        let acc = 0;
        let i = 0;
        for (; i < seg.steps.length - 1; i++) {
          if (segT < acc + seg.steps[i].seconds) break;
          acc += seg.steps[i].seconds;
        }
        const step = seg.steps[i];
        const within = segT - acc;
        if (stepBar.current) stepBar.current.style.width = `${Math.min(100, (within / step.seconds) * 100)}%`;
        if (circle.current) {
          const s = step.cue === 'tense' ? 0.78 : step.cue === 'release' ? 0.5 + 0.08 * Math.cos(within / 2) : 0.6 + 0.06 * Math.sin((2 * Math.PI * segT) / 10);
          circle.current.style.transform = `scale(${s.toFixed(4)})`;
        }
        const key = `${index}:step:${i}`;
        if (key !== lastKey.current) {
          lastKey.current = key;
          if (opts.current.sound) bell(step.cue === 'tense' ? 392 : 528, 2.2, 0.08);
          if (opts.current.buzz) vibrate(step.cue === 'tense' ? [30, 40, 30] : 20);
          if (opts.current.voice) speak(step.text, 0.88);
          setLabel({ big: step.text, segIndex: index, step: i, cue: step.cue, sub: `${i + 1} of ${seg.steps.length}` });
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, paused, plan]);

  function cue(p: BreathPhase) {
    const o = opts.current;
    const ms = p.seconds * 1000;
    if (o.sound) {
      if (p.type === 'in') glide(220, 330, ms * 0.95);
      else if (p.type === 'top-up') glide(330, 392, ms * 0.9);
      else if (p.type === 'out') glide(330, 196, ms * 0.95);
    }
    if (o.buzz) vibrate(p.type === 'in' ? 25 : p.type === 'out' ? [12, 50, 12] : 8);
    if (o.voice) speak(spoken(p), 0.85);
  }

  const togglePause = () => {
    primeAudio();
    setPaused((p) => {
      if (!p) stopSpeaking();
      return !p;
    });
  };

  const tapGround = () => {
    const step = GROUNDING_STEPS[ground.step];
    if (!step) return;
    primeAudio();
    const filled = ground.filled + 1;
    if (opts.current.sound) glide(440 + filled * 40, 520 + filled * 40, 220, 0.06);
    if (opts.current.buzz) vibrate(15);
    if (filled >= step.count) {
      if (ground.step >= GROUNDING_STEPS.length - 1) {
        setGround({ step: ground.step, filled });
        window.setTimeout(() => void finish(true), 500);
      } else {
        setGround({ step: ground.step, filled });
        window.setTimeout(() => {
          setGround({ step: ground.step + 1, filled: 0 });
          if (opts.current.voice) speak(GROUNDING_STEPS[ground.step + 1].prompt);
          if (opts.current.sound) bell(528, 2, 0.08);
        }, 650);
      }
    } else setGround({ step: ground.step, filled });
  };

  useEffect(() => {
    if (phase === 'run' && plan?.kind === 'grounding' && opts.current.voice) speak(GROUNDING_STEPS[0].prompt);
  }, [phase, plan?.kind]);

  if (!plan) {
    return (
      <div className="grid min-h-dvh place-items-center p-6 text-center">
        <div>
          <p className="t-title3">Session not found</p>
          <Button className="mt-4" onClick={() => navigate('/mind', { replace: true })}>
            Back to Mind
          </Button>
        </div>
      </div>
    );
  }

  const tone = TONE_VAR[plan.tone];
  const seg = plan.segments[label.segIndex] ?? plan.segments[0];
  const exit = () => {
    if (phase === 'done' || elapsed.current < 20) navigate(-1);
    else {
      setPaused(true);
      setEndOpen(true);
    }
  };

  /* ---------------- completion ---------------- */
  if (phase === 'done') {
    const streak = sessions ? calmStreak(sessions, todayKey()) : 0;
    const mins = saved ? Math.max(1, Math.round(saved.seconds / 60)) : 0;
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center px-6 pb-safe pt-safe text-center">
        <div className="animate-pop w-full max-w-sm">
          <div className="mx-auto mb-4 grid size-20 place-items-center rounded-full" style={{ background: `color-mix(in srgb, ${tone} 18%, transparent)` }}>
            <CircleCheck className="size-10" style={{ color: tone }} aria-hidden />
          </div>
          <p className="t-foot font-semibold uppercase text-ink2">Well done</p>
          <h1 className="t-title1">{plan.title}</h1>
          <p className="t-callout mt-1 text-ink2">
            {saved ? `${mins} mindful minute${mins === 1 ? '' : 's'}` : 'Session ended'}
            {saved?.cycles ? ` · ${saved.cycles} breaths` : ''}
            {streak > 1 ? ` · ${streak}-day calm streak` : ''}
          </p>
          {saved && (
            <div className="mt-8 rounded-[18px] bg-card p-4">
              <p className="t-headline mb-3">How do you feel now?</p>
              <MoodPicker
                value={after}
                onChange={(v) => {
                  setAfter(v);
                  void updateMindSession(saved.id, { moodAfter: v });
                }}
              />
              {after && moodBefore && (
                <p className="t-sub mt-1 text-ink2">
                  {after > moodBefore ? `Lighter than before — ${moodLabel(moodBefore).toLowerCase()} → ${moodLabel(after).toLowerCase()}.` : after === moodBefore ? 'About the same — that is fine. Calm builds with practice.' : 'Thanks for checking in. Be gentle with yourself today.'}
                </p>
              )}
            </div>
          )}
          <div className="mt-6 flex gap-2">
            <Button variant="secondary" size="lg" block onClick={() => navigate(`${location.pathname}${location.search}`, { replace: true })}>
              Again
            </Button>
            <Button size="lg" block onClick={() => navigate('/mind', { replace: true })}>
              Done
            </Button>
          </div>
        </div>
        <StatusLayer />
      </div>
    );
  }

  /* ---------------- running ---------------- */
  const g = GROUNDING_STEPS[ground.step];
  const showCircle = seg.kind !== 'grounding';
  const cueTone = label.cue === 'tense' ? 'var(--orange)' : tone;

  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <header className="pt-safe">
        <div className="px-safe mx-auto flex h-14 max-w-3xl items-center gap-2 sm:px-6">
          <IconButton label="End session" tone="filled" className="size-10" onClick={exit}>
            <X className="size-5" strokeWidth={2.6} />
          </IconButton>
          <div className="min-w-0 flex-1 text-center">
            <p className="t-headline truncate">{plan.title}</p>
            <p className="t-cap tabular text-ink2">
              <span ref={remainingRef}>{plan.kind === 'grounding' ? 'At your own pace' : `${clock(plan.total)} left`}</span>
            </p>
          </div>
          {canSpeak() && (
            <IconButton label={voice ? 'Turn voice guidance off' : 'Turn voice guidance on'} tone="filled" className={cx('size-10', voice && 'bg-accent-soft text-accent')} onClick={() => void updateSettings({ voice: !settings?.voice })}>
              {voice ? <MessageCircle className="size-[18px]" /> : <MessageCircleOff className="size-[18px]" />}
            </IconButton>
          )}
          <IconButton label={sound ? 'Mute sounds' : 'Turn sounds on'} tone="filled" className={cx('size-10', sound && 'bg-accent-soft text-accent')} onClick={() => void updateSettings({ sound: !sound })}>
            {sound ? <Volume2 className="size-[18px]" /> : <VolumeX className="size-[18px]" />}
          </IconButton>
        </div>
      </header>

      <main className="px-safe mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center gap-6 py-4 sm:px-6 short:flex-row short:gap-10">
        {showCircle && (
          <div className="relative grid aspect-square w-[min(78vw,46dvh,400px)] place-items-center short:w-[min(42vw,64dvh)]" aria-hidden>
            {/* outer guide ring = full breath */}
            <div className="absolute inset-0 rounded-full border-2" style={{ borderColor: `color-mix(in srgb, ${tone} 28%, transparent)` }} />
            <div
              ref={circle}
              className="absolute inset-0 rounded-full will-change-transform"
              style={{ transform: `scale(${0.42})`, background: `color-mix(in srgb, ${cueTone} 22%, transparent)`, transition: phase === 'ready' ? 'transform 0.6s ease' : undefined }}
            >
              <div className="absolute inset-[14%] rounded-full" style={{ background: `color-mix(in srgb, ${cueTone} 38%, transparent)` }} />
              <div className="absolute inset-[30%] rounded-full" style={{ background: `color-mix(in srgb, ${cueTone} 70%, transparent)` }} />
            </div>
            <span ref={countdown} className={cx('tabular relative font-semibold text-white', seg.kind === 'timer' ? 'text-[34px]' : 'text-[40px]', phase === 'ready' && 'opacity-0', seg.kind === 'steps' && 'opacity-0')}>
              {seg.kind === 'timer' ? clock(seg.seconds) : ''}
            </span>
          </div>
        )}

        <div className={cx('w-full max-w-md text-center', !showCircle && 'flex-1 content-center')} aria-live="polite">
          {phase === 'ready' ? (
            <>
              <p className="t-large tabular" style={{ color: tone }}>
                {lead > 0 ? lead : ''}
              </p>
              <p className="t-title3 mt-1">Get comfortable</p>
              <p className="t-sub mt-1 text-ink2">Sit or lie down, relax your shoulders.</p>
            </>
          ) : seg.kind === 'grounding' && g ? (
            <>
              <p className="t-foot font-semibold uppercase" style={{ color: TONE_VAR[g.tone] }}>
                Step {ground.step + 1} of {GROUNDING_STEPS.length} · {g.sense}
              </p>
              <p className="t-title2 mt-2">{g.prompt}</p>
              <div className="mt-8 flex flex-wrap justify-center gap-3">
                {Array.from({ length: g.count }, (_, i) => (
                  <button
                    key={`${ground.step}-${i}`}
                    type="button"
                    onClick={tapGround}
                    disabled={i < ground.filled || paused}
                    aria-label={`Noticed ${i + 1} of ${g.count}`}
                    className="press grid size-[60px] place-items-center rounded-full border-2 transition-colors duration-300"
                    style={{ borderColor: TONE_VAR[g.tone], background: i < ground.filled ? TONE_VAR[g.tone] : 'transparent' }}
                  >
                    {i < ground.filled ? <CircleCheck className="size-6 text-white" aria-hidden /> : <span className="tabular text-[17px] font-semibold" style={{ color: TONE_VAR[g.tone] }}>{i + 1}</span>}
                  </button>
                ))}
              </div>
              <p className="t-foot mt-4 text-ink3">Tap a circle each time you notice one.</p>
            </>
          ) : seg.kind === 'steps' ? (
            <>
              {label.cue && (
                <p className="t-foot font-semibold uppercase" style={{ color: label.cue === 'tense' ? 'var(--orange)' : 'var(--accent)' }}>
                  {label.cue === 'tense' ? 'Tense' : 'Release'}
                </p>
              )}
              <p key={label.step} className="t-title3 animate-enter mt-1 font-normal leading-snug">
                {label.big}
              </p>
              <div className="mx-auto mt-5 h-1 w-40 overflow-hidden rounded-full bg-card2">
                <div ref={stepBar} className="h-full rounded-full" style={{ background: cueTone, width: 0 }} />
              </div>
              <p className="t-cap mt-2 text-ink3">{label.sub}</p>
            </>
          ) : (
            <>
              <p key={label.big + label.sub} className="t-large animate-fade">
                {label.big}
              </p>
              {label.hint && <p className="t-callout mt-1 text-ink2">{label.hint}</p>}
              {label.sub && <p className="t-foot tabular mt-3 text-ink3">{label.sub}</p>}
            </>
          )}
        </div>
      </main>

      <footer className="flex flex-col items-center gap-2 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        {phase === 'run' && (
          <button
            type="button"
            onClick={togglePause}
            aria-label={paused ? 'Resume' : 'Pause'}
            className={cx('press grid size-[68px] place-items-center rounded-full', paused ? 'bg-accent text-on-accent' : 'bg-card2 text-ink')}
          >
            {paused ? <Play className="size-7 fill-current" /> : <Pause className="size-7 fill-current" />}
          </button>
        )}
        <p className="t-cap h-4 text-ink3">{paused ? 'Paused' : ''}</p>
      </footer>

      <Sheet
        open={endOpen}
        onClose={() => {
          setEndOpen(false);
          setPaused(false);
        }}
        title="End session?"
        footer={
          <div className="space-y-2">
            <Button
              block
              size="lg"
              onClick={() => {
                setEndOpen(false);
                void finish(false);
              }}
            >
              Save {Math.max(1, Math.round(elapsed.current / 60))} min and end
            </Button>
            <Button block size="lg" variant="danger" onClick={() => navigate(-1)}>
              Discard
            </Button>
            <Button
              block
              size="lg"
              variant="secondary"
              onClick={() => {
                setEndOpen(false);
                setPaused(false);
              }}
            >
              Keep going
            </Button>
          </div>
        }
      >
        <p className="t-sub text-ink2">Every calm minute counts. Saving adds it to your mindful minutes.</p>
      </Sheet>
      <StatusLayer />
    </div>
  );
}
