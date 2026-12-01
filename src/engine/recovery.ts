/* ------------------------------------------------------------------
 * Recovery rules — plain, explainable, conservative.
 *
 * This is a training guide, not a medical assessment. The score only
 * helps pick today's intensity. Safety rules always win over the score:
 *   • fever, chills, flu-like aches, chest pain, breathlessness,
 *     dizziness or stomach illness  → no strenuous training today
 *   • unexplained intense pain        → no training; get it checked
 *   • joint pain is never trained through; the area is avoided
 *   • persistent / worsening symptoms → recommend a medical assessment
 * ------------------------------------------------------------------ */
import { JOINT_LABEL, MUSCLE_LABEL } from '../data/catalog';
import type { CheckInInput, IllnessSymptom, RecoveryMessage, RecoveryResult } from '../data/types';

export const SYMPTOM_LABEL: Record<IllnessSymptom, string> = {
  fever: 'Fever or feeling hot',
  chills: 'Chills or shivering',
  'body-aches': 'Flu-like body aches',
  'chest-pain': 'Chest pain or tightness',
  breathless: 'Unusual breathlessness',
  dizziness: 'Dizziness or fainting',
  stomach: 'Vomiting or diarrhoea',
  'head-cold': 'Mild head cold only (runny nose, sneezing)',
};

/** Symptoms that block strenuous exercise today. */
const BLOCKING: IllnessSymptom[] = ['fever', 'chills', 'body-aches', 'chest-pain', 'breathless', 'dizziness', 'stomach'];
/** Symptoms where even gentle exercise is not suggested. */
const REST_ONLY: IllnessSymptom[] = ['fever', 'chills', 'chest-pain', 'breathless', 'dizziness'];

export const DEFAULT_CHECKIN: CheckInInput = {
  energy: 3,
  sleepHours: 7,
  sleepQuality: 3,
  soreness: 0,
  soreAreas: [],
  jointPain: 0,
  painJoints: [],
  painFlags: [],
  symptoms: [],
  intensePain: false,
  persistent: false,
  fatigue: 2,
};

const list = (items: string[]) =>
  items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;

/** 0–100 readiness guide from energy, sleep, fatigue, soreness and pain. */
// Penalties by answer. "OK / normal" answers cost little, so an ordinary day reads as ready.
const ENERGY_COST = [0, 30, 18, 6, 0, 0]; // index = energy 1..5
const FATIGUE_COST = [0, 0, 0, 8, 18, 28]; // index = fatigue 1..5
const SLEEP_Q_COST = [0, 14, 8, 3, 0, 0]; // index = quality 1..5
const SORENESS_COST = [0, 4, 12, 22];
const JOINT_COST = [0, 8, 18, 30];

export function readinessScore(i: CheckInInput): number {
  let s = 100;
  s -= ENERGY_COST[i.energy] ?? 0;
  s -= FATIGUE_COST[i.fatigue] ?? 0;
  const sleep = Number.isFinite(i.sleepHours) ? i.sleepHours : 7;
  if (sleep < 7) s -= Math.min(24, (7 - sleep) * 6);
  s -= SLEEP_Q_COST[i.sleepQuality] ?? 0;
  s -= SORENESS_COST[i.soreness] ?? 0;
  s -= JOINT_COST[i.jointPain] ?? 0;
  return Math.max(0, Math.min(100, Math.round(s)));
}

