/** Local-time date helpers. Dates are stored as "YYYY-MM-DD" keys in the user's own time zone. */

const pad = (n: number) => String(n).padStart(2, '0');

export function toKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function todayKey(): string {
  return toKey(new Date());
}

export function fromKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function isDateKey(v: unknown): v is string {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = fromKey(v);
  return !Number.isNaN(d.getTime()) && toKey(d) === v;
}

export function addDays(key: string, n: number): string {
  const d = fromKey(key);
  d.setDate(d.getDate() + n);
  return toKey(d);
}

/** Whole days from a to b (b - a). */
export function daysBetween(a: string, b: string): number {
  const ms = fromKey(b).getTime() - fromKey(a).getTime();
  return Math.round(ms / 86_400_000);
}

/** Monday-based start of the week. */
export function startOfWeek(key: string): string {
  const d = fromKey(key);
  const day = (d.getDay() + 6) % 7; // Mon = 0
  d.setDate(d.getDate() - day);
  return toKey(d);
}

export function startOfMonth(key: string): string {
  return key.slice(0, 8) + '01';
}

export function endOfMonth(key: string): string {
  const d = fromKey(startOfMonth(key));
  d.setMonth(d.getMonth() + 1);
  d.setDate(0);
  return toKey(d);
}

export function addMonths(key: string, n: number): string {
  const d = fromKey(startOfMonth(key));
  d.setMonth(d.getMonth() + n);
  return toKey(d);
}

export function daysInRange(from: string, to: string): string[] {
  const out: string[] = [];
  let k = from;
  let guard = 0;
  while (k <= to && guard++ < 5000) {
    out.push(k);
    k = addDays(k, 1);
  }
  return out;
}

export function inRange(key: string, from: string, to: string): boolean {
  return key >= from && key <= to;
}

const fmtCache = new Map<string, Intl.DateTimeFormat>();
function fmt(opts: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const k = JSON.stringify(opts);
  let f = fmtCache.get(k);
  if (!f) {
    f = new Intl.DateTimeFormat(undefined, opts);
    fmtCache.set(k, f);
  }
  return f;
}

export function formatDate(key: string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }): string {
  return fmt(opts).format(fromKey(key));
}

export function formatLong(key: string): string {
  return fmt({ weekday: 'long', day: 'numeric', month: 'long' }).format(fromKey(key));
}

export function formatMonth(key: string): string {
  return fmt({ month: 'long', year: 'numeric' }).format(fromKey(key));
}

export function weekdayShort(key: string): string {
  return fmt({ weekday: 'narrow' }).format(fromKey(key));
}

export function relativeDay(key: string, today = todayKey()): string {
  const diff = daysBetween(key, today);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  if (diff > 1 && diff < 7) return fmt({ weekday: 'long' }).format(fromKey(key));
  return formatDate(key, { day: 'numeric', month: 'short', year: fromKey(key).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
}

export function formatTime(ms: number): string {
  return fmt({ hour: 'numeric', minute: '2-digit' }).format(new Date(ms));
}

/** 754 -> "12:34" ; 3725 -> "1:02:05" */
export function clock(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}

/** 754 -> "13 min" ; 45 -> "45 s" ; 3900 -> "1 h 5 min" */
export function humanDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  if (s < 60) return `${s} s`;
  const mins = Math.round(s / 60);
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

export function greeting(d = new Date()): string {
  const h = d.getHours();
  if (h < 5) return 'Good night';
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}
