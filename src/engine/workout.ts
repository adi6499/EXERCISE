/* ------------------------------------------------------------------
 * Workout engine — builds a balanced, time-boxed workout and applies
 * progressive overload from the user's own history. Pure functions:
 * no database or UI access, so everything here is unit-tested.
 * ------------------------------------------------------------------ */
import { EXERCISES, FOCUS_LABEL, getExercise, hasEquipment } from '../data/catalog';
import type {
  Category,
  Equipment,
  Exercise,
  ExerciseLog,
  Focus,
  Level,
  PlannedExercise,
  RecoveryResult,
  Routine,
  SetLog,
  WorkoutPlan,
  WorkoutSession,
} from '../data/types';
import { mulberry32 } from '../lib/rng';

export interface LevelSpec {
  sets: number;
  maxSets: number;
  repScale: number;
  minReps: number;
  maxReps: number;
  secScale: number;
  maxSecs: number;
  rest: number;
  repStep: number;
  secStep: number;
}

export const LEVELS: Record<Level, LevelSpec> = {
  beginner: { sets: 2, maxSets: 3, repScale: 0.85, minReps: 5, maxReps: 15, secScale: 0.8, maxSecs: 45, rest: 60, repStep: 1, secStep: 5 },
  intermediate: { sets: 3, maxSets: 4, repScale: 1, minReps: 6, maxReps: 20, secScale: 1, maxSecs: 60, rest: 45, repStep: 2, secStep: 5 },
  advanced: { sets: 3, maxSets: 5, repScale: 1.2, minReps: 6, maxReps: 25, secScale: 1.25, maxSecs: 90, rest: 40, repStep: 2, secStep: 10 },
};

const DIFF_RANK: Record<Level, number> = { beginner: 0, intermediate: 1, advanced: 2 };

/** Order in which muscle areas are visited for each focus (repeats until time runs out). */
const SLOTS: Record<Focus, Category[]> = {
  full: ['legs', 'chest', 'glutes', 'back', 'core', 'cardio', 'shoulders', 'legs', 'arms', 'core', 'back', 'glutes', 'cardio', 'chest'],
  upper: ['chest', 'back', 'shoulders', 'arms', 'core', 'chest', 'back', 'shoulders', 'arms', 'core', 'back', 'chest'],
  lower: ['legs', 'glutes', 'legs', 'core', 'glutes', 'legs', 'cardio', 'glutes', 'core', 'legs'],
  core: ['core', 'core', 'glutes', 'core', 'cardio', 'core', 'core', 'back', 'core'],
  cardio: ['cardio', 'cardio', 'core', 'cardio', 'legs', 'cardio', 'core', 'cardio', 'glutes', 'cardio'],
  mobility: ['mobility', 'mobility', 'recovery', 'mobility', 'recovery', 'mobility', 'recovery', 'mobility', 'recovery', 'mobility'],
};

const SETUP_SECONDS = 8;
export const WARMUP_REST = 10;

export interface Constraints {
  equipment: Equipment[];
  bodyweightOnly: boolean;
  lowImpact: boolean;
  recovery?: RecoveryResult | null;
}

export interface GenerateOptions extends Constraints {
  minutes: number;
  level: Level;
  focus: Focus;
  /** Past sessions, any order. Used for progression and variety. */
  history?: WorkoutSession[];
  favorites?: string[];
  seed?: number;
  catalog?: readonly Exercise[];
}

/* ---------------- eligibility ---------------- */

export function isEligible(ex: Exercise, c: Constraints): boolean {
  if (!hasEquipment(ex, c.equipment, c.bodyweightOnly)) return false;
  const r = c.recovery;
  if ((c.lowImpact || r?.avoidHighImpact) && ex.impact === 'high') return false;
  if (r) {
    if (r.avoidJoints.some((j) => ex.jointStress.includes(j))) return false;
    const gentle = ex.category === 'mobility' || ex.category === 'recovery';
    if (!gentle && r.avoidGroups.some((g) => ex.muscleGroups.includes(g))) return false;
    if (r.mobilityOnly && !gentle) return false;
  }
  return true;
}

/* ---------------- dosing ---------------- */

const roundTo5 = (n: number) => Math.max(5, Math.round(n / 5) * 5);
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

