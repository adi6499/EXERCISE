import { useEffect, useState } from 'react';
import { Footprints, Ruler, Scale } from 'lucide-react';
import { useGoals, useMetrics, useSettings } from '../hooks/data';
import { updateGoals } from '../db/repo';
import { EQUIPMENT_LABEL, FOCUS_LABEL, OPTIONAL_EQUIPMENT } from '../data/catalog';
import { DURATIONS, type Equipment, type Focus, type Goals as GoalsT } from '../data/types';
import { latest } from '../engine/stats';
import { displayLength, displayWeight, fmtLength, fmtWeight, lengthRange, lengthUnit, storeLength, storeWeight, weightRange, weightUnit } from '../lib/units';
import { fmtNumber } from '../lib/units';
import { toast } from '../hooks/app';
import { Card, Chip, Field, PageHeader, PageLoading, SectionTitle, Segmented, Stepper, TextInput, Toggle } from '../components/ui';

/** Changes save as you go — no save button to forget. */
export default function Goals() {
  const goals = useGoals();
  const settings = useSettings();
  const metrics = useMetrics();
  if (!goals || !settings || !metrics) return <PageLoading />;
  return <GoalsForm goals={goals} units={settings.units} currentWeight={latest(metrics, 'weight')?.weight} currentWaist={latest(metrics, 'waist')?.waist} />;
}

function GoalsForm({ goals, units, currentWeight, currentWaist }: { goals: GoalsT; units: 'metric' | 'imperial'; currentWeight?: number; currentWaist?: number }) {
  const save = (patch: Partial<GoalsT>, quiet = false) =>
    updateGoals(patch).then(
      () => !quiet && toast('Saved', 'good'),
      () => toast('Could not save', 'error'),
    );

  return (
    <div className="animate-enter mx-auto max-w-3xl">
      <PageHeader title="Goals" back={{ to: '/', label: 'Today' }} />
      <div className="space-y-3">
        <Card className="space-y-4">
          <SectionTitle className="-mx-1">Body targets</SectionTitle>
          <div className="grid gap-4 sm:grid-cols-2">
            <TargetField
              icon={<Scale className="size-4" />}
              label="Target weight"
              unit={weightUnit(units)}
              range={weightRange(units)}
              stored={goals.targetWeight}
              toDisplay={(v) => displayWeight(v, units)}
              toStore={(v) => storeWeight(v, units)}
              current={currentWeight != null ? `Now ${fmtWeight(currentWeight, units)}` : 'Log your weight to see progress'}
              onSave={(v) => save({ targetWeight: v })}
            />
            <TargetField
              icon={<Ruler className="size-4" />}
              label="Target waist"
              unit={lengthUnit(units)}
              range={lengthRange(units)}
              stored={goals.targetWaist}
              toDisplay={(v) => displayLength(v, units)}
              toStore={(v) => storeLength(v, units)}
              current={currentWaist != null ? `Now ${fmtLength(currentWaist, units)}` : 'Log your waist to see progress'}
              onSave={(v) => save({ targetWaist: v })}
            />
          </div>
          <p className="px-1 text-[13px] text-ink3">Aim for slow, steady change — around 0.25–0.5 kg (½–1 lb) a week is sustainable for most people.</p>
        </Card>

        <Card className="space-y-4">
          <SectionTitle className="-mx-1">Activity</SectionTitle>
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[16px]">Workouts per week</p>
              <p className="text-[13px] text-ink2">Recovery days you log count towards it.</p>
            </div>
            <Stepper label="workouts per week" value={goals.workoutsPerWeek} min={1} max={7} onChange={(v) => void save({ workoutsPerWeek: v }, true)} />
          </div>
          <div className="flex items-center justify-between gap-3">
            <p className="flex items-center gap-1.5 text-[16px]">
              <Footprints className="size-4 text-ink2" aria-hidden /> Daily steps
            </p>
            <Stepper label="daily steps" value={goals.dailySteps} min={1000} max={30000} step={500} format={(v) => fmtNumber(v)} onChange={(v) => void save({ dailySteps: v }, true)} />
          </div>
          <div className="flex items-center justify-between gap-3">
            <p className="text-[16px]">Daily skipping</p>
            <Stepper label="daily skips" value={goals.dailySkips ?? 0} min={0} max={5000} step={50} format={(v) => (v ? fmtNumber(v) : 'Off')} onChange={(v) => void save({ dailySkips: v || undefined }, true)} />
          </div>
        </Card>

        <Card className="space-y-4">
          <SectionTitle className="-mx-1">Training</SectionTitle>
          <div>
            <p className="mb-1.5 px-1 text-[13px] font-medium text-ink2">Fitness level</p>
            <Segmented
              label="Fitness level"
              value={goals.level}
              onChange={(v) => void save({ level: v }, true)}
              options={[
                { value: 'beginner', label: 'Beginner' },
                { value: 'intermediate', label: 'Intermediate' },
                { value: 'advanced', label: 'Advanced' },
              ]}
            />
          </div>
          <div>
            <p className="mb-1.5 px-1 text-[13px] font-medium text-ink2">Usual workout length</p>
            <Segmented label="Usual workout length" value={goals.preferredDuration} onChange={(v) => void save({ preferredDuration: v }, true)} options={DURATIONS.map((d) => ({ value: d, label: `${d} min` }))} />
          </div>
          <div>
            <p className="mb-1.5 px-1 text-[13px] font-medium text-ink2">Usual focus</p>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(FOCUS_LABEL) as Focus[]).map((f) => (
                <Chip key={f} selected={goals.focus === f} onClick={() => void save({ focus: f }, true)}>
                  {FOCUS_LABEL[f]}
                </Chip>
              ))}
            </div>
          </div>
          <div className="divide-y divide-line">
            <Toggle checked={goals.bodyweightOnly} onChange={(v) => void save({ bodyweightOnly: v }, true)} label="Bodyweight only" description="Workouts use no equipment by default." />
            <Toggle checked={goals.lowImpact} onChange={(v) => void save({ lowImpact: v }, true)} label="Low impact" description="Leave out jumping and running in place." />
          </div>
          <div>
            <p className="mb-1.5 px-1 text-[13px] font-medium text-ink2">Equipment I have</p>
            <div className="flex flex-wrap gap-2">
              {OPTIONAL_EQUIPMENT.map((e: Equipment) => (
                <Chip
                  key={e}
                  selected={goals.equipment.includes(e)}
                  onClick={() => void save({ equipment: goals.equipment.includes(e) ? goals.equipment.filter((x) => x !== e) : [...goals.equipment, e] }, true)}
                >
                  {EQUIPMENT_LABEL[e]}
                </Chip>
              ))}
            </div>
            <p className="mt-2 px-1 text-[13px] text-ink3">A mat, chair, wall, step and towel are always assumed. Turn off “Bodyweight only” to use your equipment.</p>
          </div>
        </Card>
      </div>
    </div>
  );
}

