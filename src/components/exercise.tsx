import { useMemo, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, Check, Dumbbell, Plus, Repeat2, Search, Star, Trash2 } from 'lucide-react';
import { CATEGORY_LABEL, CATEGORY_TONE, DIFFICULTY_LABEL, EXERCISES, doseText, filterExercises, getExercise } from '../data/catalog';
import { CATEGORIES, type Category, type Exercise, type PlannedExercise, type Units } from '../data/types';
import { displayWeight, storeWeight, weightUnit } from '../lib/units';
import { Figure } from './Figure';
import { Badge, Button, Chip, Field, Segmented, Sheet, Stepper, TextInput, cx } from './ui';

export function CategoryBadge({ category }: { category: Category }) {
  return <Badge tone={CATEGORY_TONE[category]}>{CATEGORY_LABEL[category]}</Badge>;
}

export function ExerciseThumb({ ex, className, animate }: { ex: Exercise; className?: string; animate?: boolean }) {
  return (
    <div className={cx('shrink-0 overflow-hidden rounded-[14px] bg-card2', className ?? 'size-14')}>
      <Figure pose={ex.animation} equipment={ex.equipment} animate={animate} label={`${ex.name} demonstration`} className="size-full p-0.5" />
    </div>
  );
}

/** "2 × 12 reps · 45 s rest" */
export function planDose(p: Pick<PlannedExercise, 'sets' | 'reps' | 'seconds' | 'restSeconds' | 'weight'>, ex: Exercise, units: Units): string {
  const parts = [`${p.sets} × ${doseText(ex, p.reps, p.seconds)}`];
  if (p.weight) parts.push(`${displayWeight(p.weight, units)} ${weightUnit(units)}`);
  if (p.restSeconds) parts.push(`${p.restSeconds} s rest`);
  return parts.join(' · ');
}

export function ExerciseLine({
  ex,
  sub,
  right,
  onClick,
  thumbClass,
}: {
  ex: Exercise;
  sub?: ReactNode;
  right?: ReactNode;
  onClick?: () => void;
  thumbClass?: string;
}) {
  const body = (
    <>
      <ExerciseThumb ex={ex} className={thumbClass} />
      <span className="min-w-0 flex-1 text-left">
        <span className="block truncate text-[16px] font-medium">{ex.name}</span>
        <span className="block truncate text-[13px] text-ink2">{sub ?? `${CATEGORY_LABEL[ex.category]} · ${DIFFICULTY_LABEL[ex.difficulty]}`}</span>
      </span>
      {right}
    </>
  );
  return onClick ? (
    <button type="button" onClick={onClick} className="press flex w-full items-center gap-3 rounded-[16px] p-2 hover-tint">
      {body}
    </button>
  ) : (
    <div className="flex w-full items-center gap-3 rounded-[16px] p-2">{body}</div>
  );
}

/* ---------------- picker: add or replace an exercise ---------------- */

