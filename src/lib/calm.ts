import { primeAudio } from './device';

/** URL of a calm session, e.g. /calm/box?min=4&mood=2 */
export function calmUrl(id: string, minutes?: number, extra: Record<string, string | number | undefined> = {}): string {
  const q = new URLSearchParams();
  if (minutes) q.set('min', String(minutes));
  for (const [k, v] of Object.entries(extra)) if (v != null && v !== '' && v !== 0) q.set(k, String(v));
  const qs = q.toString();
  return `/calm/${id}${qs ? `?${qs}` : ''}`;
}

/** Call inside a tap: unlocks audio on iPhone, then returns the session URL. */
export function startCalmUrl(id: string, minutes?: number, extra?: Record<string, string | number | undefined>): string {
  primeAudio();
  return calmUrl(id, minutes, extra);
}
