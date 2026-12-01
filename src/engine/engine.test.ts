import { describe, expect, it } from 'vitest';
import 'fake-indexeddb/auto';
import { EXERCISES, getExercise, hasEquipment } from '../data/catalog';
import { CATEGORIES, DURATIONS, type CheckInInput, type WorkoutSession } from '../data/types';
import { POSES, sample } from '../data/poses';
import { assessRecovery, DEFAULT_CHECKIN } from './recovery';
import { alternativesFor, estimateSeconds, generateWorkout, logsFromPlan, planFromRoutine, progressDose, baseDose, isEligible } from './workout';
import { dayStreak, goalProgress, movingAverage, newRecords, personalRecords, summarize, weekStreak } from './stats';
import { buildBackup, parseBackupText, restoreBackup, validateBackup } from './backup';
import { FitMateDB, ensureDefaults } from '../db/db';

const ci = (p: Partial<CheckInInput>) => assessRecovery({ ...DEFAULT_CHECKIN, ...p });

function session(date: string, exerciseId: string, reps: number[], target: number, extra: Partial<WorkoutSession> = {}): WorkoutSession {
  return {
    date,
    startedAt: new Date(date + 'T10:00:00').getTime(),
    endedAt: new Date(date + 'T10:30:00').getTime(),
    durationSec: 1200,
    title: 'Test',
    level: 'intermediate',
    plannedMinutes: 20,
    focus: 'full',
    source: 'generated',
    status: 'completed',
    exercises: [
      {
        key: 'k',
        exerciseId,
        name: getExercise(exerciseId)?.name ?? exerciseId,
        block: 'main',
        restSeconds: 45,
        sets: reps.map((r) => ({ targetReps: target, reps: r, done: true })),
      },
    ],
    totalReps: reps.reduce((a, b) => a + b, 0),
    totalSets: reps.length,
    volumeKg: 0,
    calories: 100,
    ...extra,
  };
}

/* ---------------- catalog & poses ---------------- */
describe('catalog', () => {
  it('has at least 100 exercises across all 10 categories', () => {
    expect(EXERCISES.length).toBeGreaterThanOrEqual(100);
    for (const c of CATEGORIES) expect(EXERCISES.filter((e) => e.category === c).length).toBeGreaterThanOrEqual(8);
  });
  it('has unique ids and valid links', () => {
    const ids = new Set(EXERCISES.map((e) => e.id));
    expect(ids.size).toBe(EXERCISES.length);
    for (const e of EXERCISES) {
      for (const a of e.alternatives) expect(ids.has(a), `${e.id} → ${a}`).toBe(true);
      if (e.easier) expect(ids.has(e.easier)).toBe(true);
      if (e.harder) expect(ids.has(e.harder)).toBe(true);
      expect(POSES[e.animation], `${e.id} pose`).toBeDefined();
    }
  });
  it('every pose solves to finite coordinates through the whole loop', () => {
    for (const [key, pose] of Object.entries(POSES)) {
      for (let t = 0; t < 1; t += 0.1) {
        const s = sample(pose, t);
        for (const v of [s.head, s.handN, s.handF, s.ankleN, s.ankleF, s.kneeN, s.elbowN]) {
          expect(Number.isFinite(v[0]) && Number.isFinite(v[1]), key).toBe(true);
        }
      }
    }
  });
});

