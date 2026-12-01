import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ChartLine, Footprints, Pencil, Plus, Ruler, Scale, Search, Trash2, Trophy } from 'lucide-react';
import { useActivity, useDayLogs, useGoals, useMetrics, useSessions, useSettings } from '../hooks/data';
import { deleteActivity, deleteBodyMetric } from '../db/repo';
import { getExercise } from '../data/catalog';
import { MEASUREMENT_KEYS, type BodyMetric, type Units } from '../data/types';
import { movingAverage, personalRecords, summarize, type PeriodSummary } from '../engine/stats';
import { addDays, addMonths, daysInRange, endOfMonth, formatDate, formatMonth, relativeDay, startOfMonth, startOfWeek, todayKey } from '../lib/dates';
import { displayLength, displayWeight, fmtLength, fmtNumber, fmtWeight, lengthUnit, signed, weightUnit } from '../lib/units';
import { toast } from '../hooks/app';
import { Button, Card, ConfirmDialog, EmptyState, IconButton, PageHeader, PageLoading, SectionTitle, Segmented, TextInput, cx } from '../components/ui';
import { LogSheet, type LogFocus } from '../components/LogSheet';
import { BarsChart, TrendChart } from '../components/charts';
import { ExerciseThumb } from '../components/exercise';

type Tab = 'overview' | 'body' | 'activity' | 'records';
type Range = 30 | 90 | 180 | 365 | 0;

export default function Progress() {
  const [params, setParams] = useSearchParams();
  const tab = (['overview', 'body', 'activity', 'records'].includes(params.get('tab') ?? '') ? params.get('tab') : 'overview') as Tab;
  const [log, setLog] = useState<{ focus: LogFocus; date?: string } | null>(params.get('log') ? { focus: 'body' } : null);
  const settings = useSettings();
  const goals = useGoals();
  const metrics = useMetrics();
  const activity = useActivity();
  const sessions = useSessions();
  const dayLogs = useDayLogs();

  if (!settings || !goals || !metrics || !activity || !sessions || !dayLogs) return <PageLoading />;
  const units = settings.units;

  return (
    <div className="animate-enter">
      <PageHeader
        title="Progress"
        actions={
          <Button size="sm" onClick={() => setLog({ focus: tab === 'activity' ? 'steps' : 'body' })} icon={<Plus className="size-4" />}>
            Log
          </Button>
        }
      />
      <Segmented
        label="Progress section"
        className="mb-4 max-w-xl"
        value={tab}
        onChange={(v) => setParams(v === 'overview' ? {} : { tab: v }, { replace: true })}
        options={[
          { value: 'overview', label: 'Overview' },
          { value: 'body', label: 'Body' },
          { value: 'activity', label: 'Activity' },
          { value: 'records', label: 'Records' },
        ]}
      />
      {tab === 'overview' && <Overview units={units} data={{ sessions, activity, metrics, dayLogs }} />}
      {tab === 'body' && <Body units={units} metrics={metrics} targetWeight={goals.targetWeight} targetWaist={goals.targetWaist} onEdit={(date) => setLog({ focus: 'body', date })} onAdd={() => setLog({ focus: 'body' })} />}
      {tab === 'activity' && <ActivityTab activity={activity} stepTarget={goals.dailySteps} skipTarget={goals.dailySkips} onEdit={(date) => setLog({ focus: 'steps', date })} onAdd={() => setLog({ focus: 'steps' })} />}
      {tab === 'records' && <Records units={units} />}
      <LogSheet
        open={!!log}
        onClose={() => {
          setLog(null);
          if (params.get('log')) setParams(tab === 'overview' ? {} : { tab }, { replace: true });
        }}
        units={units}
        focus={log?.focus}
        date={log?.date}
      />
    </div>
  );
}

/* ================================================================ */

