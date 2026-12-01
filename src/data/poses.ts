/* ------------------------------------------------------------------
 * Animated figure demonstrations — drawn locally, no image files.
 *
 * Each pose is a loop of keyframes. A keyframe says where the hips are,
 * the angle of the torso, and where hands and ankles should be. Elbows
 * and knees are solved with two-bone inverse kinematics, so limbs keep
 * their length through the whole animation.
 *
 * Coordinates: SVG viewBox 0 0 200 200, y grows downwards, the figure
 * faces right. Ankles on the floor sit at y = 184.
 * Angles: 0° = pointing down, 90° = forward (right), 180° = up, 270° = back.
 * ------------------------------------------------------------------ */
import type { PoseKey } from './types';

export type V = [number, number];

export interface Frame {
  hip: V;
  /** torso direction, hip → shoulder */
  t: number;
  /** head direction from shoulder (defaults to t) */
  h?: number;
  hn: V;
  hf?: V;
  fn: V;
  ff?: V;
  /** elbow bend side (+1 clockwise / -1 counter-clockwise); far limb defaults to near */
  eb?: number;
  ebf?: number;
  /** knee bend side */
  kb?: number;
  kbf?: number;
  /** extra toe-point angle (deg) for both feet, e.g. calf raises */
  toe?: number;
  /** control-point y of a skipping rope */
  rope?: number;
}

export type Prop =
  | { type: 'box'; x: number; y: number; w: number; h: number }
  | { type: 'chair'; x: number; y: number; w: number }
  | { type: 'wall'; x: number }
  | { type: 'bar'; y: number; x1: number; x2: number }
  | { type: 'rope' };

export interface Pose {
  view: 'side' | 'front';
  frames: Frame[];
  /** ms for one full loop */
  dur: number;
  props?: Prop[];
  /** a static hold: animation only "breathes" */
  hold?: boolean;
}

export const GROUND = 189;
export const L = {
  torso: 46,
  neck: 15,
  head: 9,
  upper: 26,
  fore: 25,
  thigh: 34,
  shin: 34,
  foot: 8,
  shoulderW: 13,
  hipW: 7,
};

/* ---------- Reusable bases ---------- */
const STAND: Frame = { hip: [100, 116], t: 180, hn: [104, 118], hf: [98, 118], fn: [103, 184], ff: [98, 184] };
const PLANK_HIGH: Frame = { hip: [114, 151], t: 119, hn: [154, 180], hf: [150, 180], fn: [54, 184], ff: [58, 184] };
const QUAD: Frame = { hip: [80, 146], t: 106, hn: [126, 182], hf: [122, 182], fn: [46, 182], ff: [50, 182] };
const SUPINE = { hip: [100, 178] as V, t: 270, h: 270 };

const f = (base: Frame, patch: Partial<Frame>): Frame => ({ ...base, ...patch });

