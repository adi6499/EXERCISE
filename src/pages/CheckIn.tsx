import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { BedDouble, HeartPulse, Info, Play, Wind } from 'lucide-react';
import { startCalmUrl } from '../lib/calm';
import { CATEGORY_TONE, JOINT_LABEL, MUSCLE_LABEL } from '../data/catalog';
import { JOINTS, MUSCLE_GROUPS, type CheckIn, type CheckInInput, type IllnessSymptom, type PainFlag } from '../data/types';
import { DEFAULT_CHECKIN, SYMPTOM_LABEL, assessRecovery } from '../engine/recovery';
import { saveCheckIn, setDayMark } from '../db/repo';
import { useTodayCheckIn } from '../hooks/data';
import { todayKey } from '../lib/dates';
import { toast } from '../hooks/app';
import { Button, Card, Chip, PageHeader, PageLoading, SectionTitle, Stepper, Toggle, cx } from '../components/ui';
import { DISCLAIMER, MedicalNote, ReadinessRing, RecoveryMessages } from '../components/RecoveryView';

const PAIN_FLAG_LABEL: Record<PainFlag, string> = {
  sharp: 'Sharp or stabbing',
  swelling: 'Swelling or heat',
  injury: 'After a fall or injury',
  numbness: 'Numbness or tingling',
  'rest-pain': 'Hurts at rest or at night',
};

function Scale<T extends number>({ value, onChange, labels, label }: { value: T; onChange: (v: T) => void; labels: string[]; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="grid grid-cols-5 gap-1.5">
      {labels.map((l, i) => {
        const v = (i + 1) as T;
        const on = v === value;
        return (
          <button
            key={l}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(v)}
            className={cx(
              'press flex min-h-[52px] flex-col items-center justify-center rounded-[13px] px-1 text-center text-[12px] font-medium leading-tight transition-colors sm:text-[13px]',
              on ? 'bg-accent text-on-accent' : 'bg-card2 text-ink2',
            )}
          >
            <span className="tabular text-[15px] font-semibold">{i + 1}</span>
            <span className="line-clamp-2">{l}</span>
          </button>
        );
      })}
    </div>
  );
}

function Level4({ value, onChange, label }: { value: 0 | 1 | 2 | 3; onChange: (v: 0 | 1 | 2 | 3) => void; label: string }) {
  const opts = ['None', 'Mild', 'Moderate', 'Severe'];
  return (
    <div role="radiogroup" aria-label={label} className="grid grid-cols-4 gap-1.5">
      {opts.map((o, i) => (
        <button
          key={o}
          type="button"
          role="radio"
          aria-checked={value === i}
          onClick={() => onChange(i as 0 | 1 | 2 | 3)}
          className={cx(
            'press h-11 rounded-[13px] text-[14px] font-medium transition-colors',
            value === i ? (i === 0 ? 'bg-accent text-on-accent' : i === 3 ? 'bg-red text-white' : 'bg-orange text-black') : 'bg-card2 text-ink2',
          )}
        >
          {o}
        </button>
      ))}
    </div>
  );
}

