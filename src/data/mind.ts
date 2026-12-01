/* ------------------------------------------------------------------
 * Calm-mind content: breathing techniques, guided relaxation scripts,
 * meditation, grounding, moods. Everything is local text — no audio
 * files, no internet. Guidance is general wellbeing, not therapy.
 * ------------------------------------------------------------------ */
import type { MindKind, MoodValue } from './types';
import type { Tone } from '../components/ui';

export type BreathPhaseType = 'in' | 'top-up' | 'hold' | 'out' | 'rest';

export interface BreathPhase {
  type: BreathPhaseType;
  seconds: number;
  /** Big word on screen, e.g. "Breathe in". */
  label: string;
  /** Small hint under it, e.g. "through your nose". */
  hint?: string;
}

export interface BreathTechnique {
  id: string;
  name: string;
  /** One line: what it's for. */
  purpose: string;
  /** e.g. "4 · 4 · 4 · 4" */
  rhythm: string;
  phases: BreathPhase[];
  defaultMinutes: number;
  minutes: number[];
  tone: Tone;
  about: string;
  howTo: string[];
  caution?: string;
}

const IN = (seconds: number, hint = 'through your nose'): BreathPhase => ({ type: 'in', seconds, label: 'Breathe in', hint });
const OUT = (seconds: number, hint = 'slowly, through your mouth'): BreathPhase => ({ type: 'out', seconds, label: 'Breathe out', hint });
const HOLD = (seconds: number, hint = 'stay soft and still'): BreathPhase => ({ type: 'hold', seconds, label: 'Hold', hint });

