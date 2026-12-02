/* ------------------------------------------------------------------
 * FitMate — shared data model
 * Everything the app stores or reasons about is typed here.
 * ------------------------------------------------------------------ */

/* ---------- Exercise catalog ---------- */

export type Category =
  | 'chest'
  | 'back'
  | 'shoulders'
  | 'arms'
  | 'legs'
  | 'glutes'
  | 'core'
  | 'cardio'
  | 'mobility'
  | 'recovery';

export const CATEGORIES: Category[] = [
  'chest',
  'back',
  'shoulders',
  'arms',
  'legs',
  'glutes',
  'core',
  'cardio',
  'mobility',
  'recovery',
];

/** Muscle groups used for soreness checks and balanced workouts. */
export type MuscleGroup = 'chest' | 'back' | 'shoulders' | 'arms' | 'legs' | 'glutes' | 'core';

export const MUSCLE_GROUPS: MuscleGroup[] = ['chest', 'back', 'shoulders', 'arms', 'legs', 'glutes', 'core'];

export type Difficulty = 'beginner' | 'intermediate' | 'advanced';

export type Equipment =
  | 'mat'
  | 'chair'
  | 'wall'
  | 'step'
  | 'towel'
  | 'dumbbells'
  | 'resistance-band'
  | 'kettlebell'
  | 'pull-up-bar'
  | 'jump-rope';

/** Items almost every home has — allowed in "bodyweight only" mode. */
export const HOUSEHOLD_EQUIPMENT: Equipment[] = ['mat', 'chair', 'wall', 'step', 'towel'];

export type Joint = 'neck' | 'shoulder' | 'elbow' | 'wrist' | 'spine' | 'hip' | 'knee' | 'ankle';

export const JOINTS: Joint[] = ['neck', 'shoulder', 'elbow', 'wrist', 'spine', 'hip', 'knee', 'ankle'];

/** Movement pattern — used to build balanced workouts. */
export type Pattern =
  | 'squat'
  | 'lunge'
  | 'hinge'
  | 'push'
  | 'pull'
  | 'overhead'
  | 'isolation'
  | 'core'
  | 'cardio'
  | 'mobility'
  | 'stretch';

/** Keys of the built-in animated figure demonstrations (src/data/poses.ts). */
export type PoseKey =
  // cardio
  | 'march'
  | 'high-knees'
  | 'butt-kick'
  | 'jumping-jack'
  | 'skater'
  | 'burpee'
  | 'mountain-climber'
  | 'jump-rope'
  | 'shadow-box'
  | 'jump-squat'
  // legs & glutes
  | 'squat'
  | 'wall-sit'
  | 'lunge'
  | 'side-lunge'
  | 'step-up'
  | 'calf-raise'
  | 'hinge'
  | 'swing'
  | 'glute-bridge'
  | 'quadruped-kick'
  | 'side-leg-raise'
  // push
  | 'pushup'
  | 'knee-pushup'
  | 'incline-pushup'
  | 'pike-pushup'
  | 'dip'
  // core
  | 'plank'
  | 'side-plank'
  | 'shoulder-tap'
  | 'crunch'
  | 'leg-raise'
  | 'dead-bug'
  | 'bicycle'
  | 'russian-twist'
  | 'hollow-hold'
  | 'flutter-kick'
  | 'superman'
  | 'bird-dog'
  // pull / back
  | 'row'
  | 'pullup'
  | 'reverse-fly'
  // shoulders & arms
  | 'overhead-press'
  | 'lateral-raise'
  | 'front-raise'
  | 'curl'
  | 'triceps-extension'
  | 'arm-circles'
  // mobility & recovery
  | 'cat-cow'
  | 'childs-pose'
  | 'forward-fold'
  | 'hip-flexor-stretch'
  | 'side-bend'
  | 'torso-twist'
  | 'lying-twist'
  | 'quad-stretch'
  | 'cobra'
  | 'breathing'
  | 'stand';

export interface Exercise {
  /** Unique kebab-case id, e.g. "bodyweight-squat". Never change once published (history references it). */
  id: string;
  name: string;
  category: Category;
  pattern: Pattern;
  difficulty: Difficulty;
  /** Empty array = pure bodyweight. */
  equipment: Equipment[];
  /** 'reps' = counted repetitions; 'time' = held or performed for seconds. */
  mode: 'reps' | 'time';
  /** Default reps per set (per side if perSide) — required when mode === 'reps'. */
  defaultReps?: number;
  /** Default seconds per set — required when mode === 'time'. */
  defaultSeconds?: number;
  /** True when reps/seconds are done on each side (left + right). */
  perSide?: boolean;
  /** Approximate seconds one repetition takes (used for time budgeting). */
  secondsPerRep: number;
  /** 'high' = jumping / running impact. */
  impact: 'low' | 'high';
  /** Specific muscles, primary first, e.g. ["Quadriceps", "Gluteus maximus"]. */
  targetMuscles: string[];
  /** Broad groups this exercise meaningfully loads (for soreness avoidance & balance). */
  muscleGroups: MuscleGroup[];
  /** Joints meaningfully loaded — used to avoid painful areas. */
  jointStress: Joint[];
  /** Step-by-step instructions (3–6 short sentences). */
  instructions: string[];
  /** Short form cues (optional). */
  tips?: string[];
  /** Safety notes (1–3). */
  safetyNotes: string[];
  /** Ids of 2–4 suitable alternative exercises that exist in the catalog. */
  alternatives: string[];
  /** Id of an easier regression (optional, must exist). */
  easier?: string;
  /** Id of a harder progression (optional, must exist). */
  harder?: string;
  /** Animated demonstration key. */
  animation: PoseKey;
  /** True if added weight (e.g. dumbbells) can be logged. */
  loadable?: boolean;
  /** Metabolic equivalent — used for rough calorie estimates. */
  met: number;
}

