/* ------------------------------------------------------------------
 * Backup & restore — a single JSON file the user owns.
 * Restores are validated record-by-record: broken records are skipped
 * (and counted) instead of corrupting the database.
 * ------------------------------------------------------------------ */
import { SCHEMA_VERSION, type FitMateDB } from '../db/db';
import { defaultGoals, defaultSettings } from '../db/db';
import {
  DURATIONS,
  type BackupFile,
  type BodyMetric,
  type CheckIn,
  type DailyActivity,
  type DayLog,
  type Goals,
  type JournalEntry,
  type MindSession,
  type MoodEntry,
  type Routine,
  type Settings,
  type WorkoutSession,
} from '../data/types';
import { isDateKey } from '../lib/dates';

type Data = BackupFile['data'];

export async function buildBackup(database: FitMateDB): Promise<BackupFile> {
  const [settings, goals, bodyMetrics, activity, checkIns, sessions, routines, dayLogs, mindSessions, moods, journal] = await Promise.all([
    database.settings.toArray(),
    database.goals.toArray(),
    database.bodyMetrics.toArray(),
    database.activity.toArray(),
    database.checkIns.toArray(),
    database.sessions.toArray(),
    database.routines.toArray(),
    database.dayLogs.toArray(),
    database.mindSessions.toArray(),
    database.moods.toArray(),
    database.journal.toArray(),
  ]);
  return {
    app: 'FitMate',
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    data: { settings, goals, bodyMetrics, activity, checkIns, sessions, routines, dayLogs, mindSessions, moods, journal },
  };
}

/* ---------------- validation ---------------- */

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown, lo = -Infinity, hi = Infinity) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const optNum = (v: unknown, lo?: number, hi?: number) => v === undefined || v === null || num(v, lo, hi);
const str = (v: unknown, max = 2000) => typeof v === 'string' && v.length <= max;
const optStr = (v: unknown, max?: number) => v === undefined || v === null || str(v, max);
const bool = (v: unknown) => typeof v === 'boolean';
const oneOf = <T extends string>(v: unknown, list: readonly T[]): v is T => typeof v === 'string' && (list as readonly string[]).includes(v);

function validSettings(v: unknown): v is Settings {
  return (
    isObj(v) &&
    v.id === 'app' &&
    oneOf(v.theme, ['dark', 'light', 'system']) &&
    oneOf(v.units, ['metric', 'imperial']) &&
    Array.isArray(v.favorites) &&
    v.favorites.every((f) => str(f, 120))
  );
}

function validGoals(v: unknown): v is Goals {
  return (
    isObj(v) &&
    v.id === 'current' &&
    num(v.workoutsPerWeek, 0, 14) &&
    num(v.dailySteps, 0, 200000) &&
    oneOf(v.level, ['beginner', 'intermediate', 'advanced']) &&
    optNum(v.targetWeight, 20, 400) &&
    optNum(v.targetWaist, 10, 300)
  );
}

function validMetric(v: unknown): v is BodyMetric {
  return (
    isObj(v) &&
    isDateKey(v.date) &&
    optNum(v.weight, 20, 400) &&
    optNum(v.waist, 10, 300) &&
    optNum(v.chest, 10, 300) &&
    optNum(v.hips, 10, 300) &&
    optNum(v.arm, 5, 150) &&
    optNum(v.thigh, 10, 200) &&
    optNum(v.neck, 10, 100) &&
    optNum(v.bodyFat, 1, 80) &&
    optStr(v.note, 1000)
  );
}

function validActivity(v: unknown): v is DailyActivity {
  return isObj(v) && isDateKey(v.date) && optNum(v.steps, 0, 200000) && optNum(v.skips, 0, 100000) && optStr(v.note, 1000);
}

function validCheckIn(v: unknown): v is CheckIn {
  return (
    isObj(v) &&
    isDateKey(v.date) &&
    num(v.createdAt, 0) &&
    num(v.energy, 1, 5) &&
    num(v.fatigue, 1, 5) &&
    num(v.sleepHours, 0, 24) &&
    isObj(v.result) &&
    oneOf((v.result as Record<string, unknown>).status, ['ready', 'lighter', 'recovery', 'rest'])
  );
}

function validSession(v: unknown): v is WorkoutSession {
  return (
    isObj(v) &&
    isDateKey(v.date) &&
    num(v.startedAt, 0) &&
    num(v.endedAt, 0) &&
    num(v.durationSec, 0, 86400) &&
    str(v.title, 200) &&
    oneOf(v.status, ['completed', 'partial']) &&
    Array.isArray(v.exercises) &&
    v.exercises.every(
      (e) =>
        isObj(e) &&
        str(e.exerciseId, 120) &&
        Array.isArray(e.sets) &&
        e.sets.every((s) => isObj(s) && bool(s.done) && optNum(s.reps, 0, 10000) && optNum(s.seconds, 0, 86400) && optNum(s.weight, 0, 1000)),
    ) &&
    num(v.totalReps, 0) &&
    num(v.totalSets, 0) &&
    num(v.volumeKg, 0) &&
    num(v.calories, 0)
  );
}