/* ---------------- recovery ---------------- */
describe('recovery rules', () => {
  it('neutral "OK / normal" answers read as ready', () => {
    const r = ci({});
    expect(r.status).toBe('ready');
    expect(r.score).toBeGreaterThanOrEqual(85);
  });
  it('feeling fine → ready, no blocks', () => {
    const r = ci({ energy: 4, sleepHours: 8, sleepQuality: 4, fatigue: 2 });
    expect(r.status).toBe('ready');
    expect(r.blocked).toBe(false);
    expect(r.intensity).toBe(1);
  });
  it('fever or chills block strenuous training and rest-only', () => {
    for (const s of ['fever', 'chills'] as const) {
      const r = ci({ symptoms: [s] });
      expect(r.blocked).toBe(true);
      expect(r.restOnly).toBe(true);
      expect(r.status).toBe('rest');
    }
  });
  it('unexplained intense pain blocks and recommends medical assessment', () => {
    const r = ci({ intensePain: true });
    expect(r.blocked).toBe(true);
    expect(r.seekMedical).toBe(true);
  });
  it('chest pain recommends medical help', () => {
    expect(ci({ symptoms: ['chest-pain'] }).seekMedical).toBe(true);
  });
  it('moderate knee pain avoids the knee and jumping, never trains through it', () => {
    const r = ci({ jointPain: 2, painJoints: ['knee'] });
    expect(r.blocked).toBe(false);
    expect(r.avoidJoints).toContain('knee');
    expect(r.avoidHighImpact).toBe(true);
    const plan = generateWorkout({ minutes: 30, level: 'intermediate', focus: 'lower', bodyweightOnly: true, equipment: [], lowImpact: false, recovery: r, seed: 1 });
    for (const p of plan.exercises) expect(getExercise(p.exerciseId)!.jointStress).not.toContain('knee');
  });
  it('severe joint pain blocks; warning signs recommend assessment', () => {
    expect(ci({ jointPain: 3, painJoints: ['shoulder'] }).blocked).toBe(true);
    expect(ci({ jointPain: 1, painJoints: ['wrist'], painFlags: ['swelling'] }).seekMedical).toBe(true);
  });
  it('ordinary soreness is not treated like injury', () => {
    const mild = ci({ soreness: 1, soreAreas: ['legs'] });
    expect(mild.blocked).toBe(false);
    expect(mild.avoidGroups).toEqual([]);
    const moderate = ci({ soreness: 2, soreAreas: ['legs'] });
    expect(moderate.blocked).toBe(false);
    expect(moderate.avoidGroups).toContain('legs');
    expect(moderate.seekMedical).toBe(false);
  });
  it('head cold only → lighter, not blocked', () => {
    const r = ci({ symptoms: ['head-cold'] });
    expect(r.blocked).toBe(false);
    expect(r.status).toBe('lighter');
  });
  it('persistent symptoms recommend a medical check', () => {
    expect(ci({ soreness: 2, persistent: true }).seekMedical).toBe(true);
  });
  it('exhaustion suggests a recovery session', () => {
    const r = ci({ fatigue: 5, energy: 1, sleepHours: 4 });
    expect(r.mobilityOnly).toBe(true);
    const plan = generateWorkout({ minutes: 20, level: 'beginner', focus: 'full', bodyweightOnly: true, equipment: [], lowImpact: false, recovery: r, seed: 3 });
    for (const p of plan.exercises) expect(['mobility', 'recovery']).toContain(getExercise(p.exerciseId)!.category);
  });
});

/* ---------------- workout engine ---------------- */
describe('workout generation', () => {
  it('fits every duration and level within ±25%', () => {
    for (const minutes of DURATIONS)
      for (const level of ['beginner', 'intermediate', 'advanced'] as const)
        for (const focus of ['full', 'upper', 'lower', 'core', 'cardio', 'mobility'] as const) {
          const plan = generateWorkout({ minutes, level, focus, bodyweightOnly: true, equipment: [], lowImpact: false, seed: minutes * 7 + level.length });
          expect(plan.exercises.length, `${minutes} ${level} ${focus}`).toBeGreaterThanOrEqual(2);
          const ratio = plan.estimatedSeconds / (minutes * 60);
          expect(ratio, `${minutes} ${level} ${focus} = ${plan.estimatedSeconds}s`).toBeGreaterThan(0.7);
          expect(ratio).toBeLessThan(1.25);
        }
  });
  it('bodyweight mode never needs equipment; beginners never get advanced moves', () => {
    for (let seed = 1; seed < 30; seed++) {
      const plan = generateWorkout({ minutes: 30, level: 'beginner', focus: 'full', bodyweightOnly: true, equipment: ['dumbbells'], lowImpact: false, seed });
      for (const p of plan.exercises) {
        const ex = getExercise(p.exerciseId)!;
        expect(hasEquipment(ex, [], true)).toBe(true);
        expect(ex.difficulty).not.toBe('advanced');
      }
    }
  });
  it('low impact removes jumping', () => {
    const plan = generateWorkout({ minutes: 45, level: 'advanced', focus: 'cardio', bodyweightOnly: true, equipment: [], lowImpact: true, seed: 9 });
    for (const p of plan.exercises) expect(getExercise(p.exerciseId)!.impact).toBe('low');
  });
  it('uses equipment the user has when allowed', () => {
    const plan = generateWorkout({ minutes: 45, level: 'intermediate', focus: 'upper', bodyweightOnly: false, equipment: ['dumbbells'], lowImpact: false, seed: 4 });
    expect(plan.exercises.some((p) => getExercise(p.exerciseId)!.equipment.includes('dumbbells'))).toBe(true);
  });
  it('is reproducible from its seed and has no duplicates', () => {
    const o = { minutes: 30, level: 'intermediate' as const, focus: 'full' as const, bodyweightOnly: true, equipment: [], lowImpact: false, seed: 42 };
    const a = generateWorkout(o).exercises.map((e) => e.exerciseId);
    const b = generateWorkout(o).exercises.map((e) => e.exerciseId);
    expect(a).toEqual(b);
    expect(new Set(a).size).toBe(a.length);
  });
  it('alternatives respect constraints', () => {
    const c = { equipment: [], bodyweightOnly: true, lowImpact: true, recovery: null };
    for (const ex of EXERCISES.slice(0, 40)) {
      for (const alt of alternativesFor(ex.id, c)) {
        expect(alt.id).not.toBe(ex.id);
        expect(isEligible(alt, c)).toBe(true);
      }
    }
  });
  it('estimates and logs are consistent', () => {
    const plan = generateWorkout({ minutes: 20, level: 'intermediate', focus: 'full', bodyweightOnly: true, equipment: [], lowImpact: false, seed: 5 });
    expect(estimateSeconds(plan.exercises)).toBe(plan.estimatedSeconds);
    const logs = logsFromPlan(plan);
    expect(logs.reduce((s, l) => s + l.sets.length, 0)).toBe(plan.exercises.reduce((s, p) => s + p.sets, 0));
  });
});

