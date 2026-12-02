import { describe, expect, it } from 'vitest';
import 'fake-indexeddb/auto';
import { GROUNDING_STEPS, PROGRAMS, TECHNIQUES, getTechnique, stepsSeconds, suggestTechnique } from '../data/mind';
import { averageMood, averageMoodLift, calmStreak, circleScale, cycleSeconds, cyclesFor, mindfulMinutes, mindfulMinutesByDay, phaseAt, SMALL, LARGE, topFeelings } from './mind';
import { buildBackup, restoreBackup, validateBackup } from './backup';
import { FitMateDB, ensureDefaults } from '../db/db';
import type { MindSession, MoodEntry } from '../data/types';

const session = (date: string, durationSec: number, extra: Partial<MindSession> = {}): MindSession => ({
  date,
  startedAt: new Date(date + 'T08:00:00').getTime(),
  durationSec,
  kind: 'breathing',
  programId: 'box',
  title: 'Box Breathing',
  completed: true,
  ...extra,
});

describe('breathing content', () => {
  it('every technique has a sane rhythm and ends on a breath out', () => {
    expect(TECHNIQUES.length).toBeGreaterThanOrEqual(7);
    for (const t of TECHNIQUES) {
      expect(t.phases.length).toBeGreaterThanOrEqual(2);
      expect(t.phases.some((p) => p.type === 'in')).toBe(true);
      expect(t.phases.some((p) => p.type === 'out')).toBe(true);
      for (const p of t.phases) expect(p.seconds).toBeGreaterThan(0);
      const per = cycleSeconds(t);
      // 2 to 8 breaths a minute: slow, calming breathing — never fast breathing
      expect(60 / per, t.id).toBeGreaterThanOrEqual(2.5);
      expect(60 / per, t.id).toBeLessThanOrEqual(8);
      expect(t.minutes).toContain(t.defaultMinutes);
    }
  });
  it('techniques with breath holds carry a caution note', () => {
    for (const t of TECHNIQUES) if (t.phases.some((p) => p.type === 'hold' && p.seconds >= 4)) expect(t.caution, t.id).toBeTruthy();
  });
  it('guided programs have content and sensible lengths', () => {
    for (const p of PROGRAMS) {
      if (p.steps) {
        expect(stepsSeconds(p.steps)).toBeGreaterThan(90);
        expect(stepsSeconds(p.steps)).toBeLessThan(15 * 60);
      }
      if (p.breathFirst) expect(getTechnique(p.breathFirst.techniqueId)).toBeDefined();
    }
    expect(GROUNDING_STEPS.map((g) => g.count)).toEqual([5, 4, 3, 2, 1]);
  });
  it('suggests something sensible for the moment', () => {
    expect(suggestTechnique(23).id).toBe('478');
    expect(suggestTechnique(8).id).toBe('coherent');
    expect(suggestTechnique(14, 1).id).toBe('sigh');
  });
});

describe('breathing timing', () => {
  const box = getTechnique('box')!;
  it('rounds sessions to whole cycles', () => {
    expect(cycleSeconds(box)).toBe(16);
    expect(cyclesFor(box, 4)).toBe(15);
    expect(cyclesFor(box, 0.1)).toBe(1);
  });
  it('walks through the phases in order', () => {
    expect(phaseAt(box, 0, 3).phase.label).toBe('Breathe in');
    expect(phaseAt(box, 5, 3).phase.label).toBe('Hold');
    expect(phaseAt(box, 9, 3).phase.label).toBe('Breathe out');
    expect(phaseAt(box, 13, 3).phase.type).toBe('hold');
    const st = phaseAt(box, 17, 3);
    expect(st.cycle).toBe(1);
    expect(st.phase.type).toBe('in');
    expect(st.remaining).toBeCloseTo(3);
    expect(phaseAt(box, 48, 3).done).toBe(true);
  });
  it('the circle grows on the in-breath, holds, and shrinks on the out-breath', () => {
    const at = (s: number) => circleScale(box, phaseAt(box, s, 2));
    expect(at(0)).toBeCloseTo(SMALL, 2);
    expect(at(2)).toBeGreaterThan(SMALL);
    expect(at(3.99)).toBeCloseTo(LARGE, 1);
    expect(at(6)).toBeCloseTo(LARGE, 2); // hold: stays full
    expect(at(10)).toBeLessThan(LARGE);
    expect(at(14)).toBeCloseTo(SMALL, 2); // hold with empty lungs
  });
  it('the calming sigh tops up before the long breath out', () => {
    const sigh = getTechnique('sigh')!;
    const afterFirst = circleScale(sigh, phaseAt(sigh, 2.49, 1));
    const afterTopUp = circleScale(sigh, phaseAt(sigh, 3.49, 1));
    expect(afterFirst).toBeLessThan(afterTopUp);
    expect(afterTopUp).toBeCloseTo(LARGE, 1);
  });
});

