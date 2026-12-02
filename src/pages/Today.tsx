import { useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Activity, BedDouble, CheckCircle2, ChevronRight, Dumbbell, Flame, HeartPulse, Play, Plus, Ruler, Scale, Undo2, Wind } from 'lucide-react';
import { useActivity, useActiveWorkout, useDayLogs, useGoals, useMetrics, useMindSessions, useMoods, useSessions, useSettings, useTodayCheckIn } from '../hooks/data';
import { mindfulMinutes, calmStreak } from '../engine/mind';
import { suggestTechnique } from '../data/mind';
import { startCalmUrl } from '../lib/calm';
import { moodLabel } from '../components/MoodPicker';
import { primeAudio } from '../lib/device';
import { addActivity, clearDayMark, setDayMark, updateGoals, updateSettings } from '../db/repo';
import { countsAsWorkout, dayStreak, goalProgress, latest, weekMinutes, weekStreak } from '../engine/stats';
import { FOCUS_LABEL } from '../data/catalog';
import type { BodyMetric, Level } from '../data/types';
import { addDays, formatLong, greeting, humanDuration, relativeDay, startOfWeek, todayKey, weekdayShort } from '../lib/dates';
import { displayLength, displayWeight, fmtLength, fmtNumber, fmtWeight, lengthUnit, signed, weightUnit } from '../lib/units';
import { toast } from '../hooks/app';
import { Badge, Button, Card, Field, PageHeader, PageLoading, ProgressBar, Ring, Rings, SectionHeader, Segmented, Sheet, TextInput, Toggle, TONE_VAR, cx, type Tone } from '../components/ui';
import { LogSheet, type LogFocus } from '../components/LogSheet';
import { ReadinessRing } from '../components/RecoveryView';