export function ExercisePicker({
  open,
  onClose,
  onPick,
  title,
  suggestions,
  exclude = [],
  favorites = [],
}: {
  open: boolean;
  onClose: () => void;
  onPick: (ex: Exercise) => void;
  title: string;
  /** shown first (e.g. safe alternatives); "Browse all" reveals the full library */
  suggestions?: Exercise[];
  exclude?: string[];
  favorites?: string[];
}) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<Category | 'all'>('all');
  const [browse, setBrowse] = useState(!suggestions);
  const list = useMemo(
    () =>
      filterExercises(EXERCISES, { query, category, difficulty: 'all', bodyweightOnly: false, favoritesOnly: false, favorites }).filter(
        (e) => !exclude.includes(e.id),
      ),
    [query, category, exclude, favorites],
  );

  return (
    <Sheet open={open} onClose={onClose} title={title} wide>
      {suggestions && !browse ? (
        <div className="space-y-1">
          {suggestions.length ? (
            <>
              <p className="px-1 pb-1 text-[13px] text-ink2">Suitable swaps that respect your equipment and today's check-in:</p>
              {suggestions.map((ex) => (
                <ExerciseLine key={ex.id} ex={ex} onClick={() => onPick(ex)} right={<Repeat2 className="size-5 text-accent" aria-hidden />} />
              ))}
            </>
          ) : (
            <p className="px-1 py-4 text-[15px] text-ink2">No safe alternative fits your equipment and today's check-in. You can skip this exercise instead.</p>
          )}
          <Button variant="ghost" block onClick={() => setBrowse(true)} className="mt-2">
            Browse all exercises
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          <TextInput
            placeholder="Search exercises or muscles"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search exercises"
            suffix={<Search className="size-4" aria-hidden />}
            data-autofocus
          />
          <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5">
            <Chip selected={category === 'all'} onClick={() => setCategory('all')}>
              All
            </Chip>
            {CATEGORIES.map((c) => (
              <Chip key={c} selected={category === c} onClick={() => setCategory(c)} tone={CATEGORY_TONE[c]}>
                {CATEGORY_LABEL[c]}
              </Chip>
            ))}
          </div>
          <div className="space-y-0.5">
            {list.length === 0 && <p className="py-8 text-center text-ink2">No exercises match.</p>}
            {list.map((ex) => (
              <ExerciseLine
                key={ex.id}
                ex={ex}
                onClick={() => onPick(ex)}
                right={
                  <span className="flex items-center gap-2">
                    {favorites.includes(ex.id) && <Star className="size-4 fill-yellow text-yellow" aria-label="Favourite" />}
                    <Plus className="size-5 text-accent" aria-hidden />
                  </span>
                }
              />
            ))}
          </div>
        </div>
      )}
    </Sheet>
  );
}

/* ---------------- editor: one planned exercise ---------------- */

export function PlanItemEditor({
  item,
  units,
  onClose,
  onSave,
  onRemove,
  onReplace,
  onMove,
  canMoveUp,
  canMoveDown,
}: {
  item: PlannedExercise | null;
  units: Units;
  onClose: () => void;
  onSave: (p: PlannedExercise) => void;
  onRemove: () => void;
  onReplace: () => void;
  onMove: (dir: -1 | 1) => void;
  canMoveUp: boolean;
  canMoveDown: boolean;
}) {
  const ex = getExercise(item?.exerciseId);
  const [draft, setDraft] = useState<PlannedExercise | null>(item);
  const [weightText, setWeightText] = useState('');
  const [key, setKey] = useState<string | undefined>();
  if (item && item.key !== key) {
    setKey(item.key);
    setDraft(item);
    setWeightText(item.weight ? String(displayWeight(item.weight, units)) : '');
  }
  if (!item || !ex || !draft) return null;
  const upd = (patch: Partial<PlannedExercise>) => setDraft((d) => (d ? { ...d, ...patch } : d));
  const weightNum = Number(weightText.replace(',', '.'));
  const weightValid = !weightText.trim() || (Number.isFinite(weightNum) && weightNum >= 0 && weightNum <= (units === 'imperial' ? 660 : 300));

  return (
    <Sheet
      open={!!item}
      onClose={onClose}
      title={ex.name}
      footer={
        <Button
          block
          size="lg"
          disabled={!weightValid}
          onClick={() => onSave({ ...draft, weight: ex.loadable && weightText.trim() ? storeWeight(weightNum, units) : undefined })}
          icon={<Check className="size-5" />}
        >
          Done
        </Button>
      }
    >
      <div className="space-y-5">
        <div className="flex items-center justify-between">
          <span className="text-[16px]">Sets</span>
          <Stepper label="sets" value={draft.sets} min={1} max={10} onChange={(v) => upd({ sets: v })} />
        </div>
        {ex.mode === 'reps' ? (
          <div className="flex items-center justify-between">
            <span className="text-[16px]">Reps{ex.perSide ? ' / side' : ''}</span>
            <Stepper label="reps" value={draft.reps ?? ex.defaultReps ?? 10} min={1} max={200} onChange={(v) => upd({ reps: v })} />
          </div>
        ) : (
          <div className="flex items-center justify-between">
            <span className="text-[16px]">Seconds{ex.perSide ? ' / side' : ''}</span>
            <Stepper label="seconds" value={draft.seconds ?? ex.defaultSeconds ?? 30} min={5} max={600} step={5} onChange={(v) => upd({ seconds: v })} />
          </div>
        )}
        <div className="flex items-center justify-between">
          <span className="text-[16px]">Rest after each set</span>
          <Stepper label="rest seconds" value={draft.restSeconds} min={0} max={300} step={5} format={(v) => `${v} s`} onChange={(v) => upd({ restSeconds: v })} />
        </div>
        {ex.loadable && (
          <Field label="Weight (optional)" htmlFor="item-weight" error={weightValid ? undefined : 'Enter a valid weight'}>
            <TextInput id="item-weight" inputMode="decimal" placeholder="Bodyweight / none" value={weightText} onChange={(e) => setWeightText(e.target.value)} suffix={weightUnit(units)} invalid={!weightValid} />
          </Field>
        )}
        <div>
          <p className="mb-1.5 px-1 text-[13px] font-medium text-ink2">Part of workout</p>
          <Segmented
            label="Workout part"
            value={draft.block}
            onChange={(v) => upd({ block: v })}
            options={[
              { value: 'warmup', label: 'Warm-up' },
              { value: 'main', label: 'Main' },
              { value: 'cooldown', label: 'Cool-down' },
            ]}
          />
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Button variant="secondary" onClick={() => onMove(-1)} disabled={!canMoveUp} icon={<ArrowUp className="size-4" />}>
            Up
          </Button>
          <Button variant="secondary" onClick={() => onMove(1)} disabled={!canMoveDown} icon={<ArrowDown className="size-4" />}>
            Down
          </Button>
          <Button variant="secondary" onClick={onReplace} icon={<Repeat2 className="size-4" />}>
            Replace
          </Button>
          <Button variant="danger" onClick={onRemove} icon={<Trash2 className="size-4" />}>
            Remove
          </Button>
        </div>
      </div>
    </Sheet>
  );
}

