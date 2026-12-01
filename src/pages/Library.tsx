import { useDeferredValue, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Check,
  Dumbbell,
  ListPlus,
  Search,
  SlidersHorizontal,
  Star,
  Target,
  Trophy,
} from 'lucide-react';
import {
  CATEGORY_LABEL,
  CATEGORY_TONE,
  DIFFICULTY_LABEL,
  EXERCISES,
  defaultDoseText,
  equipmentText,
  filterExercises,
  getExercise,
  isBodyweight,
} from '../data/catalog';
import { CATEGORIES, type Category, type Difficulty, type Exercise } from '../data/types';
import { useRoutines, useSessions, useSettings } from '../hooks/data';
import { saveRoutine, toggleFavorite } from '../db/repo';
import { personalRecords } from '../engine/stats';
import { relativeDay } from '../lib/dates';
import { displayWeight, weightUnit } from '../lib/units';
import { readSession, toast, writeSession } from '../hooks/app';
import { Badge, Button, Card, Chip, EmptyState, IconButton, PageHeader, PageLoading, SectionTitle, Segmented, Sheet, TextInput, Toggle, cx } from '../components/ui';
import { CategoryBadge, ExerciseLine } from '../components/exercise';
import { Figure } from '../components/Figure';

interface LibState {
  query: string;
  category: Category | 'all';
  difficulty: Difficulty | 'all';
  bodyweightOnly: boolean;
  favoritesOnly: boolean;
}
const INITIAL: LibState = { query: '', category: 'all', difficulty: 'all', bodyweightOnly: false, favoritesOnly: false };

export default function Library() {
  const settings = useSettings();
  const [st, setSt] = useState<LibState>(() => readSession<LibState>('fitmate-library') ?? INITIAL);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const query = useDeferredValue(st.query);
  const update = (patch: Partial<LibState>) =>
    setSt((s) => {
      const next = { ...s, ...patch };
      writeSession('fitmate-library', next);
      return next;
    });

  const list = useMemo(
    () => filterExercises(EXERCISES, { ...st, query, favorites: settings?.favorites ?? [] }),
    [st, query, settings?.favorites],
  );
  if (!settings) return <PageLoading />;
  const activeFilters = (st.difficulty !== 'all' ? 1 : 0) + (st.bodyweightOnly ? 1 : 0) + (st.favoritesOnly ? 1 : 0);

  return (
    <div className="animate-enter">
      <PageHeader title="Library" subtitle={`${EXERCISES.length} exercises · works offline`} />
      <div className="sticky top-0 z-20 -mx-4 bg-canvas/95 px-4 pb-3 pt-safe sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10">
        <div className="flex gap-2 pt-1">
          <TextInput
            className="flex-1"
            type="search"
            placeholder="Search name, muscle or equipment"
            aria-label="Search exercises"
            value={st.query}
            onChange={(e) => update({ query: e.target.value })}
            suffix={<Search className="size-4" aria-hidden />}
          />
          <IconButton label="Filters" tone={activeFilters ? 'accent' : 'filled'} onClick={() => setFiltersOpen(true)} className="size-12 rounded-[13px]">
            <span className="relative">
              <SlidersHorizontal className="size-5" />
              {activeFilters > 0 && <span className="absolute -right-2.5 -top-2.5 grid size-4 place-items-center rounded-full bg-accent text-[10px] font-bold text-on-accent">{activeFilters}</span>}
            </span>
          </IconButton>
        </div>
        <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:flex-wrap lg:px-0">
          <Chip selected={st.category === 'all'} onClick={() => update({ category: 'all' })}>
            All
          </Chip>
          {CATEGORIES.map((c) => (
            <Chip key={c} tone={CATEGORY_TONE[c]} selected={st.category === c} onClick={() => update({ category: c })}>
              {CATEGORY_LABEL[c]}
            </Chip>
          ))}
        </div>
      </div>

      <p className="mb-2 px-1 text-[13px] text-ink2">
        {list.length} {list.length === 1 ? 'exercise' : 'exercises'}
        {activeFilters > 0 && (
          <button type="button" className="ml-2 font-medium text-accent" onClick={() => update({ difficulty: 'all', bodyweightOnly: false, favoritesOnly: false })}>
            Clear filters
          </button>
        )}
      </p>

      {list.length === 0 ? (
        <Card>
          <EmptyState icon={<Search className="size-6" />} title="No exercises found" text="Try another word or clear the filters." />
        </Card>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">
          {list.map((ex) => (
            <li key={ex.id}>
              <ExerciseCard ex={ex} favorite={settings.favorites.includes(ex.id)} />
            </li>
          ))}
        </ul>
      )}

      <Sheet open={filtersOpen} onClose={() => setFiltersOpen(false)} title="Filters" footer={<Button block size="lg" onClick={() => setFiltersOpen(false)}>Show {list.length} exercises</Button>}>
        <div className="space-y-4">
          <div>
            <p className="mb-1.5 px-1 text-[13px] font-medium text-ink2">Difficulty</p>
            <Segmented
              label="Difficulty"
              value={st.difficulty}
              onChange={(v) => update({ difficulty: v })}
              options={[
                { value: 'all', label: 'All' },
                { value: 'beginner', label: 'Beginner' },
                { value: 'intermediate', label: 'Inter.' },
                { value: 'advanced', label: 'Advanced' },
              ]}
            />
          </div>
          <div className="divide-y divide-line">
            <Toggle checked={st.bodyweightOnly} onChange={(v) => update({ bodyweightOnly: v })} label="No equipment needed" />
            <Toggle checked={st.favoritesOnly} onChange={(v) => update({ favoritesOnly: v })} label="Favourites only" />
          </div>
        </div>
      </Sheet>
    </div>
  );
}

