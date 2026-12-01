import type { Units } from '../data/types';

/** Everything is stored in kg and cm; these helpers convert only for display and input. */

const KG_PER_LB = 0.45359237;
const CM_PER_IN = 2.54;

export const weightUnit = (u: Units) => (u === 'imperial' ? 'lb' : 'kg');
export const lengthUnit = (u: Units) => (u === 'imperial' ? 'in' : 'cm');

export function round(n: number, dp = 1): number {
  const f = 10 ** dp;
  return Math.round(n * f) / f;
}

export function displayWeight(kg: number | undefined, u: Units): number | undefined {
  if (kg == null || !Number.isFinite(kg)) return undefined;
  return round(u === 'imperial' ? kg / KG_PER_LB : kg, 1);
}

export function displayLength(cm: number | undefined, u: Units): number | undefined {
  if (cm == null || !Number.isFinite(cm)) return undefined;
  return round(u === 'imperial' ? cm / CM_PER_IN : cm, 1);
}

export function storeWeight(value: number, u: Units): number {
  return round(u === 'imperial' ? value * KG_PER_LB : value, 2);
}

export function storeLength(value: number, u: Units): number {
  return round(u === 'imperial' ? value * CM_PER_IN : value, 2);
}

export function fmtWeight(kg: number | undefined, u: Units, withUnit = true): string {
  const v = displayWeight(kg, u);
  if (v == null) return '—';
  return withUnit ? `${v} ${weightUnit(u)}` : String(v);
}

export function fmtLength(cm: number | undefined, u: Units, withUnit = true): string {
  const v = displayLength(cm, u);
  if (v == null) return '—';
  return withUnit ? `${v} ${lengthUnit(u)}` : String(v);
}

/** Valid input ranges in the user's display units. */
export function weightRange(u: Units): [number, number] {
  return u === 'imperial' ? [44, 880] : [20, 400];
}
export function lengthRange(u: Units): [number, number] {
  return u === 'imperial' ? [4, 100] : [10, 250];
}

export function fmtNumber(n: number | undefined, dp = 0): string {
  if (n == null || !Number.isFinite(n)) return '—';
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: dp, minimumFractionDigits: 0 }).format(n);
}

export function signed(n: number, dp = 1): string {
  const r = round(n, dp);
  if (r === 0) return '±0';
  return `${r > 0 ? '+' : '−'}${Math.abs(r)}`;
}