/* ---------- Settings & goals ---------- */

export type ThemePref = 'dark' | 'light' | 'system';
export type Units = 'metric' | 'imperial';
export type Level = Difficulty;
export type Focus = 'full' | 'upper' | 'lower' | 'core' | 'cardio' | 'mobility';
export const DURATIONS = [10, 15, 20, 30, 45] as const;
export type Duration = (typeof DURATIONS)[number];

export interface Settings {
  id: 'app';
  name: string;
  theme: ThemePref;
  units: Units;
  sound: boolean;
  vibration: boolean;
  keepAwake: boolean;
  /** Default rest between sets, seconds (used when the level default is not wanted). */
  restSeconds: number;
  favorites: string[];
  onboarded: boolean;
  createdAt: number;
  /** Spoken cues in breathing and relaxation sessions (device voice, works offline). */
  voice?: boolean;
}

export interface Goals {
  id: 'current';
  /** kg — undefined = no target. */
  targetWeight?: number;
  /** cm */
  targetWaist?: number;
  /** Weight when the goal was set, kg (for progress bars). */
  startWeight?: number;
  startWaist?: number;
  workoutsPerWeek: number;
  dailySteps: number;
  dailySkips?: number;
  level: Level;
  preferredDuration: Duration;
  bodyweightOnly: boolean;
  equipment: Equipment[];
  focus: Focus;
  lowImpact: boolean;
  /** Daily mindful minutes target (breathing, meditation, relaxation). */
  mindfulMinutes?: number;
  updatedAt: number;
}

/* ---------- Tracking ---------- */

/** All lengths are stored in cm and weights in kg. */
export interface BodyMetric {
  id?: number;
  date: string; // YYYY-MM-DD
  weight?: number;
  waist?: number;
  chest?: number;
  hips?: number;
  arm?: number;
  thigh?: number;
  neck?: number;
  bodyFat?: number; // %
  note?: string;
  updatedAt: number;
}

export const MEASUREMENT_KEYS = ['waist', 'chest', 'hips', 'arm', 'thigh', 'neck'] as const;
export type MeasurementKey = (typeof MEASUREMENT_KEYS)[number];

export interface DailyActivity {
  date: string; // YYYY-MM-DD (primary key)
  steps?: number;
  skips?: number;
  note?: string;
  updatedAt: number;
}

/* ---------- Recovery ---------- */

export type JointPainLevel = 0 | 1 | 2 | 3; // none, mild, moderate, severe
export type SorenessLevel = 0 | 1 | 2 | 3;

export type IllnessSymptom =
  | 'fever'
  | 'chills'
  | 'body-aches'
  | 'chest-pain'
  | 'breathless'
  | 'dizziness'
  | 'stomach'
  | 'head-cold';

export type PainFlag = 'sharp' | 'swelling' | 'injury' | 'numbness' | 'rest-pain';

export interface CheckInInput {
  energy: 1 | 2 | 3 | 4 | 5; // 1 = very low
  sleepHours: number;
  sleepQuality: 1 | 2 | 3 | 4 | 5; // 1 = very poor
  soreness: SorenessLevel;
  soreAreas: MuscleGroup[];
  jointPain: JointPainLevel;
  painJoints: Joint[];
  painFlags: PainFlag[];
  symptoms: IllnessSymptom[];
  intensePain: boolean; // unexplained intense pain anywhere
  persistent: boolean; // symptoms lasting > 3 days or getting worse
  fatigue: 1 | 2 | 3 | 4 | 5; // 5 = exhausted
}

export type ReadinessStatus = 'ready' | 'lighter' | 'recovery' | 'rest';

export interface RecoveryMessage {
  tone: 'good' | 'info' | 'caution' | 'stop';
  text: string;
}

export interface RecoveryResult {
  status: ReadinessStatus;
  /** Strenuous training is not allowed today. */
  blocked: boolean;
  /** Even gentle mobility is not suggested (fever, chest pain…). */
  restOnly: boolean;
  /** 0–100 guide only — never a diagnosis. */
  score: number;
  /** Multiplier applied to sets/reps (1 = normal). */
  intensity: number;
  headline: string;
  messages: RecoveryMessage[];
  seekMedical: boolean;
  avoidGroups: MuscleGroup[];
  avoidJoints: Joint[];
  avoidHighImpact: boolean;
  /** Only mobility / recovery exercises are suggested. */
  mobilityOnly: boolean;
}