export function baseDose(ex: Exercise, level: Level, intensity = 1): { reps?: number; seconds?: number } {
  const spec = LEVELS[level];
  if (ex.mode === 'time') {
    const base = (ex.defaultSeconds ?? 30) * (ex.category === 'mobility' || ex.category === 'recovery' ? 1 : spec.secScale);
    return { seconds: clamp(roundTo5(base * intensity), 10, Math.max(spec.maxSecs, ex.defaultSeconds ?? 0)) };
  }
  const base = (ex.defaultReps ?? 10) * spec.repScale * intensity;
  return { reps: clamp(Math.round(base), intensity < 1 ? 3 : spec.minReps, spec.maxReps) };
}

export function workSeconds(ex: Exercise, reps?: number, seconds?: number): number {
  const per = ex.mode === 'time' ? (seconds ?? ex.defaultSeconds ?? 30) : (reps ?? ex.defaultReps ?? 10) * ex.secondsPerRep;
  return per * (ex.perSide ? 2 : 1);
}

export function itemSeconds(p: Pick<PlannedExercise, 'exerciseId' | 'sets' | 'reps' | 'seconds' | 'restSeconds'>): number {
  const ex = getExercise(p.exerciseId);
  if (!ex) return 0;
  return SETUP_SECONDS + p.sets * workSeconds(ex, p.reps, p.seconds) + p.sets * p.restSeconds;
}

export function estimateSeconds(items: PlannedExercise[]): number {
  if (!items.length) return 0;
  const total = items.reduce((s, p) => s + itemSeconds(p), 0);
  return Math.round(total - items[items.length - 1].restSeconds);
}

function restFor(ex: Exercise, level: Level, intensity: number): number {
  const spec = LEVELS[level];
  if (ex.category === 'mobility' || ex.category === 'recovery') return WARMUP_REST;
  let r = spec.rest;
  if (ex.category === 'cardio') r = Math.round(spec.rest * 0.6);
  else if (ex.category === 'core') r = Math.round(spec.rest * 0.8);
  if (intensity < 1) r += 15;
  return roundTo5(r);
}

/* ---------------- progression ---------------- */

export interface LastPerformance {
  date: string;
  sets: SetLog[];
  targetReps?: number;
  targetSeconds?: number;
  weight?: number;
  rpe?: number;
}

/** Most recent time this exercise was actually performed. */
export function lastPerformance(exerciseId: string, history: WorkoutSession[] = []): LastPerformance | undefined {
  const sorted = [...history].sort((a, b) => b.startedAt - a.startedAt);
  for (const s of sorted) {
    for (const log of s.exercises) {
      if (log.exerciseId !== exerciseId || log.skipped || log.block !== 'main') continue;
      const done = log.sets.filter((x) => x.done && !x.skipped);
      if (!done.length) continue;
      return {
        date: s.date,
        sets: log.sets,
        targetReps: log.sets[0]?.targetReps,
        targetSeconds: log.sets[0]?.targetSeconds,
        weight: done.find((x) => x.weight != null)?.weight,
        rpe: s.rpe,
      };
    }
  }
  return undefined;
}

export interface Dose {
  sets: number;
  reps?: number;
  seconds?: number;
  weight?: number;
  note?: string;
}

/**
 * Progressive overload ("double progression"):
 *  • every target hit and the session wasn't maximal (RPE ≤ 8) → add reps / seconds
 *  • at the top of the range → add a set, then suggest the harder variation
 *  • loaded exercises at 12+ reps → add 1 kg and drop back to 10 reps
 *  • missed targets → keep the same target
 *  • lighter day (recovery) → never progress
 */