export const TECHNIQUES: BreathTechnique[] = [
  {
    id: 'sigh',
    name: 'Calming Sigh',
    purpose: 'Calm down fast',
    rhythm: 'In · top up · long out',
    phases: [IN(2.5), { type: 'top-up', seconds: 1, label: 'Sip in more', hint: 'a short second breath' }, OUT(6, 'long and slow through your mouth')],
    defaultMinutes: 2,
    minutes: [1, 2, 3, 5],
    tone: 'teal',
    about:
      'Also called the physiological sigh: two breaths in through the nose, then a long, slow breath out. It is one of the quickest ways to settle stress and a racing mind, and it works in a minute or two.',
    howTo: ['Breathe in through your nose until your lungs feel full.', 'Without breathing out, take one more short sip of air.', 'Let it all go with a long, slow breath out through your mouth.', 'Repeat calmly — never force the breath.'],
  },
  {
    id: 'box',
    name: 'Box Breathing',
    purpose: 'Focus and steady nerves',
    rhythm: '4 · 4 · 4 · 4',
    phases: [IN(4), HOLD(4), OUT(4, 'slowly'), { type: 'hold', seconds: 4, label: 'Hold', hint: 'lungs empty, stay relaxed' }],
    defaultMinutes: 4,
    minutes: [2, 4, 6, 10],
    tone: 'blue',
    about: 'Four equal sides: in, hold, out, hold. A simple, even rhythm that helps you stay clear-headed under pressure — before a meeting, an exam or a hard set.',
    howTo: ['Sit tall with relaxed shoulders.', 'Breathe in for 4.', 'Hold gently for 4.', 'Breathe out for 4.', 'Hold with empty lungs for 4, then repeat.'],
    caution: 'If the holds feel uncomfortable, shorten them or skip them. Avoid long breath holds if you are pregnant or have heart or blood-pressure problems.',
  },
  {
    id: 'coherent',
    name: 'Coherent Breathing',
    purpose: 'Balance and calm',
    rhythm: '5.5 in · 5.5 out',
    phases: [IN(5.5), OUT(5.5, 'smooth and unhurried')],
    defaultMinutes: 5,
    minutes: [3, 5, 10, 15],
    tone: 'accent',
    about:
      'About five and a half breaths a minute, in and out of equal length. This slow, even rhythm is linked with a calmer nervous system and a steadier heart rhythm. Great for a daily practice.',
    howTo: ['Breathe in and out through your nose.', 'Let the breath move your belly more than your chest.', 'Keep it smooth — no pauses at the top or bottom.'],
  },
  {
    id: '478',
    name: '4-7-8 Breath',
    purpose: 'Unwind before sleep',
    rhythm: '4 · 7 · 8',
    phases: [IN(4, 'quietly through your nose'), HOLD(7), OUT(8, 'through your mouth, with a soft whoosh')],
    defaultMinutes: 2,
    minutes: [1, 2, 3, 4],
    tone: 'purple',
    about: 'A long hold and an even longer breath out shift your body towards rest. Many people use it in bed to drift off, or to quiet a busy mind.',
    howTo: ['Rest the tip of your tongue behind your upper front teeth.', 'Breathe in quietly through your nose for 4.', 'Hold for 7.', 'Breathe out through your mouth for 8.', 'Start with four rounds; build up slowly.'],
    caution: 'You may feel a little light-headed at first — breathe normally and stop if so. Avoid long holds if you are pregnant or have heart or blood-pressure problems.',
  },
  {
    id: 'long-exhale',
    name: 'Long Exhale',
    purpose: 'Ease tension',
    rhythm: '4 in · 8 out',
    phases: [IN(4), OUT(8, 'slow, like through a straw')],
    defaultMinutes: 3,
    minutes: [2, 3, 5, 10],
    tone: 'pink',
    about: 'Breathing out for twice as long as you breathe in gently slows the heart and relaxes the body. Easy for everyone, with no holds.',
    howTo: ['Breathe in through your nose for 4.', 'Breathe out slowly for 8, as if through a straw.', 'Let your shoulders drop on every breath out.'],
  },
  {
    id: 'belly',
    name: 'Belly Breathing',
    purpose: 'Relax body and mind',
    rhythm: '4 in · 6 out',
    phases: [IN(4, 'let your belly rise'), OUT(6, 'let your belly fall')],
    defaultMinutes: 5,
    minutes: [3, 5, 10],
    tone: 'orange',
    about: 'Also called diaphragmatic breathing. Breathing low into the belly instead of the upper chest is the foundation of every calm-breathing practice.',
    howTo: ['Lie down or sit back comfortably.', 'Place one hand on your chest and one on your belly.', 'Breathe so the belly hand rises and the chest hand stays still.', 'Breathe out slowly and feel the belly fall.'],
  },
  {
    id: 'alternate',
    name: 'Alternate Nostril',
    purpose: 'Clear and centre the mind',
    rhythm: 'Left in · right out · right in · left out',
    phases: [
      { type: 'in', seconds: 4, label: 'In · left', hint: 'close your right nostril with your thumb' },
      { type: 'out', seconds: 6, label: 'Out · right', hint: 'close the left, open the right' },
      { type: 'in', seconds: 4, label: 'In · right', hint: 'keep the left closed' },
      { type: 'out', seconds: 6, label: 'Out · left', hint: 'close the right, open the left' },
    ],
    defaultMinutes: 3,
    minutes: [2, 3, 5],
    tone: 'yellow',
    about: 'A classic yoga breath (nadi shodhana). Switching sides every breath gives the mind something gentle to follow and leaves many people feeling balanced and clear.',
    howTo: ['Sit tall. Rest your left hand in your lap.', 'Use your right thumb to close the right nostril and your ring finger to close the left.', 'Follow the screen: in through one side, out through the other.', 'Keep the breath slow and quiet.'],
    caution: 'Skip it if your nose is blocked — use Belly Breathing instead.',
  },
];

export function getTechnique(id: string | undefined): BreathTechnique | undefined {
  return TECHNIQUES.find((t) => t.id === id);
}

/* ---------------- guided scripts ---------------- */

export interface GuidedStep {
  text: string;
  seconds: number;
  cue?: 'tense' | 'release';
}