function validRoutine(v: unknown): v is Routine {
  return (
    isObj(v) &&
    str(v.name, 120) &&
    (v.name as string).trim().length > 0 &&
    Array.isArray(v.items) &&
    v.items.every((i) => isObj(i) && str(i.exerciseId, 120) && num(i.sets, 1, 20) && num(i.restSeconds, 0, 900) && oneOf(i.block, ['warmup', 'main', 'cooldown']))
  );
}

function validDayLog(v: unknown): v is DayLog {
  return isObj(v) && isDateKey(v.date) && oneOf(v.mark, ['recovery', 'skipped', 'rest']);
}

const MIND_KINDS = ['breathing', 'meditation', 'body-scan', 'pmr', 'grounding', 'wind-down', 'sound'] as const;
const optMood = (v: unknown) => v === undefined || v === null || num(v, 1, 5);
const strList = (v: unknown, max = 60, len = 200) => Array.isArray(v) && v.length <= max && v.every((x) => str(x, len));

function validMindSession(v: unknown): v is MindSession {
  return (
    isObj(v) &&
    isDateKey(v.date) &&
    num(v.startedAt, 0) &&
    num(v.durationSec, 0, 86400) &&
    oneOf(v.kind, MIND_KINDS) &&
    str(v.programId, 60) &&
    str(v.title, 120) &&
    bool(v.completed) &&
    optNum(v.cycles, 0, 100000) &&
    optMood(v.moodBefore) &&
    optMood(v.moodAfter)
  );
}

function validMood(v: unknown): v is MoodEntry {
  return isObj(v) && isDateKey(v.date) && num(v.createdAt, 0) && num(v.mood, 1, 5) && strList(v.feelings, 30, 60) && strList(v.contexts, 30, 60) && optStr(v.note, 2000);
}

function validJournal(v: unknown): v is JournalEntry {
  return isObj(v) && isDateKey(v.date) && num(v.createdAt, 0) && oneOf(v.kind, ['gratitude', 'reflection']) && strList(v.items, 10, 2000);
}

export interface ValidationResult {
  ok: boolean;
  error?: string;
  data?: Data;
  counts: Record<keyof Data, number>;
  skipped: number;
  exportedAt?: string;
}

const EMPTY_COUNTS = (): Record<keyof Data, number> => ({
  settings: 0,
  goals: 0,
  bodyMetrics: 0,
  activity: 0,
  checkIns: 0,
  sessions: 0,
  routines: 0,
  dayLogs: 0,
  mindSessions: 0,
  moods: 0,
  journal: 0,
});

export function validateBackup(raw: unknown): ValidationResult {
  const counts = EMPTY_COUNTS();
  if (!isObj(raw)) return { ok: false, error: 'This file is not a FitMate backup (it is not a JSON object).', counts, skipped: 0 };
  if (raw.app !== 'FitMate') return { ok: false, error: 'This file was not made by FitMate.', counts, skipped: 0 };
  if (!num(raw.schemaVersion, 1)) return { ok: false, error: 'The backup has no valid version number.', counts, skipped: 0 };
  if ((raw.schemaVersion as number) > SCHEMA_VERSION)
    return { ok: false, error: 'This backup comes from a newer version of FitMate. Update the app first.', counts, skipped: 0 };
  if (!isObj(raw.data)) return { ok: false, error: 'The backup has no data section.', counts, skipped: 0 };

  const d = raw.data;
  let skipped = 0;
  const take = <T>(key: keyof Data, check: (v: unknown) => v is T): T[] => {
    const arr = d[key];
    if (arr === undefined) return [];
    if (!Array.isArray(arr)) {
      skipped++;
      return [];
    }
    const good = arr.filter((x) => {
      const ok = check(x);
      if (!ok) skipped++;
      return ok;
    });
    counts[key] = good.length;
    return good;
  };

  // One entry per day for metrics: keep the last one if the file has duplicates.
  const metrics = new Map<string, BodyMetric>();
  for (const m of take('bodyMetrics', validMetric)) metrics.set(m.date, m);
  const activity = new Map<string, DailyActivity>();
  for (const a of take('activity', validActivity)) activity.set(a.date, a);
  const dayLogs = new Map<string, DayLog>();
  for (const l of take('dayLogs', validDayLog)) dayLogs.set(l.date, l);

  const settings = take('settings', validSettings).slice(0, 1).map((s) => ({ ...defaultSettings(), ...s }));
  const goals = take('goals', validGoals)
    .slice(0, 1)
    .map((g) => ({ ...defaultGoals(), ...g, preferredDuration: (DURATIONS as readonly number[]).includes(g.preferredDuration) ? g.preferredDuration : 20 }));

  const data: Data = {
    settings,
    goals,
    bodyMetrics: [...metrics.values()],
    activity: [...activity.values()],
    checkIns: take('checkIns', validCheckIn),
    sessions: take('sessions', validSession),
    routines: take('routines', validRoutine),
    dayLogs: [...dayLogs.values()],
    mindSessions: take('mindSessions', validMindSession),
    moods: take('moods', validMood),
    journal: take('journal', validJournal),
  };
  counts.bodyMetrics = data.bodyMetrics.length;
  counts.activity = data.activity.length;
  counts.dayLogs = data.dayLogs.length;

  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  if (total === 0) return { ok: false, error: 'The backup is valid but contains no data.', counts, skipped };

  return { ok: true, data, counts, skipped, exportedAt: str(raw.exportedAt, 64) ? (raw.exportedAt as string) : undefined };
}

