import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  BedDouble,
  CheckCircle2,
  ChevronRight,
  Flame,
  Footprints,
  HeartPulse,
  Play,
  Plus,
  Ruler,
  Scale,
  Settings as SettingsIcon,
  Target,
  Undo2,
} from 'lucide-react';
import { useActivity, useActiveWorkout, useDayLogs, useGoals, useMetrics, useSessions, useSettings, useTodayCheckIn } from '../hooks/data';
import { addActivity, clearDayMark, setDayMark, updateGoals, updateSettings } from '../db/repo';
import { countsAsWorkout, dayStreak, goalProgress, latest, weekMinutes, weekStreak } from '../engine/stats';
import { FOCUS_LABEL } from '../data/catalog';
import { addDays, formatLong, greeting, humanDuration, relativeDay, startOfWeek, todayKey, weekdayShort } from '../lib/dates';
import { fmtLength, fmtNumber, fmtWeight, signed, displayWeight, displayLength, weightUnit, lengthUnit } from '../lib/units';
import { toast } from '../hooks/app';
import { Badge, Button, Card, IconButton, PageLoading, ProgressBar, Ring, Segmented, SectionTitle, Sheet, TextInput, Field, Toggle, cx } from '../components/ui';
import { LogSheet, type LogFocus } from '../components/LogSheet';
import { ReadinessRing } from '../components/RecoveryView';
import type { Level } from '../data/types';