const BODY_SCAN: GuidedStep[] = [
  { text: 'Get comfortable, sitting or lying down. Let your eyes close or rest your gaze on the floor.', seconds: 20 },
  { text: 'Take three slow breaths. Let each breath out be a little longer than the breath in.', seconds: 25 },
  { text: 'Bring your attention to your feet. Notice warmth, coolness, pressure — whatever is there. No need to change anything.', seconds: 30 },
  { text: 'Move up to your calves and knees. If you find tension, breathe towards it and let it soften.', seconds: 30 },
  { text: 'Notice your thighs and hips, heavy and supported.', seconds: 30 },
  { text: 'Bring awareness to your belly. Feel it rise and fall with each breath.', seconds: 30 },
  { text: 'Notice your chest and upper back. Let your shoulders drop away from your ears.', seconds: 30 },
  { text: 'Feel your arms, all the way down to your fingertips. Let your hands go loose.', seconds: 30 },
  { text: 'Soften your neck, your jaw and the small muscles around your eyes.', seconds: 30 },
  { text: 'Now sense your whole body at once, breathing, resting. You are safe to simply be here.', seconds: 30 },
  { text: 'Slowly wiggle your fingers and toes. When you are ready, open your eyes.', seconds: 20 },
];

const BODY_SCAN_SHORT: GuidedStep[] = [
  { text: 'Lie back and let the bed or floor hold your whole weight.', seconds: 20 },
  { text: 'Relax your feet and legs. Let them feel heavy.', seconds: 25 },
  { text: 'Let your belly soften. Breathe slowly and low.', seconds: 25 },
  { text: 'Let your shoulders, arms and hands go loose.', seconds: 25 },
  { text: 'Unclench your jaw. Smooth your forehead. Rest your eyes.', seconds: 25 },
  { text: 'Let thoughts come and go like clouds. There is nothing left to do today.', seconds: 30 },
];

const PMR_GROUPS: [string, string][] = [
  ['hands', 'Make tight fists'],
  ['arms', 'Bend your elbows and tense your upper arms'],
  ['shoulders', 'Lift your shoulders up towards your ears'],
  ['face', 'Scrunch your face: eyes, nose and mouth'],
  ['back', 'Gently squeeze your shoulder blades together'],
  ['belly', 'Tighten your stomach muscles'],
  ['legs', 'Press your knees together and tense your thighs'],
  ['feet', 'Point your toes and tense your feet and calves'],
];

const PMR: GuidedStep[] = [
  { text: 'Sit or lie comfortably. You will tense each muscle group for a few seconds, then let go. Tense firmly, never to the point of pain.', seconds: 15 },
  ...PMR_GROUPS.flatMap(([area, action]) => [
    { text: `${action}. Hold it…`, seconds: 6, cue: 'tense' as const },
    { text: `Release. Let your ${area} go completely loose and notice the difference.`, seconds: 14, cue: 'release' as const },
  ]),
  { text: 'Scan your whole body. If any area is still tight, breathe into it and let it soften.', seconds: 20 },
  { text: 'Take one more slow breath. Notice how calm and heavy your body feels.', seconds: 15 },
];

export const GROUNDING_STEPS: { count: number; sense: string; prompt: string; tone: Tone }[] = [
  { count: 5, sense: 'see', prompt: 'Look around and notice 5 things you can see.', tone: 'blue' },
  { count: 4, sense: 'feel', prompt: 'Notice 4 things you can feel — your feet on the floor, your clothes, the air.', tone: 'accent' },
  { count: 3, sense: 'hear', prompt: 'Listen for 3 things you can hear, near or far.', tone: 'purple' },
  { count: 2, sense: 'smell', prompt: 'Find 2 things you can smell — or 2 smells you like.', tone: 'orange' },
  { count: 1, sense: 'taste', prompt: 'Notice 1 thing you can taste — or take a sip of water.', tone: 'pink' },
];

/* ---------------- programs ---------------- */

export interface MindProgram {
  id: string;
  kind: MindKind;
  title: string;
  purpose: string;
  tone: Tone;
  about: string;
  /** Fixed length in seconds (guided programs) — breathing/meditation choose minutes. */
  steps?: GuidedStep[];
  minutes?: number[];
  defaultMinutes?: number;
  /** Wind-down: breathing first, then these steps. */
  breathFirst?: { techniqueId: string; minutes: number };
}