export function parseBackupText(text: string): ValidationResult {
  try {
    return validateBackup(JSON.parse(text));
  } catch {
    return { ok: false, error: 'The file could not be read as JSON. Choose the .json file FitMate exported.', counts: EMPTY_COUNTS(), skipped: 0 };
  }
}

/** Replace everything on this device with the backup's contents (one atomic transaction). */
export async function restoreBackup(database: FitMateDB, data: Data): Promise<void> {
  const tables = [
    database.settings,
    database.goals,
    database.bodyMetrics,
    database.activity,
    database.checkIns,
    database.sessions,
    database.routines,
    database.dayLogs,
    database.active,
    database.mindSessions,
    database.moods,
    database.journal,
  ];
  await database.transaction('rw', tables, async () => {
    for (const t of tables) await t.clear();
    if (data.settings.length) await database.settings.bulkPut(data.settings);
    if (data.goals.length) await database.goals.bulkPut(data.goals);
    // drop numeric ids from auto-increment tables so they are re-assigned cleanly
    // (routine ids are kept because sessions point at them)
    await database.bodyMetrics.bulkAdd(data.bodyMetrics.map(({ id: _id, ...m }) => m as BodyMetric));
    await database.activity.bulkPut(data.activity);
    await database.checkIns.bulkAdd(data.checkIns.map(({ id: _id, ...c }) => c as CheckIn));
    await database.sessions.bulkAdd(data.sessions.map(({ id: _id, ...s }) => s as WorkoutSession));
    await database.routines.bulkPut(data.routines);
    await database.dayLogs.bulkPut(data.dayLogs);
    await database.mindSessions.bulkAdd((data.mindSessions ?? []).map(({ id: _id, ...m }) => m as MindSession));
    await database.moods.bulkAdd((data.moods ?? []).map(({ id: _id, ...m }) => m as MoodEntry));
    await database.journal.bulkAdd((data.journal ?? []).map(({ id: _id, ...j }) => j as JournalEntry));
  });
  const theme = data.settings[0]?.theme;
  try {
    if (theme) localStorage.setItem('fitmate-theme', theme);
  } catch {
    /* ignore */
  }
}

/* ---------------- CSV (for spreadsheets) ---------------- */

const csvCell = (v: unknown) => {
  if (v === undefined || v === null) return '';
  const s = String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function toCsv(rows: Record<string, unknown>[], columns: string[]): string {
  const lines = [columns.join(','), ...rows.map((r) => columns.map((c) => csvCell(r[c])).join(','))];
  return '﻿' + lines.join('\r\n');
}

export function metricsCsv(metrics: BodyMetric[], activity: DailyActivity[]): string {
  const byDate = new Map<string, Record<string, unknown>>();
  for (const m of metrics) byDate.set(m.date, { ...byDate.get(m.date), ...m });
  for (const a of activity) byDate.set(a.date, { ...byDate.get(a.date), date: a.date, steps: a.steps, skips: a.skips });
  const rows = [...byDate.values()].sort((a, b) => (String(a.date) < String(b.date) ? -1 : 1));
  return toCsv(rows, ['date', 'weight', 'waist', 'chest', 'hips', 'arm', 'thigh', 'neck', 'bodyFat', 'steps', 'skips', 'note']);
}

export function sessionsCsv(sessions: WorkoutSession[]): string {
  const rows = [...sessions]
    .sort((a, b) => a.startedAt - b.startedAt)
    .map((s) => ({
      date: s.date,
      title: s.title,
      status: s.status,
      minutes: Math.round(s.durationSec / 60),
      sets: s.totalSets,
      reps: s.totalReps,
      volumeKg: s.volumeKg,
      calories: s.calories,
      rpe: s.rpe,
      exercises: s.exercises.filter((e) => !e.skipped).map((e) => e.name).join(' | '),
    }));
  return toCsv(rows, ['date', 'title', 'status', 'minutes', 'sets', 'reps', 'volumeKg', 'calories', 'rpe', 'exercises']);
}