export default function Today() {
  const settings = useSettings();
  const goals = useGoals();
  const sessions = useSessions();
  const metrics = useMetrics();
  const activity = useActivity();
  const dayLogs = useDayLogs();
  const checkIn = useTodayCheckIn();
  const active = useActiveWorkout();
  const navigate = useNavigate();
  const [log, setLog] = useState<LogFocus | null>(null);
  const today = todayKey();

  const derived = useMemo(() => {
    if (!sessions || !dayLogs || !goals) return null;
    const weekStart = startOfWeek(today);
    const weekSessions = sessions.filter((s) => s.date >= weekStart && countsAsWorkout(s));
    return {
      todaySessions: sessions.filter((s) => s.date === today),
      week: weekMinutes(sessions, today),
      weekWorkouts: weekSessions.length,
      weekRecovery: dayLogs.filter((d) => d.date >= weekStart && d.mark === 'recovery').length,
      weekStreak: weekStreak(sessions, dayLogs, goals.workoutsPerWeek, today),
      dayStreak: dayStreak(sessions, dayLogs, today),
      todayMark: dayLogs.find((d) => d.date === today),
    };
  }, [sessions, dayLogs, goals, today]);

  if (!settings || !goals || !sessions || !metrics || !activity || !dayLogs || checkIn === undefined || !derived) return <PageLoading />;

  const units = settings.units;
  const todayAct = activity.find((a) => a.date === today);
  const lastWeight = latest(metrics, 'weight');
  const lastWaist = latest(metrics, 'waist');
  const monthAgo = addDays(today, -30);
  const prevWeight = [...metrics].filter((m) => m.weight != null && m.date <= monthAgo).pop() ?? metrics.find((m) => m.weight != null);
  const prevWaist = [...metrics].filter((m) => m.waist != null && m.date <= monthAgo).pop() ?? metrics.find((m) => m.waist != null);
  const doneToday = derived.todaySessions.filter(countsAsWorkout);
  const startHref = checkIn ? '/train' : '/check-in?then=train';
  const result = checkIn?.result;

  /* ---------- hero: today's workout ---------- */
  let hero: React.ReactNode;
  if (active) {
    hero = (
      <>
        <p className="text-[15px] text-ink2">In progress</p>
        <h2 className="mt-0.5 text-[24px] font-bold tracking-tight">{active.plan.title}</h2>
        <Button size="lg" block className="mt-4" onClick={() => navigate('/live')} icon={<Play className="size-5 fill-current" />}>
          Resume workout
        </Button>
      </>
    );
  } else if (doneToday.length) {
    const s = doneToday[0];
    hero = (
      <>
        <div className="flex items-center gap-2 text-accent">
          <CheckCircle2 className="size-5" aria-hidden />
          <span className="text-[15px] font-semibold">Workout done</span>
        </div>
        <h2 className="mt-1 text-[24px] font-bold tracking-tight">{s.title}</h2>
        <p className="text-[15px] text-ink2">
          {humanDuration(s.durationSec)} · {s.totalSets} sets{doneToday.length > 1 ? ` · ${doneToday.length} workouts today` : ''}
        </p>
        <div className="mt-4 flex gap-2">
          <Button variant="secondary" block onClick={() => navigate(`/session/${s.id}`)}>
            View summary
          </Button>
          <Button variant="tinted" block onClick={() => navigate(startHref)}>
            Train again
          </Button>
        </div>
      </>
    );
  } else if (derived.todayMark?.mark === 'recovery' || derived.todayMark?.mark === 'rest') {
    hero = (
      <>
        <div className="flex items-center gap-2 text-purple">
          <BedDouble className="size-5" aria-hidden />
          <span className="text-[15px] font-semibold">{derived.todayMark.mark === 'recovery' ? 'Recovery day' : 'Rest day'}</span>
        </div>
        <h2 className="mt-1 text-[22px] font-bold tracking-tight">Rest well — it counts.</h2>
        <p className="text-[15px] text-ink2">Recovery days keep your streak and help you come back stronger.</p>
        <div className="mt-4 flex gap-2">
          <Button variant="secondary" block icon={<Undo2 className="size-4" />} onClick={() => void clearDayMark(today)}>
            Undo
          </Button>
          {!result?.blocked && (
            <Button variant="tinted" block onClick={() => navigate('/train?focus=mobility')}>
              Gentle mobility
            </Button>
          )}
        </div>
      </>
    );
  } else if (result?.blocked) {
    hero = (
      <>
        <div className="flex items-center gap-2 text-red">
          <HeartPulse className="size-5" aria-hidden />
          <span className="text-[15px] font-semibold">{result.headline}</span>
        </div>
        <p className="mt-1 text-[15px] text-ink2">{result.messages[0]?.text}</p>
        <Button size="lg" block className="mt-4" variant="tinted" icon={<BedDouble className="size-5" />} onClick={() => void markRecovery()}>
          Log recovery day
        </Button>
      </>
    );
  } else {
    const minutes = goals.preferredDuration;
    hero = (
      <>
        <p className="text-[15px] text-ink2">Today's workout</p>
        <h2 className="mt-0.5 text-[24px] font-bold leading-tight tracking-tight">
          {result?.mobilityOnly ? 'Recovery mobility' : `${minutes}-min ${FOCUS_LABEL[goals.focus].toLowerCase()}`}
        </h2>
        <p className="text-[15px] text-ink2">
          {levelLabel(goals.level)} · {goals.bodyweightOnly ? 'No equipment' : 'Your equipment'}
          {result && result.status !== 'ready' && !result.mobilityOnly && ' · lighter today'}
        </p>
        <Button size="lg" block className="mt-4" onClick={() => navigate(startHref)} icon={<Play className="size-5 fill-current" />}>
          {checkIn ? 'Start workout' : 'Check in & start'}
        </Button>
        <button type="button" onClick={() => void markRecovery()} className="press mx-auto mt-2 flex h-10 items-center gap-1.5 rounded-xl px-3 text-[14px] font-medium text-ink2 hover-tint">
          <BedDouble className="size-4" aria-hidden /> Take a recovery day instead
        </button>
      </>
    );
  }

  async function markRecovery() {
    await setDayMark(today, 'recovery', result?.blocked ? 'Check-in recommended rest' : undefined);
    toast('Recovery day logged — your streak is safe', 'good', { label: 'Undo', run: () => void clearDayMark(today) });
  }

  const weekGoal = Math.max(1, goals.workoutsPerWeek - derived.weekRecovery);
  const maxMin = Math.max(30, ...derived.week.map((d) => d.minutes));
  const steps = todayAct?.steps ?? 0;
  const skips = todayAct?.skips ?? 0;
  const wProg = goalProgress(goals.startWeight ?? metrics.find((m) => m.weight != null)?.weight, lastWeight?.weight, goals.targetWeight);
  const waistProg = goalProgress(goals.startWaist ?? metrics.find((m) => m.waist != null)?.waist, lastWaist?.waist, goals.targetWaist);

  const recent = [
    ...sessions.slice(0, 6).map((s) => ({ date: s.date, at: s.startedAt, key: `s${s.id}`, icon: <Activity className="size-[18px] text-accent" />, title: s.title, sub: `${humanDuration(s.durationSec)} · ${s.totalSets} sets${s.status === 'partial' ? ' · partial' : ''}`, to: `/session/${s.id}` })),
    ...dayLogs.filter((d) => d.mark === 'recovery').map((d) => ({ date: d.date, at: d.createdAt, key: `d${d.date}`, icon: <BedDouble className="size-[18px] text-purple" />, title: 'Recovery day', sub: d.reason ?? 'Rest & recover', to: '/calendar' })),
    ...metrics.filter((m) => m.weight != null || m.waist != null).slice(-6).map((m) => ({ date: m.date, at: m.updatedAt, key: `m${m.id}`, icon: <Scale className="size-[18px] text-blue" />, title: 'Body check-in', sub: [m.weight != null && fmtWeight(m.weight, units), m.waist != null && `waist ${fmtLength(m.waist, units)}`].filter(Boolean).join(' · '), to: '/progress?tab=body' })),
  ]
    .sort((a, b) => (a.date === b.date ? b.at - a.at : a.date < b.date ? 1 : -1))
    .slice(0, 6);

  return (
    <div className="animate-enter">
      <header className="pt-safe mb-5 mt-4 flex items-end justify-between gap-3 sm:mt-8">
        <div className="min-w-0">
          <p className="text-[13px] font-semibold uppercase tracking-wide text-ink2">{formatLong(today)}</p>
          <h1 className="text-[28px] font-bold leading-tight tracking-tight [overflow-wrap:anywhere] sm:text-[34px]">
            {greeting()}
            {settings.name ? `, ${settings.name}` : ''}
          </h1>
        </div>
        <div className="flex gap-1 md:hidden">
          <IconButton label="Goals" onClick={() => navigate('/goals')}>
            <Target className="size-[22px]" />
          </IconButton>
          <IconButton label="Settings" onClick={() => navigate('/settings')}>
            <SettingsIcon className="size-[22px]" />
          </IconButton>
        </div>
      </header>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {/* Hero */}
        <Card className="md:col-span-2 xl:col-span-2 xl:row-span-1">{hero}</Card>

        {/* Readiness */}
        <Card>
          <SectionTitle className="-mx-1" action={checkIn && <Link to="/check-in" className="text-[14px] font-medium text-accent">Update</Link>}>
            Recovery
          </SectionTitle>
          {result ? (
            <div className="flex items-center gap-4">
              <ReadinessRing result={result} size={72} />
              <div className="min-w-0">
                <p className="text-[17px] font-semibold leading-tight">{result.headline}</p>
                <p className="mt-0.5 line-clamp-3 text-[14px] text-ink2">{result.messages[0]?.text}</p>
              </div>
            </div>
          ) : (
            <div>
              <p className="text-[17px] font-semibold">How do you feel today?</p>
              <p className="mt-0.5 text-[14px] text-ink2">A 30-second check-in adapts today's plan to your sleep, energy, soreness and any pain.</p>
              <Button variant="tinted" className="mt-3" onClick={() => navigate('/check-in')} icon={<HeartPulse className="size-4" />}>
                Check in
              </Button>
            </div>
          )}
        </Card>

        {/* This week */}
        <Card>
          <SectionTitle className="-mx-1" action={<Link to="/calendar" className="text-[14px] font-medium text-accent">Calendar</Link>}>
            This week
          </SectionTitle>
          <div className="flex items-center gap-4">
            <Ring value={derived.weekWorkouts / weekGoal} size={72} tone="accent" label={`${derived.weekWorkouts} of ${weekGoal} workouts`}>
              <span className="tabular text-[17px] font-semibold">
                {derived.weekWorkouts}
                <span className="text-ink3">/{weekGoal}</span>
              </span>
            </Ring>
            <div className="flex h-[72px] flex-1 items-end justify-between gap-1.5" aria-label="Minutes trained per day this week">
              {derived.week.map((d) => (
                <div key={d.date} className="flex flex-1 flex-col items-center gap-1">
                  <div className="flex h-12 w-full max-w-[22px] items-end overflow-hidden rounded-md bg-card2">
                    <div
                      className={cx('w-full rounded-md transition-[height] duration-700', d.minutes ? 'bg-accent' : '')}
                      style={{ height: `${Math.max(d.minutes ? 12 : 0, (d.minutes / maxMin) * 100)}%` }}
                      title={`${d.minutes} min`}
                    />
                  </div>
                  <span className={cx('text-[11px] font-medium', d.date === today ? 'text-ink' : 'text-ink3')}>{weekdayShort(d.date)}</span>
                </div>
              ))}
            </div>
          </div>
          <p className="mt-3 text-[14px] text-ink2">
            {derived.weekWorkouts >= weekGoal
              ? 'Weekly goal reached — great consistency.'
              : `${weekGoal - derived.weekWorkouts} more to reach your weekly goal${derived.weekRecovery ? ` (${derived.weekRecovery} recovery day${derived.weekRecovery > 1 ? 's' : ''} counted)` : ''}.`}
          </p>
        </Card>

        {/* Streak */}
        <Card>
          <SectionTitle className="-mx-1">Streak</SectionTitle>
          <div className="flex items-center gap-4">
            <div className="grid size-[72px] place-items-center rounded-full bg-orange-soft">
              <Flame className="size-8 text-orange" aria-hidden />
            </div>
            <div className="grid flex-1 grid-cols-2 gap-3">
              <div>
                <p className="tabular text-[28px] font-bold leading-none">{derived.weekStreak}</p>
                <p className="mt-1 text-[13px] text-ink2">week{derived.weekStreak === 1 ? '' : 's'} on goal</p>
              </div>
              <div>
                <p className="tabular text-[28px] font-bold leading-none">{derived.dayStreak}</p>
                <p className="mt-1 text-[13px] text-ink2">active day{derived.dayStreak === 1 ? '' : 's'} in a row</p>
              </div>
            </div>
          </div>
          <p className="mt-3 text-[13px] text-ink3">Logged recovery days keep your streak safe.</p>
        </Card>

        {/* Body */}
        <Card>
          <SectionTitle className="-mx-1" action={<button type="button" onClick={() => setLog('body')} className="press flex h-8 items-center gap-1 rounded-full bg-accent-soft px-3 text-[13px] font-semibold text-accent"><Plus className="size-4" aria-hidden />Log</button>}>
            Body
          </SectionTitle>
          <div className="grid grid-cols-2 gap-4">
            <BodyStat
              icon={<Scale className="size-4" />}
              label="Weight"
              value={displayWeight(lastWeight?.weight, units)}
              unit={weightUnit(units)}
              delta={lastWeight?.weight != null && prevWeight?.weight != null && prevWeight.date !== lastWeight.date ? (displayWeight(lastWeight.weight, units) ?? 0) - (displayWeight(prevWeight.weight, units) ?? 0) : undefined}
              when={lastWeight ? relativeDay(lastWeight.date, today) : undefined}
              progress={wProg}
              target={goals.targetWeight != null ? fmtWeight(goals.targetWeight, units) : undefined}
            />
            <BodyStat
              icon={<Ruler className="size-4" />}
              label="Waist"
              value={displayLength(lastWaist?.waist, units)}
              unit={lengthUnit(units)}
              delta={lastWaist?.waist != null && prevWaist?.waist != null && prevWaist.date !== lastWaist.date ? (displayLength(lastWaist.waist, units) ?? 0) - (displayLength(prevWaist.waist, units) ?? 0) : undefined}
              when={lastWaist ? relativeDay(lastWaist.date, today) : undefined}
              progress={waistProg}
              target={goals.targetWaist != null ? fmtLength(goals.targetWaist, units) : undefined}
            />
          </div>
        </Card>

        {/* Steps & skipping */}
        <Card>
          <SectionTitle className="-mx-1" action={<button type="button" onClick={() => setLog('steps')} className="press flex h-8 items-center gap-1 rounded-full bg-accent-soft px-3 text-[13px] font-semibold text-accent"><Plus className="size-4" aria-hidden />Steps</button>}>
            Activity today
          </SectionTitle>
          <div className="flex items-center gap-4">
            <Ring value={steps / Math.max(1, goals.dailySteps)} size={72} tone="blue" label={`${steps} of ${goals.dailySteps} steps`}>
              <Footprints className="size-6 text-blue" aria-hidden />
            </Ring>
            <div className="min-w-0">
              <p className="tabular text-[26px] font-bold leading-none">{fmtNumber(steps)}</p>
              <p className="mt-1 text-[13px] text-ink2">of {fmtNumber(goals.dailySteps)} steps</p>
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between gap-2 rounded-[16px] bg-card2 p-2 pl-3">
            <div className="min-w-0">
              <p className="tabular text-[17px] font-semibold leading-tight">{fmtNumber(skips)} skips</p>
              {goals.dailySkips ? <p className="text-[12px] text-ink2">target {fmtNumber(goals.dailySkips)}</p> : null}
            </div>
            <div className="flex shrink-0 gap-1.5">
              {[50, 100].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => {
                    void addActivity(today, 'skips', n);
                    toast(`+${n} skips`, 'good', { label: 'Undo', run: () => void addActivity(today, 'skips', -n) });
                  }}
                  className="press h-9 rounded-full bg-card px-3 text-[14px] font-semibold text-accent"
                >
                  +{n}
                </button>
              ))}
              <button type="button" onClick={() => setLog('skips')} className="press grid size-9 place-items-center rounded-full bg-card text-ink2" aria-label="Enter skipping count">
                <Plus className="size-4" />
              </button>
            </div>
          </div>
        </Card>

        {/* Goals */}
        <Card>
          <SectionTitle className="-mx-1" action={<Link to="/goals" className="text-[14px] font-medium text-accent">Edit</Link>}>
            Goals
          </SectionTitle>
          <ul className="space-y-3.5">
            <GoalRow label="Workouts this week" value={`${derived.weekWorkouts} / ${weekGoal}`} progress={derived.weekWorkouts / weekGoal} tone="accent" />
            <GoalRow label="Steps today" value={`${fmtNumber(steps)} / ${fmtNumber(goals.dailySteps)}`} progress={steps / Math.max(1, goals.dailySteps)} tone="blue" />
            {goals.targetWeight != null ? (
              <GoalRow label="Target weight" value={fmtWeight(goals.targetWeight, units)} progress={wProg ?? 0} tone="purple" hint={wProg == null ? 'Log your weight to track' : `${Math.round((wProg ?? 0) * 100)}% of the way`} />
            ) : (
              <li>
                <Link to="/goals" className="flex items-center justify-between text-[15px] text-accent">
                  Set a weight or waist target <ChevronRight className="size-4" aria-hidden />
                </Link>
              </li>
            )}
            {goals.targetWaist != null && (
              <GoalRow label="Target waist" value={fmtLength(goals.targetWaist, units)} progress={waistProg ?? 0} tone="orange" hint={waistProg == null ? 'Log your waist to track' : `${Math.round((waistProg ?? 0) * 100)}% of the way`} />
            )}
          </ul>
        </Card>

        {/* Recent */}
        <Card className="md:col-span-2 xl:col-span-1">
          <SectionTitle className="-mx-1" action={<Link to="/calendar" className="text-[14px] font-medium text-accent">History</Link>}>
            Recent activity
          </SectionTitle>
          {recent.length ? (
            <ul className="-mx-2">
              {recent.map((r) => (
                <li key={r.key}>
                  <Link to={r.to} className="press flex min-h-14 items-center gap-3 rounded-[14px] px-2 hover-tint">
                    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-card2">{r.icon}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-medium">{r.title}</span>
                      <span className="block truncate text-[13px] text-ink2">{r.sub}</span>
                    </span>
                    <span className="shrink-0 text-[13px] text-ink3">{relativeDay(r.date, today)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-4 text-[15px] text-ink2">Your workouts, recovery days and check-ins will appear here.</p>
          )}
        </Card>
      </div>

      <LogSheet open={log !== null} onClose={() => setLog(null)} units={units} focus={log ?? 'body'} />
      {!settings.onboarded && <Welcome />}
    </div>
  );
}

function levelLabel(l: Level) {
  return l === 'beginner' ? 'Beginner' : l === 'intermediate' ? 'Intermediate' : 'Advanced';
}

function BodyStat({
  icon,
  label,
  value,
  unit,
  delta,
  when,
  progress,
  target,
}: {
  icon: React.ReactNode;
  label: string;
  value?: number;
  unit: string;
  delta?: number;
  when?: string;
  progress?: number;
  target?: string;
}) {
  return (
    <div className="min-w-0">
      <p className="flex items-center gap-1.5 text-[13px] font-medium text-ink2">
        {icon}
        {label}
      </p>
      <p className="tabular mt-0.5 truncate text-[26px] font-bold leading-tight tracking-tight">
        {value ?? '—'}
        {value != null && <span className="ml-1 text-[14px] font-medium text-ink2">{unit}</span>}
      </p>
      <p className="truncate text-[12px] text-ink2">
        {delta != null ? <Badge tone={delta <= 0 ? 'accent' : 'orange'} className="mr-1">{signed(delta)}</Badge> : null}
        {when ?? 'Not logged yet'}
      </p>
      {target && (
        <div className="mt-2">
          <ProgressBar value={progress ?? 0} tone="purple" label={`${label} goal progress`} />
          <p className="mt-1 truncate text-[12px] text-ink3">Target {target}</p>
        </div>
      )}
    </div>
  );
}

function GoalRow({ label, value, progress, tone, hint }: { label: string; value: string; progress: number; tone: 'accent' | 'blue' | 'purple' | 'orange'; hint?: string }) {
  return (
    <li>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <span className="text-[15px]">{label}</span>
        <span className="tabular shrink-0 text-[14px] text-ink2">{value}</span>
      </div>
      <ProgressBar value={progress} tone={tone} label={label} />
      {hint && <p className="mt-1 text-[12px] text-ink3">{hint}</p>}
    </li>
  );
}

/* ---------------- first-run welcome ---------------- */
function Welcome() {
  const [name, setName] = useState('');
  const [level, setLevel] = useState<Level>('beginner');
  const [perWeek, setPerWeek] = useState(3);
  const [bodyweight, setBodyweight] = useState(true);
  const finish = async (skip = false) => {
    if (!skip) {
      await updateGoals({ level, workoutsPerWeek: perWeek, bodyweightOnly: bodyweight });
      await updateSettings({ name: name.trim().slice(0, 40), onboarded: true });
    } else {
      await updateSettings({ onboarded: true });
    }
  };
  return (
    <Sheet
      open
      onClose={() => void finish(true)}
      title="Welcome to FitMate"
      footer={
        <Button size="lg" block onClick={() => void finish()}>
          Get started
        </Button>
      }
    >
      <div className="space-y-5">
        <p className="text-[15px] text-ink2">
          Calm, controlled workouts that grow with you. Everything is stored on this device — no account, works offline.
        </p>
        <Field label="Your first name (optional)" htmlFor="welcome-name">
          <TextInput id="welcome-name" value={name} maxLength={40} autoComplete="given-name" onChange={(e) => setName(e.target.value)} placeholder="Name" />
        </Field>
        <div>
          <p className="mb-1.5 px-1 text-[13px] font-medium text-ink2">Your level</p>
          <Segmented
            label="Fitness level"
            value={level}
            onChange={setLevel}
            options={[
              { value: 'beginner', label: 'Beginner' },
              { value: 'intermediate', label: 'Intermediate' },
              { value: 'advanced', label: 'Advanced' },
            ]}
          />
        </div>
        <div>
          <p className="mb-1.5 px-1 text-[13px] font-medium text-ink2">Workouts per week</p>
          <Segmented label="Workouts per week" value={perWeek} onChange={setPerWeek} options={[2, 3, 4, 5, 6].map((n) => ({ value: n, label: String(n) }))} />
        </div>
        <Toggle checked={bodyweight} onChange={setBodyweight} label="No equipment" description="Only bodyweight and things every home has (chair, wall, towel)." />
      </div>
    </Sheet>
  );
}
