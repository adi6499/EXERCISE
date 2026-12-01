/* ------------------------------------------------------------------
 * FitMate — exercise catalog checker
 *
 * Run:  npx --yes tsx scripts/check-catalog.ts
 *
 * Checks src/data/exercises.ts against the rules in src/data/types.ts
 * and the catalog guidelines. Exits with code 1 if anything is wrong.
 * ------------------------------------------------------------------ */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXERCISES } from '../src/data/exercises';
import { CATEGORIES, HOUSEHOLD_EQUIPMENT, JOINTS, MUSCLE_GROUPS } from '../src/data/types';

const here = dirname(fileURLToPath(import.meta.url));
const typesSource = readFileSync(resolve(here, '../src/data/types.ts'), 'utf8');

/** Pull the string members of `export type Name = 'a' | 'b' ...;` out of types.ts. */
function unionMembers(name: string): string[] {
  const match = typesSource.match(new RegExp(`export type ${name}\\s*=([\\s\\S]*?);`));
  if (!match) throw new Error(`Could not find union type ${name} in types.ts`);
  const body = match[1].replace(/\/\/.*$/gm, '');
  return [...body.matchAll(/'([^']+)'/g)].map((m) => m[1]);
}

const POSE_KEYS = unionMembers('PoseKey');
const EQUIPMENT = unionMembers('Equipment');
const PATTERNS = unionMembers('Pattern');
const DIFFICULTIES = unionMembers('Difficulty');

const errors: string[] = [];
const warnings: string[] = [];
const err = (id: string, msg: string) => errors.push(`${id}: ${msg}`);
const warn = (id: string, msg: string) => warnings.push(`${id}: ${msg}`);

/* ---------- ids ---------- */
const ids = new Set<string>();
for (const ex of EXERCISES) {
  if (ids.has(ex.id)) err(ex.id, 'duplicate id');
  ids.add(ex.id);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(ex.id)) err(ex.id, 'id is not kebab-case');
}

/* ---------- per-exercise checks ---------- */
const inRange = (n: number, lo: number, hi: number) => n >= lo && n <= hi;

for (const ex of EXERCISES) {
  const id = ex.id;

  // union membership (guards against typos the type-checker would also catch)
  if (!(CATEGORIES as string[]).includes(ex.category)) err(id, `bad category "${ex.category}"`);
  if (!PATTERNS.includes(ex.pattern)) err(id, `bad pattern "${ex.pattern}"`);
  if (!DIFFICULTIES.includes(ex.difficulty)) err(id, `bad difficulty "${ex.difficulty}"`);
  if (!POSE_KEYS.includes(ex.animation)) err(id, `bad animation "${ex.animation}"`);
  for (const e of ex.equipment) if (!EQUIPMENT.includes(e)) err(id, `bad equipment "${e}"`);
  for (const g of ex.muscleGroups) if (!(MUSCLE_GROUPS as string[]).includes(g)) err(id, `bad muscle group "${g}"`);
  for (const j of ex.jointStress) if (!(JOINTS as string[]).includes(j)) err(id, `bad joint "${j}"`);
  if (new Set(ex.equipment).size !== ex.equipment.length) err(id, 'duplicate equipment');
  if (new Set(ex.muscleGroups).size !== ex.muscleGroups.length) err(id, 'duplicate muscle group');
  if (new Set(ex.jointStress).size !== ex.jointStress.length) err(id, 'duplicate joint');

  // mode
  if (ex.mode === 'reps') {
    if (!ex.defaultReps || ex.defaultReps <= 0) err(id, 'reps mode needs defaultReps');
    if (ex.defaultSeconds !== undefined) warn(id, 'reps mode should not set defaultSeconds');
  } else if (ex.mode === 'time') {
    if (!ex.defaultSeconds || ex.defaultSeconds <= 0) err(id, 'time mode needs defaultSeconds');
    if (ex.defaultReps !== undefined) warn(id, 'time mode should not set defaultReps');
    if (ex.secondsPerRep !== 1) warn(id, 'time mode should use secondsPerRep 1');
  } else {
    err(id, `bad mode "${(ex as { mode: string }).mode}"`);
  }
  if (!(ex.secondsPerRep > 0)) err(id, 'secondsPerRep must be > 0');
  if (ex.impact !== 'low' && ex.impact !== 'high') err(id, `bad impact "${ex.impact}"`);
  if (!(ex.met > 0 && ex.met <= 15)) err(id, `unrealistic MET ${ex.met}`);

  // content sizes
  if (!inRange(ex.targetMuscles.length, 2, 4)) err(id, `targetMuscles should have 2–4 entries (has ${ex.targetMuscles.length})`);
  if (ex.muscleGroups.length === 0) err(id, 'muscleGroups is empty');
  if (!inRange(ex.instructions.length, 4, 6)) err(id, `instructions should have 4–6 steps (has ${ex.instructions.length})`);
  if (ex.tips && !inRange(ex.tips.length, 1, 3)) err(id, `tips should have 1–3 entries (has ${ex.tips.length})`);
  if (!inRange(ex.safetyNotes.length, 1, 3)) err(id, `safetyNotes should have 1–3 entries (has ${ex.safetyNotes.length})`);
  if (!ex.name.trim()) err(id, 'empty name');

  // references
  if (!inRange(ex.alternatives.length, 2, 4)) err(id, `alternatives should have 2–4 ids (has ${ex.alternatives.length})`);
  if (new Set(ex.alternatives).size !== ex.alternatives.length) err(id, 'duplicate alternative');
  for (const alt of ex.alternatives) {
    if (alt === id) err(id, 'lists itself as an alternative');
    else if (!ids.has(alt)) err(id, `alternative "${alt}" does not exist`);
  }
  for (const key of ['easier', 'harder'] as const) {
    const ref = ex[key];
    if (ref === undefined) continue;
    if (ref === id) err(id, `${key} points to itself`);
    else if (!ids.has(ref)) err(id, `${key} "${ref}" does not exist`);
  }
  if (ex.easier && ex.easier === ex.harder) err(id, 'easier and harder are the same exercise');

  // consistency
  const jumps = ['jump', 'hop', 'skip', 'burpee', 'kicks', 'high-knees', 'jacks'];
  if (ex.impact === 'low' && jumps.some((w) => id.includes(w)) && id !== 'step-jacks' && id !== 'step-back-burpee') {
    warn(id, 'looks like a jumping move but impact is "low"');
  }
  if (ex.loadable && !ex.equipment.some((e) => e === 'dumbbells' || e === 'kettlebell')) {
    warn(id, 'loadable without dumbbells/kettlebell');
  }
}

