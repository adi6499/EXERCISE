import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  CircleCheck,
  FastForward,
  List,
  Minus,
  Pause,
  Play,
  Plus,
  Repeat2,
  SkipForward,
  Timer,
  X,
} from 'lucide-react';
import { useActiveWorkout, useGoals, useSessions, useSettings, useTodayCheckIn } from '../hooks/data';
import { useNow } from '../hooks/app';
import { doseText, getExercise } from '../data/catalog';
import type { ActiveWorkout, Exercise, ExerciseLog, SetLog } from '../data/types';
import { alternativesFor, replaceInLog } from '../engine/workout';
import { saveActive } from '../db/repo';
import { activeSeconds, discardWorkout, finishWorkout } from '../db/workoutFlow';
import { beep, keepScreenOn, primeAudio, vibrate } from '../lib/device';
import { clock } from '../lib/dates';
import { displayWeight, storeWeight, weightUnit } from '../lib/units';
import { Figure } from '../components/Figure';
import { ExercisePicker, ExerciseThumb } from '../components/exercise';
import { Button, IconButton, PageLoading, ProgressBar, Ring, Sheet, cx } from '../components/ui';
import { StatusLayer } from '../components/Layout';

const BLOCK_LABEL = { warmup: 'Warm-up', main: 'Workout', cooldown: 'Cool-down' } as const;

const clone = (logs: ExerciseLog[]) => logs.map((l) => ({ ...l, sets: l.sets.map((s) => ({ ...s })) }));
const finished = (s: SetLog) => s.done || !!s.skipped;

/** Next set that still needs doing, after (exIndex, setIndex); wraps to earlier unfinished sets. */
function nextPosition(logs: ExerciseLog[], ex: number, set: number): { ex: number; set: number } | null {
  const order: { ex: number; set: number }[] = [];
  logs.forEach((l, i) => l.sets.forEach((_, j) => order.push({ ex: i, set: j })));
  const cur = order.findIndex((p) => p.ex === ex && p.set === set);
  for (let k = 1; k <= order.length; k++) {
    const p = order[(cur + k) % order.length];
    if (!finished(logs[p.ex].sets[p.set])) return p;
  }
  return null;
}

