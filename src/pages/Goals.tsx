import { useEffect, useId, useState, type ReactNode } from 'react';
import { ChevronsUpDown, Clock, Dumbbell, Feather, Footprints, Layers, RefreshCcw, Ruler, Scale, CalendarCheck, PersonStanding, Wind } from 'lucide-react';
import { useGoals, useMetrics, useSettings } from '../hooks/data';
import { updateGoals } from '../db/repo';
import { EQUIPMENT_LABEL, FOCUS_LABEL, OPTIONAL_EQUIPMENT } from '../data/catalog';
import { DURATIONS, type Focus, type Goals as GoalsT, type Level } from '../data/types';
import { latest } from '../engine/stats';
import { displayLength, displayWeight, fmtLength, fmtWeight, lengthRange, lengthUnit, storeLength, storeWeight, weightRange, weightUnit, fmtNumber } from '../lib/units';
import { toast } from '../hooks/app';
import { Group, PageHeader, PageLoading, Row, Stepper, ToggleRow, cx, type Tone } from '../components/ui';

/** Changes save as you go — no save button to forget. */
export default function Goals() {
  const goals = useGoals();
  const settings = useSettings();
  const metrics = useMetrics();
  if (!goals || !settings || !metrics) return <PageLoading />;
  return <GoalsForm goals={goals} units={settings.units} currentWeight={latest(metrics, 'weight')?.weight} currentWaist={latest(metrics, 'waist')?.waist} />;
}

const LEVELS: { v: Level; label: string; sub: string }[] = [
  { v: 'beginner', label: 'Beginner', sub: 'New to training or coming back after a break' },
  { v: 'intermediate', label: 'Intermediate', sub: 'Training regularly for a few months' },
  { v: 'advanced', label: 'Advanced', sub: 'Consistent training for a year or more' },
];

function GoalsForm({ goals, units, currentWeight, currentWaist }: { goals: GoalsT; units: 'metric' | 'imperial'; currentWeight?: number; currentWaist?: number }) {
  const [errors, setErrors] = useState<{ weight?: string; waist?: string }>({});
  const save = (patch: Partial<GoalsT>, quiet = true) =>
    updateGoals(patch).then(
      () => !quiet && toast('Saved', 'good'),
      () => toast('Could not save', 'error'),
    );

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Goals" back={{ to: '/', label: 'Today' }} />

      <Group
        header="Body targets"
        footer={
          errors.weight || errors.waist ? (
            <span className="text-red">{errors.weight ?? errors.waist}</span>
          ) : (
            <>
              {currentWeight != null ? `Now ${fmtWeight(currentWeight, units)}` : 'Log your weight to see progress'}
              {currentWaist != null ? ` · waist ${fmtLength(currentWaist, units)}` : ''}. Slow and steady — about ¼–½ kg (½–1 lb) a week — lasts.
            </>
          )
        }
      >
        <TargetRow
          icon={<Scale />}
          tone="purple"
          label="Target Weight"
          unit={weightUnit(units)}
          range={weightRange(units)}
          stored={goals.targetWeight}
          toDisplay={(v) => displayWeight(v, units)}
          toStore={(v) => storeWeight(v, units)}
          onError={(e) => setErrors((s) => ({ ...s, weight: e }))}
          onSave={(v) => save({ targetWeight: v }, false)}
        />
        <TargetRow
          icon={<Ruler />}
          tone="orange"
          label="Target Waist"
          unit={lengthUnit(units)}
          range={lengthRange(units)}
          stored={goals.targetWaist}
          toDisplay={(v) => displayLength(v, units)}
          toStore={(v) => storeLength(v, units)}
          onError={(e) => setErrors((s) => ({ ...s, waist: e }))}
          onSave={(v) => save({ targetWaist: v }, false)}
        />
      </Group>

      <Group header="Activity" footer="Recovery days you log count towards your weekly workouts, so resting never breaks your streak.">
        <Row icon={<CalendarCheck />} tone="accent" label="Weekly Workouts" right={<Stepper label="workouts per week" value={goals.workoutsPerWeek} min={1} max={7} onChange={(v) => void save({ workoutsPerWeek: v })} />} />
        <Row icon={<Footprints />} tone="pink" label="Daily Steps" right={<Stepper label="daily steps" value={goals.dailySteps} min={1000} max={30000} step={500} format={(v) => fmtNumber(v)} onChange={(v) => void save({ dailySteps: v })} />} />
        <Row
          icon={<RefreshCcw />}
          tone="teal"
          label="Daily Skipping"
          right={<Stepper label="daily skips" value={goals.dailySkips ?? 0} min={0} max={5000} step={50} format={(v) => (v ? fmtNumber(v) : 'Off')} onChange={(v) => void save({ dailySkips: v || undefined })} />}
        />
        <Row
          icon={<Wind />}
          tone="teal"
          label="Mindful Minutes"
          right={<Stepper label="daily mindful minutes" value={goals.mindfulMinutes ?? 5} min={1} max={60} step={1} format={(v) => `${v} min`} onChange={(v) => void save({ mindfulMinutes: v })} />}
        />
      </Group>

      <Group header="Fitness level">
        {LEVELS.map((l) => (
          <Row key={l.v} label={l.label} sub={l.sub} checked={goals.level === l.v} onClick={() => void save({ level: l.v })} />
        ))}
      </Group>

      <Group header="Workouts" footer="Today's suggested workout uses these. You can change them for any single workout on the Train tab.">
        <SelectRow
          icon={<Clock />}
          tone="blue"
          label="Usual Length"
          value={String(goals.preferredDuration)}
          options={DURATIONS.map((d) => ({ value: String(d), label: `${d} min` }))}
          onChange={(v) => void save({ preferredDuration: Number(v) as GoalsT['preferredDuration'] })}
        />
        <SelectRow
          icon={<Layers />}
          tone="purple"
          label="Usual Focus"
          value={goals.focus}
          options={(Object.keys(FOCUS_LABEL) as Focus[]).map((f) => ({ value: f, label: FOCUS_LABEL[f] }))}
          onChange={(v) => void save({ focus: v as Focus })}
        />
        <ToggleRow icon={<PersonStanding />} tone="accent" label="Bodyweight Only" sub="No equipment by default" checked={goals.bodyweightOnly} onChange={(v) => void save({ bodyweightOnly: v })} />
        <ToggleRow icon={<Feather />} tone="orange" label="Low Impact" sub="No jumping or running in place" checked={goals.lowImpact} onChange={(v) => void save({ lowImpact: v })} />
      </Group>

      <Group header="Equipment I have" footer="A mat, chair, wall, step and towel are always assumed. Turn off “Bodyweight Only” to use your equipment.">
        {OPTIONAL_EQUIPMENT.map((e) => (
          <Row
            key={e}
            icon={<Dumbbell />}
            tone="gray"
            label={EQUIPMENT_LABEL[e]}
            checked={goals.equipment.includes(e)}
            onClick={() => void save({ equipment: goals.equipment.includes(e) ? goals.equipment.filter((x) => x !== e) : [...goals.equipment, e] })}
          />
        ))}
      </Group>
    </div>
  );
}