/* ---------- catalog-level checks ---------- */
const total = EXERCISES.length;
if (total < 110) errors.push(`catalog has ${total} exercises; need at least 110`);
if (total > 120) errors.push(`catalog has ${total} exercises; keep it at 120 or fewer`);

const byCategory = new Map<string, number>();
const beginnersByCategory = new Map<string, number>();
for (const c of CATEGORIES) {
  byCategory.set(c, 0);
  beginnersByCategory.set(c, 0);
}
for (const ex of EXERCISES) {
  byCategory.set(ex.category, (byCategory.get(ex.category) ?? 0) + 1);
  if (ex.difficulty === 'beginner') beginnersByCategory.set(ex.category, (beginnersByCategory.get(ex.category) ?? 0) + 1);
}
for (const c of CATEGORIES) {
  if ((byCategory.get(c) ?? 0) < 8) errors.push(`category "${c}" has ${byCategory.get(c)} exercises; need at least 8`);
  if ((beginnersByCategory.get(c) ?? 0) < 3) errors.push(`category "${c}" has ${beginnersByCategory.get(c)} beginner exercises; need at least 3`);
}

const usedPoses = new Set(EXERCISES.map((e) => e.animation));
const unusedPoses = POSE_KEYS.filter((p) => !usedPoses.has(p as never));
if (unusedPoses.length) errors.push(`unused PoseKeys: ${unusedPoses.join(', ')}`);

const household = EXERCISES.filter((e) => e.equipment.every((q) => (HOUSEHOLD_EQUIPMENT as string[]).includes(q)));
const householdPct = (household.length / total) * 100;
if (householdPct < 65) errors.push(`only ${householdPct.toFixed(1)}% are bodyweight/household; need at least 65%`);

/* ---------- report ---------- */
const pct = (n: number) => `${((n / total) * 100).toFixed(1)}%`;
const difficultyCounts = DIFFICULTIES.map((d) => [d, EXERCISES.filter((e) => e.difficulty === d).length] as const);

console.log(`\nFitMate exercise catalog — ${total} exercises\n`);
console.log('Per category (total / beginner):');
for (const c of CATEGORIES) console.log(`  ${c.padEnd(10)} ${String(byCategory.get(c)).padStart(3)}  /  ${beginnersByCategory.get(c)}`);
console.log('\nPer difficulty:');
for (const [d, n] of difficultyCounts) console.log(`  ${d.padEnd(13)} ${String(n).padStart(3)}  (${pct(n)})`);
console.log(`\nBodyweight or household only: ${household.length} (${householdPct.toFixed(1)}%)`);
console.log(`High impact: ${EXERCISES.filter((e) => e.impact === 'high').length}`);
console.log(`Loadable: ${EXERCISES.filter((e) => e.loadable).length}`);
console.log(`PoseKeys used: ${usedPoses.size} of ${POSE_KEYS.length}${unusedPoses.length ? ` — unused: ${unusedPoses.join(', ')}` : ''}`);

if (warnings.length) {
  console.log(`\nWarnings (${warnings.length}):`);
  for (const w of warnings) console.log(`  - ${w}`);
}
if (errors.length) {
  console.log(`\nErrors (${errors.length}):`);
  for (const e of errors) console.log(`  - ${e}`);
  console.log('\nCHECK FAILED\n');
  process.exit(1);
}
console.log('\nCHECK PASSED\n');
