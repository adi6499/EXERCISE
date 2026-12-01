/* ------------------------------------------------------------------
 * Tracking calculations: streaks, summaries, personal records, trends.
 * Pure functions over plain arrays (unit-tested).
 * ------------------------------------------------------------------ */
import { getExercise } from '../data/catalog';
import type { BodyMetric, DailyActivity, DayLog, ExerciseLog, WorkoutSession } from '../data/types';
import { addDays, daysInRange, startOfWeek, todayKey } from '../lib/dates';

/** A session counts as a workout when it was completed, or at least half done. */
export function countsAsWorkout(s: WorkoutSession): boolean {
  if (s.status === 'completed') return true;
  const all = s.exercises.flatMap((e) => e.sets);
  const done = all.filter((x) => x.done && !x.skipped).length;
  return all.length > 0 && done / all.length >= 0.5;
}

/* ---------------- streaks ---------------- */

/**
 * Weekly streak: weeks in a row that met the workout goal.
 * Logged recovery days reduce that week's target one-for-one, so resting
 * when you need it never breaks your long-term record.
 * The current week only adds to the streak once it is met — it never breaks it.
 */
export function weekStreak(
  sessions: WorkoutSession[],
  dayLogs: DayLog[],
  workoutsPerWeek: number,
  today = todayKey(),
): number {
  const workoutDays = new Map<string, number>();
  for (const s of sessions) if (countsAsWorkout(s)) workoutDays.set(s.date, (workoutDays.get(s.date) ?? 0) + 1);
  const recovery = new Set(dayLogs.filter((d) => d.mark === 'recovery').map((d) => d.date));
  const firstActivity = [...workoutDays.keys(), ...recovery].sort()[0];
  if (!firstActivity) return 0;

  const weekMet = (weekStart: string) => {
    let w = 0;
    let r = 0;
    for (let i = 0; i < 7; i++) {
      const d = addDays(weekStart, i);
      w += workoutDays.get(d) ?? 0;
      if (recovery.has(d)) r++;
    }
    const target = Math.max(0, workoutsPerWeek - r);
    return (w > 0 || r > 0) && w >= target;
  };

  let streak = 0;
  let week = startOfWeek(today);
  if (weekMet(week)) streak++;
  week = addDays(week, -7);
  const firstWeek = startOfWeek(firstActivity);
  for (let i = 0; i < 520 && week >= firstWeek; i++) {
    if (!weekMet(week)) break;
    streak++;
    week = addDays(week, -7);
  }
  return streak;
}

/** Days in a row with a workout or a logged recovery day (today doesn't break it until it's over). */
export function dayStreak(sessions: WorkoutSession[], dayLogs: DayLog[], today = todayKey()): number {
  const active = new Set<string>();
  for (const s of sessions) if (countsAsWorkout(s)) active.add(s.date);
  for (const d of dayLogs) if (d.mark === 'recovery' || d.mark === 'rest') active.add(d.date);
  let day = active.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (active.has(day) && n < 3650) {
    n++;
    day = addDays(day, -1);
  }
  return n;
}

/* ---------------- summaries ---------------- */

export interface PeriodSummary {
  from: string;
  to: string;
  workouts: number;
  partial: number;
  minutes: number;
  sets: number;
  reps: number;
  volumeKg: number;
  calories: number;
  recoveryDays: number;
  skippedDays: number;
  avgSteps?: number;
  totalSteps: number;
  totalSkips: number;
  stepDays: number;
  weightStart?: number;
  weightEnd?: number;
  weightChange?: number;
  waistChange?: number;
  activeDays: number;
}