/** Row with a native picker (opens the phone's own wheel / menu). */
function SelectRow({ icon, tone, label, value, options, onChange }: { icon: ReactNode; tone: Tone; label: string; value: string; options: { value: string; label: string }[]; onChange: (v: string) => void }) {
  const id = useId();
  const current = options.find((o) => o.value === value)?.label ?? value;
  return (
    <Row
      icon={icon}
      tone={tone}
      label={label}
      htmlFor={id}
      chevron={false}
      right={
        <span className="relative flex items-center gap-1 text-[17px] text-ink2">
          {current}
          <ChevronsUpDown className="size-4 text-ink3" aria-hidden />
          <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" aria-label={label}>
            {options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </span>
      }
    />
  );
}

function TargetRow({
  icon,
  tone,
  label,
  unit,
  range,
  stored,
  toDisplay,
  toStore,
  onSave,
  onError,
}: {
  icon: ReactNode;
  tone: Tone;
  label: string;
  unit: string;
  range: [number, number];
  stored?: number;
  toDisplay: (v: number) => number | undefined;
  toStore: (v: number) => number;
  onSave: (v: number | undefined) => Promise<unknown>;
  onError: (e?: string) => void;
}) {
  const id = useId();
  const [text, setText] = useState(stored != null ? String(toDisplay(stored)) : '');
  const [bad, setBad] = useState(false);
  useEffect(() => {
    setText(stored != null ? String(toDisplay(stored)) : '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stored]);
  const commit = () => {
    const t = text.trim().replace(',', '.');
    if (!t) {
      setBad(false);
      onError(undefined);
      if (stored != null) void onSave(undefined);
      return;
    }
    const n = Number(t);
    if (!Number.isFinite(n) || n < range[0] || n > range[1]) {
      setBad(true);
      onError(`${label} should be between ${range[0]} and ${range[1]} ${unit}`);
      return;
    }
    setBad(false);
    onError(undefined);
    const v = toStore(n);
    if (stored == null || Math.abs(v - stored) > 0.01) void onSave(v);
  };
  return (
    <Row
      icon={icon}
      tone={tone}
      label={label}
      htmlFor={id}
      chevron={false}
      right={
        <span className="flex items-baseline gap-1">
          <input
            id={id}
            inputMode="decimal"
            enterKeyHint="done"
            placeholder="None"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
            aria-invalid={bad || undefined}
            className={cx('tabular w-20 bg-transparent text-right text-[17px] outline-none placeholder:text-ink3', bad ? 'text-red' : 'text-ink2 focus:text-ink')}
          />
          <span className="text-[17px] text-ink2">{unit}</span>
        </span>
      }
    />
  );
}
