/* ------------------------------------------------------------------
 * Breathing timing and calm-mind statistics (pure, unit-tested).
 * ------------------------------------------------------------------ */
import type { BreathPhase, BreathTechnique } from '../data/mind';
import type { MindSession, MoodEntry } from '../data/types';
import { addDays, daysInRange, todayKey } from '../lib/dates';

export function cycleSeconds(t: Pick<BreathTechnique, 'phases'>): number {
  return t.phases.reduce((s, p) => s + p.seconds, 0);
}

/** Whole cycles that fit the chosen minutes (at least 1). Sessions always end after a breath out. */
export function cyclesFor(t: Pick<BreathTechnique, 'phases'>, minutes: number): number {
  return Math.max(1, Math.round((minutes * 60) / cycleSeconds(t)));
}

export interface PhaseState {
  index: number;
  phase: BreathPhase;
  /** seconds into this phase */
  elapsed: number;
  /** seconds left in this phase */
  remaining: number;
  /** 0..1 progress through this phase */
  progress: number;
  cycle: number;
  done: boolean;
}

export function phaseAt(t: Pick<BreathTechnique, 'phases'>, seconds: number, totalCycles: number): PhaseState {
  const len = cycleSeconds(t);
  const total = len * totalCycles;
  const s = Math.max(0, Math.min(seconds, total - 1e-6));
  const cycle = Math.floor(s / len);
  let within = s - cycle * len;
  let index = 0;
  for (; index < t.phases.length - 1; index++) {
    if (within < t.phases[index].seconds) break;
    within -= t.phases[index].seconds;
  }
  const phase = t.phases[index];
  return {
    index,
    phase,
    elapsed: within,
    remaining: Math.max(0, phase.seconds - within),
    progress: Math.min(1, within / phase.seconds),
    cycle,
    done: seconds >= total,
  };
}

const ease = (x: number) => 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, x)));
export const SMALL = 0.42;
export const LARGE = 1;

/**
 * Size of the breathing circle (SMALL…LARGE) at a moment:
 * grows on the way in, stays during holds, shrinks on the way out.
 */
export function circleScale(t: Pick<BreathTechnique, 'phases'>, st: PhaseState): number {
  // level before this phase
  let level = SMALL;
  const order = t.phases;
  // walk the cycle from the start to find the level at the start of this phase
  for (let i = 0; i < st.index; i++) level = endLevel(order[i], level, order, i);
  const target = endLevel(st.phase, level, order, st.index);
  return level + (target - level) * ease(st.progress);
}

function endLevel(p: BreathPhase, start: number, phases: BreathPhase[], i: number): number {
  if (p.type === 'in') {
    // if a top-up follows, the first breath fills most of the way
    return phases[i + 1]?.type === 'top-up' ? 0.86 : LARGE;
  }
  if (p.type === 'top-up') return LARGE;
  if (p.type === 'out') return SMALL;
  return start; // hold / rest
}

/* ---------------- stats ---------------- */

export function mindfulMinutesByDay(sessions: MindSession[], days = 7, today = todayKey()): { date: string; minutes: number }[] {
  return daysInRange(addDays(today, -(days - 1)), today).map((date) => ({
    date,
    minutes: Math.round(sessions.filter((s) => s.date === date).reduce((a, s) => a + s.durationSec, 0) / 60),
  }));
}

export function mindfulMinutes(sessions: MindSession[], date = todayKey()): number {
  return Math.round(sessions.filter((s) => s.date === date).reduce((a, s) => a + s.durationSec, 0) / 60);
}

/** Days in a row with at least one calm session (today doesn't break it until it's over). */
export function calmStreak(sessions: MindSession[], today = todayKey()): number {
  const days = new Set(sessions.filter((s) => s.durationSec >= 30).map((s) => s.date));
  let d = days.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (days.has(d) && n < 3650) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

/** Average change in mood from before to after a session (positive = felt better). */
export function averageMoodLift(sessions: MindSession[]): { lift: number; count: number } | undefined {
  const pairs = sessions.filter((s) => s.moodBefore != null && s.moodAfter != null);
  if (!pairs.length) return undefined;
  const lift = pairs.reduce((a, s) => a + (s.moodAfter! - s.moodBefore!), 0) / pairs.length;
  return { lift: Math.round(lift * 10) / 10, count: pairs.length };
}

export function averageMood(moods: MoodEntry[], days = 7, today = todayKey()): number | undefined {
  const from = addDays(today, -(days - 1));
  const list = moods.filter((m) => m.date >= from && m.date <= today);
  if (!list.length) return undefined;
  return Math.round((list.reduce((a, m) => a + m.mood, 0) / list.length) * 10) / 10;
}

/** Most frequent feelings in the period. */
export function topFeelings(moods: MoodEntry[], days = 30, today = todayKey(), limit = 3): { feeling: string; count: number }[] {
  const from = addDays(today, -(days - 1));
  const counts = new Map<string, number>();
  for (const m of moods) if (m.date >= from) for (const f of m.feelings) counts.set(f, (counts.get(f) ?? 0) + 1);
  return [...counts.entries()]
    .map(([feeling, count]) => ({ feeling, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}