export function assessRecovery(input: CheckInInput): RecoveryResult {
  const i = { ...DEFAULT_CHECKIN, ...input };
  const messages: RecoveryMessage[] = [];
  const score = readinessScore(i);

  let status: RecoveryResult['status'] =
    score >= 72 ? 'ready' : score >= 52 ? 'lighter' : score >= 35 ? 'recovery' : 'rest';
  let blocked = false;
  let restOnly = false;
  let seekMedical = false;
  let avoidHighImpact = false;
  const avoidGroups = new Set(i.soreness >= 2 ? i.soreAreas : []);
  const avoidJoints = new Set(i.jointPain >= 1 ? i.painJoints : []);

  /* ---- 1. Illness ---- */
  const blocking = i.symptoms.filter((s) => BLOCKING.includes(s));
  if (blocking.length) {
    blocked = true;
    status = 'rest';
    restOnly = i.symptoms.some((s) => REST_ONLY.includes(s));
    messages.push({
      tone: 'stop',
      text: `No workout today. With ${list(blocking.map((s) => SYMPTOM_LABEL[s].toLowerCase()))}, your body needs rest, fluids and sleep. Training now can make illness worse and last longer.`,
    });
    if (i.symptoms.includes('fever') || i.symptoms.includes('chills')) {
      messages.push({
        tone: 'info',
        text: 'Wait until you have been fever-free for at least 24 hours without medicine, then restart with an easy, shorter session.',
      });
    }
    if (i.symptoms.includes('chest-pain') || i.symptoms.includes('breathless') || i.symptoms.includes('dizziness')) {
      seekMedical = true;
      messages.push({
        tone: 'stop',
        text: 'Chest pain, unusual breathlessness or dizziness should be checked by a medical professional. If it is severe or sudden, get urgent help now.',
      });
    }
  } else if (i.symptoms.includes('head-cold')) {
    // "Neck check": mild symptoms above the neck only → light activity at most.
    if (status === 'ready') status = 'lighter';
    avoidHighImpact = true;
    messages.push({
      tone: 'caution',
      text: 'Mild head cold only: a light, shorter session is fine if you feel up to it. Stop if you feel worse, and rest completely if symptoms spread to your chest or you get a fever.',
    });
  }

  /* ---- 2. Unexplained intense pain ---- */
  if (i.intensePain) {
    blocked = true;
    status = 'rest';
    restOnly = true;
    seekMedical = true;
    messages.push({
      tone: 'stop',
      text: 'Unexplained intense pain is a reason to stop, not to train. Rest today and get it assessed by a doctor or physiotherapist.',
    });
  }

  /* ---- 3. Joint pain ---- */
  const joints = i.painJoints.map((j) => JOINT_LABEL[j].toLowerCase());
  const redFlags = i.painFlags.length > 0;
  if (i.jointPain >= 1) {
    const where = joints.length ? list(joints) : 'the painful joint';
    if (i.jointPain === 3 || (redFlags && i.jointPain >= 2)) {
      blocked = true;
      status = 'rest';
      seekMedical = true;
      messages.push({
        tone: 'stop',
        text: `Severe joint pain${redFlags ? ' with warning signs' : ''} in ${where}: no workout today. Joint pain is not the same as normal muscle soreness — don't train through it. Please get it assessed.`,
      });
    } else if (i.jointPain === 2) {
      if (status === 'ready') status = 'lighter';
      avoidHighImpact = true;
      messages.push({
        tone: 'caution',
        text: `Moderate pain in ${where}: today's plan avoids every exercise that loads it, and skips jumping. Never push through joint pain — stop any movement that hurts.`,
      });
    } else {
      messages.push({
        tone: 'caution',
        text: `Mild discomfort in ${where}: exercises that load it are left out. Stop if it becomes sharp or worse.`,
      });
    }
    if (redFlags && !seekMedical) {
      seekMedical = true;
      messages.push({
        tone: 'caution',
        text: 'Sharp pain, swelling, numbness, pain at rest or pain after a fall or injury are warning signs. Have it checked before loading that area.',
      });
    }
    if (i.painJoints.some((j) => j === 'knee' || j === 'ankle' || j === 'hip' || j === 'spine')) avoidHighImpact = true;
  }

  /* ---- 4. Muscle soreness (normal, after training) ---- */
  if (i.soreness >= 1) {
    const areas = i.soreAreas.map((m) => MUSCLE_LABEL[m].toLowerCase());
    if (i.soreness === 1) {
      messages.push({
        tone: 'info',
        text: 'Mild muscle soreness is normal 1–3 days after training. A good warm-up usually eases it; it is fine to train.',
      });
    } else if (i.soreness === 2) {
      if (status === 'ready') status = 'lighter';
      messages.push({
        tone: 'info',
        text: areas.length
          ? `Moderate soreness in your ${list(areas)}: today's plan gives those muscles a break and trains the rest.`
          : 'Moderate soreness: a lighter session today. Tell us which areas are sore and we will work around them.',
      });
    } else {
      if (status === 'ready' || status === 'lighter') status = 'recovery';
      messages.push({
        tone: 'caution',
        text: 'Very sore muscles need recovery. Gentle mobility, an easy walk, fluids and sleep will help more than another hard session.',
      });
    }
  }

  /* ---- 5. Sleep, energy, fatigue ---- */
  if (i.sleepHours < 5 || i.sleepQuality === 1) {
    messages.push({
      tone: 'info',
      text: 'Short or poor sleep lowers performance and recovery. Keep today lighter and aim for an earlier night.',
    });
  }
  if (i.fatigue >= 5 || i.energy === 1) {
    if (status === 'ready' || status === 'lighter') status = 'recovery';
    messages.push({
      tone: 'info',
      text: 'You sound exhausted. A recovery session (mobility, breathing, an easy walk) counts — rest days are part of getting fitter.',
    });
  }

  if (i.persistent && !seekMedical) {
    seekMedical = true;
    messages.push({
      tone: 'caution',
      text: 'Symptoms that last more than a few days or keep getting worse should be checked by a doctor or physiotherapist.',
    });
  }

  /* ---- Outcome ---- */
  if (!blocked && status === 'rest') {
    messages.push({
      tone: 'caution',
      text: 'Your answers point to a rest day. If you still want to move, choose gentle mobility only.',
    });
  }
  if (!messages.length) {
    messages.push({ tone: 'good', text: 'You are good to go. Warm up well and enjoy your workout.' });
  }

  const intensity = blocked ? 0 : status === 'ready' ? 1 : status === 'lighter' ? 0.8 : status === 'recovery' ? 0.6 : 0.5;

  const headline = blocked
    ? restOnly
      ? 'Rest today'
      : 'No strenuous training today'
    : status === 'ready'
      ? 'Ready to train'
      : status === 'lighter'
        ? 'Train lighter today'
        : status === 'recovery'
          ? 'Recovery day recommended'
          : 'Rest is the better choice';

  return {
    status,
    blocked,
    restOnly,
    score,
    intensity,
    headline,
    messages,
    seekMedical,
    avoidGroups: [...avoidGroups],
    avoidJoints: [...avoidJoints],
    avoidHighImpact,
    mobilityOnly: !blocked && (status === 'recovery' || status === 'rest'),
  };
}

export const STATUS_TONE: Record<RecoveryResult['status'], 'accent' | 'orange' | 'purple' | 'red'> = {
  ready: 'accent',
  lighter: 'orange',
  recovery: 'purple',
  rest: 'red',
};
