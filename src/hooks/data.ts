import { useLiveQuery } from 'dexie-react-hooks';
import { db, defaultGoals, defaultSettings } from '../db/db';
import type {
  ActiveWorkout,
  BodyMetric,
  CheckIn,
  DailyActivity,
  DayLog,
  Goals,
  JournalEntry,
  MindSession,
  MoodEntry,
  Routine,
  Settings,
  WorkoutSession,
} from '../data/types';
import { todayKey } from '../lib/dates';

/* Live queries: components re-render automatically when the data changes.
 * `undefined` means "still loading" — pages show a skeleton in that case. */

export function useSettings(): Settings | undefined {
  return useLiveQuery(async () => (await db.settings.get('app')) ?? defaultSettings(), []);
}

export function useGoals(): Goals | undefined {
  return useLiveQuery(async () => (await db.goals.get('current')) ?? defaultGoals(), []);
}

export function useSessions(): WorkoutSession[] | undefined {
  return useLiveQuery(() => db.sessions.orderBy('startedAt').reverse().toArray(), []);
}

export function useSession(id: number | undefined): WorkoutSession | null | undefined {
  return useLiveQuery(async () => (id == null || Number.isNaN(id) ? null : ((await db.sessions.get(id)) ?? null)), [id]);
}

export function useMetrics(): BodyMetric[] | undefined {
  return useLiveQuery(() => db.bodyMetrics.orderBy('date').toArray(), []);
}

export function useActivity(): DailyActivity[] | undefined {
  return useLiveQuery(() => db.activity.orderBy('date').toArray(), []);
}

export function useDayLogs(): DayLog[] | undefined {
  return useLiveQuery(() => db.dayLogs.toArray(), []);
}

export function useCheckIns(): CheckIn[] | undefined {
  return useLiveQuery(() => db.checkIns.orderBy('createdAt').reverse().toArray(), []);
}

export function useTodayCheckIn(): CheckIn | null | undefined {
  return useLiveQuery(async () => {
    const list = await db.checkIns.where('date').equals(todayKey()).sortBy('createdAt');
    return list[list.length - 1] ?? null;
  }, []);
}

export function useRoutines(): Routine[] | undefined {
  return useLiveQuery(() => db.routines.orderBy('updatedAt').reverse().toArray(), []);
}

export function useRoutine(id: number | undefined): Routine | null | undefined {
  return useLiveQuery(async () => (id == null || Number.isNaN(id) ? null : ((await db.routines.get(id)) ?? null)), [id]);
}

export function useActiveWorkout(): ActiveWorkout | null | undefined {
  return useLiveQuery(async () => (await db.active.get('active')) ?? null, []);
}

export function useMindSessions(): MindSession[] | undefined {
  return useLiveQuery(() => db.mindSessions.orderBy('startedAt').reverse().toArray(), []);
}

export function useMoods(): MoodEntry[] | undefined {
  return useLiveQuery(() => db.moods.orderBy('createdAt').reverse().toArray(), []);
}

export function useJournal(): JournalEntry[] | undefined {
  return useLiveQuery(() => db.journal.orderBy('createdAt').reverse().toArray(), []);
}
