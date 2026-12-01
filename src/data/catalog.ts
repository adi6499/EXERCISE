import { EXERCISES } from './exercises';
import {
  HOUSEHOLD_EQUIPMENT,
  type Category,
  type Difficulty,
  type Equipment,
  type Exercise,
  type Focus,
  type Joint,
  type MuscleGroup,
} from './types';

export { EXERCISES };

export const EXERCISE_MAP: ReadonlyMap<string, Exercise> = new Map(EXERCISES.map((e) => [e.id, e]));

export function getExercise(id: string | undefined): Exercise | undefined {
  return id ? EXERCISE_MAP.get(id) : undefined;
}

export const CATEGORY_LABEL: Record<Category, string> = {
  chest: 'Chest',
  back: 'Back',
  shoulders: 'Shoulders',
  arms: 'Arms',
  legs: 'Legs',
  glutes: 'Glutes',
  core: 'Core',
  cardio: 'Cardio',
  mobility: 'Mobility',
  recovery: 'Recovery',
};

/** Token name of each category's colour (see index.css). */
export const CATEGORY_TONE: Record<Category, 'accent' | 'blue' | 'orange' | 'red' | 'purple' | 'teal' | 'yellow'> = {
  chest: 'red',
  back: 'blue',
  shoulders: 'orange',
  arms: 'yellow',
  legs: 'accent',
  glutes: 'purple',
  core: 'teal',
  cardio: 'red',
  mobility: 'blue',
  recovery: 'purple',
};

export const MUSCLE_LABEL: Record<MuscleGroup, string> = {
  chest: 'Chest',
  back: 'Back',
  shoulders: 'Shoulders',
  arms: 'Arms',
  legs: 'Legs',
  glutes: 'Glutes',
  core: 'Core',
};

export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
};

export const EQUIPMENT_LABEL: Record<Equipment, string> = {
  mat: 'Mat',
  chair: 'Chair',
  wall: 'Wall',
  step: 'Step / stair',
  towel: 'Towel',
  dumbbells: 'Dumbbells',
  'resistance-band': 'Resistance band',
  kettlebell: 'Kettlebell',
  'pull-up-bar': 'Pull-up bar',
  'jump-rope': 'Skipping rope',
};

/** Equipment the user can tick in Goals (household items are always assumed). */
export const OPTIONAL_EQUIPMENT: Equipment[] = ['dumbbells', 'resistance-band', 'kettlebell', 'pull-up-bar', 'jump-rope'];

export const JOINT_LABEL: Record<Joint, string> = {
  neck: 'Neck',
  shoulder: 'Shoulder',
  elbow: 'Elbow',
  wrist: 'Wrist',
  spine: 'Back / spine',
  hip: 'Hip',
  knee: 'Knee',
  ankle: 'Ankle / foot',
};

export const FOCUS_LABEL: Record<Focus, string> = {
  full: 'Full body',
  upper: 'Upper body',
  lower: 'Lower body',
  core: 'Core',
  cardio: 'Cardio',
  mobility: 'Mobility',
};

export function isBodyweight(ex: Exercise): boolean {
  return ex.equipment.every((e) => HOUSEHOLD_EQUIPMENT.includes(e));
}

/** Can the user do this exercise with what they have? */
export function hasEquipment(ex: Exercise, available: Equipment[], bodyweightOnly: boolean): boolean {
  return ex.equipment.every(
    (e) => HOUSEHOLD_EQUIPMENT.includes(e) || (!bodyweightOnly && available.includes(e)),
  );
}

export function equipmentText(ex: Exercise): string {
  if (ex.equipment.length === 0) return 'No equipment';
  return ex.equipment.map((e) => EQUIPMENT_LABEL[e]).join(', ');
}

/** "12 reps", "12 reps / side", "30 s", "30 s / side" */
export function doseText(ex: Pick<Exercise, 'mode' | 'perSide'>, reps?: number, seconds?: number): string {
  const side = ex.perSide ? ' / side' : '';
  if (ex.mode === 'time') return `${seconds ?? 0} s${side}`;
  return `${reps ?? 0} reps${side}`;
}

export function defaultDoseText(ex: Exercise): string {
  return doseText(ex, ex.defaultReps, ex.defaultSeconds);
}

export interface LibraryFilter {
  query: string;
  category: Category | 'all';
  difficulty: Difficulty | 'all';
  bodyweightOnly: boolean;
  favoritesOnly: boolean;
  favorites: string[];
}

function norm(s: string): string {
  return s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '');
}

export function filterExercises(list: readonly Exercise[], f: LibraryFilter): Exercise[] {
  const q = norm(f.query.trim());
  const terms = q ? q.split(/\s+/) : [];
  return list.filter((ex) => {
    if (f.category !== 'all' && ex.category !== f.category) return false;
    if (f.difficulty !== 'all' && ex.difficulty !== f.difficulty) return false;
    if (f.bodyweightOnly && !isBodyweight(ex)) return false;
    if (f.favoritesOnly && !f.favorites.includes(ex.id)) return false;
    if (terms.length) {
      const hay = norm(
        [ex.name, ex.category, ex.pattern, ...ex.targetMuscles, ...ex.equipment, ex.difficulty].join(' '),
      );
      return terms.every((t) => hay.includes(t));
    }
    return true;
  });
}
