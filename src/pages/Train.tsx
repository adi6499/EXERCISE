import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { BedDouble, BookOpen, BookmarkPlus, ChevronRight, Clock, HeartPulse, ListPlus, Play, Plus, Shuffle, Zap } from 'lucide-react';
import { useGoals, useRoutines, useSessions, useSettings, useTodayCheckIn } from '../hooks/data';
import { readSession, toast, writeSession } from '../hooks/app';
import { FOCUS_LABEL, getExercise } from '../data/catalog';
import { DURATIONS, type Exercise, type Focus, type Level, type PlannedExercise, type RecoveryResult, type WorkoutPlan } from '../data/types';
import { alternativesFor, estimateSeconds, generateWorkout, mainItem, routineFromPlan, swapPlanned, type Constraints } from '../engine/workout';
import { saveRoutine, setDayMark } from '../db/repo';
import { startWorkout } from '../db/workoutFlow';
import { humanDuration, relativeDay, toKey, todayKey } from '../lib/dates';
import { Badge, Button, Card, Chip, EmptyState, Field, PageHeader, PageLoading, Segmented, Sheet, TextInput, Toggle, cx } from '../components/ui';
import { ExercisePicker, PlanItemEditor, PlanList } from '../components/exercise';
import { ReadinessRing } from '../components/RecoveryView';

interface Opts {
  minutes: number;
  level: Level;
  focus: Focus;
  bodyweightOnly: boolean;
  lowImpact: boolean;
}
interface Draft {
  sig: string;
  plan: WorkoutPlan;
}

const FOCUSES: Focus[] = ['full', 'upper', 'lower', 'core', 'cardio', 'mobility'];

export default function Train() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'routines' ? 'routines' : 'build';
  return (
    <div>
      <PageHeader
        title="Train"
        actions={
          <Link to="/library" className="press flex h-11 items-center gap-1 px-2 text-[17px] text-accent md:hidden">
            <BookOpen className="size-5" aria-hidden />
            Library
          </Link>
        }
      />
      <Segmented
        label="Train section"
        className="mb-4 max-w-md"
        value={tab}
        onChange={(v) => setParams(v === 'routines' ? { tab: 'routines' } : {}, { replace: true })}
        options={[
          { value: 'build', label: 'New workout' },
          { value: 'routines', label: 'My routines' },
        ]}
      />
      {tab === 'build' ? <Builder /> : <RoutinesTab />}
    </div>
  );
}

/* ================================================================ */

