import { db, defaultGoals, defaultSettings, ensureDefaults } from './db';
import type {
  ActiveWorkout,
  BodyMetric,
  CheckIn,
  DailyActivity,
  DayMark,
  Goals,
  JournalEntry,
  MindSession,
  MoodEntry,
  Routine,
  Settings,
  WorkoutSession,
} from '../data/types';

/* ---------------- settings & goals ---------------- */

export async function getSettings(): Promise<Settings> {
  return (await db.settings.get('app')) ?? defaultSettings();
}

export async function updateSettings(patch: Partial<Omit<Settings, 'id'>>): Promise<void> {
  const cur = await getSettings();
  const next = { ...cur, ...patch, id: 'app' as const };
  await db.settings.put(next);
  if (patch.theme) {
    try {
      localStorage.setItem('fitmate-theme', patch.theme);
    } catch {
      /* private mode */
    }
  }
}

export async function toggleFavorite(id: string): Promise<void> {
  const s = await getSettings();
  const favorites = s.favorites.includes(id) ? s.favorites.filter((f) => f !== id) : [...s.favorites, id];
  await updateSettings({ favorites });
}

export async function getGoals(): Promise<Goals> {
  return (await db.goals.get('current')) ?? defaultGoals();
}

export async function updateGoals(patch: Partial<Omit<Goals, 'id'>>): Promise<void> {
  const cur = await getGoals();
  const next: Goals = { ...cur, ...patch, id: 'current', updatedAt: Date.now() };
  // Remember where the user started when a target is first set or changed.
  if (patch.targetWeight !== undefined && patch.targetWeight !== cur.targetWeight) {
    next.startWeight = (await latestValue('weight')) ?? cur.startWeight;
  }
  if (patch.targetWaist !== undefined && patch.targetWaist !== cur.targetWaist) {
    next.startWaist = (await latestValue('waist')) ?? cur.startWaist;
  }
  await db.goals.put(next);
}

/* ---------------- body metrics ---------------- */

export async function latestValue(key: 'weight' | 'waist'): Promise<number | undefined> {
  const all = await db.bodyMetrics.orderBy('date').reverse().toArray();
  return all.find((m) => m[key] != null)?.[key];
}

/** One entry per day: logging again on the same day merges into it. */
export async function upsertBodyMetric(entry: Omit<BodyMetric, 'id' | 'updatedAt'>): Promise<void> {
  await db.transaction('rw', db.bodyMetrics, async () => {
    const existing = await db.bodyMetrics.where('date').equals(entry.date).first();
    const clean = stripUndefined({ ...entry, updatedAt: Date.now() });
    if (existing?.id != null) {
      await db.bodyMetrics.put({ ...existing, ...clean, id: existing.id });
    } else {
      await db.bodyMetrics.add(clean as BodyMetric);
    }
  });
}

export async function replaceBodyMetric(entry: BodyMetric): Promise<void> {
  await db.bodyMetrics.put({ ...entry, updatedAt: Date.now() });
}

export async function deleteBodyMetric(id: number): Promise<void> {
  await db.bodyMetrics.delete(id);
}

/* ---------------- daily activity ---------------- */

export async function upsertActivity(date: string, patch: Partial<Omit<DailyActivity, 'date'>>): Promise<void> {
  await db.transaction('rw', db.activity, async () => {
    const existing = await db.activity.get(date);
    const next: DailyActivity = { ...(existing ?? { date }), ...stripUndefined(patch), date, updatedAt: Date.now() };
    await db.activity.put(next);
  });
}

/** Add to today's counter (e.g. +100 skips) without overwriting. */
export async function addActivity(date: string, field: 'steps' | 'skips', amount: number): Promise<void> {
  await db.transaction('rw', db.activity, async () => {
    const existing = await db.activity.get(date);
    const current = existing?.[field] ?? 0;
    await db.activity.put({
      ...(existing ?? { date }),
      date,
      [field]: Math.max(0, current + amount),
      updatedAt: Date.now(),
    });
  });
}

export async function deleteActivity(date: string): Promise<void> {
  await db.activity.delete(date);
}

/* ---------------- recovery check-ins ---------------- */

export async function saveCheckIn(c: Omit<CheckIn, 'id'>): Promise<number> {
  return db.checkIns.add(c as CheckIn);
}