export const PROGRAMS: MindProgram[] = [
  {
    id: 'meditate',
    kind: 'meditation',
    title: 'Quiet Timer',
    purpose: 'Sit in stillness',
    tone: 'blue',
    about: 'An unguided meditation timer with a soft bell to begin and end, and optional interval bells. Rest your attention on your breath; when the mind wanders, gently come back.',
    minutes: [3, 5, 10, 15, 20],
    defaultMinutes: 5,
  },
  {
    id: 'body-scan',
    kind: 'body-scan',
    title: 'Body Scan',
    purpose: 'Release tension, head to toe',
    tone: 'purple',
    about: 'A slow, guided journey of attention through the body. It helps you notice and let go of tension you did not know you were holding. About 5 minutes.',
    steps: BODY_SCAN,
  },
  {
    id: 'pmr',
    kind: 'pmr',
    title: 'Muscle Relaxation',
    purpose: 'Tense, then let go',
    tone: 'orange',
    about: 'Progressive muscle relaxation: tense each muscle group for a few seconds, then release it. Feeling the contrast teaches the body what "relaxed" really feels like. About 3½ minutes.',
    steps: PMR,
  },
  {
    id: 'grounding',
    kind: 'grounding',
    title: '5-4-3-2-1 Grounding',
    purpose: 'Come back to the present',
    tone: 'accent',
    about: 'When thoughts spin or anxiety rises, use your five senses to anchor yourself in the here and now. Tap a circle each time you notice something.',
  },
  {
    id: 'wind-down',
    kind: 'wind-down',
    title: 'Sleep Wind-Down',
    purpose: '4-7-8 breathing, then a body scan',
    tone: 'purple',
    about: 'A short routine for bedtime: two minutes of 4-7-8 breathing followed by a gentle body scan. Dim the lights, put the phone face down when the voice ends.',
    breathFirst: { techniqueId: '478', minutes: 2 },
    steps: BODY_SCAN_SHORT,
  },
];

export function getProgram(id: string | undefined): MindProgram | undefined {
  return PROGRAMS.find((p) => p.id === id);
}

export function stepsSeconds(steps: GuidedStep[] = []): number {
  return steps.reduce((s, x) => s + x.seconds, 0);
}

/* ---------------- moods ---------------- */

export const MOODS: { value: MoodValue; label: string; tone: Tone }[] = [
  { value: 1, label: 'Very unpleasant', tone: 'purple' },
  { value: 2, label: 'Unpleasant', tone: 'blue' },
  { value: 3, label: 'Neutral', tone: 'teal' },
  { value: 4, label: 'Pleasant', tone: 'accent' },
  { value: 5, label: 'Very pleasant', tone: 'orange' },
];

export const FEELINGS = [
  'Calm',
  'Content',
  'Grateful',
  'Happy',
  'Hopeful',
  'Focused',
  'Confident',
  'Tired',
  'Stressed',
  'Anxious',
  'Overwhelmed',
  'Irritated',
  'Sad',
  'Lonely',
];

export const CONTEXTS = ['Work', 'Study', 'Family', 'Friends', 'Partner', 'Health', 'Fitness', 'Sleep', 'Money', 'Weather'];

export const GRATITUDE_PROMPTS = [
  'Something that made you smile today',
  'Someone you are glad is in your life',
  'Something your body let you do today',
  'A small comfort you enjoyed',
  'Something you are looking forward to',
  'A problem that turned out fine',
];

/** Suggest a breathing technique for the moment. */
export function suggestTechnique(hour: number, latestMood?: MoodValue): BreathTechnique {
  if (latestMood != null && latestMood <= 2) return TECHNIQUES[0]; // calming sigh
  if (hour >= 21 || hour < 5) return getTechnique('478')!;
  if (hour < 11) return getTechnique('coherent')!;
  if (hour < 17) return getTechnique('box')!;
  return getTechnique('long-exhale')!;
}