export const POSES: Record<PoseKey, Pose> = {
  /* ---------------- cardio ---------------- */
  march: {
    view: 'side',
    dur: 1400,
    frames: [
      { hip: [100, 116], t: 180, hn: [90, 112], hf: [112, 108], fn: [112, 156], ff: [99, 184] },
      { hip: [100, 116], t: 180, hn: [112, 108], hf: [90, 112], fn: [101, 184], ff: [112, 156] },
    ],
  },
  'high-knees': {
    view: 'side',
    dur: 620,
    frames: [
      { hip: [100, 114], t: 178, hn: [116, 96], hf: [88, 104], fn: [114, 140], ff: [99, 184] },
      { hip: [100, 114], t: 178, hn: [88, 104], hf: [116, 96], fn: [99, 184], ff: [114, 140] },
    ],
  },
  'butt-kick': {
    view: 'side',
    dur: 620,
    frames: [
      { hip: [100, 114], t: 176, hn: [114, 96], hf: [90, 104], fn: [86, 134], ff: [101, 184] },
      { hip: [100, 114], t: 176, hn: [90, 104], hf: [114, 96], fn: [101, 184], ff: [86, 134] },
    ],
  },
  'jumping-jack': {
    view: 'front',
    dur: 1000,
    frames: [
      { hip: [100, 116], t: 180, hn: [112, 118], hf: [88, 118], fn: [104, 184], ff: [96, 184] },
      { hip: [100, 118], t: 180, hn: [124, 22], hf: [76, 22], fn: [123, 184], ff: [77, 184], eb: 1 },
    ],
  },
  skater: {
    view: 'front',
    dur: 1300,
    frames: [
      { hip: [120, 128], t: 170, hn: [100, 120], hf: [88, 124], fn: [126, 184], ff: [104, 178] },
      { hip: [80, 128], t: 190, hn: [112, 124], hf: [100, 120], fn: [96, 178], ff: [74, 184] },
    ],
  },
  burpee: {
    view: 'side',
    dur: 2800,
    frames: [
      f(STAND, {}),
      { hip: [92, 156], t: 125, hn: [130, 181], hf: [126, 181], fn: [102, 184], ff: [98, 184] },
      f(PLANK_HIGH, {}),
      { hip: [92, 156], t: 125, hn: [130, 181], hf: [126, 181], fn: [102, 184], ff: [98, 184] },
    ],
  },
  'mountain-climber': {
    view: 'side',
    dur: 760,
    frames: [
      f(PLANK_HIGH, { hip: [114, 148], fn: [102, 178], ff: [54, 184] }),
      f(PLANK_HIGH, { hip: [114, 148], fn: [54, 184], ff: [102, 178] }),
    ],
  },
  'jump-rope': {
    view: 'front',
    dur: 640,
    props: [{ type: 'rope' }],
    frames: [
      { hip: [100, 114], t: 180, hn: [120, 120], hf: [80, 120], fn: [103, 182], ff: [97, 182], rope: 198 },
      { hip: [100, 108], t: 180, hn: [120, 114], hf: [80, 114], fn: [103, 176], ff: [97, 176], rope: -6 },
    ],
  },
  'shadow-box': {
    view: 'side',
    dur: 900,
    frames: [
      { hip: [98, 118], t: 176, hn: [146, 74], hf: [112, 62], fn: [114, 184], ff: [84, 184] },
      { hip: [98, 118], t: 176, hn: [114, 64], hf: [144, 76], fn: [114, 184], ff: [84, 184] },
    ],
  },
  'jump-squat': {
    view: 'side',
    dur: 1500,
    frames: [
      { hip: [84, 150], t: 145, hn: [156, 104], hf: [152, 108], fn: [103, 184], ff: [99, 184] },
      { hip: [100, 102], t: 180, hn: [92, 112], hf: [96, 112], fn: [103, 170], ff: [99, 170] },
      f(STAND, {}),
    ],
  },

  /* ---------------- legs & glutes ---------------- */
  squat: {
    view: 'side',
    dur: 3000,
    frames: [
      f(STAND, { fn: [104, 184], ff: [100, 184] }),
      { hip: [80, 148], t: 148, hn: [150, 100], hf: [146, 104], fn: [104, 184], ff: [100, 184] },
    ],
  },
  'wall-sit': {
    view: 'side',
    dur: 4200,
    hold: true,
    props: [{ type: 'wall', x: 68 }],
    frames: [
      { hip: [77, 148], t: 180, hn: [104, 146], hf: [100, 147], fn: [110, 184], ff: [106, 184] },
      { hip: [77, 147], t: 180, hn: [104, 145], hf: [100, 146], fn: [110, 184], ff: [106, 184] },
    ],
  },
  lunge: {
    view: 'side',
    dur: 3000,
    frames: [
      { hip: [99, 121], t: 180, hn: [103, 168], hf: [96, 168], fn: [124, 184], ff: [74, 182] },
      { hip: [98, 150], t: 180, hn: [102, 197], hf: [95, 197], fn: [124, 184], ff: [74, 182] },
    ],
  },
  'side-lunge': {
    view: 'front',
    dur: 3000,
    frames: [
      { hip: [100, 120], t: 180, hn: [104, 98], hf: [96, 98], fn: [126, 184], ff: [74, 184] },
      { hip: [118, 146], t: 172, hn: [122, 124], hf: [114, 124], fn: [130, 184], ff: [74, 184] },
    ],
  },
  'step-up': {
    view: 'side',
    dur: 2600,
    props: [{ type: 'box', x: 108, y: 154, w: 46, h: 35 }],
    frames: [
      { hip: [100, 118], t: 180, hn: [104, 120], hf: [97, 120], fn: [124, 150], ff: [92, 184] },
      { hip: [122, 90], t: 180, hn: [126, 92], hf: [119, 92], fn: [124, 150], ff: [120, 148] },
    ],
  },
  'calf-raise': {
    view: 'side',
    dur: 2000,
    frames: [
      f(STAND, {}),
      f(STAND, { hip: [100, 108], hn: [104, 110], hf: [98, 110], fn: [103, 176], ff: [98, 176], toe: 48 }),
    ],
  },
  hinge: {
    view: 'side',
    dur: 3200,
    frames: [
      f(STAND, { hn: [106, 120], hf: [102, 120], fn: [102, 184], ff: [98, 184] }),
      { hip: [86, 120], t: 100, hn: [130, 160], hf: [126, 160], fn: [102, 184], ff: [98, 184] },
    ],
  },
  swing: {
    view: 'side',
    dur: 1600,
    frames: [
      { hip: [84, 124], t: 110, hn: [98, 152], hf: [96, 152], fn: [104, 184], ff: [100, 184] },
      { hip: [100, 116], t: 182, hn: [150, 70], hf: [148, 72], fn: [104, 184], ff: [100, 184] },
    ],
  },
  'glute-bridge': {
    view: 'side',
    dur: 2800,
    frames: [
      { ...SUPINE, hn: [104, 182], hf: [102, 183], fn: [138, 184], ff: [134, 184] },
      { hip: [92, 152], t: 305, h: 270, hn: [100, 182], hf: [98, 183], fn: [134, 184], ff: [130, 184] },
    ],
  },
  'quadruped-kick': {
    view: 'side',
    dur: 2200,
    frames: [f(QUAD, {}), f(QUAD, { fn: [46, 112] })],
  },
  'side-leg-raise': {
    view: 'front',
    dur: 2200,
    frames: [
      { hip: [100, 116], t: 180, hn: [112, 114], hf: [88, 114], fn: [104, 184], ff: [96, 184] },
      { hip: [96, 116], t: 184, hn: [108, 114], hf: [84, 114], fn: [140, 172], ff: [96, 184] },
    ],
  },

  /* ---------------- push ---------------- */
  pushup: {
    view: 'side',
    dur: 2600,
    frames: [f(PLANK_HIGH, {}), f(PLANK_HIGH, { hip: [121, 171], t: 101 })],
  },
  'knee-pushup': {
    view: 'side',
    dur: 2600,
    frames: [
      { hip: [114, 158], t: 129, hn: [154, 180], hf: [150, 180], fn: [60, 160], ff: [62, 162] },
      { hip: [121, 172], t: 103, hn: [154, 180], hf: [150, 180], fn: [62, 162], ff: [64, 164] },
    ],
  },
  'incline-pushup': {
    view: 'side',
    dur: 2600,
    props: [{ type: 'box', x: 136, y: 148, w: 44, h: 41 }],
    frames: [
      { hip: [125, 132], t: 131, hn: [154, 146], hf: [150, 146], fn: [80, 184], ff: [84, 184] },
      { hip: [141, 154], t: 117, hn: [154, 146], hf: [150, 146], fn: [80, 184], ff: [84, 184] },
    ],
  },
  'pike-pushup': {
    view: 'side',
    dur: 2800,
    frames: [
      { hip: [92, 125], t: 80, hn: [140, 182], hf: [136, 182], fn: [58, 184], ff: [62, 184] },
      { hip: [96, 124], t: 62, hn: [140, 182], hf: [136, 182], fn: [58, 184], ff: [62, 184] },
    ],
  },
  dip: {
    view: 'side',
    dur: 2600,
    props: [{ type: 'chair', x: 46, y: 142, w: 44 }],
    frames: [
      { hip: [91, 135], t: 180, hn: [88, 140], hf: [84, 140], fn: [128, 184], ff: [124, 184] },
      { hip: [92, 156], t: 180, hn: [88, 140], hf: [84, 140], fn: [128, 184], ff: [124, 184] },
    ],
  },

  /* ---------------- core ---------------- */
  plank: {
    view: 'side',
    dur: 4200,
    hold: true,
    frames: [
      { hip: [106, 163], t: 106, hn: [175, 178], hf: [171, 178], fn: [41, 182], ff: [45, 182] },
      { hip: [106, 162], t: 106, hn: [175, 178], hf: [171, 178], fn: [41, 182], ff: [45, 182] },
    ],
  },
  'side-plank': {
    view: 'front',
    dur: 4200,
    hold: true,
    frames: [
      { hip: [100, 158], t: 110, hn: [172, 182], hf: [150, 86], fn: [36, 182], ff: [36, 175], eb: 1 },
      { hip: [100, 157], t: 110, hn: [172, 182], hf: [150, 84], fn: [36, 182], ff: [36, 175], eb: 1 },
    ],
  },
  'shoulder-tap': {
    view: 'side',
    dur: 1400,
    frames: [f(PLANK_HIGH, { hn: [158, 146] }), f(PLANK_HIGH, { hf: [158, 146] })],
  },
  crunch: {
    view: 'side',
    dur: 2400,
    frames: [
      { ...SUPINE, hn: [100, 182], hf: [98, 183], fn: [136, 184], ff: [132, 184] },
      { hip: [100, 178], t: 240, h: 225, hn: [104, 150], hf: [102, 152], fn: [136, 184], ff: [132, 184] },
    ],
  },
  'leg-raise': {
    view: 'side',
    dur: 3000,
    frames: [
      { ...SUPINE, hn: [100, 183], hf: [98, 183], fn: [112, 112], ff: [110, 112] },
      { ...SUPINE, hn: [100, 183], hf: [98, 183], fn: [166, 172], ff: [166, 174] },
    ],
  },
  'dead-bug': {
    view: 'side',
    dur: 4400,
    frames: [
      { ...SUPINE, hn: [58, 128], hf: [56, 128], fn: [134, 144], ff: [132, 146] },
      { ...SUPINE, hn: [5, 176], hf: [56, 128], fn: [134, 144], ff: [166, 172] },
      { ...SUPINE, hn: [58, 128], hf: [56, 128], fn: [134, 144], ff: [132, 146] },
      { ...SUPINE, hn: [58, 128], hf: [7, 177], fn: [166, 172], ff: [132, 146] },
    ],
  },
  bicycle: {
    view: 'side',
    dur: 1600,
    frames: [
      { hip: [100, 178], t: 250, h: 235, hn: [44, 150], hf: [46, 152], fn: [110, 146], ff: [164, 160] },
      { hip: [100, 178], t: 250, h: 235, hn: [44, 150], hf: [46, 152], fn: [164, 160], ff: [110, 146] },
    ],
  },
  'russian-twist': {
    view: 'side',
    dur: 1800,
    frames: [
      { hip: [100, 178], t: 215, h: 200, hn: [100, 148], hf: [102, 150], fn: [140, 168], ff: [138, 170] },
      { hip: [100, 178], t: 215, h: 200, hn: [84, 170], hf: [86, 170], fn: [140, 168], ff: [138, 170] },
    ],
  },
  'hollow-hold': {
    view: 'side',
    dur: 4200,
    hold: true,
    frames: [
      { hip: [100, 178], t: 255, h: 245, hn: [8, 154], hf: [10, 156], fn: [166, 160], ff: [166, 162] },
      { hip: [100, 178], t: 255, h: 245, hn: [8, 152], hf: [10, 154], fn: [166, 158], ff: [166, 160] },
    ],
  },
  'flutter-kick': {
    view: 'side',
    dur: 700,
    frames: [
      { ...SUPINE, hn: [96, 183], hf: [94, 183], fn: [166, 156], ff: [164, 172] },
      { ...SUPINE, hn: [96, 183], hf: [94, 183], fn: [164, 172], ff: [166, 156] },
    ],
  },
  superman: {
    view: 'side',
    dur: 3000,
    frames: [
      { hip: [92, 178], t: 90, h: 90, hn: [188, 181], hf: [186, 182], fn: [24, 182], ff: [26, 184] },
      { hip: [92, 178], t: 104, h: 112, hn: [184, 156], hf: [182, 158], fn: [27, 168], ff: [29, 170] },
    ],
  },
  'bird-dog': {
    view: 'side',
    dur: 4600,
    frames: [
      f(QUAD, {}),
      f(QUAD, { hn: [172, 130], ff: [14, 140] }),
      f(QUAD, {}),
      f(QUAD, { hf: [170, 132], fn: [14, 140] }),
    ],
  },

  /* ---------------- pull / back ---------------- */
  row: {
    view: 'side',
    dur: 2400,
    frames: [
      { hip: [86, 120], t: 105, hn: [132, 158], hf: [128, 158], fn: [102, 184], ff: [98, 184] },
      { hip: [86, 120], t: 105, hn: [112, 128], hf: [108, 128], fn: [102, 184], ff: [98, 184] },
    ],
  },
  pullup: {
    view: 'side',
    dur: 3000,
    props: [{ type: 'bar', y: 22, x1: 62, x2: 146 }],
    frames: [
      { hip: [101, 118], t: 180, hn: [106, 22], hf: [98, 22], fn: [94, 182], ff: [90, 182] },
      { hip: [101, 82], t: 180, hn: [106, 22], hf: [98, 22], fn: [94, 146], ff: [90, 146] },
    ],
  },
  'reverse-fly': {
    view: 'side',
    dur: 2400,
    frames: [
      { hip: [86, 120], t: 105, hn: [132, 158], hf: [128, 158], fn: [102, 184], ff: [98, 184] },
      { hip: [86, 120], t: 105, hn: [140, 120], hf: [118, 104], fn: [102, 184], ff: [98, 184] },
    ],
  },

  /* ---------------- shoulders & arms ---------------- */
  'overhead-press': {
    view: 'front',
    dur: 2600,
    frames: [
      { hip: [100, 116], t: 180, hn: [126, 68], hf: [74, 68], fn: [106, 184], ff: [94, 184], eb: 1 },
      { hip: [100, 116], t: 180, hn: [120, 20], hf: [80, 20], fn: [106, 184], ff: [94, 184], eb: 1 },
    ],
  },
  'lateral-raise': {
    view: 'front',
    dur: 2600,
    frames: [
      { hip: [100, 116], t: 180, hn: [118, 116], hf: [82, 116], fn: [106, 184], ff: [94, 184] },
      { hip: [100, 116], t: 180, hn: [162, 76], hf: [38, 76], fn: [106, 184], ff: [94, 184] },
    ],
  },
  'front-raise': {
    view: 'side',
    dur: 2600,
    frames: [
      f(STAND, { hn: [108, 118], hf: [104, 118] }),
      f(STAND, { hn: [150, 72], hf: [146, 76] }),
    ],
  },
  curl: {
    view: 'side',
    dur: 2400,
    frames: [
      f(STAND, { hn: [104, 120], hf: [100, 120] }),
      f(STAND, { hn: [112, 74], hf: [110, 76] }),
    ],
  },
  'triceps-extension': {
    view: 'side',
    dur: 2600,
    frames: [
      f(STAND, { hn: [86, 58], hf: [88, 60] }),
      f(STAND, { hn: [104, 20], hf: [102, 21] }),
    ],
  },
  'arm-circles': {
    view: 'front',
    dur: 1400,
    frames: [
      { hip: [100, 116], t: 180, hn: [166, 72], hf: [34, 72], fn: [106, 184], ff: [94, 184] },
      { hip: [100, 116], t: 180, hn: [160, 64], hf: [40, 64], fn: [106, 184], ff: [94, 184] },
      { hip: [100, 116], t: 180, hn: [154, 72], hf: [46, 72], fn: [106, 184], ff: [94, 184] },
      { hip: [100, 116], t: 180, hn: [160, 80], hf: [40, 80], fn: [106, 184], ff: [94, 184] },
    ],
  },

  /* ---------------- mobility & recovery ---------------- */
  'cat-cow': {
    view: 'side',
    dur: 4400,
    frames: [f(QUAD, { hip: [80, 144], t: 102, h: 140 }), f(QUAD, { hip: [82, 141], t: 112, h: 60 })],
  },
  'childs-pose': {
    view: 'side',
    dur: 5000,
    hold: true,
    frames: [
      { hip: [64, 166], t: 100, h: 75, hn: [158, 180], hf: [156, 181], fn: [60, 182], ff: [62, 182] },
      { hip: [66, 164], t: 102, h: 77, hn: [158, 180], hf: [156, 181], fn: [60, 182], ff: [62, 182] },
    ],
  },
  'forward-fold': {
    view: 'side',
    dur: 4600,
    frames: [
      { hip: [96, 116], t: 62, h: 50, hn: [132, 172], hf: [128, 172], fn: [100, 184], ff: [96, 184] },
      { hip: [94, 116], t: 32, h: 18, hn: [124, 182], hf: [120, 182], fn: [100, 184], ff: [96, 184] },
    ],
  },
  'hip-flexor-stretch': {
    view: 'side',
    dur: 4600,
    frames: [
      { hip: [96, 148], t: 180, hn: [128, 150], hf: [124, 150], fn: [136, 184], ff: [40, 182] },
      { hip: [102, 152], t: 186, hn: [104, 56], hf: [100, 56], fn: [136, 184], ff: [40, 182] },
    ],
  },
  'side-bend': {
    view: 'front',
    dur: 6000,
    frames: [
      { hip: [100, 116], t: 180, hn: [116, 22], hf: [84, 22], fn: [108, 184], ff: [92, 184] },
      { hip: [102, 116], t: 200, hn: [66, 30], hf: [54, 48], fn: [108, 184], ff: [92, 184] },
      { hip: [100, 116], t: 180, hn: [116, 22], hf: [84, 22], fn: [108, 184], ff: [92, 184] },
      { hip: [98, 116], t: 160, hn: [146, 48], hf: [134, 30], fn: [108, 184], ff: [92, 184] },
    ],
  },
  'torso-twist': {
    view: 'front',
    dur: 2600,
    frames: [
      { hip: [100, 116], t: 180, hn: [148, 76], hf: [126, 78], fn: [110, 184], ff: [90, 184] },
      { hip: [100, 116], t: 180, hn: [74, 78], hf: [52, 76], fn: [110, 184], ff: [90, 184] },
    ],
  },
  'lying-twist': {
    view: 'side',
    dur: 5200,
    hold: true,
    frames: [
      { ...SUPINE, hn: [62, 176], hf: [60, 178], fn: [138, 184], ff: [134, 184] },
      { ...SUPINE, hn: [62, 176], hf: [60, 178], fn: [150, 180], ff: [146, 182] },
    ],
  },
  'quad-stretch': {
    view: 'side',
    dur: 4600,
    hold: true,
    frames: [
      { hip: [100, 116], t: 176, hn: [86, 118], hf: [140, 66], fn: [86, 118], ff: [98, 184] },
      { hip: [100, 115], t: 176, hn: [86, 117], hf: [140, 64], fn: [86, 117], ff: [98, 184] },
    ],
  },
  cobra: {
    view: 'side',
    dur: 4400,
    frames: [
      { hip: [92, 178], t: 96, h: 100, hn: [140, 182], hf: [138, 183], fn: [24, 182], ff: [26, 184] },
      { hip: [92, 178], t: 122, h: 140, hn: [136, 182], hf: [134, 183], fn: [24, 182], ff: [26, 184] },
    ],
  },
  breathing: {
    view: 'side',
    dur: 5200,
    hold: true,
    frames: [
      { ...SUPINE, hn: [80, 171], hf: [78, 172], fn: [168, 182], ff: [166, 184] },
      { ...SUPINE, hn: [80, 165], hf: [78, 166], fn: [168, 182], ff: [166, 184] },
    ],
  },
  stand: {
    view: 'side',
    dur: 4000,
    hold: true,
    frames: [f(STAND, {}), f(STAND, { hip: [100, 115], hn: [104, 117], hf: [98, 117], h: 172 })],
  },
};