export function progressDose(ex: Exercise, level: Level, start: Dose, history: WorkoutSession[] = [], intensity = 1): Dose {
  const spec = LEVELS[level];
  const last = lastPerformance(ex.id, history);
  if (!last) return { ...start, note: start.note ?? 'New for you' };

  const done = last.sets.filter((s) => s.done && !s.skipped);
  const hit = (s: SetLog) =>
    ex.mode === 'time' ? (s.seconds ?? 0) >= (s.targetSeconds ?? 0) : (s.reps ?? 0) >= (s.targetReps ?? 0);
  const allHit = done.length >= last.sets.length && done.every(hit);
  const struggled = done.length < last.sets.length || done.some((s) => (ex.mode === 'time' ? (s.seconds ?? 0) < (s.targetSeconds ?? 0) * 0.75 : (s.reps ?? 0) < (s.targetReps ?? 0) * 0.75));
  const easyEnough = (last.rpe ?? 7) <= 8;
  const sets = Math.max(start.sets, intensity < 1 ? 1 : Math.min(last.sets.length, spec.maxSets));
  const dose: Dose = { ...start, sets: intensity < 1 ? start.sets : sets, weight: last.weight ?? start.weight };

  if (ex.mode === 'time') {
    const prev = last.targetSeconds ?? start.seconds ?? 30;
    if (intensity < 1) return { ...dose, seconds: Math.min(prev, start.seconds ?? prev), note: 'Lighter today' };
    if (allHit && easyEnough) {
      const next = prev + spec.secStep;
      const cap = Math.max(spec.maxSecs, ex.defaultSeconds ?? 0);
      if (next <= cap) return { ...dose, seconds: next, note: `+${spec.secStep} s vs last time` };
      if (dose.sets < spec.maxSets) return { ...dose, seconds: prev, sets: dose.sets + 1, note: '+1 set vs last time' };
      return { ...dose, seconds: prev, note: harderNote(ex) };
    }
    return { ...dose, seconds: struggled ? Math.max(10, prev - spec.secStep) : prev, note: struggled ? 'Eased back slightly' : 'Same target — own it' };
  }

  const prev = last.targetReps ?? start.reps ?? 10;
  if (intensity < 1) return { ...dose, reps: Math.min(prev, start.reps ?? prev), note: 'Lighter today' };
  if (allHit && easyEnough) {
    if (ex.loadable && last.weight && prev >= 12) {
      return { ...dose, reps: 10, weight: Math.round((last.weight + 1) * 2) / 2, note: '+1 kg, back to 10 reps' };
    }
    const next = prev + spec.repStep;
    if (next <= spec.maxReps) return { ...dose, reps: next, note: `+${spec.repStep} rep${spec.repStep > 1 ? 's' : ''} vs last time` };
    if (dose.sets < spec.maxSets) return { ...dose, reps: prev, sets: dose.sets + 1, note: '+1 set vs last time' };
    return { ...dose, reps: prev, note: harderNote(ex) };
  }
  return {
    ...dose,
    reps: struggled ? Math.max(3, prev - spec.repStep) : prev,
    note: struggled ? 'Eased back slightly' : 'Same target — own it',
  };
}

function harderNote(ex: Exercise): string {
  const h = getExercise(ex.harder);
  return h ? `Mastered — try ${h.name} next` : 'Top of the range — great work';
}

/* ---------------- selection ---------------- */

interface PickCtx extends Constraints {
  level: Level;
  rand: () => number;
  favorites: string[];
  recent1: Set<string>;
  recent3: Set<string>;
  chosen: Set<string>;
  chosenPatterns: Map<string, number>;
  catalog: readonly Exercise[];
}

function score(ex: Exercise, c: PickCtx): number {
  const lvl = DIFF_RANK[c.level];
  const d = DIFF_RANK[ex.difficulty];
  let s = c.rand() * 0.45;
  if (d === lvl) s += 0.35;
  else if (d === lvl - 1) s += 0.18;
  else if (d < lvl) s += 0.02;
  else s -= 0.6; // harder than the user's level: last resort only
  if (c.favorites.includes(ex.id)) s += 0.22;
  if (c.recent1.has(ex.id)) s -= 0.3;
  else if (c.recent3.has(ex.id)) s -= 0.1;
  if (!c.bodyweightOnly && ex.equipment.some((e) => c.equipment.includes(e))) s += 0.12;
  s -= (c.chosenPatterns.get(`${ex.category}:${ex.pattern}`) ?? 0) * 0.25;
  return s;
}

function pick(c: PickCtx, filter: (e: Exercise) => boolean): Exercise | undefined {
  let best: Exercise | undefined;
  let bestScore = -Infinity;
  for (const ex of c.catalog) {
    if (c.chosen.has(ex.id) || !filter(ex) || !isEligible(ex, c)) continue;
    // never give beginners advanced moves
    if (c.level === 'beginner' && ex.difficulty === 'advanced') continue;
    const sc = score(ex, c);
    if (sc > bestScore) {
      bestScore = sc;
      best = ex;
    }
  }
  if (best) {
    c.chosen.add(best.id);
    const k = `${best.category}:${best.pattern}`;
    c.chosenPatterns.set(k, (c.chosenPatterns.get(k) ?? 0) + 1);
  }
  return best;
}

let keySeq = 0;
const newKey = (id: string) => `${id}-${Date.now().toString(36)}-${(keySeq++).toString(36)}`;