describe('calm stats', () => {
  const today = '2026-12-01';
  it('mindful minutes and streak', () => {
    const s = [session('2026-12-01', 300), session('2026-12-01', 90), session('2026-11-30', 120), session('2026-11-29', 60), session('2026-11-27', 600)];
    expect(mindfulMinutes(s, today)).toBe(7);
    expect(calmStreak(s, today)).toBe(3);
    expect(mindfulMinutesByDay(s, 7, today).map((d) => d.minutes)).toEqual([0, 0, 10, 0, 1, 2, 7]);
  });
  it('mood lift before → after and averages', () => {
    const s = [session(today, 120, { moodBefore: 2, moodAfter: 4 }), session(today, 120, { moodBefore: 3, moodAfter: 3 }), session(today, 120)];
    expect(averageMoodLift(s)).toEqual({ lift: 1, count: 2 });
    const moods: MoodEntry[] = [
      { date: today, createdAt: 1, mood: 4, feelings: ['Calm', 'Grateful'], contexts: [] },
      { date: today, createdAt: 2, mood: 2, feelings: ['Stressed', 'Calm'], contexts: ['Work'] },
    ];
    expect(averageMood(moods, 7, today)).toBe(3);
    expect(topFeelings(moods, 30, today)[0]).toEqual({ feeling: 'Calm', count: 2 });
  });
});

describe('backup with calm data', () => {
  it('round-trips mind sessions, moods and gratitude', async () => {
    const a = new FitMateDB('mind-a');
    await ensureDefaults(a);
    await a.mindSessions.add(session('2026-12-01', 240, { moodBefore: 2, moodAfter: 4 }));
    await a.moods.add({ date: '2026-12-01', createdAt: 5, mood: 4, feelings: ['Calm'], contexts: ['Work'], note: 'ok' });
    await a.journal.add({ date: '2026-12-01', createdAt: 6, kind: 'gratitude', items: ['Sunshine', 'Tea'] });
    const v = validateBackup(JSON.parse(JSON.stringify(await buildBackup(a))));
    expect(v.ok).toBe(true);
    expect(v.counts.mindSessions).toBe(1);
    expect(v.counts.moods).toBe(1);
    expect(v.counts.journal).toBe(1);
    const b = new FitMateDB('mind-b');
    await restoreBackup(b, v.data!);
    expect((await b.mindSessions.toArray())[0].moodAfter).toBe(4);
    expect((await b.journal.toArray())[0].items).toEqual(['Sunshine', 'Tea']);
  });
  it('still accepts version-1 backups and rejects bad mind records', () => {
    const old = validateBackup({ app: 'FitMate', schemaVersion: 1, data: { bodyMetrics: [{ date: '2026-11-01', weight: 80, updatedAt: 1 }] } });
    expect(old.ok).toBe(true);
    expect(old.data?.mindSessions).toEqual([]);
    const bad = validateBackup({ app: 'FitMate', schemaVersion: 2, data: { moods: [{ date: '2026-11-01', createdAt: 1, mood: 9, feelings: [], contexts: [] }], journal: [{ date: '2026-11-01', createdAt: 1, kind: 'gratitude', items: ['ok'] }] } });
    expect(bad.counts.moods).toBe(0);
    expect(bad.counts.journal).toBe(1);
    expect(bad.skipped).toBe(1);
  });
});

describe('calm sounds', () => {
  it('Slow Drift slows from 60 to 50 beats a minute over 8 minutes, then stays', async () => {
    const { driftBpm } = await import('../lib/soundscape');
    expect(driftBpm(0)).toBe(60);
    expect(driftBpm(240)).toBeCloseTo(55);
    expect(driftBpm(480)).toBe(50);
    expect(driftBpm(1200)).toBe(50);
    for (let t = 0; t < 600; t += 30) expect(driftBpm(t + 30)).toBeLessThanOrEqual(driftBpm(t));
  });
  it('every sound is described, and the science notes are honest', async () => {
    const { SOUNDS, SCIENCE } = await import('../data/sounds');
    expect(SOUNDS.map((s) => s.id)).toEqual(['drift', 'ocean', 'rain', 'brown', 'theta']);
    for (const s of SOUNDS) expect(s.about.length).toBeGreaterThan(40);
    expect(SOUNDS.find((s) => s.id === 'theta')?.headphones).toBe(true);
    expect(SCIENCE.some((x) => /not published/i.test(x.text))).toBe(true);
  });
  it('listening sessions survive a backup', () => {
    const v = validateBackup({ app: 'FitMate', schemaVersion: 2, data: { mindSessions: [session('2026-12-02', 600, { kind: 'sound', programId: 'sound-drift', title: 'Slow Drift' })] } });
    expect(v.counts.mindSessions).toBe(1);
  });
});