function Builder() {
  const settings = useSettings();
  const goals = useGoals();
  const sessions = useSessions();
  const checkIn = useTodayCheckIn();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();

  const [opts, setOpts] = useState<Opts | null>(() => readSession<Opts>('fitmate-train-opts') ?? null);
  const [seed, setSeed] = useState<number>(() => readSession<number>('fitmate-train-seed') ?? Math.floor(Math.random() * 1e9));
  const [trainAnyway, setTrainAnyway] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(() => readSession<Draft>('fitmate-train-draft') ?? null);
  const [editing, setEditing] = useState<PlannedExercise | null>(null);
  const [replacing, setReplacing] = useState<PlannedExercise | null>(null);
  const [adding, setAdding] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const [starting, setStarting] = useState(false);
  const autostarted = useRef(false);

  // initial options from goals (once), or from ?focus=
  useEffect(() => {
    if (!goals) return;
    const qFocus = params.get('focus') as Focus | null;
    if (!opts) {
      setOpts({
        minutes: goals.preferredDuration,
        level: goals.level,
        focus: qFocus && FOCUSES.includes(qFocus) ? qFocus : goals.focus,
        bodyweightOnly: goals.bodyweightOnly,
        lowImpact: goals.lowImpact,
      });
    } else if (qFocus && FOCUSES.includes(qFocus) && opts.focus !== qFocus) {
      setOpts({ ...opts, focus: qFocus });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goals]);

  useEffect(() => writeSession('fitmate-train-opts', opts ?? undefined), [opts]);
  useEffect(() => writeSession('fitmate-train-seed', seed), [seed]);

  const recovery: RecoveryResult | null = useMemo(() => {
    const r = checkIn?.result ?? null;
    if (r && trainAnyway && r.mobilityOnly) return { ...r, mobilityOnly: false, intensity: 0.6 };
    return r;
  }, [checkIn, trainAnyway]);

  const constraints: Constraints | null = useMemo(
    () => (opts && goals ? { equipment: goals.equipment, bodyweightOnly: opts.bodyweightOnly, lowImpact: opts.lowImpact, recovery } : null),
    [opts, goals, recovery],
  );

  const sig = opts && goals ? JSON.stringify([opts, seed, checkIn?.id ?? null, trainAnyway, goals.equipment]) : '';

  // (re)generate when the inputs change
  useEffect(() => {
    if (!opts || !goals || !sessions || checkIn === undefined || !settings) return;
    if (draft?.sig === sig) return;
    const plan = generateWorkout({
      minutes: opts.minutes,
      level: opts.level,
      focus: opts.focus,
      bodyweightOnly: opts.bodyweightOnly,
      lowImpact: opts.lowImpact,
      equipment: goals.equipment,
      recovery,
      history: sessions,
      favorites: settings.favorites,
      seed,
    });
    setDraft({ sig, plan });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, sessions === undefined, settings === undefined]);

  useEffect(() => writeSession('fitmate-train-draft', draft ?? undefined), [draft]);

  const plan = draft?.sig === sig ? draft.plan : null;
  const blocked = !!checkIn?.result.blocked;

  // autostart after a check-in (only when the check-in did not block training)
  useEffect(() => {
    if (params.get('autostart') && plan && checkIn && !autostarted.current) {
      autostarted.current = true;
      setParams({}, { replace: true });
      if (!blocked && !checkIn.result.mobilityOnly) void begin(plan);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan, checkIn]);

  if (!settings || !goals || !sessions || checkIn === undefined || !opts) return <PageLoading />;

  const units = settings.units;
  const update = (patch: Partial<Opts>) => setOpts((o) => (o ? { ...o, ...patch } : o));
  const setPlan = (fn: (p: WorkoutPlan) => WorkoutPlan) =>
    setDraft((d) => {
      if (!d) return d;
      const next = fn(d.plan);
      return { ...d, plan: { ...next, estimatedSeconds: estimateSeconds(next.exercises) } };
    });

  async function begin(p: WorkoutPlan) {
    if (!checkIn) {
      navigate('/check-in?then=start');
      return;
    }
    if (!p.exercises.length) {
      toast('Add at least one exercise first', 'error');
      return;
    }
    setStarting(true);
    try {
      await startWorkout(p, checkIn.id);
      writeSession('fitmate-train-draft', undefined);
      setSeed(Math.floor(Math.random() * 1e9));
      navigate('/live');
    } catch {
      toast('Could not start the workout', 'error');
      setStarting(false);
    }
  }

  const intensity = recovery?.intensity || 1;
  const usedIds = plan?.exercises.map((e) => e.exerciseId) ?? [];
  const suggestions = replacing && constraints ? alternativesFor(replacing.exerciseId, constraints, usedIds) : [];
  const editIndex = plan && editing ? plan.exercises.findIndex((e) => e.key === editing.key) : -1;

  /* ---------- blocked by check-in ---------- */
  if (blocked && checkIn) {
    const r = checkIn.result;
    return (
      <Card className="mx-auto max-w-2xl space-y-4">
        <div className="flex items-center gap-4">
          <ReadinessRing result={r} />
          <div>
            <p className="text-[13px] font-semibold uppercase tracking-wide text-red">Today</p>
            <h2 className="text-[22px] font-bold leading-tight">{r.headline}</h2>
          </div>
        </div>
        <p className="text-[15px] text-ink2">{r.messages[0]?.text}</p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button
            block
            size="lg"
            icon={<BedDouble className="size-5" />}
            onClick={async () => {
              await setDayMark(todayKey(), 'recovery', 'Check-in recommended rest');
              toast('Recovery day logged — your streak is safe', 'good');
              navigate('/');
            }}
          >
            Log recovery day
          </Button>
          <Button block size="lg" variant="secondary" onClick={() => navigate('/check-in')}>
            Update check-in
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(300px,380px)_1fr] lg:items-start">
      {/* ---------- options ---------- */}
      <div className="space-y-3 lg:sticky lg:top-6">
        {!checkIn ? (
          <Card className="flex items-center gap-3">
            <div className="grid size-11 shrink-0 place-items-center rounded-full bg-accent-soft text-accent">
              <HeartPulse className="size-5" aria-hidden />
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">Check in first</p>
              <p className="text-[13px] text-ink2">30 seconds — adapts today's plan.</p>
            </div>
            <Button size="sm" variant="tinted" onClick={() => navigate('/check-in?then=train')}>
              Check in
            </Button>
          </Card>
        ) : (
          <Card className="flex items-center gap-3">
            <ReadinessRing result={checkIn.result} size={52} />
            <div className="min-w-0 flex-1">
              <p className="font-semibold leading-tight">{checkIn.result.headline}</p>
              <p className="line-clamp-2 text-[13px] text-ink2">
                {checkIn.result.status === 'ready' ? 'Full plan for today.' : checkIn.result.messages[0]?.text}
              </p>
            </div>
            <Link to="/check-in" className="press shrink-0 rounded-lg px-2 py-1 text-[14px] font-medium text-accent">
              Edit
            </Link>
          </Card>
        )}

        {checkIn?.result.mobilityOnly && (
          <Card className="space-y-1">
            <Toggle
              checked={trainAnyway}
              onChange={setTrainAnyway}
              label="I feel fine — show a lighter workout"
              description="Your check-in suggests recovery. A lighter session still avoids anything that hurts."
            />
          </Card>
        )}

        <Card className="space-y-4">
          <div>
            <p className="mb-2 flex items-center gap-1.5 px-1 text-[13px] font-medium text-ink2">
              <Clock className="size-4" aria-hidden /> Time available
            </p>
            <div className="grid grid-cols-5 gap-1.5">
              {DURATIONS.map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={opts.minutes === m}
                  onClick={() => update({ minutes: m })}
                  className={cx(
                    'press h-12 rounded-[13px] text-[15px] font-semibold transition-colors',
                    opts.minutes === m ? 'bg-accent text-on-accent' : 'bg-card2 text-ink2',
                  )}
                >
                  {m}
                  <span className="ml-0.5 text-[11px] font-medium opacity-80">min</span>
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-2 px-1 text-[13px] font-medium text-ink2">Level</p>
            <Segmented
              label="Level"
              value={opts.level}
              onChange={(v) => update({ level: v })}
              options={[
                { value: 'beginner', label: 'Beginner' },
                { value: 'intermediate', label: 'Intermediate' },
                { value: 'advanced', label: 'Advanced' },
              ]}
            />
          </div>
          <div>
            <p className="mb-2 px-1 text-[13px] font-medium text-ink2">Focus</p>
            <div className="flex flex-wrap gap-2">
              {FOCUSES.map((f) => (
                <Chip key={f} selected={opts.focus === f} onClick={() => update({ focus: f })}>
                  {FOCUS_LABEL[f]}
                </Chip>
              ))}
            </div>
          </div>
          <div className="divide-y divide-line">
            <Toggle checked={opts.bodyweightOnly} onChange={(v) => update({ bodyweightOnly: v })} label="Bodyweight only" description="No equipment — a chair, wall or towel at most." />
            <Toggle checked={opts.lowImpact} onChange={(v) => update({ lowImpact: v })} label="Low impact" description="No jumping — kind to knees and neighbours." />
          </div>
          {!opts.bodyweightOnly && goals.equipment.length === 0 && (
            <p className="px-1 text-[13px] text-orange">
              Tell us what equipment you have in <Link to="/goals" className="underline">Goals</Link> to use it in workouts.
            </p>
          )}
        </Card>
      </div>

      {/* ---------- plan ---------- */}
      <div className="space-y-3">
        <Card>
          {!plan ? (
            <div className="h-60 animate-soft-pulse rounded-2xl bg-card2" aria-busy="true" />
          ) : (
            <>
              <div className="mb-3 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-[22px] font-bold leading-tight tracking-tight">{plan.title}</h2>
                  <p className="text-[14px] text-ink2">
                    ≈ {humanDuration(plan.estimatedSeconds)} · {plan.exercises.length} exercises · {plan.level}
                  </p>
                  {intensity < 1 && (
                    <Badge tone="orange" className="mt-1.5">
                      <Zap className="size-3" aria-hidden /> Adjusted for today's recovery
                    </Badge>
                  )}
                </div>
                <Button size="sm" variant="secondary" onClick={() => setSeed(Math.floor(Math.random() * 1e9))} icon={<Shuffle className="size-4" />}>
                  Shuffle
                </Button>
              </div>
              <PlanList items={plan.exercises} units={units} onEdit={setEditing} onReplace={setReplacing} />
              <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3">
                <Button variant="ghost" size="sm" onClick={() => setAdding(true)} icon={<Plus className="size-4" />}>
                  Add exercise
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setSaveOpen(true)} icon={<BookmarkPlus className="size-4" />} disabled={!plan.exercises.length}>
                  Save as routine
                </Button>
              </div>
            </>
          )}
        </Card>
        <div className="sticky bottom-[calc(4.6rem+env(safe-area-inset-bottom))] z-10 md:bottom-4">
          <Button size="lg" block className="shadow-lg" disabled={!plan || !plan.exercises.length} loading={starting} onClick={() => plan && void begin(plan)} icon={<Play className="size-5 fill-current" />}>
            {checkIn ? `Start · ${plan ? humanDuration(plan.estimatedSeconds) : ''}` : 'Check in & start'}
          </Button>
        </div>
      </div>

      {/* ---------- sheets ---------- */}
      {plan && (
        <PlanItemEditor
          item={editing}
          units={units}
          onClose={() => setEditing(null)}
          onSave={(p) => {
            setPlan((pl) => ({ ...pl, exercises: pl.exercises.map((e) => (e.key === p.key ? p : e)) }));
            setEditing(null);
          }}
          onRemove={() => {
            if (!editing) return;
            setPlan((pl) => ({ ...pl, exercises: pl.exercises.filter((e) => e.key !== editing.key) }));
            setEditing(null);
          }}
          onReplace={() => {
            setReplacing(editing);
            setEditing(null);
          }}
          onMove={(dir) => {
            if (!editing) return;
            setPlan((pl) => {
              const list = [...pl.exercises];
              const i = list.findIndex((e) => e.key === editing.key);
              const j = i + dir;
              if (i < 0 || j < 0 || j >= list.length) return pl;
              [list[i], list[j]] = [list[j], list[i]];
              return { ...pl, exercises: list };
            });
          }}
          canMoveUp={editIndex > 0}
          canMoveDown={editIndex >= 0 && editIndex < plan.exercises.length - 1}
        />
      )}
      <ExercisePicker
        key={replacing?.key ?? 'none'}
        open={!!replacing}
        onClose={() => setReplacing(null)}
        title={`Replace ${getExercise(replacing?.exerciseId)?.name ?? ''}`}
        suggestions={suggestions}
        exclude={usedIds}
        favorites={settings.favorites}
        onPick={(ex: Exercise) => {
          if (!replacing) return;
          setPlan((pl) => ({ ...pl, exercises: pl.exercises.map((e) => (e.key === replacing.key ? swapPlanned(e, ex, opts.level, sessions, intensity) : e)) }));
          setReplacing(null);
          toast(`Swapped in ${ex.name}`);
        }}
      />
      <ExercisePicker
        key={adding ? 'add-open' : 'add'}
        open={adding}
        onClose={() => setAdding(false)}
        title="Add exercise"
        exclude={usedIds}
        favorites={settings.favorites}
        onPick={(ex) => {
          const item = mainItem(ex, opts.level, sessions, intensity, false);
          setPlan((pl) => {
            const list = [...pl.exercises];
            const firstCool = list.findIndex((e) => e.block === 'cooldown');
            list.splice(firstCool < 0 ? list.length : firstCool, 0, item);
            return { ...pl, exercises: list };
          });
          setAdding(false);
          toast(`Added ${ex.name}`);
        }}
      />
      {plan && <SaveRoutineSheet open={saveOpen} onClose={() => setSaveOpen(false)} plan={plan} />}
    </div>
  );
}

function SaveRoutineSheet({ open, onClose, plan }: { open: boolean; onClose: () => void; plan: WorkoutPlan }) {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const navigate = useNavigate();
  useEffect(() => {
    if (open) {
      setName(plan.title.replace(' · lighter', ''));
      setError('');
    }
  }, [open, plan.title]);
  const save = async () => {
    const n = name.trim();
    if (!n) return setError('Give your routine a name');
    if (n.length > 60) return setError('Keep the name under 60 characters');
    const id = await saveRoutine(routineFromPlan(plan, n));
    toast('Routine saved', 'good', { label: 'Open', run: () => navigate(`/routines/${id}`) });
    onClose();
  };
  return (
    <Sheet open={open} onClose={onClose} title="Save as routine" footer={<Button block size="lg" onClick={() => void save()}>Save routine</Button>}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <Field label="Name" htmlFor="routine-name" error={error}>
          <TextInput id="routine-name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} invalid={!!error} data-autofocus />
        </Field>
        <p className="mt-3 px-1 text-[13px] text-ink2">Saved routines keep your exercises and numbers. Each time you repeat one, FitMate adds reps or time when you are ready.</p>
      </form>
    </Sheet>
  );
}

/* ================================================================ */

function RoutinesTab() {
  const routines = useRoutines();
  const navigate = useNavigate();
  if (!routines) return <PageLoading />;
  return (
    <div className="space-y-3">
      <Button variant="tinted" onClick={() => navigate('/routines/new')} icon={<ListPlus className="size-5" />}>
        New routine
      </Button>
      {routines.length === 0 ? (
        <Card>
          <EmptyState
            icon={<ListPlus className="size-6" />}
            title="No routines yet"
            text="Build one from scratch, or tap “Save as routine” on any generated workout you like."
          />
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {routines.map((r) => {
            const est = estimateSeconds(
              r.items.map((it, i) => ({ ...it, key: String(i) })),
            );
            return (
              <Link key={r.id} to={`/routines/${r.id}`} className="press block rounded-[22px] bg-card p-4 hover-tint">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[17px] font-semibold">{r.name}</p>
                    <p className="text-[14px] text-ink2">
                      {r.items.length} exercises · ≈ {humanDuration(est)}
                    </p>
                  </div>
                  <ChevronRight className="mt-1 size-5 shrink-0 text-ink3" aria-hidden />
                </div>
                <p className="mt-2 line-clamp-2 text-[13px] text-ink3">
                  {r.items
                    .map((i) => getExercise(i.exerciseId)?.name)
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                <p className="mt-2 text-[12px] text-ink3">{r.lastUsedAt ? `Last done ${relativeDay(toKey(new Date(r.lastUsedAt))).toLowerCase()}` : 'Not done yet'}</p>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