function Compare({ label, cur, prev, units }: { label: string; cur: PeriodSummary; prev: PeriodSummary; units: Units }) {
  const rows: { k: string; v: string; d?: number; better?: 'up' | 'down' }[] = [
    { k: 'Workouts', v: String(cur.workouts), d: cur.workouts - prev.workouts, better: 'up' },
    { k: 'Training time', v: `${cur.minutes} min`, d: cur.minutes - prev.minutes, better: 'up' },
    { k: 'Sets', v: fmtNumber(cur.sets), d: cur.sets - prev.sets, better: 'up' },
    { k: 'Recovery days', v: String(cur.recoveryDays) },
    { k: 'Avg steps / day', v: cur.avgSteps != null ? fmtNumber(cur.avgSteps) : '—', d: cur.avgSteps != null && prev.avgSteps != null ? cur.avgSteps - prev.avgSteps : undefined, better: 'up' },
    { k: 'Skipping', v: fmtNumber(cur.totalSkips), d: cur.totalSkips - prev.totalSkips, better: 'up' },
    { k: 'Weight change', v: cur.weightChange != null ? `${signed(displayWeight(cur.weightChange, units) ?? 0)} ${weightUnit(units)}` : '—' },
    { k: 'Waist change', v: cur.waistChange != null ? `${signed(displayLength(cur.waistChange, units) ?? 0)} ${lengthUnit(units)}` : '—' },
  ];
  return (
    <Card>
      <SectionTitle className="-mx-1">{label}</SectionTitle>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
        {rows.map((r) => (
          <div key={r.k} className="min-w-0">
            <dt className="truncate text-[13px] text-ink2">{r.k}</dt>
            <dd className="tabular flex items-baseline gap-1.5">
              <span className="text-[20px] font-semibold">{r.v}</span>
              {r.d != null && r.d !== 0 && (
                <span className={cx('text-[12px] font-semibold', (r.d > 0) === (r.better === 'up') ? 'text-accent' : 'text-orange')}>
                  {r.d > 0 ? '▲' : '▼'} {fmtNumber(Math.abs(r.d))}
                </span>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

function Overview({ units, data }: { units: Units; data: Parameters<typeof summarize>[2] }) {
  const today = todayKey();
  const wk = startOfWeek(today);
  const mo = startOfMonth(today);
  const thisWeek = summarize(wk, addDays(wk, 6), data);
  const lastWeek = summarize(addDays(wk, -7), addDays(wk, -1), data);
  const thisMonth = summarize(mo, endOfMonth(mo), data);
  const prevMo = addMonths(mo, -1);
  const lastMonth = summarize(prevMo, endOfMonth(prevMo), data);
  const weeks = useMemo(
    () =>
      Array.from({ length: 12 }, (_, i) => {
        const start = addDays(wk, -7 * (11 - i));
        const s = summarize(start, addDays(start, 6), data);
        return { label: start, value: s.minutes, workouts: s.workouts };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data.sessions, wk],
  );
  const totalWorkouts = data.sessions.length;

  return (
    <div className="space-y-3">
      <div className="grid gap-3 xl:grid-cols-2">
        <Compare label="This week vs last week" cur={thisWeek} prev={lastWeek} units={units} />
        <Compare label={`${formatMonth(mo)} vs last month`} cur={thisMonth} prev={lastMonth} units={units} />
      </div>
      <Card>
        <SectionTitle className="-mx-1">Training minutes per week</SectionTitle>
        {totalWorkouts ? (
          <BarsChart data={weeks} unit="min" name="Minutes" color="var(--accent)" labelFormat={(l) => `Week of ${formatDate(l)}`} />
        ) : (
          <EmptyState icon={<ChartLine className="size-6" />} title="No workouts yet" text="Complete a workout and your weekly training will chart here." />
        )}
      </Card>
    </div>
  );
}

/* ================================================================ */

const RANGES: { value: Range; label: string }[] = [
  { value: 30, label: '1M' },
  { value: 90, label: '3M' },
  { value: 180, label: '6M' },
  { value: 365, label: '1Y' },
  { value: 0, label: 'All' },
];

const MEASURE_LABEL: Record<(typeof MEASUREMENT_KEYS)[number], string> = { waist: 'Waist', chest: 'Chest', hips: 'Hips', arm: 'Upper arm', thigh: 'Thigh', neck: 'Neck' };

function Body({ units, metrics, targetWeight, targetWaist, onEdit, onAdd }: { units: Units; metrics: BodyMetric[]; targetWeight?: number; targetWaist?: number; onEdit: (date: string) => void; onAdd: () => void }) {
  const [range, setRange] = useState<Range>(90);
  const [del, setDel] = useState<BodyMetric | null>(null);
  const from = range ? addDays(todayKey(), -range + 1) : '0000-00-00';
  const inRange = metrics.filter((m) => m.date >= from);

  const series = (key: 'weight' | 'waist') => {
    const conv = (v: number) => (key === 'weight' ? displayWeight(v, units)! : displayLength(v, units)!);
    const pts = metrics.filter((m) => m[key] != null).map((m) => ({ date: m.date, value: conv(m[key]!) }));
    const avg = movingAverage(pts, 7);
    return pts.map((p, i) => ({ ...p, avg: avg[i].value })).filter((p) => p.date >= from);
  };
  const weights = series('weight');
  const waists = series('waist');

  if (!metrics.length)
    return (
      <Card>
        <EmptyState icon={<Scale className="size-6" />} title="No body measurements yet" text="Log your weight and waist once or twice a week — same time of day — to see real trends." action={<Button onClick={onAdd}>Log now</Button>} />
      </Card>
    );

  const first = (k: (typeof MEASUREMENT_KEYS)[number]) => inRange.find((m) => m[k] != null)?.[k];
  const last = (k: (typeof MEASUREMENT_KEYS)[number]) => [...inRange].reverse().find((m) => m[k] != null)?.[k];

  return (
    <div className="space-y-3">
      <Segmented label="Date range" className="max-w-xs" size="sm" value={range} onChange={setRange} options={RANGES} />
      <div className="grid gap-3 xl:grid-cols-2">
        <Card>
          <SectionTitle className="-mx-1">
            <span className="flex items-center gap-1.5">
              <Scale className="size-4" aria-hidden /> Weight
            </span>
          </SectionTitle>
          {weights.length ? (
            <>
              <p className="tabular -mt-1 mb-2 px-1 text-[15px] text-ink2">
                {weights[weights.length - 1].value} {weightUnit(units)}
                {weights.length > 1 && ` · ${signed(weights[weights.length - 1].value - weights[0].value)} in this period`}
              </p>
              <TrendChart data={weights} unit={weightUnit(units)} target={targetWeight != null ? displayWeight(targetWeight, units) : undefined} name="Weight" />
            </>
          ) : (
            <p className="py-8 text-center text-ink2">No weight entries in this range.</p>
          )}
        </Card>
        <Card>
          <SectionTitle className="-mx-1">
            <span className="flex items-center gap-1.5">
              <Ruler className="size-4" aria-hidden /> Waist
            </span>
          </SectionTitle>
          {waists.length ? (
            <>
              <p className="tabular -mt-1 mb-2 px-1 text-[15px] text-ink2">
                {waists[waists.length - 1].value} {lengthUnit(units)}
                {waists.length > 1 && ` · ${signed(waists[waists.length - 1].value - waists[0].value)} in this period`}
              </p>
              <TrendChart data={waists} unit={lengthUnit(units)} target={targetWaist != null ? displayLength(targetWaist, units) : undefined} name="Waist" color="var(--orange)" />
            </>
          ) : (
            <p className="py-8 text-center text-ink2">No waist entries in this range.</p>
          )}
        </Card>
      </div>
      <Card>
        <SectionTitle className="-mx-1">Measurements</SectionTitle>
        <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3 lg:grid-cols-6">
          {MEASUREMENT_KEYS.map((k) => {
            const a = first(k);
            const b = last(k);
            return (
              <div key={k}>
                <p className="text-[13px] text-ink2">{MEASURE_LABEL[k]}</p>
                <p className="tabular text-[19px] font-semibold">{fmtLength(b, units)}</p>
                <p className="tabular text-[12px] text-ink3">{a != null && b != null && a !== b ? `${signed(displayLength(b - a, units) ?? 0)} ${lengthUnit(units)}` : '—'}</p>
              </div>
            );
          })}
        </div>
      </Card>
      <Card>
        <SectionTitle className="-mx-1">Entries</SectionTitle>
        <ul className="-mx-2 divide-y divide-line">
          {[...metrics]
            .reverse()
            .slice(0, 60)
            .map((m) => (
              <li key={m.id} className="flex items-center gap-2 py-1 pl-2">
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-medium">{relativeDay(m.date)}</p>
                  <p className="tabular truncate text-[13px] text-ink2">
                    {[m.weight != null && fmtWeight(m.weight, units), m.waist != null && `waist ${fmtLength(m.waist, units)}`, m.bodyFat != null && `${m.bodyFat}% fat`, m.note]
                      .filter(Boolean)
                      .join(' · ') || 'Measurements'}
                  </p>
                </div>
                <IconButton label="Edit entry" onClick={() => onEdit(m.date)}>
                  <Pencil className="size-[18px]" />
                </IconButton>
                <IconButton label="Delete entry" onClick={() => setDel(m)}>
                  <Trash2 className="size-[18px]" />
                </IconButton>
              </li>
            ))}
        </ul>
      </Card>
      <ConfirmDialog
        open={!!del}
        onClose={() => setDel(null)}
        title="Delete entry?"
        message={del ? `Measurements for ${relativeDay(del.date).toLowerCase()} will be removed.` : ''}
        confirmLabel="Delete"
        danger
        onConfirm={async () => {
          if (del?.id != null) await deleteBodyMetric(del.id);
          setDel(null);
          toast('Entry deleted');
        }}
      />
    </div>
  );
}

/* ================================================================ */

function ActivityTab({ activity, stepTarget, skipTarget, onEdit, onAdd }: { activity: ReturnType<typeof useActivity> & object; stepTarget: number; skipTarget?: number; onEdit: (d: string) => void; onAdd: () => void }) {
  const [range, setRange] = useState<30 | 90>(30);
  const today = todayKey();
  const days = daysInRange(addDays(today, -range + 1), today);
  const byDate = new Map(activity.map((a) => [a.date, a]));
  const steps = days.map((d) => ({ label: d, value: byDate.get(d)?.steps ?? 0 }));
  const skips = days.map((d) => ({ label: d, value: byDate.get(d)?.skips ?? 0 }));
  const logged = steps.filter((s) => s.value > 0);
  const avg = logged.length ? Math.round(logged.reduce((s, x) => s + x.value, 0) / logged.length) : 0;
  const hitDays = logged.filter((s) => s.value >= stepTarget).length;
  const totalSkips = skips.reduce((s, x) => s + x.value, 0);

  if (!activity.length)
    return (
      <Card>
        <EmptyState icon={<Footprints className="size-6" />} title="No steps or skipping logged" text="Copy today's step count from your phone or watch, and add your skipping sets." action={<Button onClick={onAdd}>Log today</Button>} />
      </Card>
    );

  return (
    <div className="space-y-3">
      <Segmented label="Date range" className="max-w-[200px]" size="sm" value={range} onChange={setRange} options={[{ value: 30, label: '30 days' }, { value: 90, label: '90 days' }]} />
      <div className="grid gap-3 xl:grid-cols-2">
        <Card>
          <SectionTitle className="-mx-1">Steps</SectionTitle>
          <p className="tabular -mt-1 mb-2 px-1 text-[15px] text-ink2">
            Avg {fmtNumber(avg)} / day · target hit on {hitDays} of {logged.length} logged days
          </p>
          <BarsChart data={steps} unit="steps" name="Steps" target={stepTarget} color="var(--blue)" />
        </Card>
        <Card>
          <SectionTitle className="-mx-1">Skipping</SectionTitle>
          <p className="tabular -mt-1 mb-2 px-1 text-[15px] text-ink2">{fmtNumber(totalSkips)} skips in {range} days</p>
          <BarsChart data={skips} unit="skips" name="Skips" target={skipTarget} color="var(--orange)" />
        </Card>
      </div>
      <Card>
        <SectionTitle className="-mx-1">Entries</SectionTitle>
        <ul className="-mx-2 divide-y divide-line">
          {[...activity]
            .reverse()
            .slice(0, 60)
            .map((a) => (
              <li key={a.date} className="flex items-center gap-2 py-1 pl-2">
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-medium">{relativeDay(a.date)}</p>
                  <p className="tabular text-[13px] text-ink2">{[a.steps != null && `${fmtNumber(a.steps)} steps`, a.skips != null && `${fmtNumber(a.skips)} skips`].filter(Boolean).join(' · ')}</p>
                </div>
                <IconButton label="Edit entry" onClick={() => onEdit(a.date)}>
                  <Pencil className="size-[18px]" />
                </IconButton>
                <IconButton
                  label="Delete entry"
                  onClick={async () => {
                    await deleteActivity(a.date);
                    toast('Entry deleted');
                  }}
                >
                  <Trash2 className="size-[18px]" />
                </IconButton>
              </li>
            ))}
        </ul>
      </Card>
    </div>
  );
}

/* ================================================================ */

function Records({ units }: { units: Units }) {
  const sessions = useSessions();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    if (!sessions) return [];
    return [...personalRecords(sessions).values()]
      .map((r) => ({ r, ex: getExercise(r.exerciseId) }))
      .filter((x) => x.ex && (!q || x.ex.name.toLowerCase().includes(q.toLowerCase())))
      .sort((a, b) => (a.r.lastDate < b.r.lastDate ? 1 : -1));
  }, [sessions, q]);
  if (!sessions) return <PageLoading />;
  if (!sessions.length)
    return (
      <Card>
        <EmptyState icon={<Trophy className="size-6" />} title="No records yet" text="Your best reps, longest holds and heaviest weights appear here after your workouts." />
      </Card>
    );
  return (
    <div className="space-y-3">
      <TextInput placeholder="Search exercises" aria-label="Search records" value={q} onChange={(e) => setQ(e.target.value)} suffix={<Search className="size-4" aria-hidden />} className="max-w-md" />
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {list.map(({ r, ex }) =>
          ex ? (
            <button key={r.exerciseId} type="button" onClick={() => navigate(`/library/${ex.id}`)} className="press flex items-center gap-3 rounded-[20px] bg-card p-3 text-left hover-tint">
              <ExerciseThumb ex={ex} className="size-14" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{ex.name}</p>
                <p className="tabular text-[14px] text-ink2">
                  {[r.bestReps && `${r.bestReps} reps`, r.bestSeconds && `${r.bestSeconds} s`, r.bestWeight && `${displayWeight(r.bestWeight, units)} ${weightUnit(units)}`].filter(Boolean).join(' · ')}
                </p>
                <p className="text-[12px] text-ink3">
                  {r.sessions} session{r.sessions === 1 ? '' : 's'} · last {relativeDay(r.lastDate).toLowerCase()}
                </p>
              </div>
              <Trophy className="size-5 shrink-0 text-orange" aria-hidden />
            </button>
          ) : null,
        )}
      </div>
      {!list.length && <p className="py-6 text-center text-ink2">No records match.</p>}
    </div>
  );
}