export async function latestCheckInFor(date: string): Promise<CheckIn | undefined> {
  const list = await db.checkIns.where('date').equals(date).sortBy('createdAt');
  return list[list.length - 1];
}

/* ---------------- sessions ---------------- */

export async function saveSession(s: Omit<WorkoutSession, 'id'>): Promise<number> {
  return db.transaction('rw', db.sessions, db.dayLogs, async () => {
    const id = await db.sessions.add(s as WorkoutSession);
    // A workout on a day previously marked "skipped" replaces that mark.
    const mark = await db.dayLogs.get(s.date);
    if (mark?.mark === 'skipped') await db.dayLogs.delete(s.date);
    return id;
  });
}

export async function updateSession(id: number, patch: Partial<WorkoutSession>): Promise<void> {
  await db.sessions.update(id, patch);
}

export async function deleteSession(id: number): Promise<void> {
  await db.sessions.delete(id);
}

/* ---------------- routines ---------------- */

export async function saveRoutine(r: Omit<Routine, 'id' | 'createdAt' | 'updatedAt'> & { id?: number }): Promise<number> {
  const now = Date.now();
  if (r.id != null) {
    const existing = await db.routines.get(r.id);
    await db.routines.put({ ...(existing ?? { createdAt: now }), ...r, id: r.id, updatedAt: now } as Routine);
    return r.id;
  }
  return db.routines.add({ ...r, createdAt: now, updatedAt: now } as Routine);
}

export async function deleteRoutine(id: number): Promise<void> {
  await db.routines.delete(id);
}

export async function touchRoutine(id: number): Promise<void> {
  await db.routines.update(id, { lastUsedAt: Date.now() });
}

/* ---------------- day marks (recovery / skipped / rest) ---------------- */

export async function setDayMark(date: string, mark: DayMark, reason?: string): Promise<void> {
  await db.dayLogs.put({ date, mark, reason, createdAt: Date.now() });
}

export async function clearDayMark(date: string): Promise<void> {
  await db.dayLogs.delete(date);
}

/* ---------------- active workout ---------------- */

export async function saveActive(a: ActiveWorkout): Promise<void> {
  await db.active.put(a);
}

export async function getActive(): Promise<ActiveWorkout | undefined> {
  return db.active.get('active');
}

export async function clearActive(): Promise<void> {
  await db.active.delete('active');
}

/* ---------------- mind ---------------- */

export async function saveMindSession(m: Omit<MindSession, 'id'>): Promise<number> {
  return db.mindSessions.add(m as MindSession);
}

export async function updateMindSession(id: number, patch: Partial<MindSession>): Promise<void> {
  await db.mindSessions.update(id, patch);
}

export async function deleteMindSession(id: number): Promise<void> {
  await db.mindSessions.delete(id);
}

export async function saveMood(m: Omit<MoodEntry, 'id'>): Promise<number> {
  return db.moods.add(m as MoodEntry);
}

export async function deleteMood(id: number): Promise<void> {
  await db.moods.delete(id);
}

export async function saveJournal(j: Omit<JournalEntry, 'id'>): Promise<number> {
  return db.journal.add(j as JournalEntry);
}

export async function deleteJournal(id: number): Promise<void> {
  await db.journal.delete(id);
}

/* ---------------- everything ---------------- */

export async function clearAllData(): Promise<void> {
  await db.transaction(
    'rw',
    [db.settings, db.goals, db.bodyMetrics, db.activity, db.checkIns, db.sessions, db.routines, db.dayLogs, db.active, db.mindSessions, db.moods, db.journal],
    async () => {
      await Promise.all([
        db.settings.clear(),
        db.goals.clear(),
        db.bodyMetrics.clear(),
        db.activity.clear(),
        db.checkIns.clear(),
        db.sessions.clear(),
        db.routines.clear(),
        db.dayLogs.clear(),
        db.active.clear(),
        db.mindSessions.clear(),
        db.moods.clear(),
        db.journal.clear(),
      ]);
    },
  );
  try {
    localStorage.removeItem('fitmate-theme');
  } catch {
    /* ignore */
  }
  await ensureDefaults();
}

function stripUndefined<T extends object>(o: T): T {
  const out = { ...o } as Record<string, unknown>;
  for (const k of Object.keys(out)) if (out[k] === undefined) delete out[k];
  return out as T;
}