export default function Live() {
  const stored = useActiveWorkout();
  const settings = useSettings();
  const goals = useGoals();
  const sessions = useSessions();
  const checkIn = useTodayCheckIn();
  const navigate = useNavigate();
  const [a, setA] = useState<ActiveWorkout | null>(null);
  const [count, setCount] = useState(0);
  const [weight, setWeight] = useState<number | undefined>();
  const [showHow, setShowHow] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [replaceOpen, setReplaceOpen] = useState(false);
  const [endOpen, setEndOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const leaving = useRef(false);
  const fired = useRef('');
  const beeped = useRef('');

  // load the persisted workout once
  useEffect(() => {
    if (a || leaving.current) return;
    if (stored) setA(stored);
    else if (stored === null) navigate('/train', { replace: true });
  }, [stored, a, navigate]);

  // keep the screen on while training
  useEffect(() => {
    if (!settings?.keepAwake) return;
    keepScreenOn(true);
    return () => keepScreenOn(false);
  }, [settings?.keepAwake]);

  const commit = useCallback((next: ActiveWorkout) => {
    setA(next);
    void saveActive(next);
  }, []);

  const log = a?.logs[a.exIndex];
  const set = log?.sets[a?.setIndex ?? 0];
  const ex = getExercise(log?.exerciseId);
  const posKey = a ? `${a.exIndex}:${a.setIndex}:${a.phase}` : '';

  // reset the rep counter / weight when the set changes
  useEffect(() => {
    if (!set || !ex) return;
    setCount(set.reps ?? set.targetReps ?? ex.defaultReps ?? 10);
    setWeight(set.weight);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [a?.exIndex, a?.setIndex, log?.exerciseId]);

  const running = !!a && !a.paused && !!a.phaseEndsAt;
  const now = useNow(running ? 200 : 1000, !!a && !a.paused);
  const remainingMs = a?.phaseEndsAt ? a.phaseEndsAt - now : a?.phaseRemaining ?? 0;

  const sound = settings?.sound ?? true;
  const buzz = settings?.vibration ?? true;

  /* ---------------- transitions ---------------- */
  const finish = useCallback(
    async (state: ActiveWorkout, completed: boolean) => {
      leaving.current = true;
      setBusy(true);
      try {
        const id = await finishWorkout(state, completed);
        if (sound) beep(1046, 380, 0.22);
        if (buzz) vibrate([120, 60, 120, 60, 240]);
        navigate(`/session/${id}?new=1`, { replace: true });
      } catch {
        leaving.current = false;
        setBusy(false);
      }
    },
    [navigate, sound, buzz],
  );

  const advance = useCallback(
    (state: ActiveWorkout, logs: ExerciseLog[], restAfter: boolean) => {
      const next = nextPosition(logs, state.exIndex, state.setIndex);
      if (!next) {
        void finish({ ...state, logs }, true);
        return;
      }
      const rest = restAfter ? logs[state.exIndex].restSeconds : 0;
      const t = Date.now();
      commit({
        ...state,
        logs,
        exIndex: next.ex,
        setIndex: next.set,
        phase: rest > 0 ? 'rest' : 'work',
        phaseEndsAt: rest > 0 ? t + rest * 1000 : undefined,
        phaseRemaining: undefined,
        timerRunning: false,
      });
    },
    [commit, finish],
  );

  const completeSet = useCallback(
    (values: { reps?: number; seconds?: number }) => {
      if (!a || !set) return;
      primeAudio();
      const logs = clone(a.logs);
      logs[a.exIndex].sets[a.setIndex] = { ...set, ...values, weight, done: true, skipped: false, completedAt: Date.now() };
      if (buzz) vibrate(30);
      advance(a, logs, true);
    },
    [a, set, weight, advance, buzz],
  );

  const totalSeconds = ex && set ? (set.targetSeconds ?? ex.defaultSeconds ?? 30) * (ex.perSide ? 2 : 1) : 0;

  // timers: rest end, timed-set end, countdown beeps
  useEffect(() => {
    if (!a || a.paused || !a.phaseEndsAt) return;
    const secs = Math.ceil(remainingMs / 1000);
    const timing = a.phase === 'rest' || (a.phase === 'work' && a.timerRunning);
    if (timing && secs >= 1 && secs <= 3 && beeped.current !== `${posKey}:${secs}`) {
      beeped.current = `${posKey}:${secs}`;
      if (sound) beep(660, 90, 0.14);
    }
    // halfway "switch sides" cue on one-sided timed holds
    if (a.phase === 'work' && a.timerRunning && ex?.perSide && remainingMs <= (totalSeconds * 1000) / 2 && beeped.current !== `${posKey}:half`) {
      beeped.current = `${posKey}:half`;
      if (sound) beep(880, 160);
      if (buzz) vibrate(80);
    }
    if (remainingMs > 0 || fired.current === posKey) return;
    fired.current = posKey;
    if (a.phase === 'rest') {
      if (sound) beep(988, 260, 0.2);
      if (buzz) vibrate([160, 70, 160]);
      commit({ ...a, phase: 'work', phaseEndsAt: undefined, timerRunning: false });
    } else if (a.phase === 'work' && a.timerRunning) {
      completeSet({ seconds: set?.targetSeconds ?? ex?.defaultSeconds });
    }
  }, [now, a, remainingMs, posKey, commit, completeSet, set, ex, sound, buzz, totalSeconds]);

  /* ---------------- actions ---------------- */
  const pause = () => {
    if (!a || a.paused) return;
    const t = Date.now();
    commit({
      ...a,
      paused: true,
      activeMs: a.activeMs + (a.resumedAt ? t - a.resumedAt : 0),
      resumedAt: undefined,
      phaseRemaining: a.phaseEndsAt ? Math.max(0, a.phaseEndsAt - t) : undefined,
      phaseEndsAt: undefined,
    });
  };
  const resume = () => {
    if (!a || !a.paused) return;
    primeAudio();
    const t = Date.now();
    commit({
      ...a,
      paused: false,
      resumedAt: t,
      phaseEndsAt: a.phaseRemaining != null ? t + a.phaseRemaining : undefined,
      phaseRemaining: undefined,
    });
  };
  const startTimer = () => {
    if (!a) return;
    primeAudio();
    if (a.paused) resume();
    commit({ ...a, paused: false, resumedAt: a.resumedAt ?? Date.now(), timerRunning: true, phaseEndsAt: Date.now() + totalSeconds * 1000 });
  };
  const skipRest = () => a && commit({ ...a, phase: 'work', phaseEndsAt: undefined, phaseRemaining: undefined });
  const addRest = (s: number) => {
    if (!a) return;
    if (a.paused) commit({ ...a, phaseRemaining: (a.phaseRemaining ?? 0) + s * 1000 });
    else if (a.phaseEndsAt) commit({ ...a, phaseEndsAt: a.phaseEndsAt + s * 1000 });
  };
  const skipSet = () => {
    if (!a || !set) return;
    const logs = clone(a.logs);
    logs[a.exIndex].sets[a.setIndex] = { ...set, done: false, skipped: true };
    advance(a, logs, false);
  };
  const skipExercise = () => {
    if (!a || !log) return;
    const logs = clone(a.logs);
    const l = logs[a.exIndex];
    l.sets = l.sets.map((s) => (finished(s) ? s : { ...s, skipped: true }));
    l.skipped = !l.sets.some((s) => s.done);
    advance({ ...a, setIndex: l.sets.length - 1 }, logs, false);
  };
  const jumpTo = (i: number) => {
    if (!a) return;
    const j = a.logs[i].sets.findIndex((s) => !finished(s));
    commit({ ...a, exIndex: i, setIndex: Math.max(0, j), phase: 'work', phaseEndsAt: undefined, phaseRemaining: undefined, timerRunning: false });
    setListOpen(false);
  };
  const replaceWith = (next: Exercise) => {
    if (!a || !log) return;
    const logs = clone(a.logs);
    const cur = logs[a.exIndex];
    const doneSets = cur.sets.filter(finished);
    const remaining = cur.sets.filter((s) => !finished(s));
    if (doneSets.some((s) => s.done) && remaining.length) {
      // keep finished sets with the original exercise; the new one gets the sets still to do
      const fresh = replaceInLog({ ...cur, key: `${cur.key}-r${Date.now().toString(36)}`, sets: remaining }, next, a.plan.level, sessions ?? [], a.plan.intensity);
      logs.splice(a.exIndex, 1, { ...cur, sets: doneSets }, fresh);
      commit({ ...a, logs, exIndex: a.exIndex + 1, setIndex: 0, phase: 'work', phaseEndsAt: undefined, phaseRemaining: undefined, timerRunning: false });
    } else {
      logs[a.exIndex] = replaceInLog(cur, next, a.plan.level, sessions ?? [], a.plan.intensity);
      commit({ ...a, logs, setIndex: Math.max(0, logs[a.exIndex].sets.findIndex((s) => !finished(s))), phase: 'work', phaseEndsAt: undefined, phaseRemaining: undefined, timerRunning: false });
    }
    setReplaceOpen(false);
  };

  const constraints = useMemo(
    () =>
      goals && a
        ? { equipment: goals.equipment, bodyweightOnly: a.plan.bodyweightOnly, lowImpact: goals.lowImpact, recovery: checkIn?.result ?? null }
        : null,
    [goals, a, checkIn],
  );
  const suggestions = useMemo(
    () => (replaceOpen && constraints && log ? alternativesFor(log.exerciseId, constraints, a?.logs.map((l) => l.exerciseId) ?? []) : []),
    [replaceOpen, constraints, log, a],
  );

  // keyboard shortcuts for desktops / tablets with keyboards
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!a || listOpen || replaceOpen || endOpen) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        if (a.paused) resume();
        else if (a.phase === 'rest') skipRest();
        else if (ex?.mode === 'time' && !a.timerRunning) startTimer();
        else if (ex?.mode === 'time') completeSet({ seconds: elapsedSeconds() });
        else completeSet({ reps: count });
      } else if (e.key === 'p' || e.key === 'P') {
        if (a.paused) resume();
        else pause();
      } else if ((e.key === '+' || e.key === 'ArrowUp') && a.phase === 'work' && ex?.mode === 'reps') {
        e.preventDefault();
        setCount((c) => Math.min(999, c + 1));
      } else if ((e.key === '-' || e.key === 'ArrowDown') && a.phase === 'work' && ex?.mode === 'reps') {
        e.preventDefault();
        setCount((c) => Math.max(0, c - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!a || !settings || !log || !set || !ex) return <div className="px-safe mx-auto max-w-3xl"><PageLoading /></div>;

  function elapsedSeconds() {
    if (!a || !ex) return 0;
    const ms = totalSeconds * 1000 - Math.max(0, remainingMs);
    return Math.max(1, Math.round(ms / 1000 / (ex.perSide ? 2 : 1)));
  }

  const units = settings.units;
  const allSets = a.logs.flatMap((l) => l.sets);
  const doneSets = allSets.filter(finished).length;
  const elapsed = activeSeconds(a, now);
  const resting = a.phase === 'rest';
  const restTotal = (a.logs[Math.max(0, a.exIndex - (a.setIndex === 0 ? 1 : 0))]?.restSeconds ?? 30) * 1000;
  const prevSet = (() => {
    // the set just completed (shown during rest)
    for (let i = a.exIndex; i >= 0; i--) {
      const l = a.logs[i];
      for (let j = (i === a.exIndex ? a.setIndex : l.sets.length) - 1; j >= 0; j--) if (l.sets[j].done) return { log: l, set: l.sets[j], index: j };
    }
    return null;
  })();
  const timedRemaining = a.timerRunning ? Math.max(0, remainingMs) : totalSeconds * 1000;
  const switchSides = ex.perSide && ex.mode === 'time' && a.timerRunning && timedRemaining <= (totalSeconds * 1000) / 2;
  const loadStep = units === 'imperial' ? 2.5 : 1;

  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      {/* ---------- top bar ---------- */}
      <header className="pt-safe sticky top-0 z-20 bg-canvas">
        <div className="px-safe mx-auto flex h-14 max-w-5xl items-center gap-2 sm:px-6">
          <IconButton label="End workout" tone="filled" onClick={() => setEndOpen(true)} className="size-10">
            <X className="size-5" strokeWidth={2.6} />
          </IconButton>
          <button type="button" onClick={() => setListOpen(true)} className="press min-w-0 flex-1 rounded-xl px-2 py-1 text-center hover-tint" aria-label="Show all exercises">
            <span className="tabular block text-[22px] font-semibold leading-tight text-yellow">{clock(elapsed)}</span>
            <span className="t-cap block truncate font-medium text-ink2">
              {BLOCK_LABEL[log.block]} · {a.exIndex + 1} of {a.logs.length}
            </span>
          </button>
          <IconButton label="All exercises" onClick={() => setListOpen(true)} className="hidden sm:inline-flex">
            <List className="size-6" />
          </IconButton>
          <IconButton label={a.paused ? 'Resume' : 'Pause'} tone="filled" onClick={a.paused ? resume : pause} className={cx('size-10', a.paused && 'bg-accent text-on-accent')}>
            {a.paused ? <Play className="size-[18px] fill-current" /> : <Pause className="size-[18px] fill-current" />}
          </IconButton>
        </div>
        <div className="px-safe mx-auto max-w-5xl sm:px-6">
          <ProgressBar value={doneSets / Math.max(1, allSets.length)} className="h-1" track="bg-card3" label="Workout progress" />
        </div>
      </header>

      <main className="px-safe mx-auto grid w-full max-w-5xl flex-1 content-start gap-4 pb-6 pt-4 sm:px-6 md:grid-cols-2 md:items-start md:gap-6 lg:gap-8 short:grid-cols-2 short:gap-4">
        {/* ---------- demonstration ---------- */}
        <section aria-label="Exercise demonstration" className="order-1 space-y-3 md:order-none md:col-start-1 md:row-start-1 short:col-start-1 short:row-start-1">
          <div className="relative overflow-hidden rounded-[20px] bg-card">
            <Figure
              pose={(resting ? ex : ex).animation}
              equipment={ex.equipment}
              animate={!a.paused}
              tempo={ex.secondsPerRep}
              label={`${ex.name} demonstration`}
              className="mx-auto aspect-square max-h-[29dvh] w-full sm:max-h-[36dvh] md:max-h-[44dvh] lg:max-h-[50dvh] short:max-h-[52dvh]"
              showControl
            />
            {a.paused && (
              <div className="animate-fade absolute inset-0 grid place-items-center bg-black/45">
                <Button size="lg" onClick={resume} icon={<Play className="size-5 fill-current" />}>
                  Resume
                </Button>
              </div>
            )}
          </div>
          <div className="px-1">
            {resting && <p className="t-foot font-semibold uppercase text-accent">Up next</p>}
            <h1 className="t-title1">{ex.name}</h1>
            <p className="t-sub text-ink2">{ex.targetMuscles.slice(0, 3).join(' · ')}</p>
            {log.replacedFrom && <p className="mt-0.5 text-[13px] text-ink3">Replaced {getExercise(log.replacedFrom)?.name}</p>}
          </div>
        </section>

        {/* ---------- instructions (below the controls on phones, under the figure on large screens) ---------- */}
        <section aria-label="How to do it" className="order-3 md:order-none md:col-start-1 short:col-start-1">
          <div className="rounded-[18px] bg-card">
            <button
              type="button"
              onClick={() => setShowHow((v) => !v)}
              aria-expanded={showHow}
              className="press t-headline flex h-12 w-full items-center justify-between rounded-[18px] px-4 lg:hidden"
            >
              How to do it
              <ChevronDown className={cx('size-5 text-ink2 transition-transform', showHow && 'rotate-180')} aria-hidden />
            </button>
            <div className={cx('space-y-3 px-4 pb-4 lg:block lg:pt-4', showHow ? 'block' : 'hidden')}>
              <ol className="space-y-2">
                {ex.instructions.map((step, i) => (
                  <li key={i} className="flex gap-3 text-[15px] leading-snug">
                    <span className="tabular mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-card2 text-[12px] font-semibold text-ink2">{i + 1}</span>
                    {step}
                  </li>
                ))}
              </ol>
              {ex.safetyNotes.length > 0 && (
                <div className="flex gap-2 rounded-[14px] bg-orange-soft p-3 text-[14px] leading-snug">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-orange" aria-hidden />
                  <span>{ex.safetyNotes.join(' ')} Stop if you feel sharp or joint pain.</span>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* ---------- controls ---------- */}
        <section aria-label="Set controls" className="order-2 space-y-4 md:sticky md:top-24 md:order-none md:col-start-2 md:row-span-2 md:row-start-1 short:col-start-2 short:row-span-2 short:row-start-1">
          {resting ? (
            <div className="rounded-[20px] bg-card p-5 text-center">
              {prevSet && (
                <p className="mb-3 flex items-center justify-center gap-1.5 text-[15px] font-semibold text-accent">
                  <CircleCheck className="size-5" aria-hidden />
                  {prevSet.log.name} · set {prevSet.index + 1} done
                </p>
              )}
              <div className="flex justify-center">
                <Ring value={Math.max(0, remainingMs) / Math.max(1000, restTotal)} size={188} stroke={12} tone="blue" label="Rest time remaining">
                  <div>
                    <p className="t-foot font-semibold uppercase text-blue">Rest</p>
                    <p className="tabular text-[48px] font-semibold leading-none">{clock(Math.ceil(Math.max(0, remainingMs) / 1000))}</p>
                  </div>
                </Ring>
              </div>
              <div className="mt-5 grid grid-cols-2 gap-2">
                <Button variant="secondary" size="lg" onClick={() => addRest(15)} icon={<Plus className="size-5" />}>
                  15 s
                </Button>
                <Button size="lg" onClick={skipRest} icon={<FastForward className="size-5" />}>
                  Skip rest
                </Button>
              </div>
              <div className="mt-4 flex items-center gap-3 rounded-[18px] bg-card2 p-2 text-left">
                <ExerciseThumb ex={ex} className="size-14" />
                <div className="min-w-0">
                  <p className="truncate text-[15px] font-semibold">{ex.name}</p>
                  <p className="text-[13px] text-ink2">
                    Set {a.setIndex + 1} of {log.sets.length} · {doseText(ex, set.targetReps, set.targetSeconds)}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-[20px] bg-card p-5">
              {/* set dots */}
              <div className="mb-4 flex items-center justify-between gap-3">
                <p className="text-[15px] font-semibold">
                  Set {a.setIndex + 1} <span className="font-normal text-ink2">of {log.sets.length}</span>
                </p>
                <div className="flex gap-1.5" aria-hidden>
                  {log.sets.map((s, i) => (
                    <span
                      key={i}
                      className={cx(
                        'h-2 rounded-full transition-all',
                        i === a.setIndex ? 'w-6 bg-accent' : s.done ? 'w-2 bg-accent' : s.skipped ? 'w-2 bg-card3' : 'w-2 bg-card2',
                      )}
                    />
                  ))}
                </div>
              </div>

              {ex.mode === 'reps' ? (
                <>
                  <p className="text-center text-[14px] text-ink2">
                    Target {doseText(ex, set.targetReps, undefined)}
                  </p>
                  <div className="my-3 flex items-center justify-center gap-4">
                    <IconButton label="One less rep" tone="filled" className="size-14" onClick={() => setCount((c) => Math.max(0, c - 1))}>
                      <Minus className="size-6" />
                    </IconButton>
                    <button
                      type="button"
                      onClick={() => setCount((c) => Math.min(999, c + 1))}
                      className="press grid size-[132px] place-items-center rounded-full bg-card2"
                      aria-label={`Repetitions: ${count}. Tap to add one.`}
                    >
                      <span>
                        <span className="tabular block text-[60px] font-semibold leading-none">{count}</span>
                        <span className="text-[13px] text-ink2">reps{ex.perSide ? ' / side' : ''}</span>
                      </span>
                    </button>
                    <IconButton label="One more rep" tone="filled" className="size-14" onClick={() => setCount((c) => Math.min(999, c + 1))}>
                      <Plus className="size-6" />
                    </IconButton>
                  </div>
                </>
              ) : (
                <div className="my-2 flex flex-col items-center">
                  <Ring value={timedRemaining / Math.max(1, totalSeconds * 1000)} size={172} stroke={11} tone={switchSides ? 'orange' : 'accent'} label="Timer">
                    <div className="text-center">
                      <p className="tabular text-[46px] font-semibold leading-none">{clock(Math.ceil(timedRemaining / 1000))}</p>
                      <p className="mt-1 text-[13px] font-medium text-ink2">
                        {switchSides ? 'Switch sides' : ex.perSide ? (a.timerRunning ? 'First side' : `${set.targetSeconds} s each side`) : a.timerRunning ? 'Keep going' : 'Ready'}
                      </p>
                    </div>
                  </Ring>
                </div>
              )}

              {ex.loadable && (
                <div className="mt-2 flex items-center justify-between rounded-[16px] bg-card2 py-1.5 pl-4 pr-1.5">
                  <span className="text-[15px] text-ink2">Weight</span>
                  <div className="flex items-center gap-1">
                    <IconButton label="Less weight" className="size-10" onClick={() => setWeight((w) => (w ? Math.max(0, Math.round((w - storeWeight(loadStep, units)) * 2) / 2) || undefined : undefined))}>
                      <Minus className="size-5" />
                    </IconButton>
                    <span className="tabular min-w-[4.5rem] text-center text-[17px] font-semibold">
                      {weight ? `${displayWeight(weight, units)} ${weightUnit(units)}` : 'None'}
                    </span>
                    <IconButton label="More weight" className="size-10" onClick={() => setWeight((w) => Math.round(((w ?? 0) + storeWeight(loadStep, units)) * 2) / 2)}>
                      <Plus className="size-5" />
                    </IconButton>
                  </div>
                </div>
              )}

              <div className="mt-4">
                {ex.mode === 'time' && !a.timerRunning ? (
                  <div className="grid grid-cols-[1fr_auto] gap-2">
                    <Button size="lg" onClick={startTimer} icon={<Timer className="size-5" />} disabled={busy}>
                      Start {totalSeconds} s
                    </Button>
                    <Button size="lg" variant="secondary" onClick={() => completeSet({ seconds: set.targetSeconds })} aria-label="Mark set done" disabled={busy}>
                      <Check className="size-5" />
                    </Button>
                  </div>
                ) : (
                  <Button
                    size="lg"
                    block
                    disabled={busy || a.paused}
                    onClick={() => (ex.mode === 'time' ? completeSet({ seconds: elapsedSeconds() }) : completeSet({ reps: count }))}
                    icon={<Check className="size-6" />}
                    className="h-16 text-[19px]"
                  >
                    DONE
                  </Button>
                )}
              </div>
            </div>
          )}

          {/* round controls with captions, like the Apple Watch workout screen */}
          <div className="grid grid-cols-3 gap-2">
            {[
              { label: 'Skip Set', icon: <SkipForward className="size-[22px]" />, run: skipSet },
              { label: 'Replace', icon: <Repeat2 className="size-[22px]" />, run: () => setReplaceOpen(true) },
              { label: 'Skip Exercise', icon: <FastForward className="size-[22px]" />, run: skipExercise },
            ].map((b) => (
              <button key={b.label} type="button" onClick={b.run} disabled={busy} className="press flex flex-col items-center gap-1.5 rounded-[14px] py-1 disabled:opacity-35">
                <span className="grid size-[52px] place-items-center rounded-full bg-card2 text-ink">{b.icon}</span>
                <span className="t-cap font-medium text-ink2">{b.label}</span>
              </button>
            ))}
          </div>
          <p className="hidden text-center text-[12px] text-ink3 lg:block">Space = done / skip rest · P = pause · ↑ ↓ = reps</p>
        </section>
      </main>

      {/* ---------- sheets ---------- */}
      <Sheet open={listOpen} onClose={() => setListOpen(false)} title={a.plan.title}>
        <ul className="space-y-1">
          {a.logs.map((l, i) => {
            const e = getExercise(l.exerciseId);
            if (!e) return null;
            const done = l.sets.filter((s) => s.done).length;
            return (
              <li key={l.key}>
                <button type="button" onClick={() => jumpTo(i)} className={cx('press flex w-full items-center gap-3 rounded-[16px] p-2 text-left hover-tint', i === a.exIndex && 'bg-accent-soft')}>
                  <ExerciseThumb ex={e} className="size-12" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{e.name}</span>
                    <span className="block text-[13px] text-ink2">
                      {BLOCK_LABEL[l.block]} · {done}/{l.sets.length} sets{l.skipped ? ' · skipped' : ''}
                    </span>
                  </span>
                  {l.sets.every(finished) && <CircleCheck className={cx('size-5', l.skipped ? 'text-ink3' : 'text-accent')} aria-hidden />}
                </button>
              </li>
            );
          })}
        </ul>
      </Sheet>

      <ExercisePicker
        key={replaceOpen ? `r-${log.key}` : 'r'}
        open={replaceOpen}
        onClose={() => setReplaceOpen(false)}
        title={`Replace ${ex.name}`}
        suggestions={suggestions}
        exclude={a.logs.map((l) => l.exerciseId)}
        favorites={settings.favorites}
        onPick={replaceWith}
      />

      <Sheet
        open={endOpen}
        onClose={() => setEndOpen(false)}
        title="End workout?"
        footer={
          <div className="space-y-2">
            <Button block size="lg" disabled={!allSets.some((s) => s.done) || busy} onClick={() => void finish(a, false)}>
              Save what I did
            </Button>
            <Button
              block
              size="lg"
              variant="danger"
              disabled={busy}
              onClick={async () => {
                leaving.current = true;
                await discardWorkout();
                navigate('/', { replace: true });
              }}
            >
              Discard workout
            </Button>
            <Button block size="lg" variant="secondary" onClick={() => setEndOpen(false)}>
              Keep going
            </Button>
          </div>
        }
      >
        <p className="text-[15px] text-ink2">
          You have done {allSets.filter((s) => s.done).length} of {allSets.length} sets in {clock(elapsed)}. Saving keeps it in your history as a partial workout.
        </p>
      </Sheet>
      <StatusLayer />
    </div>
  );
}