function plannedFrom(ex: Exercise, block: PlannedExercise['block'], dose: Dose, rest: number): PlannedExercise {
  return {
    key: newKey(ex.id),
    exerciseId: ex.id,
    block,
    sets: dose.sets,
    reps: ex.mode === 'reps' ? dose.reps : undefined,
    seconds: ex.mode === 'time' ? dose.seconds : undefined,
    restSeconds: rest,
    weight: ex.loadable ? dose.weight : undefined,
    progressNote: dose.note,
  };
}

function warmupItem(ex: Exercise): PlannedExercise {
  const dose: Dose =
    ex.mode === 'time'
      ? { sets: 1, seconds: clamp(roundTo5(ex.defaultSeconds ?? 30), 20, 40) }
      : { sets: 1, reps: clamp(ex.defaultReps ?? 8, 5, 12) };
  return plannedFrom(ex, 'warmup', dose, WARMUP_REST);
}

function cooldownItem(ex: Exercise): PlannedExercise {
  const dose: Dose =
    ex.mode === 'time' ? { sets: 1, seconds: clamp(roundTo5(ex.defaultSeconds ?? 30), 20, 45) } : { sets: 1, reps: clamp(ex.defaultReps ?? 6, 4, 10) };
  return plannedFrom(ex, 'cooldown', dose, WARMUP_REST);
}

export function mainItem(ex: Exercise, level: Level, history: WorkoutSession[], intensity: number, mobilityOnly: boolean): PlannedExercise {
  const spec = LEVELS[level];
  const gentle = ex.category === 'mobility' || ex.category === 'recovery';
  let sets = gentle ? (mobilityOnly ? 2 : 1) : spec.sets;
  if (intensity < 1 && !gentle) sets = Math.max(1, sets - 1);
  const start: Dose = { sets, ...baseDose(ex, level, gentle ? 1 : intensity) };
  const dose = gentle ? { ...start, note: undefined } : progressDose(ex, level, start, history, intensity);
  return plannedFrom(ex, 'main', dose, restFor(ex, level, intensity));
}