describe('progressive overload', () => {
  const pushUp = EXERCISES.find((e) => e.mode === 'reps' && e.category === 'chest' && !e.loadable)!;
  const start = { sets: 3, ...baseDose(pushUp, 'intermediate') };
  it('adds reps after hitting every target', () => {
    const h = [session('2026-11-01', pushUp.id, [10, 10, 10], 10, { rpe: 7 })];
    const d = progressDose(pushUp, 'intermediate', start, h);
    expect(d.reps).toBe(12);
    expect(d.note).toMatch(/\+2/);
  });
  it('holds or eases after missing targets', () => {
    const h = [session('2026-11-01', pushUp.id, [10, 6, 5], 10)];
    expect(progressDose(pushUp, 'intermediate', start, h).reps).toBeLessThanOrEqual(10);
  });
  it('does not progress after a maximal effort (RPE 9+)', () => {
    const h = [session('2026-11-01', pushUp.id, [10, 10, 10], 10, { rpe: 9 })];
    expect(progressDose(pushUp, 'intermediate', start, h).reps).toBe(10);
  });
  it('never progresses on a lighter recovery day', () => {
    const h = [session('2026-11-01', pushUp.id, [10, 10, 10], 10, { rpe: 6 })];
    expect(progressDose(pushUp, 'intermediate', { sets: 2, reps: 8 }, h, 0.8).reps).toBeLessThanOrEqual(10);
  });
  it('adds a set at the top of the rep range', () => {
    const h = [session('2026-11-01', pushUp.id, [20, 20, 20], 20, { rpe: 7 })];
    const d = progressDose(pushUp, 'intermediate', start, h);
    expect(d.sets).toBe(4);
  });
  it('routines never go below their own numbers', () => {
    const plan = planFromRoutine(
      { name: 'R', level: 'beginner', focus: 'full', createdAt: 0, updatedAt: 0, items: [{ exerciseId: pushUp.id, sets: 3, reps: 14, restSeconds: 60, block: 'main' }] },
      { equipment: [], bodyweightOnly: true, lowImpact: false, recovery: null, level: 'beginner' },
      [],
    );
    expect(plan.exercises[0].reps).toBeGreaterThanOrEqual(14);
  });
});

