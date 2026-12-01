import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { BookmarkPlus, CircleCheck, Clock, Dumbbell, Flame, Repeat, Trash2, Trophy, Weight, Wind } from 'lucide-react';
import { startCalmUrl } from '../lib/calm';
import { useSession, useSessions, useSettings } from '../hooks/data';
import { deleteSession, saveRoutine, updateSession } from '../db/repo';
import { getExercise, doseText } from '../data/catalog';
import { newRecords } from '../engine/stats';
import { estimateSeconds } from '../engine/workout';
import { clock, formatLong, formatTime, humanDuration } from '../lib/dates';
import { fmtNumber, displayWeight, weightUnit } from '../lib/units';
import { toast } from '../hooks/app';
import { Badge, Button, Card, ConfirmDialog, EmptyState, Field, PageHeader, PageLoading, SectionTitle, TextInput, cx } from '../components/ui';
import { ExerciseThumb } from '../components/exercise';
import type { Routine, WorkoutSession } from '../data/types';

const RPE_LABEL: Record<number, string> = {
  1: 'Very easy',
  2: 'Easy',
  3: 'Light',
  4: 'Moderate',
  5: 'Comfortable push',
  6: 'Hard-ish',
  7: 'Hard',
  8: 'Very hard',
  9: 'Near max',
  10: 'Max effort',
};