export function generateWorkout(o: GenerateOptions): WorkoutPlan {
  const seed = o.seed ?? Math.floor(Math.random() * 2 ** 31);
  const rand = mulberry32(seed);
  const history = o.history ?? [];
  const sorted = [...history].sort((a, b) => b.startedAt - a.startedAt);
  const recent1 = new Set(sorted[0]?.exercises.map((e) => e.exerciseId) ?? []);
  const recent3 = new Set(sorted.slice(0, 3).flatMap((s) => s.exercises.map((e) => e.exerciseId)));
  const recovery = o.recovery ?? null;
  const intensity = recovery ? recovery.intensity || 1 : 1;
  const mobilityOnly = !!recovery?.mobilityOnly || o.focus === 'mobility';
  const focus: Focus = mobilityOnly ? 'mobility' : o.focus;
  const budget = Math.max(5, o.minutes) * 60;

  const ctx: PickCtx = {
    equipment: o.equipment,
    bodyweightOnly: o.bodyweightOnly,
    lowImpact: o.lowImpact,
    recovery,
    level: o.level,
    rand,
    favorites: o.favorites ?? [],
    recent1,
    recent3,
    chosen: new Set(),
    chosenPatterns: new Map(),
    catalog: o.catalog ?? EXERCISES,
  };

  /* warm-up & cool-down (not for a pure mobility session) */
  const warmup: PlannedExercise[] = [];
  const cooldown: PlannedExercise[] = [];
  if (focus !== 'mobility') {
    const nWarm = o.minutes <= 10 ? 1 : o.minutes <= 20 ? 2 : 3;
    const pulse = pick(ctx, (e) => e.category === 'cardio' && e.impact === 'low' && e.difficulty === 'beginner');
    if (pulse) warmup.push(warmupItem(pulse));
    while (warmup.length < nWarm) {
      const m = pick(ctx, (e) => e.category === 'mobility' && e.pattern !== 'stretch' && e.difficulty !== 'advanced');
      if (!m) break;
      warmup.push(warmupItem(m));
    }
    const nCool = o.minutes <= 15 ? 1 : 2;
    while (cooldown.length < nCool) {
      const s = pick(ctx, (e) => (e.category === 'recovery' || e.category === 'mobility') && (e.pattern === 'stretch' || e.category === 'recovery') && e.impact === 'low');
      if (!s) break;
      cooldown.push(cooldownItem(s));
    }
  }

  /* main block */
  const main: PlannedExercise[] = [];
  let used = estimateSeconds([...warmup, ...cooldown]) + (warmup.length && cooldown.length ? WARMUP_REST : 0);
  const slots = SLOTS[focus];
  let misses = 0;
  for (let i = 0; i < 40 && used < budget * 0.97; i++) {
    const cat = slots[i % slots.length];
    const ex = pick(ctx, (e) => e.category === cat);
    if (!ex) {
      if (++misses > slots.length) break;
      continue;
    }
    misses = 0;
    const item = mainItem(ex, o.level, history, intensity, mobilityOnly);
    let t = itemSeconds(item);
    if (used + t > budget * 1.03) {
      // try fewer sets before giving up
      while (item.sets > 1 && used + t > budget * 1.03) {
        item.sets -= 1;
        t = itemSeconds(item);
      }
      if (used + t > budget * 1.03 || (main.length >= 2 && item.sets < 2 && !mobilityOnly)) {
        ctx.chosen.delete(ex.id);
        break;
      }
    }
    main.push(item);
    used += t;
  }

  /* fill leftover time with extra sets (never above the level's max) */
  const spec = LEVELS[o.level];
  let guard = 0;
  while (main.length && budget - used > 45 && guard++ < 30) {
    let added = false;
    for (const item of main) {
      const ex = getExercise(item.exerciseId);
      if (!ex) continue;
      const max = mobilityOnly ? 3 : spec.maxSets;
      if (item.sets >= max) continue;
      const extra = workSeconds(ex, item.reps, item.seconds) + item.restSeconds;
      if (used + extra > budget * 1.03) continue;
      item.sets += 1;
      used += extra;
      added = true;
      if (budget - used <= 45) break;
    }
    if (!added) break;
  }

  const exercises = [...warmup, ...main, ...cooldown];
  const title = mobilityOnly
    ? recovery?.mobilityOnly
      ? 'Recovery mobility'
      : 'Mobility flow'
    : `${FOCUS_LABEL[focus]}${intensity < 1 ? ' · lighter' : ''}`;

  return {
    title,
    level: o.level,
    minutes: o.minutes,
    focus,
    bodyweightOnly: o.bodyweightOnly,
    exercises,
    estimatedSeconds: estimateSeconds(exercises),
    source: 'generated',
    intensity,
    createdAt: Date.now(),
    seed,
  };
}

/* ---------------- replacing exercises ---------------- */

export function alternativesFor(exerciseId: string, c: Constraints, exclude: string[] = [], catalog: readonly Exercise[] = EXERCISES): Exercise[] {
  const ex = getExercise(exerciseId);
  if (!ex) return [];
  const direct = [...ex.alternatives, ex.easier, ex.harder]
    .map((id) => getExercise(id))
    .filter((e): e is Exercise => !!e && e.id !== ex.id);
  const directIds = new Set(direct.map((e) => e.id));
  const similar = catalog
    .filter((e) => e.id !== ex.id && !directIds.has(e.id) && e.category === ex.category)
    .sort((a, b) => {
      const pa = a.pattern === ex.pattern ? 0 : 1;
      const pb = b.pattern === ex.pattern ? 0 : 1;
      if (pa !== pb) return pa - pb;
      return Math.abs(DIFF_RANK[a.difficulty] - DIFF_RANK[ex.difficulty]) - Math.abs(DIFF_RANK[b.difficulty] - DIFF_RANK[ex.difficulty]);
    });
  const seen = new Set<string>();
  return [...direct, ...similar]
    .filter((e) => {
      if (seen.has(e.id) || exclude.includes(e.id)) return false;
      seen.add(e.id);
      return isEligible(e, c);
    })
    .slice(0, 8);
}

/** Swap an exercise in a plan, keeping its sets and rest, re-dosing for the new movement. */
export function swapPlanned(item: PlannedExercise, next: Exercise, level: Level, history: WorkoutSession[] = [], intensity = 1): PlannedExercise {
  const start: Dose = { sets: item.sets, ...baseDose(next, level, intensity) };
  const dose = item.block === 'main' ? progressDose(next, level, start, history, intensity) : start;
  return {
    ...item,
    exerciseId: next.id,
    reps: next.mode === 'reps' ? dose.reps : undefined,
    seconds: next.mode === 'time' ? dose.seconds : undefined,
    weight: next.loadable ? dose.weight : undefined,
    sets: item.sets,
    progressNote: dose.note,
  };
}