/* ---------------- stats ---------------- */
describe('tracking calculations', () => {
  it('week streak: recovery days reduce the weekly target and keep the streak', () => {
    const today = '2026-12-02'; // Wednesday
    const sessions = [session('2026-11-24', 'x', [1], 1), session('2026-11-26', 'x', [1], 1), session('2026-11-18', 'x', [1], 1), session('2026-11-20', 'x', [1], 1), session('2026-11-21', 'x', [1], 1)];
    // week of 23 Nov: 2 workouts + 1 recovery day against a goal of 3 → kept
    const logs = [{ date: '2026-11-27', mark: 'recovery' as const, createdAt: 0 }];
    expect(weekStreak(sessions, logs, 3, today)).toBe(2);
    expect(weekStreak(sessions, [], 3, today)).toBe(0);
  });
  it('day streak counts workouts and recovery days, today is not a break', () => {
    const s = [session('2026-11-29', 'x', [1], 1), session('2026-11-30', 'x', [1], 1)];
    const logs = [{ date: '2026-11-28', mark: 'recovery' as const, createdAt: 0 }];
    expect(dayStreak(s, logs, '2026-12-01')).toBe(3);
  });
  it('records and new records', () => {
    const a = session('2026-11-01', 'p', [10, 12], 10);
    const b = session('2026-11-08', 'p', [14, 11], 12);
    expect(personalRecords([a, b]).get('p')?.bestReps).toBe(14);
    expect(newRecords(b, [a]).map((r) => r.value)).toEqual([14]);
    expect(newRecords(a, [])).toEqual([]);
  });
  it('summaries and trends', () => {
    const s = summarize('2026-11-01', '2026-11-30', {
      sessions: [session('2026-11-05', 'p', [10], 10)],
      activity: [{ date: '2026-11-05', steps: 8000, skips: 200, updatedAt: 0 }, { date: '2026-11-06', steps: 4000, updatedAt: 0 }],
      metrics: [{ date: '2026-11-01', weight: 80, updatedAt: 0 }, { date: '2026-11-29', weight: 78.5, updatedAt: 0 }],
      dayLogs: [],
    });
    expect(s.workouts).toBe(1);
    expect(s.avgSteps).toBe(6000);
    expect(s.totalSkips).toBe(200);
    expect(s.weightChange).toBeCloseTo(-1.5);
    expect(movingAverage([{ date: '2026-11-01', value: 80 }, { date: '2026-11-02', value: 82 }], 7)[1].value).toBe(81);
    expect(goalProgress(90, 85, 80)).toBe(0.5);
    expect(goalProgress(60, 63, 66)).toBe(0.5);
  });
});

/* ---------------- backup ---------------- */
describe('backup and restore', () => {
  it('rejects foreign or broken files with a clear reason', () => {
    expect(parseBackupText('not json').ok).toBe(false);
    expect(validateBackup({ app: 'Other' }).ok).toBe(false);
    expect(validateBackup({ app: 'FitMate', schemaVersion: 99, data: {} }).error).toMatch(/newer/);
  });
  it('skips invalid records instead of failing', () => {
    const r = validateBackup({
      app: 'FitMate',
      schemaVersion: 1,
      data: { bodyMetrics: [{ date: '2026-11-01', weight: 80, updatedAt: 1 }, { date: 'bad', weight: 80 }, { date: '2026-11-02', weight: 9999 }] },
    });
    expect(r.ok).toBe(true);
    expect(r.counts.bodyMetrics).toBe(1);
    expect(r.skipped).toBe(2);
  });
  it('round-trips through IndexedDB', async () => {
    const dbA = new FitMateDB('test-a');
    await ensureDefaults(dbA);
    await dbA.bodyMetrics.add({ date: '2026-11-01', weight: 80, waist: 90, updatedAt: 1 });
    await dbA.sessions.add(session('2026-11-02', 'p', [10, 10], 10));
    await dbA.routines.add({ name: 'Mine', level: 'beginner', focus: 'full', createdAt: 1, updatedAt: 1, items: [{ exerciseId: 'p', sets: 2, reps: 10, restSeconds: 30, block: 'main' }] });
    const file = JSON.parse(JSON.stringify(await buildBackup(dbA)));
    const v = validateBackup(file);
    expect(v.ok).toBe(true);
    const dbB = new FitMateDB('test-b');
    await dbB.bodyMetrics.add({ date: '2020-01-01', weight: 50, updatedAt: 1 });
    await restoreBackup(dbB, v.data!);
    expect(await dbB.bodyMetrics.count()).toBe(1);
    expect((await dbB.bodyMetrics.toArray())[0].weight).toBe(80);
    expect(await dbB.sessions.count()).toBe(1);
    expect((await dbB.routines.toArray())[0].name).toBe('Mine');
    expect((await dbB.settings.get('app'))?.id).toBe('app');
  });
});