function TargetField({
  icon,
  label,
  unit,
  range,
  stored,
  toDisplay,
  toStore,
  current,
  onSave,
}: {
  icon: React.ReactNode;
  label: string;
  unit: string;
  range: [number, number];
  stored?: number;
  toDisplay: (v: number) => number | undefined;
  toStore: (v: number) => number;
  current: string;
  onSave: (v: number | undefined) => Promise<unknown>;
}) {
  const [text, setText] = useState(stored != null ? String(toDisplay(stored)) : '');
  const [error, setError] = useState('');
  useEffect(() => {
    setText(stored != null ? String(toDisplay(stored)) : '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stored]);
  const commit = () => {
    const t = text.trim().replace(',', '.');
    if (!t) {
      setError('');
      if (stored != null) void onSave(undefined);
      return;
    }
    const n = Number(t);
    if (!Number.isFinite(n) || n < range[0] || n > range[1]) {
      setError(`Enter a value between ${range[0]} and ${range[1]}`);
      return;
    }
    setError('');
    const v = toStore(n);
    if (stored == null || Math.abs(v - stored) > 0.01) void onSave(v);
  };
  const id = `target-${label.replace(/\s/g, '')}`;
  return (
    <Field
      label={
        <span className="flex items-center gap-1.5">
          {icon}
          {label}
        </span>
      }
      htmlFor={id}
      error={error}
      hint={current}
    >
      <TextInput
        id={id}
        inputMode="decimal"
        enterKeyHint="done"
        placeholder="No target"
        value={text}
        suffix={unit}
        invalid={!!error}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        }}
      />
    </Field>
  );
}
