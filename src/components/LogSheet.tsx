import { useEffect, useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { db } from '../db/db';
import { replaceBodyMetric, upsertBodyMetric } from '../db/repo';
import type { BodyMetric, MeasurementKey, Units } from '../data/types';
import { isDateKey, todayKey } from '../lib/dates';
import { displayLength, displayWeight, lengthRange, lengthUnit, storeLength, storeWeight, weightRange, weightUnit } from '../lib/units';
import { toast } from '../hooks/app';
import { Button, Field, Sheet, TextInput, cx } from './ui';

const MEASURE_LABEL: Record<Exclude<MeasurementKey, 'waist'>, string> = {
  chest: 'Chest',
  hips: 'Hips',
  arm: 'Upper arm',
  thigh: 'Thigh',
  neck: 'Neck',
};

type FormState = Record<'weight' | 'waist' | 'chest' | 'hips' | 'arm' | 'thigh' | 'neck' | 'bodyFat' | 'steps' | 'skips' | 'note', string>;
const EMPTY: FormState = { weight: '', waist: '', chest: '', hips: '', arm: '', thigh: '', neck: '', bodyFat: '', steps: '', skips: '', note: '' };

export type LogFocus = 'body' | 'steps' | 'skips';

const parse = (s: string): number | undefined => {
  const t = s.trim().replace(',', '.');
  if (!t) return undefined;
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
};

/** One sheet to log body measurements, steps and skipping for any day. Re-opening a day edits it. */
export function LogSheet({ open, onClose, units, date: initialDate, focus = 'body' }: { open: boolean; onClose: () => void; units: Units; date?: string; focus?: LogFocus }) {
  const [date, setDate] = useState(initialDate ?? todayKey());
  const [f, setF] = useState<FormState>(EMPTY);
  const [existing, setExisting] = useState<BodyMetric | undefined>();
  const [more, setMore] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<keyof FormState | 'date', string>>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) setDate(initialDate ?? todayKey());
  }, [open, initialDate]);

  // load whatever is already logged for that day
  useEffect(() => {
    if (!open || !isDateKey(date)) return;
    let cancelled = false;
    (async () => {
      const [m, a] = await Promise.all([db.bodyMetrics.where('date').equals(date).first(), db.activity.get(date)]);
      if (cancelled) return;
      setExisting(m);
      const w = (v: number | undefined) => (v == null ? '' : String(displayWeight(v, units)));
      const l = (v: number | undefined) => (v == null ? '' : String(displayLength(v, units)));
      setF({
        weight: w(m?.weight),
        waist: l(m?.waist),
        chest: l(m?.chest),
        hips: l(m?.hips),
        arm: l(m?.arm),
        thigh: l(m?.thigh),
        neck: l(m?.neck),
        bodyFat: m?.bodyFat == null ? '' : String(m.bodyFat),
        steps: a?.steps == null ? '' : String(a.steps),
        skips: a?.skips == null ? '' : String(a.skips),
        note: m?.note ?? '',
      });
      setMore(!!(m?.chest || m?.hips || m?.arm || m?.thigh || m?.neck || m?.bodyFat));
      setErrors({});
    })();
    return () => {
      cancelled = true;
    };
  }, [open, date, units]);

  const set = (k: keyof FormState) => (e: React.ChangeEvent<HTMLInputElement>) => setF((s) => ({ ...s, [k]: e.target.value }));
  const [wMin, wMax] = weightRange(units);
  const [lMin, lMax] = lengthRange(units);

  const order = useMemo(() => (focus === 'body' ? ['body', 'activity'] : ['activity', 'body']), [focus]);

  async function save() {
    const e: typeof errors = {};
    if (!isDateKey(date)) e.date = 'Choose a valid date';
    else if (date > todayKey()) e.date = "You can't log a future day";
    const check = (k: keyof FormState, lo: number, hi: number, label: string) => {
      const v = parse(f[k]);
      if (v === undefined) return undefined;
      if (Number.isNaN(v) || v < lo || v > hi) {
        e[k] = `${label} should be between ${lo} and ${hi}`;
        return undefined;
      }
      return v;
    };
    const weight = check('weight', wMin, wMax, 'Weight');
    const waist = check('waist', lMin, lMax, 'Waist');
    const lengths: Partial<Record<MeasurementKey, number>> = {};
    for (const k of ['chest', 'hips', 'arm', 'thigh', 'neck'] as const) {
      const v = check(k, units === 'imperial' ? 2 : 5, lMax, MEASURE_LABEL[k]);
      if (v !== undefined) lengths[k] = storeLength(v, units);
    }
    const bodyFat = check('bodyFat', 2, 70, 'Body fat');
    const steps = check('steps', 0, 150000, 'Steps');
    const skips = check('skips', 0, 50000, 'Skips');
    if (steps !== undefined && !Number.isInteger(steps)) e.steps = 'Steps must be a whole number';
    if (skips !== undefined && !Number.isInteger(skips)) e.skips = 'Skips must be a whole number';
    setErrors(e);
    if (Object.keys(e).length) return;

    const body = {
      date,
      weight: weight === undefined ? undefined : storeWeight(weight, units),
      waist: waist === undefined ? undefined : storeLength(waist, units),
      ...lengths,
      bodyFat,
      note: f.note.trim() || undefined,
    };
    const hasBody = Object.entries(body).some(([k, v]) => k !== 'date' && v !== undefined);
    const hasActivity = steps !== undefined || skips !== undefined;
    if (!hasBody && !hasActivity && !existing) {
      setErrors({ weight: 'Enter at least one value' });
      return;
    }
    setSaving(true);
    try {
      if (existing?.id != null) {
        // editing a day replaces its values, so clearing a field removes it
        if (hasBody) await replaceBodyMetric({ id: existing.id, updatedAt: Date.now(), ...body });
        else await db.bodyMetrics.delete(existing.id);
      } else if (hasBody) {
        await upsertBodyMetric(body);
      }
      const a = await db.activity.get(date);
      if (hasActivity) {
        // the form shows the day's totals, so saving replaces them
        await db.activity.put({ ...(a ?? { date }), date, steps, skips, updatedAt: Date.now() });
      } else if (a) {
        await db.activity.delete(date);
      }
      toast('Saved', 'good');
      onClose();
    } catch {
      toast('Could not save — please try again', 'error');
    } finally {
      setSaving(false);
    }
  }

  const bodyFields = (
    <div key="body" className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Weight" htmlFor="log-weight" error={errors.weight}>
          <TextInput id="log-weight" inputMode="decimal" enterKeyHint="next" placeholder="—" value={f.weight} onChange={set('weight')} suffix={weightUnit(units)} invalid={!!errors.weight} data-autofocus={focus === 'body' || undefined} />
        </Field>
        <Field label="Waist" htmlFor="log-waist" error={errors.waist}>
          <TextInput id="log-waist" inputMode="decimal" enterKeyHint="next" placeholder="—" value={f.waist} onChange={set('waist')} suffix={lengthUnit(units)} invalid={!!errors.waist} />
        </Field>
      </div>
      <button type="button" onClick={() => setMore((v) => !v)} className="press flex h-10 items-center gap-1 rounded-xl px-1 text-[15px] font-medium text-accent" aria-expanded={more}>
        More measurements
        <ChevronDown className={cx('size-4 transition-transform', more && 'rotate-180')} />
      </button>
      {more && (
        <div className="animate-enter grid grid-cols-2 gap-3 sm:grid-cols-3">
          {(Object.keys(MEASURE_LABEL) as (keyof typeof MEASURE_LABEL)[]).map((k) => (
            <Field key={k} label={MEASURE_LABEL[k]} htmlFor={`log-${k}`} error={errors[k]}>
              <TextInput id={`log-${k}`} inputMode="decimal" placeholder="—" value={f[k]} onChange={set(k)} suffix={lengthUnit(units)} invalid={!!errors[k]} />
            </Field>
          ))}
          <Field label="Body fat" htmlFor="log-bf" error={errors.bodyFat}>
            <TextInput id="log-bf" inputMode="decimal" placeholder="—" value={f.bodyFat} onChange={set('bodyFat')} suffix="%" invalid={!!errors.bodyFat} />
          </Field>
        </div>
      )}
    </div>
  );

  const activityFields = (
    <div key="activity" className="grid grid-cols-2 gap-3">
      <Field label="Steps" htmlFor="log-steps" error={errors.steps}>
        <TextInput id="log-steps" inputMode="numeric" placeholder="—" value={f.steps} onChange={set('steps')} invalid={!!errors.steps} data-autofocus={focus === 'steps' || undefined} />
      </Field>
      <Field label="Skipping" htmlFor="log-skips" error={errors.skips}>
        <TextInput id="log-skips" inputMode="numeric" placeholder="—" value={f.skips} onChange={set('skips')} suffix="skips" invalid={!!errors.skips} data-autofocus={focus === 'skips' || undefined} />
      </Field>
    </div>
  );

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Log"
      footer={
        <Button block size="lg" onClick={save} loading={saving}>
          Save
        </Button>
      }
    >
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <Field label="Date" htmlFor="log-date" error={errors.date}>
          <TextInput id="log-date" type="date" max={todayKey()} value={date} onChange={(e) => setDate(e.target.value)} invalid={!!errors.date} />
        </Field>
        {order.map((o) => (o === 'body' ? bodyFields : activityFields))}
        <Field label="Note" htmlFor="log-note">
          <TextInput id="log-note" placeholder="Optional" maxLength={300} value={f.note} onChange={set('note')} />
        </Field>
        <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
      </form>
    </Sheet>
  );
}