export function summarize(
  from: string,
  to: string,
  data: { sessions: WorkoutSession[]; activity: DailyActivity[]; metrics: BodyMetric[]; dayLogs: DayLog[] },
): PeriodSummary {
  const inP = (d: string) => d >= from && d <= to;
  const ss = data.sessions.filter((s) => inP(s.date));
  const act = data.activity.filter((a) => inP(a.date));
  const met = data.metrics.filter((m) => inP(m.date)).sort((a, b) => (a.date < b.date ? -1 : 1));
  const logs = data.dayLogs.filter((d) => inP(d.date));
  const stepsDays = act.filter((a) => (a.steps ?? 0) > 0);
  const totalSteps = stepsDays.reduce((s, a) => s + (a.steps ?? 0), 0);
  const weights = met.filter((m) => m.weight != null);
  const waists = met.filter((m) => m.waist != null);
  const activeDays = new Set([...ss.filter(countsAsWorkout).map((s) => s.date), ...logs.filter((l) => l.mark === 'recovery').map((l) => l.date)]);
  return {
    from,
    to,
    workouts: ss.filter(countsAsWorkout).length,
    partial: ss.filter((s) => !countsAsWorkout(s)).length,
    minutes: Math.round(ss.reduce((s, x) => s + x.durationSec, 0) / 60),
    sets: ss.reduce((s, x) => s + x.totalSets, 0),
    reps: ss.reduce((s, x) => s + x.totalReps, 0),
    volumeKg: Math.round(ss.reduce((s, x) => s + x.volumeKg, 0)),
    calories: Math.round(ss.reduce((s, x) => s + x.calories, 0)),
    recoveryDays: logs.filter((l) => l.mark === 'recovery').length,
    skippedDays: logs.filter((l) => l.mark === 'skipped').length,
    avgSteps: stepsDays.length ? Math.round(totalSteps / stepsDays.length) : undefined,
    totalSteps,
    totalSkips: act.reduce((s, a) => s + (a.skips ?? 0), 0),
    stepDays: stepsDays.length,
    weightStart: weights[0]?.weight,
    weightEnd: weights[weights.length - 1]?.weight,
    weightChange: weights.length >= 2 ? (weights[weights.length - 1].weight ?? 0) - (weights[0].weight ?? 0) : undefined,
    waistChange: waists.length >= 2 ? (waists[waists.length - 1].waist ?? 0) - (waists[0].waist ?? 0) : undefined,
    activeDays: activeDays.size,
  };
}

/** Minutes trained per day for the 7 days ending today. */
export function weekMinutes(sessions: WorkoutSession[], today = todayKey()): { date: string; minutes: number; workouts: number }[] {
  const from = addDays(today, -6);
  return daysInRange(from, today).map((date) => {
    const day = sessions.filter((s) => s.date === date);
    return {
      date,
      minutes: Math.round(day.reduce((s, x) => s + x.durationSec, 0) / 60),
      workouts: day.filter(countsAsWorkout).length,
    };
  });
}

/* ---------------- session totals ---------------- */

export function sessionTotals(logs: ExerciseLog[], bodyWeightKg = 70, activeSeconds?: number) {
  let reps = 0;
  let sets = 0;
  let volume = 0;
  let workSec = 0;
  let metSeconds = 0;
  for (const log of logs) {
    const ex = getExercise(log.exerciseId);
    for (const s of log.sets) {
      if (!s.done || s.skipped) continue;
      sets++;
      const r = s.reps ?? 0;
      reps += r;
      if (s.weight && r) volume += s.weight * r * (ex?.perSide ? 2 : 1);
      const sec = ex?.mode === 'time' ? (s.seconds ?? 0) * (ex.perSide ? 2 : 1) : r * (ex?.secondsPerRep ?? 3) * (ex?.perSide ? 2 : 1);
      workSec += sec;
      metSeconds += sec * (ex?.met ?? 4);
    }
  }
  // rest time burns roughly 1.5 MET
  const restSec = Math.max(0, (activeSeconds ?? workSec) - workSec);
  const kcal = ((metSeconds + restSec * 1.5) / 3600) * bodyWeightKg;
  return { reps, sets, volumeKg: Math.round(volume), calories: Math.round(kcal), workSeconds: Math.round(workSec) };
}

/* ---------------- personal records ---------------- */

export interface PersonalRecord {
  exerciseId: string;
  bestReps?: number;
  bestRepsDate?: string;
  bestSeconds?: number;
  bestSecondsDate?: string;
  bestWeight?: number;
  bestWeightDate?: string;
  sessions: number;
  lastDate: string;
}