export interface CheckIn extends CheckInInput {
  id?: number;
  date: string;
  createdAt: number;
  result: RecoveryResult;
}

/* ---------- Workouts ---------- */

export interface PlannedExercise {
  /** Unique within a plan (an exercise can appear twice, e.g. warm-up and main). */
  key: string;
  exerciseId: string;
  block: 'warmup' | 'main' | 'cooldown';
  sets: number;
  reps?: number; // per side when the exercise is perSide
  seconds?: number;
  restSeconds: number;
  /** kg, optional for loadable exercises. */
  weight?: number;
  /** Human note about progression, e.g. "+2 reps vs last time". */
  progressNote?: string;
}

export interface WorkoutPlan {
  title: string;
  level: Level;
  minutes: number;
  focus: Focus;
  bodyweightOnly: boolean;
  exercises: PlannedExercise[];
  estimatedSeconds: number;
  source: 'generated' | 'routine';
  routineId?: number;
  intensity: number;
  createdAt: number;
  seed: number;
}

export interface SetLog {
  targetReps?: number;
  targetSeconds?: number;
  reps?: number;
  seconds?: number;
  weight?: number;
  done: boolean;
  skipped?: boolean;
  completedAt?: number;
}

export interface ExerciseLog {
  key: string;
  exerciseId: string;
  name: string;
  block: PlannedExercise['block'];
  restSeconds: number;
  sets: SetLog[];
  skipped?: boolean;
  replacedFrom?: string;
}

export type SessionStatus = 'completed' | 'partial';

export interface WorkoutSession {
  id?: number;
  date: string; // YYYY-MM-DD of start
  startedAt: number;
  endedAt: number;
  /** Active seconds (pauses excluded). */
  durationSec: number;
  title: string;
  level: Level;
  plannedMinutes: number;
  focus: Focus;
  source: WorkoutPlan['source'];
  routineId?: number;
  status: SessionStatus;
  exercises: ExerciseLog[];
  totalReps: number;
  totalSets: number;
  volumeKg: number;
  calories: number;
  rpe?: number; // 1–10 perceived effort
  note?: string;
  checkInId?: number;
}

/** A workout in progress — persisted so a refresh or app switch never loses it. */
export interface ActiveWorkout {
  id: 'active';
  plan: WorkoutPlan;
  logs: ExerciseLog[];
  exIndex: number;
  setIndex: number;
  phase: 'work' | 'rest' | 'done';
  /** Epoch ms when the current rest/timer phase ends (while running). */
  phaseEndsAt?: number;
  /** Seconds remaining on the current countdown when paused. */
  phaseRemaining?: number;
  /** Timed set: has the user started the countdown? */
  timerRunning: boolean;
  paused: boolean;
  startedAt: number;
  /** Accumulated active ms before the last resume. */
  activeMs: number;
  /** Epoch ms of the last resume (undefined while paused). */
  resumedAt?: number;
  checkInId?: number;
}

export interface RoutineItem {
  exerciseId: string;
  sets: number;
  reps?: number;
  seconds?: number;
  restSeconds: number;
  block: PlannedExercise['block'];
  weight?: number;
}

export interface Routine {
  id?: number;
  name: string;
  level: Level;
  focus: Focus;
  items: RoutineItem[];
  note?: string;
  createdAt: number;
  updatedAt: number;
  lastUsedAt?: number;
}

/* ---------- Calendar ---------- */

export type DayMark = 'recovery' | 'skipped' | 'rest';

export interface DayLog {
  date: string; // primary key
  mark: DayMark;
  reason?: string;
  createdAt: number;
}

/* ---------- Mind ---------- */

export type MindKind = 'breathing' | 'meditation' | 'body-scan' | 'pmr' | 'grounding' | 'wind-down' | 'sound';
export type MoodValue = 1 | 2 | 3 | 4 | 5; // very unpleasant … very pleasant

export interface MindSession {
  id?: number;
  date: string;
  startedAt: number;
  /** Seconds actually spent (pauses excluded). */
  durationSec: number;
  kind: MindKind;
  programId: string;
  title: string;
  completed: boolean;
  /** Full breathing cycles completed. */
  cycles?: number;
  moodBefore?: MoodValue;
  moodAfter?: MoodValue;
}

export interface MoodEntry {
  id?: number;
  date: string;
  createdAt: number;
  mood: MoodValue;
  feelings: string[];
  contexts: string[];
  note?: string;
}

export interface JournalEntry {
  id?: number;
  date: string;
  createdAt: number;
  kind: 'gratitude' | 'reflection';
  items: string[];
}

/* ---------- Backup ---------- */

export interface BackupFile {
  app: 'FitMate';
  schemaVersion: number;
  exportedAt: string;
  data: {
    settings: Settings[];
    goals: Goals[];
    bodyMetrics: BodyMetric[];
    activity: DailyActivity[];
    checkIns: CheckIn[];
    sessions: WorkoutSession[];
    routines: Routine[];
    dayLogs: DayLog[];
    mindSessions: MindSession[];
    moods: MoodEntry[];
    journal: JournalEntry[];
  };
}