export default function CheckInPage() {
  const existing = useTodayCheckIn();
  const [params] = useSearchParams();
  const then = params.get('then');
  const navigate = useNavigate();
  const [input, setInput] = useState<CheckInInput>(DEFAULT_CHECKIN);
  const [saved, setSaved] = useState<CheckIn | null>(null);
  const [busy, setBusy] = useState(false);
  const [prefilled, setPrefilled] = useState(false);

  useEffect(() => {
    if (existing && !prefilled) {
      const { id: _id, date: _d, createdAt: _c, result: _r, ...rest } = existing;
      setInput({ ...DEFAULT_CHECKIN, ...rest });
      setPrefilled(true);
    }
  }, [existing, prefilled]);

  if (existing === undefined) return <PageLoading />;

  const set = <K extends keyof CheckInInput>(k: K, v: CheckInInput[K]) => setInput((s) => ({ ...s, [k]: v }));
  const toggleIn = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const anyIssue = input.soreness > 0 || input.jointPain > 0 || input.symptoms.length > 0 || input.intensePain;

  async function submit() {
    setBusy(true);
    try {
      const clean: CheckInInput = {
        ...input,
        soreAreas: input.soreness ? input.soreAreas : [],
        painJoints: input.jointPain ? input.painJoints : [],
        painFlags: input.jointPain ? input.painFlags : [],
        persistent: anyIssue ? input.persistent : false,
      };
      const result = assessRecovery(clean);
      const record: Omit<CheckIn, 'id'> = { ...clean, date: todayKey(), createdAt: Date.now(), result };
      const id = await saveCheckIn(record);
      setSaved({ ...record, id });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      toast('Could not save the check-in', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function logRecovery() {
    await setDayMark(todayKey(), 'recovery', saved?.result.blocked ? 'Check-in recommended rest' : 'Chose to recover');
    toast('Recovery day logged — your streak is safe', 'good');
    navigate('/');
  }

  function proceed() {
    if (then === 'start') navigate('/train?autostart=1');
    else if (then?.startsWith('routine-')) navigate(`/routines/${then.slice(8)}?start=1`);
    else navigate('/train');
  }

  /* ---------------- result ---------------- */
  if (saved) {
    const r = saved.result;
    return (
      <div className="mx-auto max-w-2xl">
        <PageHeader title="Your readiness" back={{ to: '/', label: 'Today' }} />
        <Card className="space-y-5">
          <div className="flex items-center gap-4">
            <ReadinessRing result={r} size={92} />
            <div className="min-w-0">
              <p className="text-[13px] font-semibold uppercase tracking-wide text-ink2">Readiness guide</p>
              <h2 className="text-[24px] font-bold leading-tight tracking-tight">{r.headline}</h2>
            </div>
          </div>
          <RecoveryMessages result={r} />
          <MedicalNote show={r.seekMedical} />
          {(r.avoidJoints.length > 0 || r.avoidGroups.length > 0) && !r.blocked && (
            <p className="text-[14px] text-ink2">
              Today's plan leaves out exercises that load{' '}
              {[...r.avoidJoints.map((j) => JOINT_LABEL[j].toLowerCase()), ...r.avoidGroups.map((g) => `sore ${MUSCLE_LABEL[g].toLowerCase()}`)].join(', ')}
              {r.avoidHighImpact ? ', and all jumping' : ''}.
            </p>
          )}
        </Card>
        <div className="mt-4 space-y-2">
          {r.blocked ? (
            <>
              <Button size="lg" block onClick={() => void logRecovery()} icon={<BedDouble className="size-5" />}>
                Log recovery day
              </Button>
              <Button variant="secondary" size="lg" block onClick={() => navigate('/')}>
                Back to Today
              </Button>
            </>
          ) : r.mobilityOnly ? (
            <>
              <Button size="lg" block onClick={proceed} icon={<Play className="size-5 fill-current" />}>
                Start a recovery session
              </Button>
              <Button variant="secondary" size="lg" block onClick={() => void logRecovery()} icon={<BedDouble className="size-5" />}>
                Rest instead — log recovery day
              </Button>
            </>
          ) : (
            <>
              <Button size="lg" block onClick={proceed} icon={<Play className="size-5 fill-current" />}>
                Continue to workout
              </Button>
              <Button variant="secondary" size="lg" block onClick={() => setSaved(null)}>
                Change answers
              </Button>
            </>
          )}
        </div>
        {!saved.symptoms.some((s) => s === 'chest-pain' || s === 'breathless' || s === 'dizziness') && r.status !== 'ready' && (
          <Button variant="ghost" block className="mt-2" icon={<Wind className="size-5" />} onClick={() => navigate(startCalmUrl(r.blocked || r.status === 'rest' ? 'belly' : 'coherent', 3))}>
            Calming breath · 3 min
          </Button>
        )}
        <p className="mt-4 px-2 text-center text-[12px] text-ink3">{DISCLAIMER}</p>
      </div>
    );
  }

  /* ---------------- questions ---------------- */
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Check-in" subtitle={existing ? 'Update today' : 'Before you train'} back={{ to: '/', label: 'Today' }} />
      <div className="space-y-3">
        <Card className="space-y-5">
          <div>
            <SectionTitle className="-mx-1">Energy</SectionTitle>
            <Scale label="Energy" value={input.energy} onChange={(v) => set('energy', v)} labels={['Very low', 'Low', 'OK', 'Good', 'Great']} />
          </div>
          <div>
            <SectionTitle className="-mx-1">Fatigue</SectionTitle>
            <Scale label="Fatigue" value={input.fatigue} onChange={(v) => set('fatigue', v)} labels={['Fresh', 'Normal', 'Tired', 'Very tired', 'Exhausted']} />
          </div>
          <div>
            <SectionTitle className="-mx-1">Sleep last night</SectionTitle>
            <div className="mb-3 flex items-center justify-between gap-3">
              <span className="text-[16px]">Hours</span>
              <Stepper label="sleep hours" value={input.sleepHours} min={0} max={14} step={0.5} format={(v) => `${v} h`} onChange={(v) => set('sleepHours', v)} />
            </div>
            <Scale label="Sleep quality" value={input.sleepQuality} onChange={(v) => set('sleepQuality', v)} labels={['Very poor', 'Poor', 'OK', 'Good', 'Great']} />
          </div>
        </Card>

        <Card className="space-y-4">
          <div>
            <SectionTitle className="-mx-1">Muscle soreness</SectionTitle>
            <p className="-mt-1 mb-2 px-1 text-[13px] text-ink2">Dull, achy muscles 1–3 days after training. Normal — it eases as you warm up.</p>
            <Level4 label="Muscle soreness" value={input.soreness} onChange={(v) => set('soreness', v)} />
          </div>
          {input.soreness > 0 && (
            <div className="animate-enter">
              <p className="mb-2 px-1 text-[13px] font-medium text-ink2">Where?</p>
              <div className="flex flex-wrap gap-2">
                {MUSCLE_GROUPS.map((g) => (
                  <Chip key={g} tone={CATEGORY_TONE[g]} selected={input.soreAreas.includes(g)} onClick={() => set('soreAreas', toggleIn(input.soreAreas, g))}>
                    {MUSCLE_LABEL[g]}
                  </Chip>
                ))}
              </div>
            </div>
          )}
        </Card>

        <Card className="space-y-4">
          <div>
            <SectionTitle className="-mx-1">Joint pain</SectionTitle>
            <p className="-mt-1 mb-2 px-1 text-[13px] text-ink2">Pain in or around a joint (knee, shoulder, back…), often sharper and worse with movement. We never train through it.</p>
            <Level4 label="Joint pain" value={input.jointPain} onChange={(v) => set('jointPain', v)} />
          </div>
          {input.jointPain > 0 && (
            <div className="animate-enter space-y-3">
              <div>
                <p className="mb-2 px-1 text-[13px] font-medium text-ink2">Which joints?</p>
                <div className="flex flex-wrap gap-2">
                  {JOINTS.map((j) => (
                    <Chip key={j} tone="orange" selected={input.painJoints.includes(j)} onClick={() => set('painJoints', toggleIn(input.painJoints, j))}>
                      {JOINT_LABEL[j]}
                    </Chip>
                  ))}
                </div>
              </div>
              <div>
                <p className="mb-2 px-1 text-[13px] font-medium text-ink2">Any of these warning signs?</p>
                <div className="flex flex-wrap gap-2">
                  {(Object.keys(PAIN_FLAG_LABEL) as PainFlag[]).map((p) => (
                    <Chip key={p} tone="red" selected={input.painFlags.includes(p)} onClick={() => set('painFlags', toggleIn(input.painFlags, p))}>
                      {PAIN_FLAG_LABEL[p]}
                    </Chip>
                  ))}
                </div>
              </div>
            </div>
          )}
        </Card>

        <Card className="space-y-4">
          <div>
            <SectionTitle className="-mx-1">Feeling unwell?</SectionTitle>
            <div className="flex flex-wrap gap-2">
              <Chip selected={input.symptoms.length === 0} onClick={() => set('symptoms', [])}>
                No symptoms
              </Chip>
              {(Object.keys(SYMPTOM_LABEL) as IllnessSymptom[]).map((s) => (
                <Chip key={s} tone={s === 'head-cold' ? 'orange' : 'red'} selected={input.symptoms.includes(s)} onClick={() => set('symptoms', toggleIn(input.symptoms, s))}>
                  {SYMPTOM_LABEL[s]}
                </Chip>
              ))}
            </div>
          </div>
          <div className="divide-y divide-line">
            <Toggle checked={input.intensePain} onChange={(v) => set('intensePain', v)} label="Unexplained intense pain anywhere" description="Pain with no clear cause, or strong enough to stop you." />
            {anyIssue && (
              <Toggle checked={input.persistent} onChange={(v) => set('persistent', v)} label="Lasting more than 3 days or getting worse" />
            )}
          </div>
        </Card>

        <div className="flex gap-2.5 px-2 text-[12px] text-ink3">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p>{DISCLAIMER}</p>
        </div>

        <div className="sticky bottom-[calc(4.6rem+env(safe-area-inset-bottom))] z-10 pt-1 md:bottom-4">
          <Button size="lg" block onClick={() => void submit()} loading={busy} icon={<HeartPulse className="size-5" />} className="shadow-lg">
            See my readiness
          </Button>
        </div>
      </div>
    </div>
  );
}
