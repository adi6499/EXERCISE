import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, Bell, CloudRain, Flame, Hand, Headphones, Heart, Moon, PenLine, Play, Sparkles, Trash2, Waves, Wind, AudioLines } from 'lucide-react';
import { SOUNDS } from '../data/sounds';
import { primeAudio } from '../lib/device';
import { CONTEXTS, FEELINGS, GRATITUDE_PROMPTS, MOODS, PROGRAMS, TECHNIQUES, getProgram, getTechnique, stepsSeconds, suggestTechnique, type BreathTechnique } from '../data/mind';
import type { MoodValue } from '../data/types';
import { averageMood, averageMoodLift, calmStreak, cycleSeconds, mindfulMinutes, mindfulMinutesByDay, topFeelings } from '../engine/mind';
import { deleteJournal, deleteMood, saveJournal, saveMood, updateSettings } from '../db/repo';
import { useGoals, useJournal, useMindSessions, useMoods, useSettings } from '../hooks/data';
import { canSpeak } from '../lib/device';
import { startCalmUrl } from '../lib/calm';
import { formatLong, formatTime, relativeDay, todayKey, weekdayShort } from '../lib/dates';
import { toast } from '../hooks/app';
import { Badge, Button, Card, Chip, EmptyState, Field, Group, PageHeader, PageLoading, Row, SectionHeader, Segmented, Sheet, TextInput, TONE_VAR, ToggleRow, cx, type Tone } from '../components/ui';
import { MoodPicker, moodLabel } from '../components/MoodPicker';

const PROGRAM_ICON: Record<string, React.ReactNode> = {
  meditate: <Bell />,
  'body-scan': <Waves />,
  pmr: <Hand />,
  grounding: <Sparkles />,
  'wind-down': <Moon />,
};

function startCalm(navigate: ReturnType<typeof useNavigate>, id: string, minutes?: number, extra: Record<string, string | number | undefined> = {}) {
  navigate(startCalmUrl(id, minutes, extra)); // unlocks audio inside the tap (iPhone)
}

/** Tiny static breathing glyph in a technique's colour. */
function BreathDot({ tone, size = 44 }: { tone: Tone; size?: number }) {
  const c = TONE_VAR[tone];
  return (
    <span className="relative grid shrink-0 place-items-center rounded-full" style={{ width: size, height: size, background: `color-mix(in srgb, ${c} 20%, transparent)` }} aria-hidden>
      <span className="absolute rounded-full" style={{ inset: size * 0.16, background: `color-mix(in srgb, ${c} 40%, transparent)` }} />
      <span className="absolute rounded-full" style={{ inset: size * 0.32, background: c }} />
    </span>
  );
}

/* ================================================================ */