export function personalRecords(sessions: WorkoutSession[]): Map<string, PersonalRecord> {
  const map = new Map<string, PersonalRecord>();
  const ordered = [...sessions].sort((a, b) => a.startedAt - b.startedAt);
  for (const s of ordered) {
    for (const log of s.exercises) {
      if (log.block !== 'main') continue;
      const done = log.sets.filter((x) => x.done && !x.skipped);
      if (!done.length) continue;
      const pr = map.get(log.exerciseId) ?? { exerciseId: log.exerciseId, sessions: 0, lastDate: s.date };
      pr.sessions++;
      pr.lastDate = s.date;
      for (const x of done) {
        if (x.reps != null && x.reps > (pr.bestReps ?? 0)) {
          pr.bestReps = x.reps;
          pr.bestRepsDate = s.date;
        }
        if (x.seconds != null && x.seconds > (pr.bestSeconds ?? 0)) {
          pr.bestSeconds = x.seconds;
          pr.bestSecondsDate = s.date;
        }
        if (x.weight != null && x.weight > (pr.bestWeight ?? 0)) {
          pr.bestWeight = x.weight;
          pr.bestWeightDate = s.date;
        }
      }
      map.set(log.exerciseId, pr);
    }
  }
  return map;
}

export interface NewRecord {
  exerciseId: string;
  name: string;
  kind: 'reps' | 'seconds' | 'weight';
  value: number;
  previous?: number;
}

/** Records set in `session` compared with everything before it. */
export function newRecords(session: Pick<WorkoutSession, 'exercises'>, previous: WorkoutSession[]): NewRecord[] {
  const before = personalRecords(previous);
  const out: NewRecord[] = [];
  for (const log of session.exercises) {
    if (log.block !== 'main') continue;
    const done = log.sets.filter((x) => x.done && !x.skipped);
    if (!done.length) continue;
    const prev = before.get(log.exerciseId);
    if (!prev) continue; // first time isn't a "record", it's a baseline
    const reps = Math.max(0, ...done.map((x) => x.reps ?? 0));
    const secs = Math.max(0, ...done.map((x) => x.seconds ?? 0));
    const kg = Math.max(0, ...done.map((x) => x.weight ?? 0));
    if (reps > 0 && reps > (prev.bestReps ?? 0)) out.push({ exerciseId: log.exerciseId, name: log.name, kind: 'reps', value: reps, previous: prev.bestReps });
    if (secs > 0 && secs > (prev.bestSeconds ?? 0)) out.push({ exerciseId: log.exerciseId, name: log.name, kind: 'seconds', value: secs, previous: prev.bestSeconds });
    if (kg > 0 && kg > (prev.bestWeight ?? 0)) out.push({ exerciseId: log.exerciseId, name: log.name, kind: 'weight', value: kg, previous: prev.bestWeight });
  }
  return out;
}

/* ---------------- trends ---------------- */

export interface Point {
  date: string;
  value: number;
}

/** Trailing moving average over `days` calendar days. */
export function movingAverage(points: Point[], days = 7): Point[] {
  const sorted = [...points].sort((a, b) => (a.date < b.date ? -1 : 1));
  return sorted.map((p) => {
    const from = addDays(p.date, -(days - 1));
    const win = sorted.filter((q) => q.date >= from && q.date <= p.date);
    return { date: p.date, value: Math.round((win.reduce((s, q) => s + q.value, 0) / win.length) * 10) / 10 };
  });
}

export function latest<K extends 'weight' | 'waist'>(metrics: BodyMetric[], key: K): BodyMetric | undefined {
  return [...metrics].sort((a, b) => (a.date < b.date ? 1 : -1)).find((m) => m[key] != null);
}

/** 0–1 progress from start towards target (works for losing or gaining). */
export function goalProgress(start: number | undefined, current: number | undefined, target: number | undefined): number | undefined {
  if (start == null || current == null || target == null) return undefined;
  if (start === target) return current === target ? 1 : 0;
  const p = (start - current) / (start - target);
  return Math.max(0, Math.min(1, p));
}