/* ------------------------------------------------------------------
 * Solving a frame into drawable joints
 * ------------------------------------------------------------------ */

export interface Skeleton {
  view: 'side' | 'front';
  head: V;
  neck: V;
  hip: V;
  shoulderN: V;
  shoulderF: V;
  hipN: V;
  hipF: V;
  elbowN: V;
  handN: V;
  elbowF: V;
  handF: V;
  kneeN: V;
  ankleN: V;
  toeN: V;
  kneeF: V;
  ankleF: V;
  toeF: V;
  rope?: number;
}

const rad = (d: number) => (d * Math.PI) / 180;
const dir = (deg: number): V => [Math.sin(rad(deg)), Math.cos(rad(deg))];
const add = (a: V, b: V, s = 1): V => [a[0] + b[0] * s, a[1] + b[1] * s];

/** Two-bone IK. sign +1 puts the middle joint clockwise of root→target (on screen). */
function ik(root: V, target: V, a: number, b: number, sign: number): [V, V] {
  const dx = target[0] - root[0];
  const dy = target[1] - root[1];
  let d = Math.hypot(dx, dy);
  const base = Math.atan2(dy, dx);
  d = Math.min(Math.max(d, Math.abs(a - b) + 0.01), a + b - 0.01);
  const cosA = (a * a + d * d - b * b) / (2 * a * d);
  const A = Math.acos(Math.min(1, Math.max(-1, cosA)));
  const ang = base + sign * A;
  const mid: V = [root[0] + a * Math.cos(ang), root[1] + a * Math.sin(ang)];
  const end: V = [root[0] + d * Math.cos(base), root[1] + d * Math.sin(base)];
  return [mid, end];
}