function ExerciseCard({ ex, favorite }: { ex: Exercise; favorite: boolean }) {
  return (
    <Link to={`/library/${ex.id}`} className="press group block h-full overflow-hidden rounded-[22px] bg-card hover-tint">
      <div className="relative aspect-[4/3] bg-card2">
        <Figure pose={ex.animation} equipment={ex.equipment} label={`${ex.name} demonstration`} className="absolute inset-0 p-1" />
        {favorite && <Star className="absolute right-2.5 top-2.5 size-4 fill-yellow text-yellow" aria-label="Favourite" />}
      </div>
      <div className="p-3">
        <p className="line-clamp-2 min-h-[2.5em] text-[15px] font-semibold leading-tight">{ex.name}</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-1">
          <CategoryBadge category={ex.category} />
          <span className="text-[12px] text-ink2">{DIFFICULTY_LABEL[ex.difficulty]}</span>
        </div>
        <p className="mt-1 truncate text-[12px] text-ink3">{isBodyweight(ex) ? defaultDoseText(ex) : equipmentText(ex)}</p>
      </div>
    </Link>
  );
}

/* ================================================================ */

export function ExerciseDetail() {
  const { id } = useParams();
  const ex = getExercise(id);
  const settings = useSettings();
  const sessions = useSessions();
  const routines = useRoutines();
  const navigate = useNavigate();
  const [addOpen, setAddOpen] = useState(false);
  const pr = useMemo(() => (sessions && ex ? personalRecords(sessions).get(ex.id) : undefined), [sessions, ex]);

  if (!ex)
    return (
      <div>
        <PageHeader title="Exercise" back={{ to: '/library', label: 'Library' }} />
        <Card>
          <EmptyState icon={<Dumbbell className="size-6" />} title="Exercise not found" action={<Button onClick={() => navigate('/library')}>Open library</Button>} />
        </Card>
      </div>
    );
  if (!settings || !routines) return <PageLoading />;
  const fav = settings.favorites.includes(ex.id);
  const units = settings.units;
  const alts = ex.alternatives.map(getExercise).filter((e): e is Exercise => !!e);
  const easier = getExercise(ex.easier);
  const harder = getExercise(ex.harder);

  async function addTo(routineId: number) {
    const r = routines?.find((x) => x.id === routineId);
    if (!r || !ex) return;
    if (r.items.some((i) => i.exerciseId === ex.id)) {
      toast(`Already in ${r.name}`);
      setAddOpen(false);
      return;
    }
    const items = [...r.items];
    const firstCool = items.findIndex((i) => i.block === 'cooldown');
    items.splice(firstCool < 0 ? items.length : firstCool, 0, {
      exerciseId: ex.id,
      sets: ex.category === 'mobility' || ex.category === 'recovery' ? 1 : 3,
      reps: ex.mode === 'reps' ? ex.defaultReps : undefined,
      seconds: ex.mode === 'time' ? ex.defaultSeconds : undefined,
      restSeconds: ex.category === 'mobility' || ex.category === 'recovery' ? 10 : settings?.restSeconds ?? 45,
      block: 'main',
    });
    await saveRoutine({ ...r, items });
    toast(`Added to ${r.name}`, 'good');
    setAddOpen(false);
  }

  return (
    <div className="animate-enter">
      <PageHeader
        title={ex.name}
        back={{ to: '/library', label: 'Library' }}
        actions={
          <IconButton label={fav ? 'Remove from favourites' : 'Add to favourites'} onClick={() => void toggleFavorite(ex.id)}>
            <Star className={cx('size-6', fav ? 'fill-yellow text-yellow' : '')} />
          </IconButton>
        }
      />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
        <div className="space-y-3 lg:sticky lg:top-6">
          <div className="overflow-hidden rounded-[26px] bg-card">
            <Figure pose={ex.animation} equipment={ex.equipment} animate tempo={ex.secondsPerRep} label={`${ex.name} demonstration`} className="mx-auto aspect-square max-h-[48dvh] w-full" showControl />
          </div>
          <div className="flex flex-wrap gap-1.5">
            <CategoryBadge category={ex.category} />
            <Badge tone={ex.difficulty === 'beginner' ? 'accent' : ex.difficulty === 'intermediate' ? 'orange' : 'red'}>{DIFFICULTY_LABEL[ex.difficulty]}</Badge>
            <Badge>{equipmentText(ex)}</Badge>
            {ex.impact === 'high' && <Badge tone="orange">High impact</Badge>}
          </div>
          <Card className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-[13px] font-medium text-ink2">Suggested</p>
              <p className="text-[19px] font-semibold">{defaultDoseText(ex)}</p>
            </div>
            <div>
              <p className="flex items-center gap-1.5 text-[13px] font-medium text-ink2">
                <Trophy className="size-3.5" aria-hidden /> Your best
              </p>
              <p className="text-[19px] font-semibold">
                {pr ? (pr.bestWeight ? `${displayWeight(pr.bestWeight, units)} ${weightUnit(units)}` : pr.bestReps ? `${pr.bestReps} reps` : pr.bestSeconds ? `${pr.bestSeconds} s` : '—') : '—'}
              </p>
              {pr && <p className="text-[12px] text-ink3">{pr.sessions}× · last {relativeDay(pr.lastDate).toLowerCase()}</p>}
            </div>
          </Card>
          <Button variant="tinted" block onClick={() => setAddOpen(true)} icon={<ListPlus className="size-5" />}>
            Add to a routine
          </Button>
        </div>

        <div className="space-y-3">
          <Card>
            <SectionTitle className="-mx-1">
              <span className="flex items-center gap-1.5">
                <Target className="size-4" aria-hidden /> Target muscles
              </span>
            </SectionTitle>
            <p className="text-[16px]">{ex.targetMuscles.join(', ')}</p>
          </Card>
          <Card>
            <SectionTitle className="-mx-1">How to do it</SectionTitle>
            <ol className="space-y-3">
              {ex.instructions.map((s, i) => (
                <li key={i} className="flex gap-3 text-[16px] leading-snug">
                  <span className="tabular mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-accent-soft text-[13px] font-semibold text-accent">{i + 1}</span>
                  {s}
                </li>
              ))}
            </ol>
            {ex.tips && ex.tips.length > 0 && (
              <ul className="mt-4 space-y-1.5 border-t border-line pt-3">
                {ex.tips.map((t, i) => (
                  <li key={i} className="flex gap-2 text-[15px] text-ink2">
                    <Check className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
                    {t}
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card className="bg-orange-soft">
            <SectionTitle className="-mx-1">
              <span className="flex items-center gap-1.5 text-orange">
                <AlertTriangle className="size-4" aria-hidden /> Safety
              </span>
            </SectionTitle>
            <ul className="space-y-1.5 text-[15px]">
              {ex.safetyNotes.map((t, i) => (
                <li key={i}>{t}</li>
              ))}
              <li className="text-ink2">Stop if you feel sharp pain, joint pain, dizziness or chest discomfort.</li>
            </ul>
          </Card>
          {(easier || harder) && (
            <Card>
              <SectionTitle className="-mx-1">Progression</SectionTitle>
              <div className="-mx-2">
                {easier && <ExerciseLine ex={easier} onClick={() => navigate(`/library/${easier.id}`)} sub="Easier version" right={<ArrowDownRight className="size-5 text-accent" aria-hidden />} />}
                {harder && <ExerciseLine ex={harder} onClick={() => navigate(`/library/${harder.id}`)} sub="Harder version" right={<ArrowUpRight className="size-5 text-orange" aria-hidden />} />}
              </div>
            </Card>
          )}
          {alts.length > 0 && (
            <Card>
              <SectionTitle className="-mx-1">Alternatives</SectionTitle>
              <div className="-mx-2">
                {alts.map((a) => (
                  <ExerciseLine key={a.id} ex={a} onClick={() => navigate(`/library/${a.id}`)} />
                ))}
              </div>
            </Card>
          )}
        </div>
      </div>

      <Sheet open={addOpen} onClose={() => setAddOpen(false)} title="Add to a routine">
        {routines.length === 0 ? (
          <EmptyState
            icon={<ListPlus className="size-6" />}
            title="No routines yet"
            action={
              <Button
                onClick={async () => {
                  const id = await saveRoutine({
                    name: `${CATEGORY_LABEL[ex.category]} routine`,
                    level: ex.difficulty,
                    focus: 'full',
                    items: [{ exerciseId: ex.id, sets: 3, reps: ex.defaultReps, seconds: ex.defaultSeconds, restSeconds: 45, block: 'main' }],
                  });
                  navigate(`/routines/${id}`);
                }}
              >
                Create a routine with it
              </Button>
            }
          />
        ) : (
          <ul className="space-y-1">
            {routines.map((r) => (
              <li key={r.id}>
                <button type="button" onClick={() => r.id != null && void addTo(r.id)} className="press flex min-h-14 w-full items-center justify-between rounded-[14px] px-3 text-left hover-tint">
                  <span>
                    <span className="block font-medium">{r.name}</span>
                    <span className="block text-[13px] text-ink2">{r.items.length} exercises</span>
                  </span>
                  {r.items.some((i) => i.exerciseId === ex.id) ? <Check className="size-5 text-accent" /> : <ListPlus className="size-5 text-ink3" />}
                </button>
              </li>
            ))}
          </ul>
        )}
      </Sheet>
    </div>
  );
}
