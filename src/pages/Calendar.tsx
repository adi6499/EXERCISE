import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Activity, BedDouble, ChevronLeft, ChevronRight, CircleSlash, Coffee, HeartPulse, Scale, Wind, X } from 'lucide-react';
import { useActivity, useCheckIns, useDayLogs, useMetrics, useMindSessions, useSessions, useSettings } from '../hooks/data';
import { clearDayMark, setDayMark } from '../db/repo';
import { countsAsWorkout, summarize } from '../engine/stats';
import type { DayMark } from '../data/types';
import { addDays, addMonths, endOfMonth, formatDate, formatLong, formatMonth, formatTime, fromKey, humanDuration, startOfMonth, startOfWeek, todayKey } from '../lib/dates';
import { fmtLength, fmtNumber, fmtWeight } from '../lib/units';
import { toast } from '../hooks/app';
import { Button, Card, IconButton, PageHeader, PageLoading, SectionTitle, Sheet, cx } from '../components/ui';
import { ReadinessRing } from '../components/RecoveryView';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export default function Calendar() {
  const sessions = useSessions();
  const dayLogs = useDayLogs();
  const metrics = useMetrics();
  const activity = useActivity();
  const checkIns = useCheckIns();
  const settings = useSettings();
  const mindSessions = useMindSessions();
  const navigate = useNavigate();
  const today = todayKey();
  const [month, setMonth] = useState(startOfMonth(today));
  const [day, setDay] = useState<string | null>(null);

  const byDay = useMemo(() => {
    const map = new Map<string, { workouts: number; partial: number; minutes: number }>();
    for (const s of sessions ?? []) {
      const d = map.get(s.date) ?? { workouts: 0, partial: 0, minutes: 0 };
      if (countsAsWorkout(s)) d.workouts++;
      else d.partial++;
      d.minutes += Math.round(s.durationSec / 60);
      map.set(s.date, d);
    }
    return map;
  }, [sessions]);
  const marks = useMemo(() => new Map((dayLogs ?? []).map((d) => [d.date, d])), [dayLogs]);
  const mindByDay = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of mindSessions ?? []) m.set(s.date, (m.get(s.date) ?? 0) + s.durationSec);
    return m;
  }, [mindSessions]);

  if (!sessions || !dayLogs || !metrics || !activity || !checkIns || !settings || !mindSessions) return <PageLoading />;
  const units = settings.units;

  const gridStart = startOfWeek(month);
  const monthEnd = endOfMonth(month);
  const cells: string[] = [];
  for (let d = gridStart; d <= monthEnd || cells.length % 7 !== 0; d = addDays(d, 1)) cells.push(d);

  const data = { sessions, activity, metrics, dayLogs };
  const monthSum = summarize(month, monthEnd, data);
  const weeks = Array.from({ length: cells.length / 7 }, (_, i) => {
    const start = cells[i * 7];
    return { start, sum: summarize(start, addDays(start, 6), data) };
  });
  const monthSessions = sessions.filter((s) => s.date >= month && s.date <= monthEnd);

  return (
    <div>
      <PageHeader title="Calendar" />
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:items-start">
        <Card className="p-3 sm:p-5">
          <div className="mb-3 flex items-center justify-between">
            <IconButton label="Previous month" onClick={() => setMonth(addMonths(month, -1))}>
              <ChevronLeft className="size-6" />
            </IconButton>
            <button type="button" className="press rounded-xl px-3 py-1 text-[18px] font-semibold hover-tint" onClick={() => setMonth(startOfMonth(today))}>
              {formatMonth(month)}
            </button>
            <IconButton label="Next month" onClick={() => setMonth(addMonths(month, 1))} disabled={addMonths(month, 1) > today}>
              <ChevronRight className="size-6" />
            </IconButton>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center" role="grid" aria-label={formatMonth(month)}>
            {WEEKDAYS.map((w) => (
              <div key={w} className="pb-1 text-[12px] font-medium text-ink3" role="columnheader">
                <span className="sm:hidden">{w[0]}</span>
                <span className="hidden sm:inline">{w}</span>
              </div>
            ))}
            {cells.map((d) => {
              const inMonth = d >= month && d <= monthEnd;
              const info = byDay.get(d);
              const mark = marks.get(d);
              const future = d > today;
              return (
                <button
                  key={d}
                  type="button"
                  disabled={future}
                  onClick={() => setDay(d)}
                  aria-label={`${formatLong(d)}${info?.workouts ? `, ${info.workouts} workout` : ''}${mark ? `, ${mark.mark} day` : ''}`}
                  className={cx(
                    'press relative flex aspect-square flex-col items-center justify-center rounded-[14px] text-[15px] tabular transition-colors disabled:opacity-30',
                    !inMonth && 'opacity-35',
                    info?.workouts ? 'bg-accent-soft' : mark?.mark === 'recovery' || mark?.mark === 'rest' ? 'bg-purple-soft' : 'hover-tint',
                    d === today && 'ring-2 ring-accent ring-inset',
                  )}
                >
                  <span className={cx('font-medium', info?.workouts ? 'text-accent' : mark ? (mark.mark === 'skipped' ? 'text-ink3' : 'text-purple') : '')}>{fromKey(d).getDate()}</span>
                  <span className="mt-0.5 flex h-1.5 gap-0.5">
                    {info?.workouts ? <span className="size-1.5 rounded-full bg-accent" /> : null}
                    {info?.partial ? <span className="size-1.5 rounded-full bg-orange" /> : null}
                    {mark?.mark === 'recovery' || mark?.mark === 'rest' ? <span className="size-1.5 rounded-full bg-purple" /> : null}
                    {mark?.mark === 'skipped' ? <span className="size-1.5 rounded-full bg-ink3" /> : null}
                    {mindByDay.has(d) ? <span className="size-1.5 rounded-full bg-teal" /> : null}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1 text-[12px] text-ink2">
            <Legend color="bg-accent" label="Workout" />
            <Legend color="bg-orange" label="Partial" />
            <Legend color="bg-purple" label="Recovery / rest" />
            <Legend color="bg-ink3" label="Skipped" />
            <Legend color="bg-teal" label="Mindful" />
          </div>
        </Card>

        <div className="space-y-3">
          <Card>
            <SectionTitle className="-mx-1">{formatMonth(month)}</SectionTitle>
            <div className="grid grid-cols-3 gap-3">
              <MiniStat label="Workouts" value={monthSum.workouts} />
              <MiniStat label="Minutes" value={monthSum.minutes} />
              <MiniStat label="Recovery" value={monthSum.recoveryDays} />
            </div>
          </Card>
          <Card>
            <SectionTitle className="-mx-1">Weekly summaries</SectionTitle>
            <ul className="divide-y divide-line">
              {weeks.map((w) => (
                <li key={w.start} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="text-[15px]">
                    {formatDate(w.start)} – {formatDate(addDays(w.start, 6))}
                  </span>
                  <span className="tabular text-right text-[13px] text-ink2">
                    {w.sum.workouts} workout{w.sum.workouts === 1 ? '' : 's'} · {w.sum.minutes} min
                    {w.sum.recoveryDays ? ` · ${w.sum.recoveryDays} rec.` : ''}
                    {w.sum.skippedDays ? ` · ${w.sum.skippedDays} skipped` : ''}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>

      <Card className="mt-3">
        <SectionTitle className="-mx-1">History · {formatMonth(month)}</SectionTitle>
        {monthSessions.length ? (
          <ul className="-mx-2">
            {monthSessions.map((s) => (
              <li key={s.id}>
                <button type="button" onClick={() => navigate(`/session/${s.id}`)} className="press flex min-h-14 w-full items-center gap-3 rounded-[14px] px-2 text-left hover-tint">
                  <span className={cx('grid size-9 shrink-0 place-items-center rounded-full', s.status === 'completed' ? 'bg-accent-soft text-accent' : 'bg-orange-soft text-orange')}>
                    <Activity className="size-[18px]" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{s.title}</span>
                    <span className="block truncate text-[13px] text-ink2">
                      {formatDate(s.date, { weekday: 'short', day: 'numeric', month: 'short' })} · {humanDuration(s.durationSec)} · {s.totalSets} sets · {fmtNumber(s.totalReps)} reps
                      {s.rpe ? ` · effort ${s.rpe}/10` : ''}
                    </span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-ink3" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-4 text-[15px] text-ink2">No workouts this month.</p>
        )}
      </Card>

      {/* ---------- day sheet ---------- */}
      <Sheet open={!!day} onClose={() => setDay(null)} title={day ? formatLong(day) : ''}>
        {day && (
          <DayDetail
            day={day}
            onClose={() => setDay(null)}
            sessions={sessions.filter((s) => s.date === day)}
            mark={marks.get(day)?.mark}
            checkIn={checkIns.find((c) => c.date === day)}
            metric={metrics.find((m) => m.date === day)}
            steps={activity.find((a) => a.date === day)}
            mindSeconds={mindByDay.get(day)}
            units={units}
          />
        )}
      </Sheet>
    </div>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={cx('size-2 rounded-full', color)} />
      {label}
    </span>
  );
}

function MiniStat({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <p className="tabular text-[26px] font-bold leading-none">{value}</p>
      <p className="mt-1 text-[13px] text-ink2">{label}</p>
    </div>
  );
}

function DayDetail({
  day,
  onClose,
  sessions,
  mark,
  checkIn,
  metric,
  steps,
  mindSeconds,
  units,
}: {
  day: string;
  onClose: () => void;
  sessions: NonNullable<ReturnType<typeof useSessions>>;
  mark?: DayMark;
  checkIn?: NonNullable<ReturnType<typeof useCheckIns>>[number];
  metric?: NonNullable<ReturnType<typeof useMetrics>>[number];
  steps?: NonNullable<ReturnType<typeof useActivity>>[number];
  mindSeconds?: number;
  units: 'metric' | 'imperial';
}) {
  const navigate = useNavigate();
  const setMark = async (m: DayMark | null) => {
    if (m) await setDayMark(day, m);
    else await clearDayMark(day);
    toast(m ? `Marked as ${m === 'recovery' ? 'recovery day' : m === 'rest' ? 'rest day' : 'skipped'}` : 'Mark cleared');
    onClose();
  };
  const nothing = !sessions.length && !mark && !checkIn && !metric && !steps && !mindSeconds;
  return (
    <div className="space-y-4">
      {sessions.map((s) => (
        <button key={s.id} type="button" onClick={() => navigate(`/session/${s.id}`)} className="press flex w-full items-center gap-3 rounded-[16px] bg-card2 p-3 text-left">
          <Activity className="size-5 shrink-0 text-accent" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold">{s.title}</span>
            <span className="block text-[13px] text-ink2">
              {formatTime(s.startedAt)} · {humanDuration(s.durationSec)} · {s.status === 'completed' ? 'completed' : 'partial'}
            </span>
          </span>
          <ChevronRight className="size-4 text-ink3" aria-hidden />
        </button>
      ))}
      {checkIn && (
        <div className="flex items-center gap-3 rounded-[16px] bg-card2 p-3">
          <ReadinessRing result={checkIn.result} size={44} />
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-[13px] text-ink2">
              <HeartPulse className="size-3.5" aria-hidden /> Check-in
            </p>
            <p className="font-semibold">{checkIn.result.headline}</p>
          </div>
        </div>
      )}
      {(metric || steps) && (
        <div className="flex items-start gap-3 rounded-[16px] bg-card2 p-3">
          <Scale className="mt-0.5 size-5 shrink-0 text-blue" aria-hidden />
          <p className="tabular text-[15px]">
            {[
              metric?.weight != null && fmtWeight(metric.weight, units),
              metric?.waist != null && `waist ${fmtLength(metric.waist, units)}`,
              steps?.steps != null && `${fmtNumber(steps.steps)} steps`,
              steps?.skips != null && `${fmtNumber(steps.skips)} skips`,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
      )}
      {mindSeconds ? (
        <div className="flex items-center gap-3 rounded-[16px] bg-card2 p-3">
          <Wind className="size-5 shrink-0 text-teal" aria-hidden />
          <p className="text-[15px]">{Math.max(1, Math.round(mindSeconds / 60))} mindful minute{Math.round(mindSeconds / 60) === 1 ? '' : 's'}</p>
        </div>
      ) : null}
      {nothing && <p className="text-[15px] text-ink2">Nothing logged on this day.</p>}
      <div>
        <p className="mb-2 px-1 text-[13px] font-medium text-ink2">Mark this day</p>
        <div className="grid grid-cols-3 gap-2">
          <Button variant={mark === 'recovery' ? 'tinted' : 'secondary'} onClick={() => void setMark('recovery')} icon={<BedDouble className="size-4" />} className="h-auto min-h-11 flex-col py-2 text-[13px]">
            Recovery
          </Button>
          <Button variant={mark === 'rest' ? 'tinted' : 'secondary'} onClick={() => void setMark('rest')} icon={<Coffee className="size-4" />} className="h-auto min-h-11 flex-col py-2 text-[13px]">
            Rest day
          </Button>
          <Button variant={mark === 'skipped' ? 'tinted' : 'secondary'} onClick={() => void setMark('skipped')} icon={<CircleSlash className="size-4" />} className="h-auto min-h-11 flex-col py-2 text-[13px]" disabled={sessions.some(countsAsWorkout)}>
            Skipped
          </Button>
        </div>
        {mark && (
          <Button variant="ghost" block className="mt-2" onClick={() => void setMark(null)} icon={<X className="size-4" />}>
            Clear mark
          </Button>
        )}
        <p className="mt-2 px-1 text-[12px] text-ink3">Recovery days count towards your weekly goal and keep your streak. Skipped days are just noted.</p>
      </div>
    </div>
  );
}