function toePoint(knee: V, ankle: V, extra: number): V {
  // foot = shin direction rotated 90° counter-clockwise on screen (+ toe point)
  const ang = Math.atan2(ankle[1] - knee[1], ankle[0] - knee[0]) - Math.PI / 2 + rad(extra);
  return [ankle[0] + L.foot * Math.cos(ang), ankle[1] + L.foot * Math.sin(ang)];
}

export function solve(pose: Pose, fr: Frame): Skeleton {
  const front = pose.view === 'front';
  const td = dir(fr.t);
  const neck = add(fr.hip, td, L.torso);
  const head = add(neck, dir(fr.h ?? fr.t), L.neck);
  // perpendicular (clockwise) for front-view shoulder/hip width
  const perp: V = [-td[1], td[0]];
  const shoulderN = front ? add(neck, perp, L.shoulderW) : neck;
  const shoulderF = front ? add(neck, perp, -L.shoulderW) : neck;
  const hipN = front ? add(fr.hip, perp, L.hipW) : fr.hip;
  const hipF = front ? add(fr.hip, perp, -L.hipW) : fr.hip;

  const ebN = fr.eb ?? (front ? -1 : 1);
  const ebF = fr.ebf ?? (front ? -ebN : ebN);
  const kbN = fr.kb ?? -1;
  const kbF = fr.kbf ?? (front ? -kbN : kbN);

  const hf = fr.hf ?? fr.hn;
  const ff = fr.ff ?? fr.fn;
  const [elbowN, handN] = ik(shoulderN, fr.hn, L.upper, L.fore, ebN);
  const [elbowF, handF] = ik(shoulderF, hf, L.upper, L.fore, ebF);
  const [kneeN, ankleN] = ik(hipN, fr.fn, L.thigh, L.shin, kbN);
  const [kneeF, ankleF] = ik(hipF, ff, L.thigh, L.shin, kbF);
  const toe = fr.toe ?? 0;
  const toeN = front ? add(ankleN, [3, 2]) : toePoint(kneeN, ankleN, toe);
  const toeF = front ? add(ankleF, [-3, 2]) : toePoint(kneeF, ankleF, toe);

  return {
    view: pose.view,
    head,
    neck,
    hip: fr.hip,
    shoulderN,
    shoulderF,
    hipN,
    hipF,
    elbowN,
    handN,
    elbowF,
    handF,
    kneeN,
    ankleN,
    toeN,
    kneeF,
    ankleF,
    toeF,
    rope: fr.rope,
  };
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpV = (a: V, b: V, t: number): V => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
const ease = (t: number) => 0.5 - 0.5 * Math.cos(Math.PI * t);

function lerpFrame(a: Frame, b: Frame, t: number): Frame {
  return {
    hip: lerpV(a.hip, b.hip, t),
    t: lerp(a.t, b.t, t),
    h: lerp(a.h ?? a.t, b.h ?? b.t, t),
    hn: lerpV(a.hn, b.hn, t),
    hf: lerpV(a.hf ?? a.hn, b.hf ?? b.hn, t),
    fn: lerpV(a.fn, b.fn, t),
    ff: lerpV(a.ff ?? a.fn, b.ff ?? b.fn, t),
    eb: t < 0.5 ? a.eb : b.eb,
    ebf: t < 0.5 ? a.ebf : b.ebf,
    kb: t < 0.5 ? a.kb : b.kb,
    kbf: t < 0.5 ? a.kbf : b.kbf,
    toe: lerp(a.toe ?? 0, b.toe ?? 0, t),
    rope: a.rope != null && b.rope != null ? lerp(a.rope, b.rope, t) : a.rope ?? b.rope,
  };
}

/** Skeleton at a point in the loop (phase 0..1). */
export function sample(pose: Pose, phase: number): Skeleton {
  const n = pose.frames.length;
  if (n === 1) return solve(pose, pose.frames[0]);
  const p = ((phase % 1) + 1) % 1;
  const x = p * n;
  const i = Math.floor(x) % n;
  const j = (i + 1) % n;
  return solve(pose, lerpFrame(pose.frames[i], pose.frames[j], ease(x - Math.floor(x))));
}

export function getPose(key: PoseKey | string): Pose {
  return (POSES as Record<string, Pose>)[key] ?? POSES.stand;
}
