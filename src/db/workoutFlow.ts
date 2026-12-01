import { db } from './db';
import { clearActive, saveActive, saveSession, touchRoutine } from './repo';
import type { ActiveWorkout, WorkoutPlan, WorkoutSession } from '../data/types';
import { logsFromPlan } from '../engine/workout';
import { sessionTotals } from '../engine/stats';
import { toKey } from '../lib/dates';

export async function startWorkout(plan: WorkoutPlan, checkInId?: number): Promise<void> {
  const now = Date.now();
  const active: ActiveWorkout = {
    id: 'active',
    plan,
    logs: logsFromPlan(plan),
    exIndex: 0,
    setIndex: 0,
    phase: 'work',
    timerRunning: false,
    paused: false,
    startedAt: now,
    activeMs: 0,
    resumedAt: now,
    checkInId,
  };
  await saveActive(active);
  if (plan.routineId != null) await touchRoutine(plan.routineId).catch(() => undefined);
}

export function activeSeconds(a: Pick<ActiveWorkout, 'activeMs' | 'resumedAt' | 'paused'>, now = Date.now()): number {
  return Math.round((a.activeMs + (!a.paused && a.resumedAt ? now - a.resumedAt : 0)) / 1000);
}

/** Save the workout to history and clear the in-progress state. Returns the new session id. */
export async function finishWorkout(a: ActiveWorkout, completed: boolean): Promise<number> {
  const now = Date.now();
  const latestWeight = (await db.bodyMetrics.orderBy('date').reverse().toArray()).find((m) => m.weight != null)?.weight;
  const durationSec = activeSeconds(a, now);
  const totals = sessionTotals(a.logs, latestWeight ?? 70, durationSec);
  const session: Omit<WorkoutSession, 'id'> = {
    date: toKey(new Date(a.startedAt)),
    startedAt: a.startedAt,
    endedAt: now,
    durationSec,
    title: a.plan.title,
    level: a.plan.level,
    plannedMinutes: a.plan.minutes,
    focus: a.plan.focus,
    source: a.plan.source,
    routineId: a.plan.routineId,
    status: completed ? 'completed' : 'partial',
    exercises: a.logs.map((l) => ({
      ...l,
      skipped: l.skipped || l.sets.every((s) => !s.done),
    })),
    totalReps: totals.reps,
    totalSets: totals.sets,
    volumeKg: totals.volumeKg,
    calories: totals.calories,
    checkInId: a.checkInId,
  };
  const id = await saveSession(session);
  await clearActive();
  return id;
}

export async function discardWorkout(): Promise<void> {
  await clearActive();
}