export default function Today() {
  const settings = useSettings();
  const goals = useGoals();
  const sessions = useSessions();
  const metrics = useMetrics();
  const activity = useActivity();
  const dayLogs = useDayLogs();
  const checkIn = useTodayCheckIn();
  const mindSessions = useMindSessions();
  const moods = useMoods();
  const active = useActiveWorkout();
  const navigate = useNavigate();
  const [log, setLog] = useState<LogFocus | null>(null);
  const today = todayKey();

  const derived = useMemo(() => {
    if (!sessions || !dayLogs || !goals) return null;
    const weekStart = startOfWeek(today);
    const todaySessions = sessions.filter((s) => s.date === today);
    return {
      todaySessions,
      todayMinutes: Math.round(todaySessions.reduce((s, x) => s + x.durationSec, 0) / 60),
      week: weekMinutes(sessions, today),
      weekWorkouts: sessions.filter((s) => s.date >= weekStart && countsAsWorkout(s)).length,
      weekRecovery: dayLogs.filter((d) => d.date >= weekStart && d.mark === 'recovery').length,
      weekStreak: weekStreak(sessions, dayLogs, goals.workoutsPerWeek, today),
      dayStreak: dayStreak(sessions, dayLogs, today),
      todayMark: dayLogs.find((d) => d.date === today),
    };
  }, [sessions, dayLogs, goals, today]);

  if (!settings || !goals || !sessions || !metrics || !activity || !dayLogs || checkIn === undefined || !derived || !mindSessions || !moods) return <PageLoading />;

  const units = settings.units;
  const todayAct = activity.find((a) => a.date === today);
  const steps = todayAct?.steps ?? 0;
  const skips = todayAct?.skips ?? 0;
  const lastWeight = latest(metrics, 'weight');
  const lastWaist = latest(metrics, 'waist');
  const doneToday = derived.todaySessions.filter(countsAsWorkout);
  const startHref = checkIn ? '/train' : '/check-in?then=train';
  const result = checkIn?.result;
  const weekGoal = Math.max(1, goals.workoutsPerWeek - derived.weekRecovery);
  const maxMin = Math.max(30, ...derived.week.map((d) => d.minutes));
  const wProg = goalProgress(goals.startWeight ?? metrics.find((m) => m.weight != null)?.weight, lastWeight?.weight, goals.targetWeight);
  const waistProg = goalProgress(goals.startWaist ?? metrics.find((m) => m.waist != null)?.waist, lastWaist?.waist, goals.targetWaist);

  async function markRecovery() {
    await setDayMark(today, 'recovery', result?.blocked ? 'Check-in recommended rest' : undefined);
    toast('Recovery day logged — your streak is safe', 'good', { label: 'Undo', run: () => void clearDayMark(today) });
  }

  /* ---------- rings ---------- */
  const rings: { label: string; value: number; target: number; unit: string; tone: Tone }[] = [
    { label: 'Steps', value: steps, target: goals.dailySteps, unit: '', tone: 'pink' },
    { label: 'Training', value: derived.todayMinutes, target: goals.preferredDuration, unit: 'MIN', tone: 'accent' },
  ];
  if (goals.dailySkips) rings.push({ label: 'Skipping', value: skips, target: goals.dailySkips, unit: '', tone: 'teal' });

  /* ---------- today's workout ---------- */
  let hero: ReactNode;
  if (active) {
    hero = (
      <>
        <CardLabel icon={<Activity />} tone="accent">In progress</CardLabel>
        <h2 className="t-title2 mt-1">{active.plan.title}</h2>
        <Button size="lg" block className="mt-4" onClick={() => navigate('/live')} icon={<Play className="size-5 fill-current" />}>
          Resume Workout
        </Button>
      </>
    );
  } else if (doneToday.length) {
    const s = doneToday[0];
    hero = (
      <>
        <CardLabel icon={<CheckCircle2 />} tone="accent">Workout done</CardLabel>
        <h2 className="t-title2 mt-1">{s.title}</h2>
        <p className="t-sub text-ink2">
          {humanDuration(s.durationSec)} · {s.totalSets} sets{doneToday.length > 1 ? ` · ${doneToday.length} workouts today` : ''}
        </p>
        <div className="mt-4 flex gap-2">
          <Button variant="secondary" block onClick={() => navigate(`/session/${s.id}`)}>
            Summary
          </Button>
          <Button variant="tinted" block onClick={() => navigate(startHref)}>
            Train Again
          </Button>
        </div>
      </>
    );
  } else if (derived.todayMark?.mark === 'recovery' || derived.todayMark?.mark === 'rest') {
    hero = (
      <>
        <CardLabel icon={<BedDouble />} tone="purple">{derived.todayMark.mark === 'recovery' ? 'Recovery day' : 'Rest day'}</CardLabel>
        <h2 className="t-title2 mt-1">Rest well — it counts.</h2>
        <p className="t-sub text-ink2">Recovery days keep your streak and help you come back stronger.</p>
        <div className="mt-4 flex gap-2">
          <Button variant="secondary" block icon={<Undo2 className="size-4" />} onClick={() => void clearDayMark(today)}>
            Undo
          </Button>
          {!result?.blocked && (
            <Button variant="tinted" block onClick={() => navigate('/train?focus=mobility')}>
              Gentle Mobility
            </Button>
          )}
        </div>
      </>
    );
  } else if (result?.blocked) {
    hero = (
      <>
        <CardLabel icon={<HeartPulse />} tone="red">{result.headline}</CardLabel>
        <p className="t-sub mt-1.5 text-ink2">{result.messages[0]?.text}</p>
        <Button size="lg" block className="mt-4" variant="tinted" icon={<BedDouble className="size-5" />} onClick={() => void markRecovery()}>
          Log Recovery Day
        </Button>
      </>
    );
  } else {
    hero = (
      <>
        <CardLabel icon={<Dumbbell />} tone="accent">Today's workout</CardLabel>
        <h2 className="t-title2 mt-1">{result?.mobilityOnly ? 'Recovery Mobility' : `${goals.preferredDuration}-min ${FOCUS_LABEL[goals.focus]}`}</h2>
        <p className="t-sub text-ink2">
          {levelLabel(goals.level)} · {goals.bodyweightOnly ? 'No equipment' : 'Your equipment'}
          {result && result.status !== 'ready' && !result.mobilityOnly && ' · lighter today'}
        </p>
        <Button size="lg" block className="mt-4" onClick={() => navigate(startHref)} icon={<Play className="size-5 fill-current" />}>
          {checkIn ? 'Start Workout' : 'Check In & Start'}
        </Button>
        <button type="button" onClick={() => void markRecovery()} className="press t-sub mx-auto mt-2 flex h-10 items-center gap-1.5 rounded-xl px-3 text-accent">
          Take a recovery day instead
        </button>
      </>
    );
  }

  /* ---------- history ---------- */
  const recent = [
    ...sessions.slice(0, 6).map((s) => ({ date: s.date, at: s.startedAt, key: `s${s.id}`, icon: <Activity />, tone: 'accent' as Tone, title: s.title, sub: `${humanDuration(s.durationSec)} · ${s.totalSets} sets${s.status === 'partial' ? ' · partial' : ''}`, to: `/session/${s.id}` })),
    ...dayLogs.filter((d) => d.mark === 'recovery').map((d) => ({ date: d.date, at: d.createdAt, key: `d${d.date}`, icon: <BedDouble />, tone: 'purple' as Tone, title: 'Recovery Day', sub: d.reason ?? 'Rest & recover', to: '/calendar' })),
  ]
    .sort((a, b) => (a.date === b.date ? b.at - a.at : a.date < b.date ? 1 : -1))
    .slice(0, 5);

  const initial = settings.name ? settings.name.slice(0, 1).toUpperCase() : '';

  return (
    <div>
      <PageHeader
        title={settings.name ? `${greeting()}, ${settings.name}` : 'Summary'}
        subtitle={formatLong(today)}
        actions={
          <button
            type="button"
            onClick={() => navigate('/settings')}
            aria-label="Settings"
            className="press grid size-9 place-items-center rounded-full bg-[#8e8e93] text-[16px] font-semibold text-white"
          >
            {initial || <span className="text-[13px]">Me</span>}
          </button>
        }
      />

      <div className="grid gap-x-4 gap-y-6 md:grid-cols-2 xl:grid-cols-3">
        {/* ---------- Activity rings ---------- */}
        <section className="md:col-span-1">
          <SectionHeader to="/progress?tab=activity">Activity</SectionHeader>
          <Card>
            <button type="button" onClick={() => navigate('/progress?tab=activity')} className="press-card flex w-full items-center gap-5 text-left" aria-label="Open activity details">
              <Rings size={128} rings={rings.map((r) => ({ value: r.value / Math.max(1, r.target), tone: r.tone }))} label={rings.map((r) => `${r.label} ${r.value} of ${r.target}`).join(', ')} />
              <div className="min-w-0 space-y-2">
                {rings.map((r) => (
                  <div key={r.label}>
                    <p className="t-foot font-semibold text-ink">{r.label}</p>
                    <p className="tabular text-[22px] font-semibold leading-tight" style={{ color: TONE_VAR[r.tone] }}>
                      {fmtNumber(r.value)}
                      <span className="text-[17px]">/{fmtNumber(r.target)}</span>
                      {r.unit && <span className="ml-0.5 text-[13px] font-bold">{r.unit}</span>}
                    </p>
                  </div>
                ))}
              </div>
            </button>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={() => setLog('steps')} icon={<Plus className="size-4" />}>
                Steps
              </Button>
              {[50, 100].map((n) => (
                <Button
                  key={n}
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    void addActivity(today, 'skips', n);
                    toast(`+${n} skips`, 'good', { label: 'Undo', run: () => void addActivity(today, 'skips', -n) });
                  }}
                >
                  +{n} skips
                </Button>
              ))}
            </div>
          </Card>
        </section>

        {/* ---------- Workout ---------- */}
        <section className="md:col-span-1 xl:col-span-2">
          <SectionHeader>Workout</SectionHeader>
          <Card className="xl:min-h-[calc(100%-2.75rem)]">{hero}</Card>
        </section>

        {/* ---------- Recovery ---------- */}
        <section>
          <SectionHeader to="/check-in" linkLabel={checkIn ? 'Update' : 'Check In'}>
            Recovery
          </SectionHeader>
          <Card>
            {result ? (
              <div className="flex items-center gap-4">
                <ReadinessRing result={result} size={68} />
                <div className="min-w-0">
                  <p className="t-headline">{result.headline}</p>
                  <p className="t-sub mt-0.5 line-clamp-3 text-ink2">{result.messages[0]?.text}</p>
                </div>
              </div>
            ) : (
              <button type="button" onClick={() => navigate('/check-in')} className="press-card flex w-full items-center gap-4 text-left">
                <span className="grid size-[68px] shrink-0 place-items-center rounded-full bg-purple-soft">
                  <HeartPulse className="size-8 text-purple" aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="t-headline block">How do you feel today?</span>
                  <span className="t-sub mt-0.5 block text-ink2">A 30-second check-in adapts today's plan to your sleep, energy, soreness and any pain.</span>
                </span>
              </button>
            )}
          </Card>
        </section>

        {/* ---------- Mind ---------- */}
        <section>
          <SectionHeader to="/mind">Mind</SectionHeader>
          <MindCard
            minutes={mindfulMinutes(mindSessions, today)}
            goal={goals.mindfulMinutes ?? 5}
            streak={calmStreak(mindSessions, today)}
            mood={moods[0]?.date === today ? moods[0].mood : undefined}
            onBreathe={() => {
              const t = suggestTechnique(new Date().getHours(), moods[0]?.date === today ? moods[0].mood : undefined);
              navigate(startCalmUrl(t.id, 1));
            }}
            onMore={() => {
              primeAudio();
              navigate('/sound/drift');
            }}
            stressed={!!result && (result.status !== 'ready' || checkIn?.sleepQuality === 1)}
          />
        </section>

        {/* ---------- This week ---------- */}
        <section>
          <SectionHeader to="/calendar">This Week</SectionHeader>
          <Card>
            <div className="flex items-center gap-4">
              <Ring value={derived.weekWorkouts / weekGoal} size={68} stroke={9} tone="accent" label={`${derived.weekWorkouts} of ${weekGoal} workouts`}>
                <span className="tabular text-[17px] font-semibold">
                  {derived.weekWorkouts}
                  <span className="text-ink3">/{weekGoal}</span>
                </span>
              </Ring>
              <div className="flex h-[68px] flex-1 items-end justify-between gap-1.5" aria-label="Minutes trained per day this week">
                {derived.week.map((d) => (
                  <div key={d.date} className="flex flex-1 flex-col items-center gap-1">
                    <div className="flex h-12 w-full max-w-[18px] items-end overflow-hidden rounded-[5px] bg-card2">
                      <div
                        className={cx('w-full rounded-[5px] transition-[height] duration-700', d.minutes ? 'bg-accent' : '')}
                        style={{ height: `${Math.max(d.minutes ? 14 : 0, (d.minutes / maxMin) * 100)}%` }}
                        title={`${d.minutes} min`}
                      />
                    </div>
                    <span className={cx('text-[11px] font-semibold', d.date === today ? 'text-ink' : 'text-ink3')}>{weekdayShort(d.date)}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="mt-4 flex items-center gap-3 border-t border-sep pt-3">
              <Flame className="size-5 shrink-0 text-orange" aria-hidden />
              <p className="t-sub min-w-0 flex-1 text-ink2">
                <span className="tabular font-semibold text-ink">{derived.weekStreak}</span> week{derived.weekStreak === 1 ? '' : 's'} on goal ·{' '}
                <span className="tabular font-semibold text-ink">{derived.dayStreak}</span> active day{derived.dayStreak === 1 ? '' : 's'} in a row
              </p>
            </div>
          </Card>
        </section>

        {/* ---------- Body trends ---------- */}
        <section>
          <SectionHeader to="/progress?tab=body">Trends</SectionHeader>
          <div className="grid grid-cols-2 gap-3">
            <TrendCard
              icon={<Scale />}
              tone="purple"
              label="Weight"
              metrics={metrics}
              pick={(m) => displayWeight(m.weight, units)}
              unit={weightUnit(units)}
              today={today}
              progress={wProg}
              target={goals.targetWeight != null ? fmtWeight(goals.targetWeight, units) : undefined}
              onAdd={() => setLog('body')}
            />
            <TrendCard
              icon={<Ruler />}
              tone="orange"
              label="Waist"
              metrics={metrics}
              pick={(m) => displayLength(m.waist, units)}
              unit={lengthUnit(units)}
              today={today}
              progress={waistProg}
              target={goals.targetWaist != null ? fmtLength(goals.targetWaist, units) : undefined}
              onAdd={() => setLog('body')}
            />
          </div>
        </section>

        {/* ---------- Goals ---------- */}
        <section>
          <SectionHeader to="/goals" linkLabel="Edit">
            Goals
          </SectionHeader>
          <Card>
            <ul className="space-y-3.5">
              <GoalRow label="Workouts this week" value={`${derived.weekWorkouts} / ${weekGoal}`} progress={derived.weekWorkouts / weekGoal} tone="accent" />
              <GoalRow label="Steps today" value={`${fmtNumber(steps)} / ${fmtNumber(goals.dailySteps)}`} progress={steps / Math.max(1, goals.dailySteps)} tone="pink" />
              {goals.targetWeight != null && <GoalRow label="Target weight" value={fmtWeight(goals.targetWeight, units)} progress={wProg ?? 0} tone="purple" hint={wProg == null ? 'Log your weight to track' : `${Math.round((wProg ?? 0) * 100)}% of the way`} />}
              {goals.targetWaist != null && <GoalRow label="Target waist" value={fmtLength(goals.targetWaist, units)} progress={waistProg ?? 0} tone="orange" hint={waistProg == null ? 'Log your waist to track' : `${Math.round((waistProg ?? 0) * 100)}% of the way`} />}
              {goals.targetWeight == null && goals.targetWaist == null && (
                <li>
                  <Link to="/goals" className="t-sub flex items-center justify-between text-accent">
                    Set a weight or waist target <ChevronRight className="size-4" aria-hidden />
                  </Link>
                </li>
              )}
            </ul>
          </Card>
        </section>

        {/* ---------- History ---------- */}
        <section>
          <SectionHeader to="/calendar">History</SectionHeader>
          <Card className="px-0 py-1">
            {recent.length ? (
              <ul>
                {recent.map((r) => (
                  <li key={r.key} className="group/row">
                    <Link to={r.to} className="flex items-center gap-3 pl-4 active:bg-card3">
                      <span className="grid size-[29px] shrink-0 place-items-center rounded-[7px] text-white [&>svg]:size-[17px]" style={{ background: TONE_VAR[r.tone] }} aria-hidden>
                        {r.icon}
                      </span>
                      <span className="relative flex min-h-[58px] min-w-0 flex-1 items-center gap-2 py-2 pr-4 after:absolute after:bottom-0 after:left-0 after:right-0 after:h-px after:scale-y-50 after:bg-sep after:content-[''] group-last/row:after:hidden">
                        <span className="min-w-0 flex-1">
                          <span className="t-body block truncate">{r.title}</span>
                          <span className="t-foot block truncate text-ink2">{r.sub}</span>
                        </span>
                        <span className="t-foot shrink-0 text-ink2">{relativeDay(r.date, today)}</span>
                        <ChevronRight className="size-4 shrink-0 text-ink3" aria-hidden />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="t-sub px-4 py-4 text-ink2">Your workouts and recovery days will appear here.</p>
            )}
          </Card>
        </section>
      </div>

      <LogSheet open={log !== null} onClose={() => setLog(null)} units={units} focus={log ?? 'body'} />
      {!settings.onboarded && <Welcome />}
    </div>
  );
}

function MindCard({ minutes, goal, streak, mood, onBreathe, onMore, stressed }: { minutes: number; goal: number; streak: number; mood?: 1 | 2 | 3 | 4 | 5; onBreathe: () => void; onMore: () => void; stressed: boolean }) {
  return (
    <Card>
      <div className="flex items-center gap-4">
        <Ring value={minutes / Math.max(1, goal)} size={68} stroke={9} tone="teal" label={`${minutes} of ${goal} mindful minutes`}>
          <Wind className="size-6 text-teal" aria-hidden />
        </Ring>
        <div className="min-w-0 flex-1">
          <p className="t-foot font-semibold">Mindful minutes</p>
          <p className="tabular text-[22px] font-semibold leading-tight text-teal">
            {minutes}
            <span className="text-[17px]">/{goal} MIN</span>
          </p>
          <p className="t-foot truncate text-ink2">
            {mood ? `Feeling ${moodLabel(mood).toLowerCase()}` : stressed ? 'A calm breath helps recovery too' : streak > 1 ? `${streak} calm days in a row` : 'Take a breath for yourself'}
          </p>
        </div>
      </div>
      <div className="mt-4 flex gap-2">
        <Button block icon={<Wind className="size-4" />} onClick={onBreathe}>
          Breathe · 1 min
        </Button>
        <Button variant="secondary" block onClick={onMore}>
          Calm Sound
        </Button>
      </div>
    </Card>
  );
}

function levelLabel(l: Level) {
  return l === 'beginner' ? 'Beginner' : l === 'intermediate' ? 'Intermediate' : 'Advanced';
}

function CardLabel({ icon, tone, children }: { icon: ReactNode; tone: Tone; children: ReactNode }) {
  return (
    <p className="t-headline flex items-center gap-1.5 [&>svg]:size-[18px]" style={{ color: TONE_VAR[tone] }}>
      {icon}
      {children}
    </p>
  );
}

/** Small Apple Health-style card: latest value, change, sparkline. */
function TrendCard({
  icon,
  tone,
  label,
  metrics,
  pick,
  unit,
  today,
  progress,
  target,
  onAdd,
}: {
  icon: ReactNode;
  tone: Tone;
  label: string;
  metrics: BodyMetric[];
  pick: (m: BodyMetric) => number | undefined;
  unit: string;
  today: string;
  progress?: number;
  target?: string;
  onAdd: () => void;
}) {
  const from = addDays(today, -60);
  const pts = metrics
    .filter((m) => m.date >= from)
    .map((m) => ({ date: m.date, v: pick(m) }))
    .filter((p): p is { date: string; v: number } => p.v != null);
  const last = pts[pts.length - 1];
  const first = pts[0];
  const delta = last && first && last.date !== first.date ? last.v - first.v : undefined;

  return (
    <Card className="flex min-w-0 flex-col p-3.5">
      <div className="flex items-center justify-between gap-1">
        <CardLabel icon={icon} tone={tone}>
          {label}
        </CardLabel>
        <button type="button" onClick={onAdd} aria-label={`Log ${label.toLowerCase()}`} className="press -mr-1 grid size-8 place-items-center rounded-full text-accent">
          <Plus className="size-5" />
        </button>
      </div>
      {last ? (
        <>
          <p className="tabular mt-1 truncate text-[26px] font-semibold leading-tight">
            {last.v}
            <span className="ml-0.5 text-[14px] font-medium text-ink2">{unit}</span>
          </p>
          <p className="t-cap truncate text-ink2">
            {delta != null ? (
              <Badge tone={delta <= 0 ? 'accent' : 'orange'} className="mr-1">
                {signed(delta)}
              </Badge>
            ) : null}
            {relativeDay(last.date, today)}
          </p>
          <Sparkline values={pts.map((p) => p.v)} tone={tone} />
          {target && (
            <div className="mt-1">
              <ProgressBar value={progress ?? 0} tone={tone} className="h-1.5" label={`${label} goal`} />
              <p className="t-cap mt-1 truncate text-ink3">Target {target}</p>
            </div>
          )}
        </>
      ) : (
        <button type="button" onClick={onAdd} className="press t-sub mt-2 flex-1 rounded-[12px] bg-card2 px-2 py-4 text-ink2">
          Log your first
          <br />
          {label.toLowerCase()}
        </button>
      )}
    </Card>
  );
}

function Sparkline({ values, tone }: { values: number[]; tone: Tone }) {
  if (values.length < 2) return <div className="h-9" />;
  const w = 120;
  const h = 34;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * (w - 6) + 3, h - 4 - ((v - min) / span) * (h - 8)] as const);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('');
  const lastPt = pts[pts.length - 1];
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="my-1.5 h-9 w-full" preserveAspectRatio="none" aria-hidden>
      <path d={d} fill="none" stroke={TONE_VAR[tone]} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      <circle cx={lastPt[0]} cy={lastPt[1]} r="3" fill={TONE_VAR[tone]} />
    </svg>
  );
}

function GoalRow({ label, value, progress, tone, hint }: { label: string; value: string; progress: number; tone: Tone; hint?: string }) {
  return (
    <li>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <span className="t-callout">{label}</span>
        <span className="tabular t-sub shrink-0 text-ink2">{value}</span>
      </div>
      <ProgressBar value={progress} tone={tone} label={label} />
      {hint && <p className="t-cap mt-1 text-ink3">{hint}</p>}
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
          Get Started
        </Button>
      }
    >
      <div className="space-y-5">
        <p className="t-sub text-ink2">Calm, controlled workouts that grow with you. Everything is stored on this device — no account, works offline.</p>
        <Field label="Your first name (optional)" htmlFor="welcome-name">
          <TextInput id="welcome-name" value={name} maxLength={40} autoComplete="given-name" onChange={(e) => setName(e.target.value)} placeholder="Name" />
        </Field>
        <div>
          <p className="t-foot mb-1.5 px-1 font-medium text-ink2">Your level</p>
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
          <p className="t-foot mb-1.5 px-1 font-medium text-ink2">Workouts per week</p>
          <Segmented label="Workouts per week" value={perWeek} onChange={setPerWeek} options={[2, 3, 4, 5, 6].map((n) => ({ value: n, label: String(n) }))} />
        </div>
        <Toggle checked={bodyweight} onChange={setBodyweight} label="No equipment" description="Only bodyweight and things every home has (chair, wall, towel)." />
      </div>
    </Sheet>
  );
}