export default function Mind() {
  const sessions = useMindSessions();
  const moods = useMoods();
  const journal = useJournal();
  const goals = useGoals();
  const navigate = useNavigate();
  const [moodSheet, setMoodSheet] = useState<MoodValue | null>(null);
  const [gratitudeOpen, setGratitudeOpen] = useState(false);
  const today = todayKey();

  const stats = useMemo(() => {
    if (!sessions || !moods) return null;
    return {
      today: mindfulMinutes(sessions, today),
      week: mindfulMinutesByDay(sessions, 7, today),
      streak: calmStreak(sessions, today),
      lift: averageMoodLift(sessions),
      avgMood: averageMood(moods, 7, today),
      top: topFeelings(moods, 30, today),
    };
  }, [sessions, moods, today]);

  if (!sessions || !moods || !journal || !goals || !stats) return <PageLoading />;

  const suggested = suggestTechnique(new Date().getHours(), moods[0]?.date === today ? moods[0].mood : undefined);
  const goal = goals.mindfulMinutes ?? 5;
  const weekMax = Math.max(goal, ...stats.week.map((d) => d.minutes));
  const todayGratitude = journal.find((j) => j.date === today && j.kind === 'gratitude');
  const todayMoods = moods.filter((m) => m.date === today);

  return (
    <div>
      <PageHeader title="Mind" subtitle={formatLong(today)} />

      <div className="grid gap-x-4 gap-y-6 lg:grid-cols-2">
        {/* ---------- calm sounds ---------- */}
        <section className="lg:col-span-2">
          <SectionHeader>Quiet a Busy Mind</SectionHeader>
          <div className="grid gap-3 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
            <button
              type="button"
              onClick={() => {
                primeAudio();
                navigate('/sound/drift');
              }}
              className="press-card flex items-center gap-4 rounded-[18px] bg-card p-4 text-left"
            >
              <span className="relative grid size-[76px] shrink-0 place-items-center rounded-full bg-purple-soft">
                <AudioLines className="size-8 text-purple" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="t-headline block text-purple">For overthinking</span>
                <span className="t-title2 block">Slow Drift</span>
                <span className="t-foot block text-ink2">Calming music built on the "Weightless" study: a pulse that slows from 60 to 50 beats a minute, no tune to follow.</span>
              </span>
              <span className="grid size-11 shrink-0 place-items-center rounded-full bg-accent text-on-accent">
                <Play className="ml-0.5 size-5 fill-current" aria-hidden />
              </span>
            </button>
            <Group className="mb-0">
              {SOUNDS.filter((s) => s.id !== 'drift').map((s) => (
                <Row
                  key={s.id}
                  icon={s.id === 'ocean' ? <Waves /> : s.id === 'rain' ? <CloudRain /> : s.id === 'theta' ? <Headphones /> : <AudioLines />}
                  tone={s.tone}
                  label={s.name}
                  sub={s.tagline}
                  onClick={() => {
                    primeAudio();
                    navigate(`/sound/${s.id}`);
                  }}
                />
              ))}
            </Group>
          </div>
        </section>

        {/* ---------- suggested breath ---------- */}
        <section>
          <SectionHeader>Breathe</SectionHeader>
          <Card>
            <div className="flex items-center gap-4">
              <BreathDot tone={suggested.tone} size={64} />
              <div className="min-w-0 flex-1">
                <p className="t-headline" style={{ color: TONE_VAR[suggested.tone] }}>
                  Suggested now
                </p>
                <p className="t-title2">{suggested.name}</p>
                <p className="t-sub text-ink2">
                  {suggested.purpose} · {suggested.defaultMinutes} min
                </p>
              </div>
            </div>
            <Button size="lg" block className="mt-4" icon={<Play className="size-5 fill-current" />} onClick={() => startCalm(navigate, suggested.id, suggested.defaultMinutes)}>
              Start
            </Button>
            <button type="button" onClick={() => navigate(`/mind/${suggested.id}`)} className="press t-sub mx-auto mt-2 flex h-9 items-center px-3 text-accent">
              About this technique
            </button>
          </Card>
        </section>

        {/* ---------- today ---------- */}
        <section>
          <SectionHeader>Today</SectionHeader>
          <Card>
            <div className="flex items-center gap-4">
              <div className="relative grid size-[68px] shrink-0 place-items-center">
                <svg viewBox="0 0 68 68" className="absolute inset-0 -rotate-90" aria-hidden>
                  <circle cx="34" cy="34" r="29" fill="none" stroke="var(--teal)" strokeOpacity="0.2" strokeWidth="9" />
                  <circle
                    cx="34"
                    cy="34"
                    r="29"
                    fill="none"
                    stroke="var(--teal)"
                    strokeWidth="9"
                    strokeLinecap="round"
                    strokeDasharray={2 * Math.PI * 29}
                    strokeDashoffset={2 * Math.PI * 29 * (1 - Math.min(1, stats.today / Math.max(1, goal)))}
                    style={{ transition: 'stroke-dashoffset 1s cubic-bezier(0.32,0.72,0,1)' }}
                  />
                </svg>
                <Wind className="size-6 text-teal" aria-hidden />
              </div>
              <div className="min-w-0 flex-1">
                <p className="t-foot font-semibold">Mindful minutes</p>
                <p className="tabular text-[24px] font-semibold leading-tight text-teal">
                  {stats.today}
                  <span className="text-[17px]">/{goal} MIN</span>
                </p>
                <p className="t-foot flex items-center gap-1 text-ink2">
                  <Flame className="size-3.5 text-orange" aria-hidden />
                  {stats.streak} day{stats.streak === 1 ? '' : 's'} in a row
                </p>
              </div>
            </div>
            <div className="mt-4 flex h-[60px] items-end justify-between gap-1.5" aria-label="Mindful minutes this week">
              {stats.week.map((d) => (
                <div key={d.date} className="flex flex-1 flex-col items-center gap-1">
                  <div className="flex h-10 w-full max-w-[18px] items-end overflow-hidden rounded-[5px] bg-card2">
                    <div className={cx('w-full rounded-[5px] transition-[height] duration-700', d.minutes > 0 && 'bg-teal')} style={{ height: `${Math.max(d.minutes ? 14 : 0, (d.minutes / weekMax) * 100)}%` }} title={`${d.minutes} min`} />
                  </div>
                  <span className={cx('text-[11px] font-semibold', d.date === today ? 'text-ink' : 'text-ink3')}>{weekdayShort(d.date)}</span>
                </div>
              ))}
            </div>
          </Card>
        </section>

        {/* ---------- techniques ---------- */}
        <section className="lg:col-span-2">
          <SectionHeader>Breathing Techniques</SectionHeader>
          <div className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 sm:-mx-6 sm:px-6 lg:mx-0 lg:grid lg:grid-cols-4 lg:overflow-visible lg:px-0">
            {TECHNIQUES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => navigate(`/mind/${t.id}`)}
                className="press-card flex w-[168px] shrink-0 snap-start flex-col rounded-[18px] bg-card p-4 text-left lg:w-auto"
              >
                <BreathDot tone={t.tone} />
                <p className="t-headline mt-3">{t.name}</p>
                <p className="t-foot text-ink2">{t.purpose}</p>
                <p className="t-cap tabular mt-auto pt-3 font-semibold" style={{ color: TONE_VAR[t.tone] }}>
                  {t.rhythm}
                </p>
              </button>
            ))}
          </div>
        </section>

        {/* ---------- relax & reset ---------- */}
        <section>
          <SectionHeader>Relax & Reset</SectionHeader>
          <Group className="mb-0">
            {PROGRAMS.map((p) => (
              <Row
                key={p.id}
                icon={PROGRAM_ICON[p.id]}
                tone={p.tone}
                label={p.title}
                sub={`${p.purpose}${p.steps ? ` · ${Math.round((stepsSeconds(p.steps) + (p.breathFirst ? p.breathFirst.minutes * 60 : 0)) / 60)} min` : ''}`}
                to={`/mind/${p.id}`}
              />
            ))}
          </Group>
        </section>

        {/* ---------- state of mind ---------- */}
        <section>
          <SectionHeader>State of Mind</SectionHeader>
          <Card>
            <p className="t-headline mb-3">How are you feeling right now?</p>
            <MoodPicker value={undefined} onChange={(v) => setMoodSheet(v)} />
            {todayMoods.length > 0 && (
              <ul className="mt-2 space-y-1 border-t border-sep pt-3">
                {todayMoods.slice(0, 3).map((m) => (
                  <li key={m.id} className="t-sub flex items-center gap-2">
                    <span className="size-2.5 shrink-0 rounded-full" style={{ background: TONE_VAR[MOODS[m.mood - 1].tone] }} aria-hidden />
                    <span className="min-w-0 flex-1 truncate">
                      {moodLabel(m.mood)}
                      {m.feelings.length ? <span className="text-ink2"> · {m.feelings.slice(0, 3).join(', ')}</span> : null}
                    </span>
                    <span className="t-foot shrink-0 text-ink3">{formatTime(m.createdAt)}</span>
                    <button type="button" aria-label="Delete mood entry" onClick={() => m.id != null && void deleteMood(m.id)} className="press grid size-8 place-items-center rounded-full text-ink3">
                      <Trash2 className="size-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </section>

        {/* ---------- gratitude ---------- */}
        <section>
          <SectionHeader>Gratitude</SectionHeader>
          <Card>
            {todayGratitude ? (
              <>
                <p className="t-headline flex items-center gap-1.5 text-pink">
                  <Heart className="size-[18px] fill-current" aria-hidden /> Today's good things
                </p>
                <ul className="mt-2 space-y-1.5">
                  {todayGratitude.items.map((it, i) => (
                    <li key={i} className="t-callout flex gap-2">
                      <span className="tabular text-ink3">{i + 1}.</span>
                      {it}
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <>
                <p className="t-headline">Three good things</p>
                <p className="t-sub mt-0.5 text-ink2">Noticing small good moments, most days, is one of the simplest ways to lift your mood over time.</p>
              </>
            )}
            <Button variant="tinted" className="mt-3" icon={<PenLine className="size-4" />} onClick={() => setGratitudeOpen(true)}>
              {todayGratitude ? 'Add more' : 'Write today'}
            </Button>
            {journal.filter((j) => j.date !== today).length > 0 && (
              <ul className="mt-4 space-y-2 border-t border-sep pt-3">
                {journal
                  .filter((j) => j.date !== today)
                  .slice(0, 4)
                  .map((j) => (
                    <li key={j.id} className="flex items-start gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="t-foot font-semibold text-ink2">{relativeDay(j.date, today)}</p>
                        <p className="t-sub line-clamp-2">{j.items.join(' · ')}</p>
                      </div>
                      <button type="button" aria-label="Delete entry" onClick={() => j.id != null && void deleteJournal(j.id)} className="press grid size-8 shrink-0 place-items-center rounded-full text-ink3">
                        <Trash2 className="size-4" />
                      </button>
                    </li>
                  ))}
              </ul>
            )}
          </Card>
        </section>

        {/* ---------- insights ---------- */}
        <section>
          <SectionHeader>Insights</SectionHeader>
          <Card>
            {sessions.length === 0 && moods.length === 0 ? (
              <EmptyState icon={<Sparkles className="size-6" />} title="Insights appear as you practise" text="Do a few breathing sessions and log how you feel — patterns show up here." className="py-6" />
            ) : (
              <dl className="grid grid-cols-2 gap-4">
                <div>
                  <dt className="t-foot text-ink2">Sessions</dt>
                  <dd className="tabular text-[24px] font-semibold">{sessions.length}</dd>
                </div>
                <div>
                  <dt className="t-foot text-ink2">Total mindful time</dt>
                  <dd className="tabular text-[24px] font-semibold">
                    {Math.round(sessions.reduce((a, s) => a + s.durationSec, 0) / 60)}
                    <span className="t-sub ml-1 text-ink2">min</span>
                  </dd>
                </div>
                <div>
                  <dt className="t-foot text-ink2">Feeling after sessions</dt>
                  <dd className="tabular text-[24px] font-semibold text-accent">
                    {stats.lift ? `${stats.lift.lift > 0 ? '+' : ''}${stats.lift.lift}` : '—'}
                    {stats.lift && <span className="t-foot ml-1 font-normal text-ink2">points ({stats.lift.count})</span>}
                  </dd>
                </div>
                <div>
                  <dt className="t-foot text-ink2">Average mood · 7 days</dt>
                  <dd className="t-callout mt-1 font-semibold">{stats.avgMood ? moodLabel(Math.round(stats.avgMood) as MoodValue) : '—'}</dd>
                </div>
                {stats.top.length > 0 && (
                  <div className="col-span-2">
                    <dt className="t-foot mb-1.5 text-ink2">Most-felt this month</dt>
                    <dd className="flex flex-wrap gap-1.5">
                      {stats.top.map((f) => (
                        <Badge key={f.feeling} tone="teal">
                          {f.feeling} · {f.count}
                        </Badge>
                      ))}
                    </dd>
                  </div>
                )}
              </dl>
            )}
          </Card>
        </section>
      </div>

      <p className="t-cap mx-auto mt-8 max-w-lg px-6 text-center text-ink3">
        These exercises support everyday calm and wellbeing. They are not a treatment for anxiety, depression or other conditions. If you are struggling, please talk to a doctor or someone you trust — and in a crisis, contact your local emergency number.
      </p>

      <MoodSheet initial={moodSheet} onClose={() => setMoodSheet(null)} />
      <GratitudeSheet open={gratitudeOpen} onClose={() => setGratitudeOpen(false)} />
    </div>
  );
}

/* ---------------- mood log ---------------- */
function MoodSheet({ initial, onClose }: { initial: MoodValue | null; onClose: () => void }) {
  const [mood, setMood] = useState<MoodValue | undefined>();
  const [feelings, setFeelings] = useState<string[]>([]);
  const [contexts, setContexts] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [key, setKey] = useState<MoodValue | null>(null);
  if (initial !== key) {
    setKey(initial);
    if (initial) {
      setMood(initial);
      setFeelings([]);
      setContexts([]);
      setNote('');
    }
  }
  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const save = async () => {
    if (!mood) return;
    await saveMood({ date: todayKey(), createdAt: Date.now(), mood, feelings, contexts, note: note.trim() || undefined });
    toast('Mood logged', 'good');
    onClose();
  };
  return (
    <Sheet open={initial !== null} onClose={onClose} title="State of mind" footer={<Button block size="lg" onClick={() => void save()}>Save</Button>}>
      <div className="space-y-5">
        <MoodPicker value={mood} onChange={setMood} />
        <div>
          <p className="t-foot mb-2 px-1 font-medium text-ink2">What best describes it?</p>
          <div className="flex flex-wrap gap-2">
            {FEELINGS.map((f) => (
              <Chip key={f} tone="teal" selected={feelings.includes(f)} onClick={() => setFeelings(toggle(feelings, f))}>
                {f}
              </Chip>
            ))}
          </div>
        </div>
        <div>
          <p className="t-foot mb-2 px-1 font-medium text-ink2">What's having the biggest impact?</p>
          <div className="flex flex-wrap gap-2">
            {CONTEXTS.map((c) => (
              <Chip key={c} tone="purple" selected={contexts.includes(c)} onClick={() => setContexts(toggle(contexts, c))}>
                {c}
              </Chip>
            ))}
          </div>
        </div>
        <Field label="Note (optional)" htmlFor="mood-note">
          <TextInput id="mood-note" value={note} maxLength={500} placeholder="Anything on your mind?" onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
    </Sheet>
  );
}

/* ---------------- gratitude ---------------- */
function GratitudeSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [items, setItems] = useState(['', '', '']);
  const prompts = useMemo(() => {
    const start = new Date().getDate() % GRATITUDE_PROMPTS.length;
    return [0, 1, 2].map((i) => GRATITUDE_PROMPTS[(start + i) % GRATITUDE_PROMPTS.length]);
  }, []);
  const save = async () => {
    const list = items.map((s) => s.trim()).filter(Boolean);
    if (!list.length) {
      toast('Write at least one good thing', 'error');
      return;
    }
    await saveJournal({ date: todayKey(), createdAt: Date.now(), kind: 'gratitude', items: list.map((s) => s.slice(0, 500)) });
    setItems(['', '', '']);
    toast('Saved — nice one', 'good');
    onClose();
  };
  return (
    <Sheet open={open} onClose={onClose} title="Three good things" footer={<Button block size="lg" onClick={() => void save()}>Save</Button>}>
      <div className="space-y-4">
        <p className="t-sub text-ink2">Big or small — a warm drink, a kind word, a good walk. Take a moment to really picture each one.</p>
        {items.map((v, i) => (
          <Field key={i} label={`${i + 1}. ${prompts[i]}`} htmlFor={`grat-${i}`}>
            <TextInput id={`grat-${i}`} value={v} maxLength={300} placeholder="Something good…" onChange={(e) => setItems((s) => s.map((x, j) => (j === i ? e.target.value : x)))} data-autofocus={i === 0 || undefined} />
          </Field>
        ))}
      </div>
    </Sheet>
  );
}

/* ================================================================ */
/* Start screen for a technique or program                          */
/* ================================================================ */

export function MindStart() {
  const { id = '' } = useParams();
  const tech = getTechnique(id);
  const program = getProgram(id);
  const settings = useSettings();
  const navigate = useNavigate();
  const [minutes, setMinutes] = useState<number>(tech?.defaultMinutes ?? program?.defaultMinutes ?? 5);
  const [bellEvery, setBellEvery] = useState(0);
  const [mood, setMood] = useState<MoodValue | undefined>();

  if (!settings) return <PageLoading />;
  if (!tech && !program)
    return (
      <div>
        <PageHeader title="Mind" back={{ to: '/mind', label: 'Mind' }} />
        <Card>
          <EmptyState icon={<Wind className="size-6" />} title="Not found" action={<Button onClick={() => navigate('/mind')}>Back to Mind</Button>} />
        </Card>
      </div>
    );

  const title = tech?.name ?? program!.title;
  const tone = tech?.tone ?? program!.tone;
  const about = tech?.about ?? program!.about;
  const choices = tech?.minutes ?? program?.minutes;
  const fixed = program?.steps ? Math.round((stepsSeconds(program.steps) + (program.breathFirst ? program.breathFirst.minutes * 60 : 0)) / 60) : undefined;

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={title} subtitle={tech?.purpose ?? program!.purpose} back={{ to: '/mind', label: 'Mind' }} />
      <div className="space-y-6">
        <Card className="flex flex-col items-center py-6 text-center">
          <BreathDot tone={tone} size={96} />
          {tech && <Rhythm tech={tech} />}
          {fixed && <p className="t-callout mt-4 text-ink2">About {fixed} minutes, guided step by step</p>}
          {program?.kind === 'grounding' && <p className="t-callout mt-4 text-ink2">At your own pace — usually 2 to 4 minutes</p>}
        </Card>

        {choices && (
          <Group header="Length" className="mb-0">
            <div className="p-3">
              <Segmented label="Minutes" value={minutes} onChange={setMinutes} options={choices.map((m) => ({ value: m, label: `${m} min` }))} />
            </div>
          </Group>
        )}
        {program?.kind === 'meditation' && (
          <Group header="Interval bell" className="mb-0">
            <div className="p-3">
              <Segmented label="Interval bell" value={bellEvery} onChange={setBellEvery} options={[0, 1, 2, 5].map((m) => ({ value: m, label: m ? `Every ${m} min` : 'Off' }))} size="sm" />
            </div>
          </Group>
        )}

        <Group header="Guidance" className="mb-0">
          <ToggleRow icon={<Bell />} tone="orange" label="Soft Sounds" sub={tech ? 'Rising tone in, falling tone out' : 'Gentle bells'} checked={settings.sound} onChange={(v) => void updateSettings({ sound: v })} />
          {canSpeak() && <ToggleRow icon={<Waves />} tone="purple" label="Voice Guidance" sub="Spoken cues — close your eyes and follow" checked={!!settings.voice} onChange={(v) => void updateSettings({ voice: v })} />}
          <ToggleRow icon={<Hand />} tone="blue" label="Vibration" sub="A gentle tap at each change (Android)" checked={settings.vibration} onChange={(v) => void updateSettings({ vibration: v })} />
        </Group>

        <Card>
          <p className="t-headline mb-3">How do you feel right now? <span className="t-foot font-normal text-ink2">(optional)</span></p>
          <MoodPicker value={mood} onChange={setMood} />
        </Card>

        <Card>
          <p className="t-headline mb-1">About</p>
          <p className="t-callout text-ink2">{about}</p>
          {tech && (
            <>
              <p className="t-headline mb-2 mt-4">How to</p>
              <ol className="space-y-2">
                {tech.howTo.map((s, i) => (
                  <li key={i} className="t-callout flex gap-3">
                    <span className="tabular mt-0.5 grid size-6 shrink-0 place-items-center rounded-full text-[13px] font-semibold text-white" style={{ background: TONE_VAR[tone] }}>
                      {i + 1}
                    </span>
                    {s}
                  </li>
                ))}
              </ol>
            </>
          )}
        </Card>

        <div className="flex gap-2.5 rounded-[18px] bg-orange-soft p-4">
          <AlertTriangle className="mt-0.5 size-[18px] shrink-0 text-orange" aria-hidden />
          <p className="t-sub">
            {tech?.caution ? `${tech.caution} ` : ''}Breathe gently and never force it. Stop and breathe normally if you feel dizzy, light-headed or uncomfortable.
          </p>
        </div>

        <div className="sticky bottom-[calc(4.6rem+env(safe-area-inset-bottom))] z-10 pb-2 md:bottom-4">
          <Button
            size="lg"
            block
            className="shadow-lg"
            icon={<Play className="size-5 fill-current" />}
            onClick={() => startCalm(navigate, id, choices ? minutes : undefined, { mood, interval: program?.kind === 'meditation' ? bellEvery : undefined })}
          >
            Start{choices ? ` · ${minutes} min` : ''}
          </Button>
        </div>
      </div>
    </div>
  );
}

function Rhythm({ tech }: { tech: BreathTechnique }) {
  const per = cycleSeconds(tech);
  return (
    <>
      <div className="mt-5 flex flex-wrap justify-center gap-1.5">
        {tech.phases.map((p, i) => (
          <span
            key={i}
            className="t-foot tabular rounded-full px-3 py-1 font-semibold"
            style={{
              background: p.type === 'hold' || p.type === 'rest' ? 'var(--card-2)' : `color-mix(in srgb, ${TONE_VAR[tech.tone]} 18%, transparent)`,
              color: p.type === 'hold' || p.type === 'rest' ? 'var(--ink-2)' : TONE_VAR[tech.tone],
            }}
          >
            {p.label} {p.seconds}s
          </span>
        ))}
      </div>
      <p className="t-foot mt-3 text-ink2">
        {Math.round((60 / per) * 10) / 10} breaths a minute
      </p>
    </>
  );
}