export function PlanList({
  items,
  units,
  onEdit,
  onReplace,
}: {
  items: PlannedExercise[];
  units: Units;
  onEdit?: (p: PlannedExercise) => void;
  onReplace?: (p: PlannedExercise) => void;
}) {
  const blocks: { key: PlannedExercise['block']; label: string }[] = [
    { key: 'warmup', label: 'Warm-up' },
    { key: 'main', label: 'Workout' },
    { key: 'cooldown', label: 'Cool-down' },
  ];
  return (
    <div className="space-y-4">
      {blocks.map((b) => {
        const list = items.filter((i) => i.block === b.key);
        if (!list.length) return null;
        return (
          <div key={b.key}>
            <p className="mb-1 px-2 text-[13px] font-semibold uppercase tracking-wide text-ink2">
              {b.label} <span className="font-normal normal-case text-ink3">· {list.length}</span>
            </p>
            <ul className="space-y-0.5">
              {list.map((p) => {
                const ex = getExercise(p.exerciseId);
                if (!ex) return null;
                return (
                  <li key={p.key} className="flex items-center gap-1">
                    <div className="min-w-0 flex-1">
                      <ExerciseLine
                        ex={ex}
                        onClick={onEdit ? () => onEdit(p) : undefined}
                        sub={
                          <>
                            {planDose(p, ex, units)}
                            {p.progressNote && <span className="text-accent"> · {p.progressNote}</span>}
                          </>
                        }
                      />
                    </div>
                    {onReplace && (
                      <button
                        type="button"
                        onClick={() => onReplace(p)}
                        className="press grid size-11 shrink-0 place-items-center rounded-full text-ink2 hover-tint"
                        aria-label={`Replace ${ex.name}`}
                        title="Replace"
                      >
                        <Repeat2 className="size-5" />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
      {!items.length && (
        <div className="flex flex-col items-center py-8 text-center text-ink2">
          <Dumbbell className="mb-2 size-8" aria-hidden />
          No exercises yet.
        </div>
      )}
    </div>
  );
}