export default function SessionPage() {
  const { id } = useParams();
  const sid = Number(id);
  const session = useSession(sid);
  const sessions = useSessions();
  const settings = useSettings();
  const [params] = useSearchParams();
  const fresh = params.get('new') === '1';
  const navigate = useNavigate();
  const [rpe, setRpe] = useState<number | undefined>();
  const [note, setNote] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (session) {
      setRpe(session.rpe);
      setNote(session.note ?? '');
    }
  }, [session?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const records = useMemo(() => {
    if (!session || !sessions) return [];
    return newRecords(session, sessions.filter((s) => s.startedAt < session.startedAt));
  }, [session, sessions]);

  if (session === undefined || !sessions || !settings) return <PageLoading />;
  if (session === null)
    return (
      <div>
        <PageHeader title="Workout" back={{ to: '/calendar', label: 'History' }} />
        <Card>
          <EmptyState icon={<Dumbbell className="size-6" />} title="Workout not found" text="It may have been deleted." />
        </Card>
      </div>
    );

  const units = settings.units;
  const s = session;

  async function saveFeedback(go = true) {
    setSaving(true);
    await updateSession(sid, { rpe, note: note.trim() || undefined });
    setSaving(false);
    if (go) navigate('/', { replace: true });
    else toast('Saved', 'good');
  }

  async function saveAsRoutine() {
    const r: Omit<Routine, 'id' | 'createdAt' | 'updatedAt'> = {
      name: s.title.replace(' · lighter', ''),
      level: s.level,
      focus: s.focus,
      items: s.exercises
        .filter((e) => !e.skipped)
        .map((e) => ({
          exerciseId: e.exerciseId,
          sets: e.sets.length,
          reps: e.sets[0]?.targetReps,
          seconds: e.sets[0]?.targetSeconds,
          restSeconds: e.restSeconds,
          block: e.block,
          weight: e.sets.find((x) => x.weight)?.weight,
        })),
    };
    const id = await saveRoutine(r);
    toast('Saved to My routines', 'good', { label: 'Open', run: () => navigate(`/routines/${id}`) });
  }

  return (
    <div className="mx-auto max-w-3xl">
      {fresh ? (
        <header className="pt-safe mb-5 mt-8 text-center">
          <div className="mx-auto mb-3 grid size-16 place-items-center rounded-full bg-accent-soft">
            <CircleCheck className="size-9 text-accent" aria-hidden />
          </div>
          <p className="text-[13px] font-semibold uppercase tracking-wide text-ink2">{s.status === 'completed' ? 'Workout complete' : 'Workout saved'}</p>
          <h1 className="text-[30px] font-bold leading-tight tracking-tight">{s.title}</h1>
          <p className="text-[15px] text-ink2">{s.status === 'completed' ? 'Great work. Every session counts.' : 'Partial workouts still count towards your progress.'}</p>
        </header>
      ) : (
        <PageHeader title={s.title} subtitle={`${formatLong(s.date)} · ${formatTime(s.startedAt)}`} back={{ to: '/calendar', label: 'History' }} />
      )}

      <div className="space-y-3">
        <Card>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <SummaryStat icon={<Clock className="size-4" />} label="Duration" value={clock(s.durationSec)} />
            <SummaryStat icon={<Repeat className="size-4" />} label="Sets · reps" value={`${s.totalSets} · ${fmtNumber(s.totalReps)}`} />
            <SummaryStat icon={<Weight className="size-4" />} label="Volume" value={s.volumeKg ? `${fmtNumber(displayWeight(s.volumeKg, units))} ${weightUnit(units)}` : '—'} />
            <SummaryStat icon={<Flame className="size-4" />} label="Energy ≈" value={`${s.calories} kcal`} />
          </div>
          <p className="mt-3 text-[12px] text-ink3">Calories are a rough estimate from exercise type, time and your body weight.</p>
        </Card>

        {records.length > 0 && (
          <Card>
            <SectionTitle className="-mx-1">New personal records</SectionTitle>
            <ul className="space-y-2">
              {records.map((r, i) => (
                <li key={i} className="flex items-center gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-orange-soft">
                    <Trophy className="size-[18px] text-orange" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{r.name}</span>
                    <span className="block text-[13px] text-ink2">
                      {r.kind === 'reps' ? `${r.value} reps` : r.kind === 'seconds' ? `${r.value} s` : `${displayWeight(r.value, units)} ${weightUnit(units)}`}
                      {r.previous != null && ` (was ${r.kind === 'weight' ? displayWeight(r.previous, units) : r.previous})`}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        )}

        {fresh && (
          <Card className="flex items-center gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-blue-soft">
              <Wind className="size-5 text-teal" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="t-headline">Cool down your mind</p>
              <p className="t-foot text-ink2">2 minutes of slow breathing helps your body switch to recovery.</p>
            </div>
            <Button size="sm" variant="tinted" onClick={() => navigate(startCalmUrl('long-exhale', 2))}>
              Breathe
            </Button>
          </Card>
        )}

        <Card>
          <SectionTitle className="-mx-1">How hard was it?</SectionTitle>
          <div role="radiogroup" aria-label="Perceived effort from 1 to 10" className="grid grid-cols-5 gap-1.5 sm:grid-cols-10">
            {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={rpe === n}
                onClick={() => setRpe(n)}
                className={cx(
                  'press tabular h-11 rounded-[12px] text-[16px] font-semibold transition-colors',
                  rpe === n ? (n >= 9 ? 'bg-red text-white' : n >= 7 ? 'bg-orange text-black' : 'bg-accent text-on-accent') : 'bg-card2 text-ink2',
                )}
              >
                {n}
              </button>
            ))}
          </div>
          <p className="mt-2 min-h-5 px-1 text-[14px] text-ink2">
            {rpe ? `${RPE_LABEL[rpe]}${rpe >= 9 ? ' — next time FitMate holds your targets instead of adding more.' : ''}` : 'Your answer tunes how fast FitMate progresses you.'}
          </p>
          <div className="mt-3">
            <Field label="Notes" htmlFor="session-note">
              <TextInput id="session-note" value={note} maxLength={500} placeholder="How did it feel?" onChange={(e) => setNote(e.target.value)} />
            </Field>
          </div>
          {!fresh && (
            <Button variant="tinted" className="mt-3" loading={saving} onClick={() => void saveFeedback(false)}>
              Save
            </Button>
          )}
        </Card>

        <Card>
          <SectionTitle className="-mx-1">Exercises</SectionTitle>
          <ul className="space-y-2">
            {s.exercises.map((log) => {
              const ex = getExercise(log.exerciseId);
              return (
                <li key={log.key} className={cx('flex items-start gap-3 rounded-[16px] p-1', log.skipped && 'opacity-50')}>
                  {ex ? <ExerciseThumb ex={ex} className="size-12" /> : <div className="size-12 rounded-[14px] bg-card2" />}
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">
                      {log.name} {log.skipped && <Badge className="ml-1">skipped</Badge>}
                    </p>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {log.sets.map((x, i) => (
                        <span
                          key={i}
                          className={cx('tabular rounded-full px-2 py-0.5 text-[12px] font-medium', x.done ? 'bg-accent-soft text-accent' : 'bg-card2 text-ink3')}
                          title={x.done ? 'Done' : x.skipped ? 'Skipped' : 'Not done'}
                        >
                          {x.done
                            ? `${ex ? doseText(ex, x.reps, x.seconds) : x.reps ?? x.seconds}${x.weight ? ` · ${displayWeight(x.weight, units)}${weightUnit(units)}` : ''}`
                            : '—'}
                        </span>
                      ))}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>

        <div className="flex flex-col gap-2 pt-1 sm:flex-row">
          {fresh && (
            <Button size="lg" block loading={saving} onClick={() => void saveFeedback(true)}>
              Done
            </Button>
          )}
          <Button size="lg" block variant="secondary" icon={<BookmarkPlus className="size-5" />} onClick={() => void saveAsRoutine()}>
            Save as routine
          </Button>
          {!fresh && (
            <Button size="lg" block variant="danger" icon={<Trash2 className="size-5" />} onClick={() => setConfirmDelete(true)}>
              Delete
            </Button>
          )}
        </div>
        {!fresh && <PlannedVsDone s={s} />}
      </div>

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Delete this workout?"
        message="It will be removed from your history, streaks and records. This cannot be undone."
        confirmLabel="Delete"
        danger
        onConfirm={async () => {
          await deleteSession(sid);
          toast('Workout deleted');
          navigate('/calendar', { replace: true });
        }}
      />
    </div>
  );
}

function SummaryStat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="flex items-center gap-1.5 text-[13px] font-medium text-ink2">
        {icon}
        {label}
      </p>
      <p className="tabular mt-0.5 truncate text-[22px] font-semibold tracking-tight">{value}</p>
    </div>
  );
}

function PlannedVsDone({ s }: { s: WorkoutSession }) {
  const planned = estimateSeconds(
    s.exercises.map((e) => ({ key: e.key, exerciseId: e.exerciseId, block: e.block, sets: e.sets.length, reps: e.sets[0]?.targetReps, seconds: e.sets[0]?.targetSeconds, restSeconds: e.restSeconds })),
  );
  return (
    <p className="px-2 pb-4 text-center text-[13px] text-ink3">
      Planned ≈ {humanDuration(planned)} · took {humanDuration(s.durationSec)} · {s.status === 'completed' ? 'completed' : 'partial'}
    </p>
  );
}
