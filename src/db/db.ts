import Dexie, { type Table } from 'dexie';
import type {
  ActiveWorkout,
  BodyMetric,
  CheckIn,
  DailyActivity,
  DayLog,
  Goals,
  Routine,
  Settings,
  WorkoutSession,
} from '../data/types';

/**
 * FitMate's on-device database (IndexedDB via Dexie).
 * Nothing ever leaves the device unless the user exports a backup.
 */
export class FitMateDB extends Dexie {
  settings!: Table<Settings, string>;
  goals!: Table<Goals, string>;
  bodyMetrics!: Table<BodyMetric, number>;
  activity!: Table<DailyActivity, string>;
  checkIns!: Table<CheckIn, number>;
  sessions!: Table<WorkoutSession, number>;
  routines!: Table<Routine, number>;
  dayLogs!: Table<DayLog, string>;
  active!: Table<ActiveWorkout, string>;

  constructor(name = 'fitmate') {
    super(name);
    this.version(1).stores({
      settings: 'id',
      goals: 'id',
      bodyMetrics: '++id, &date',
      activity: 'date',
      checkIns: '++id, date, createdAt',
      sessions: '++id, date, startedAt, status',
      routines: '++id, name, updatedAt',
      dayLogs: 'date',
      active: 'id',
    });
  }
}

export const SCHEMA_VERSION = 1;

export const db = new FitMateDB();

export function defaultSettings(): Settings {
  return {
    id: 'app',
    name: '',
    theme: 'dark',
    units: 'metric',
    sound: true,
    vibration: true,
    keepAwake: true,
    restSeconds: 45,
    favorites: [],
    onboarded: false,
    createdAt: Date.now(),
  };
}

export function defaultGoals(): Goals {
  return {
    id: 'current',
    workoutsPerWeek: 3,
    dailySteps: 8000,
    dailySkips: 300,
    level: 'beginner',
    preferredDuration: 20,
    bodyweightOnly: true,
    equipment: [],
    focus: 'full',
    lowImpact: false,
    updatedAt: Date.now(),
  };
}

/** Make sure the single-row tables exist (first run, or after "clear all data"). */
export async function ensureDefaults(database: FitMateDB = db): Promise<void> {
  await database.transaction('rw', database.settings, database.goals, async () => {
    if (!(await database.settings.get('app'))) await database.settings.put(defaultSettings());
    if (!(await database.goals.get('current'))) await database.goals.put(defaultGoals());
  });
}

export const DATA_TABLES = [
  'settings',
  'goals',
  'bodyMetrics',
  'activity',
  'checkIns',
  'sessions',
  'routines',
  'dayLogs',
] as const;
export type DataTable = (typeof DATA_TABLES)[number];