/* ---------------- routines ---------------- */

export function planFromRoutine(r: Routine, c: Constraints & { level: Level }, history: WorkoutSession[] = []): WorkoutPlan {
  const recovery = c.recovery ?? null;
  const intensity = recovery ? recovery.intensity || 1 : 1;
  const used = new Set<string>();
  const exercises: PlannedExercise[] = [];
  for (const it of r.items) {
    let ex = getExercise(it.exerciseId);
    if (!ex) continue;
    let note: string | undefined;
    if (!isEligible(ex, c)) {
      const alt = alternativesFor(ex.id, c, [...used])[0];
      if (!alt) continue;
      note = `Swapped from ${ex.name} for today`;
      ex = alt;
    }
    used.add(ex.id);
    const sets = intensity < 1 && it.block === 'main' ? Math.max(1, it.sets - 1) : it.sets;
    const start: Dose = {
      sets,
      reps: ex.mode === 'reps' ? Math.max(1, Math.round((it.reps ?? ex.defaultReps ?? 10) * (intensity < 1 ? intensity : 1))) : undefined,
      seconds: ex.mode === 'time' ? roundTo5((it.seconds ?? ex.defaultSeconds ?? 30) * (intensity < 1 ? intensity : 1)) : undefined,
      weight: it.weight,
    };
    const dose = it.block === 'main' && !note ? progressDose(ex, c.level, start, history, intensity) : start;
    // a routine's own numbers are the floor — progression only ever adds
    if (it.block === 'main' && intensity >= 1 && !note) {
      if (ex.mode === 'reps' && (dose.reps ?? 0) < (it.reps ?? 0) && !dose.weight) dose.reps = it.reps;
      if (ex.mode === 'time' && (dose.seconds ?? 0) < (it.seconds ?? 0)) dose.seconds = it.seconds;
      dose.sets = Math.max(dose.sets, it.sets);
    }
    const p = plannedFrom(ex, it.block, dose, it.restSeconds);
    p.progressNote = note ?? dose.note;
    exercises.push(p);
  }
  return {
    title: r.name,
    level: c.level,
    minutes: Math.max(5, Math.round(estimateSeconds(exercises) / 60)),
    focus: r.focus,
    bodyweightOnly: c.bodyweightOnly,
    exercises,
    estimatedSeconds: estimateSeconds(exercises),
    source: 'routine',
    routineId: r.id,
    intensity,
    createdAt: Date.now(),
    seed: 0,
  };
}

export function routineFromPlan(plan: WorkoutPlan, name: string): Omit<Routine, 'id' | 'createdAt' | 'updatedAt'> {
  return {
    name,
    level: plan.level,
    focus: plan.focus,
    items: plan.exercises.map((p) => ({
      exerciseId: p.exerciseId,
      sets: p.sets,
      reps: p.reps,
      seconds: p.seconds,
      restSeconds: p.restSeconds,
      block: p.block,
      weight: p.weight,
    })),
  };
}

/* ---------------- live workout helpers ---------------- */

export function logsFromPlan(plan: WorkoutPlan): ExerciseLog[] {
  return plan.exercises.map((p) => {
    const ex = getExercise(p.exerciseId);
    return {
      key: p.key,
      exerciseId: p.exerciseId,
      name: ex?.name ?? p.exerciseId,
      block: p.block,
      restSeconds: p.restSeconds,
      sets: Array.from({ length: Math.max(1, p.sets) }, () => ({
        targetReps: p.reps,
        targetSeconds: p.seconds,
        weight: p.weight,
        done: false,
      })),
    };
  });
}

/** Re-dose an exercise log after replacing it mid-workout (completed sets stay as they were). */
export function replaceInLog(log: ExerciseLog, next: Exercise, level: Level, history: WorkoutSession[], intensity: number): ExerciseLog {
  const planned = swapPlanned(
    { key: log.key, exerciseId: log.exerciseId, block: log.block, sets: log.sets.length, restSeconds: log.restSeconds },
    next,
    level,
    history,
    intensity,
  );
  return {
    ...log,
    exerciseId: next.id,
    name: next.name,
    replacedFrom: log.replacedFrom ?? log.exerciseId,
    skipped: false,
    sets: log.sets.map((s) =>
      s.done ? s : { targetReps: planned.reps, targetSeconds: planned.seconds, weight: planned.weight, done: false },
    ),
  };
}
