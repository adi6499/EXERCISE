import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Copy, ListPlus, Play, Plus, Save, Trash2 } from 'lucide-react';
import { useGoals, useRoutine, useSessions, useSettings, useTodayCheckIn } from '../hooks/data';
import { deleteRoutine, saveRoutine } from '../db/repo';
import { startWorkout } from '../db/workoutFlow';
import { FOCUS_LABEL } from '../data/catalog';
import type { Focus, Level, PlannedExercise, Routine } from '../data/types';
import { estimateSeconds, planFromRoutine } from '../engine/workout';
import { humanDuration } from '../lib/dates';
import { toast } from '../hooks/app';
import { Button, Card, Chip, ConfirmDialog, EmptyState, Field, PageHeader, PageLoading, Segmented, TextInput } from '../components/ui';
import { ExercisePicker, PlanItemEditor, PlanList } from '../components/exercise';

type Draft = Omit<Routine, 'createdAt' | 'updatedAt' | 'items'> & { items: PlannedExercise[] };
let k = 0;
const keyed = (r: Routine): Draft => ({ ...r, items: r.items.map((it) => ({ ...it, key: `i${k++}` })) });

export default function RoutineEditor() {
  const { id } = useParams();
  const isNew = id === 'new';
  const routine = useRoutine(isNew ? undefined : Number(id));
  const settings = useSettings();
  const goals = useGoals();
  const sessions = useSessions();
  const checkIn = useTodayCheckIn();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [dirty, setDirty] = useState(false);
  const [editing, setEditing] = useState<PlannedExercise | null>(null);
  const [picker, setPicker] = useState<{ mode: 'add' } | { mode: 'replace'; key: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const autostart = useRef(false);

  useEffect(() => {
    if (draft) return;
    if (isNew && goals) setDraft({ name: '', level: goals.level, focus: 'full', items: [] });
    else if (routine) setDraft(keyed(routine));
  }, [routine, isNew, goals, draft]);

  // started from a check-in: go straight into the workout
  useEffect(() => {
    if (params.get('start') && draft && checkIn && sessions && goals && !autostart.current) {
      autostart.current = true;
      setParams({}, { replace: true });
      void start();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, checkIn, sessions, goals]);

  if (routine === null && !isNew)
    return (
      <div>
        <PageHeader title="Routine" back={{ to: '/train?tab=routines', label: 'Routines' }} />
        <Card>
          <EmptyState icon={<ListPlus className="size-6" />} title="Routine not found" text="It may have been deleted." />
        </Card>
      </div>
    );
  if (!draft || !settings || !goals || !sessions || checkIn === undefined) return <PageLoading />;

  const units = settings.units;
  const set = (patch: Partial<Draft>) => {
    setDraft((d) => (d ? { ...d, ...patch } : d));
    setDirty(true);
  };
  const est = estimateSeconds(draft.items);
  const editIndex = editing ? draft.items.findIndex((i) => i.key === editing.key) : -1;

  async function persist(): Promise<number | undefined> {
    if (!draft) return;
    const name = draft.name.trim();
    if (!name) {
      setError('Give your routine a name');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (!draft.items.length) {
      toast('Add at least one exercise', 'error');
      return;
    }
    const rid = await saveRoutine({
      id: draft.id,
      name: name.slice(0, 60),
      level: draft.level,
      focus: draft.focus,
      note: draft.note,
      items: draft.items.map(({ key: _k, progressNote: _p, ...it }) => it),
    });
    setDirty(false);
    setDraft((d) => (d ? { ...d, id: rid } : d));
    return rid;
  }

  async function start() {
    if (!draft || !goals) return;
    if (!checkIn) {
      const rid = dirty || draft.id == null ? await persist() : draft.id;
      if (rid != null) navigate(`/check-in?then=routine-${rid}`);
      return;
    }
    if (checkIn.result.blocked) {
      toast('Your check-in says no strenuous training today', 'error');
      return;
    }
    setBusy(true);
    const rid = dirty || draft.id == null ? await persist() : draft.id;
    if (rid == null) {
      setBusy(false);
      return;
    }
    const plan = planFromRoutine(
      { ...draft, id: rid, createdAt: 0, updatedAt: 0, items: draft.items },
      { equipment: goals.equipment, bodyweightOnly: goals.bodyweightOnly, lowImpact: goals.lowImpact, recovery: checkIn.result, level: draft.level },
      sessions,
    );
    if (!plan.exercises.length) {
      toast('None of these exercises suit today’s check-in', 'error');
      setBusy(false);
      return;
    }
    await startWorkout(plan, checkIn.id);
    navigate('/live');
  }

  return (
    <div className="animate-enter mx-auto max-w-3xl">
      <PageHeader title={isNew ? 'New routine' : draft.name || 'Routine'} back={{ to: '/train?tab=routines', label: 'Routines' }} />
      <div className="space-y-3">
        <Card className="space-y-4">
          <Field label="Name" htmlFor="r-name" error={error}>
            <TextInput
              id="r-name"
              value={draft.name}
              maxLength={60}
              placeholder="e.g. Morning strength"
              invalid={!!error}
              onChange={(e) => {
                setError('');
                set({ name: e.target.value });
              }}
            />
          </Field>
          <div>
            <p className="mb-1.5 px-1 text-[13px] font-medium text-ink2">Level (sets the pace of progression)</p>
            <Segmented
              label="Level"
              value={draft.level}
              onChange={(v: Level) => set({ level: v })}
              options={[
                { value: 'beginner', label: 'Beginner' },
                { value: 'intermediate', label: 'Intermediate' },
                { value: 'advanced', label: 'Advanced' },
              ]}
            />
          </div>
          <div>
            <p className="mb-1.5 px-1 text-[13px] font-medium text-ink2">Focus</p>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(FOCUS_LABEL) as Focus[]).map((f) => (
                <Chip key={f} selected={draft.focus === f} onClick={() => set({ focus: f })}>
                  {FOCUS_LABEL[f]}
                </Chip>
              ))}
            </div>
          </div>
        </Card>

        <Card>
          <div className="mb-2 flex items-center justify-between">
            <p className="text-[15px] text-ink2">
              {draft.items.length} exercises · ≈ {humanDuration(est)}
            </p>
            <Button size="sm" variant="tinted" onClick={() => setPicker({ mode: 'add' })} icon={<Plus className="size-4" />}>
              Add
            </Button>
          </div>
          <PlanList items={draft.items} units={units} onEdit={setEditing} onReplace={(p) => setPicker({ mode: 'replace', key: p.key })} />
        </Card>

        <div className="flex flex-col gap-2 sm:flex-row">
          <Button size="lg" block onClick={() => void start()} loading={busy} disabled={!draft.items.length} icon={<Play className="size-5 fill-current" />}>
            Start
          </Button>
          <Button
            size="lg"
            block
            variant="secondary"
            disabled={!dirty && draft.id != null}
            onClick={async () => {
              const rid = await persist();
              if (rid != null) {
                toast('Routine saved', 'good');
                if (isNew) navigate(`/routines/${rid}`, { replace: true });
              }
            }}
            icon={<Save className="size-5" />}
          >
            {dirty || draft.id == null ? 'Save' : 'Saved'}
          </Button>
        </div>
        {draft.id != null && (
          <div className="flex gap-2">
            <Button
              variant="plain"
              block
              icon={<Copy className="size-4" />}
              onClick={async () => {
                const rid = await saveRoutine({ name: `${draft.name} (copy)`.slice(0, 60), level: draft.level, focus: draft.focus, items: draft.items.map(({ key: _k, progressNote: _p, ...it }) => it) });
                toast('Duplicated', 'good');
                navigate(`/routines/${rid}`);
                setDraft(null);
              }}
            >
              Duplicate
            </Button>
            <Button variant="plain" block className="text-red" icon={<Trash2 className="size-4" />} onClick={() => setConfirmDelete(true)}>
              Delete
            </Button>
          </div>
        )}
      </div>

      <PlanItemEditor
        item={editing}
        units={units}
        onClose={() => setEditing(null)}
        onSave={(p) => {
          set({ items: draft.items.map((i) => (i.key === p.key ? p : i)) });
          setEditing(null);
        }}
        onRemove={() => {
          if (!editing) return;
          set({ items: draft.items.filter((i) => i.key !== editing.key) });
          setEditing(null);
        }}
        onReplace={() => {
          if (!editing) return;
          setPicker({ mode: 'replace', key: editing.key });
          setEditing(null);
        }}
        onMove={(dir) => {
          if (!editing) return;
          const list = [...draft.items];
          const i = list.findIndex((x) => x.key === editing.key);
          const j = i + dir;
          if (i < 0 || j < 0 || j >= list.length) return;
          [list[i], list[j]] = [list[j], list[i]];
          set({ items: list });
        }}
        canMoveUp={editIndex > 0}
        canMoveDown={editIndex >= 0 && editIndex < draft.items.length - 1}
      />
      <ExercisePicker
        key={picker ? JSON.stringify(picker) : 'none'}
        open={!!picker}
        onClose={() => setPicker(null)}
        title={picker?.mode === 'replace' ? 'Replace exercise' : 'Add exercise'}
        exclude={draft.items.map((i) => i.exerciseId)}
        favorites={settings.favorites}
        onPick={(ex) => {
          const gentle = ex.category === 'mobility' || ex.category === 'recovery';
          const base = {
            exerciseId: ex.id,
            reps: ex.mode === 'reps' ? ex.defaultReps : undefined,
            seconds: ex.mode === 'time' ? ex.defaultSeconds : undefined,
            weight: undefined,
            progressNote: undefined,
          };
          if (picker?.mode === 'replace') {
            set({ items: draft.items.map((i) => (i.key === picker.key ? { ...i, ...base } : i)) });
          } else {
            set({
              items: [...draft.items, { key: `i${k++}`, ...base, sets: gentle ? 1 : 3, restSeconds: gentle ? 10 : settings.restSeconds, block: gentle ? 'cooldown' : 'main' }],
            });
          }
          setPicker(null);
        }}
      />
      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Delete routine?"
        message={`“${draft.name}” will be removed. Past workouts stay in your history.`}
        confirmLabel="Delete"
        danger
        onConfirm={async () => {
          if (draft.id != null) await deleteRoutine(draft.id);
          toast('Routine deleted');
          navigate('/train?tab=routines', { replace: true });
        }}
      />
    </div>
  );
}
