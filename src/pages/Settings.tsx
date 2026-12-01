import { useEffect, useRef, useState } from 'react';
import {
  BellRing,
  CloudOff,
  Download,
  FileJson,
  FileSpreadsheet,
  Moon,
  Ruler,
  Share,
  Smartphone,
  Sun,
  SunMoon,
  Target,
  Timer,
  Upload,
  User,
  Vibrate,
  Volume2,
  Wind,
  MessageCircle,
} from 'lucide-react';
import { db } from '../db/db';
import { clearAllData, updateSettings } from '../db/repo';
import { buildBackup, metricsCsv, parseBackupText, restoreBackup, sessionsCsv, type ValidationResult } from '../engine/backup';
import { useSettings } from '../hooks/data';
import { applyUpdate, promptInstall, toast, useOnline, usePwa } from '../hooks/app';
import { canSpeak, downloadFile, isIOS, isStandalone, readFileText } from '../lib/device';
import { todayKey } from '../lib/dates';
import type { ThemePref, Units } from '../data/types';
import { Button, ConfirmDialog, Field, Group, IconTile, PageHeader, PageLoading, Row, Sheet, Stepper, TextInput, ToggleRow } from '../components/ui';

const COUNT_LABEL: Record<keyof NonNullable<ValidationResult['data']>, string> = {
  settings: 'settings',
  goals: 'goals',
  bodyMetrics: 'body entries',
  activity: 'step / skipping days',
  checkIns: 'check-ins',
  sessions: 'workouts',
  routines: 'routines',
  dayLogs: 'calendar marks',
  mindSessions: 'calm sessions',
  moods: 'mood check-ins',
  journal: 'gratitude notes',
};

export default function SettingsPage() {
  const settings = useSettings();
  const pwa = usePwa();
  const online = useOnline();
  const fileRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState('');
  const [restore, setRestore] = useState<ValidationResult | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);
  const [clearText, setClearText] = useState('');
  const [busy, setBusy] = useState(false);
  const [storage, setStorage] = useState<string>('');

  useEffect(() => {
    if (settings) setName(settings.name);
  }, [settings?.name]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    (async () => {
      try {
        const persisted = await navigator.storage?.persisted?.();
        const est = await navigator.storage?.estimate?.();
        const mb = est?.usage != null ? `${(est.usage / 1024 / 1024).toFixed(1)} MB used` : '';
        setStorage([mb, persisted ? 'protected from automatic clean-up' : ''].filter(Boolean).join(' · '));
      } catch {
        /* not supported */
      }
    })();
  }, []);

  if (!settings) return <PageLoading />;

  async function exportJson() {
    try {
      const backup = await buildBackup(db);
      downloadFile(`fitmate-backup-${todayKey()}.json`, JSON.stringify(backup, null, 2));
      toast('Backup downloaded', 'good');
    } catch {
      toast('Could not create the backup', 'error');
    }
  }

  async function exportCsv(kind: 'body' | 'workouts') {
    if (kind === 'body') {
      const [m, a] = await Promise.all([db.bodyMetrics.toArray(), db.activity.toArray()]);
      downloadFile(`fitmate-body-activity-${todayKey()}.csv`, metricsCsv(m, a), 'text/csv;charset=utf-8');
    } else {
      downloadFile(`fitmate-workouts-${todayKey()}.csv`, sessionsCsv(await db.sessions.toArray()), 'text/csv;charset=utf-8');
    }
    toast('CSV downloaded', 'good');
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) {
      setRestore({ ok: false, error: 'That file is too large to be a FitMate backup.', counts: {} as ValidationResult['counts'], skipped: 0 });
      return;
    }
    try {
      setRestore(parseBackupText(await readFileText(file)));
    } catch {
      setRestore({ ok: false, error: 'The file could not be read.', counts: {} as ValidationResult['counts'], skipped: 0 });
    }
    if (fileRef.current) fileRef.current.value = '';
  }

  async function doRestore() {
    if (!restore?.data) return;
    setRestoring(true);
    try {
      await restoreBackup(db, restore.data);
      toast('Backup restored', 'good');
      setRestore(null);
    } catch {
      toast('Restore failed — your data was not changed', 'error');
    } finally {
      setRestoring(false);
    }
  }

  const ios = isIOS();
  const installed = isStandalone();
  const saveName = () => {
    if (name.trim() !== settings.name) void updateSettings({ name: name.trim() }).then(() => toast('Saved', 'good'));
  };
  const themes: { v: ThemePref; label: string; icon: React.ReactNode }[] = [
    { v: 'dark', label: 'Dark', icon: <Moon /> },
    { v: 'light', label: 'Light', icon: <Sun /> },
    { v: 'system', label: 'Automatic', icon: <SunMoon /> },
  ];
  const units: { v: Units; label: string; sub: string }[] = [
    { v: 'metric', label: 'Metric', sub: 'Kilograms and centimetres' },
    { v: 'imperial', label: 'Imperial', sub: 'Pounds and inches' },
  ];

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Settings" back={{ to: '/', label: 'Today' }} />

      {/* profile card, like the Apple ID row */}
      <Group>
        <div className="flex items-center gap-3.5 px-4 py-3">
          <span className="grid size-[58px] shrink-0 place-items-center rounded-full bg-[#8e8e93] text-[24px] font-semibold text-white" aria-hidden>
            {settings.name ? settings.name.slice(0, 1).toUpperCase() : <User className="size-7" />}
          </span>
          <div className="min-w-0 flex-1">
            <label htmlFor="set-name" className="sr-only">
              First name
            </label>
            <input
              id="set-name"
              value={name}
              maxLength={40}
              autoComplete="given-name"
              placeholder="Your first name"
              onChange={(e) => setName(e.target.value)}
              onBlur={saveName}
              onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
              className="t-title3 w-full bg-transparent outline-none placeholder:text-ink3"
            />
            <p className="t-foot text-ink2">Used only for your greeting, on this device</p>
          </div>
        </div>
      </Group>

      <Group header="Appearance">
        {themes.map((t) => (
          <Row key={t.v} icon={t.icon} tone={t.v === 'dark' ? 'blue' : t.v === 'light' ? 'orange' : 'purple'} label={t.label} checked={settings.theme === t.v} onClick={() => void updateSettings({ theme: t.v })} />
        ))}
      </Group>

      <Group header="Units">
        {units.map((u) => (
          <Row key={u.v} icon={<Ruler />} tone="teal" label={u.label} sub={u.sub} checked={settings.units === u.v} onClick={() => void updateSettings({ units: u.v })} />
        ))}
      </Group>

      <Group header="Workouts" footer="Sounds and vibration mark the end of rests and timers. Vibration works on Android phones.">
        <ToggleRow icon={<Volume2 />} tone="pink" label="Sounds" checked={settings.sound} onChange={(v) => void updateSettings({ sound: v })} />
        <ToggleRow icon={<Vibrate />} tone="purple" label="Vibration" checked={settings.vibration} onChange={(v) => void updateSettings({ vibration: v })} />
        <ToggleRow icon={<Smartphone />} tone="blue" label="Keep Screen On" checked={settings.keepAwake} onChange={(v) => void updateSettings({ keepAwake: v })} />
        <Row
          icon={<Timer />}
          tone="orange"
          label="Default Rest"
          right={<Stepper label="default rest" value={settings.restSeconds} min={10} max={180} step={5} format={(v) => `${v} s`} onChange={(v) => void updateSettings({ restSeconds: v })} />}
        />
        <Row icon={<Target />} tone="accent" label="Goals" to="/goals" />
      </Group>

      <Group header="Mind" footer="Voice guidance uses your device's built-in voice and works offline on most phones.">
        {canSpeak() && <ToggleRow icon={<MessageCircle />} tone="purple" label="Voice Guidance" checked={!!settings.voice} onChange={(v) => void updateSettings({ voice: v })} />}
        <Row icon={<Wind />} tone="teal" label="Breathing & Relaxation" to="/mind" />
      </Group>

      <Group
        header="App"
        footer={
          installed
            ? 'FitMate is installed and opens like an app.'
            : ios
              ? 'On iPhone or iPad: tap Share, then “Add to Home Screen”.'
              : 'Install FitMate for one-tap access and full-screen workouts.'
        }
      >
        {pwa.canInstall && !installed ? (
          <Row icon={<Download />} tone="blue" label="Install FitMate" action onClick={() => void promptInstall()} />
        ) : (
          <Row icon={ios ? <Share /> : <Download />} tone="blue" label="Install" value={installed ? 'Installed' : ios ? 'Share › Add to Home Screen' : 'Browser menu'} />
        )}
        <Row
          icon={<CloudOff />}
          tone="gray"
          label="Offline"
          value={!online ? 'Offline now' : pwa.offlineReady ? 'Ready' : import.meta.env.DEV ? 'In built app' : 'Preparing…'}
        />
        {pwa.needRefresh && <Row icon={<BellRing />} tone="red" label="Update to the new version" action onClick={applyUpdate} />}
      </Group>

      <Group header="Your data" footer={`Everything is stored only on this device${storage ? ` (${storage})` : ''}. Download a backup regularly — and before clearing browser data or changing phones.`}>
        <Row icon={<FileJson />} tone="accent" label="Download Backup" action onClick={() => void exportJson()} />
        <Row icon={<Upload />} tone="blue" label="Restore from Backup" action onClick={() => fileRef.current?.click()} />
        <Row icon={<FileSpreadsheet />} tone="teal" label="Export Body & Activity" sub="CSV for spreadsheets" action onClick={() => void exportCsv('body')} />
        <Row icon={<FileSpreadsheet />} tone="teal" label="Export Workouts" sub="CSV for spreadsheets" action onClick={() => void exportCsv('workouts')} />
      </Group>
      <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => void onFile(e.target.files?.[0])} aria-label="Choose backup file" />

      <Group>
        <Row label="Clear All Data" destructive onClick={() => setClearOpen(true)} />
      </Group>

      <div className="flex flex-col items-center px-6 pb-8 text-center">
        <IconTile tone="accent">
          <Target />
        </IconTile>
        <p className="t-foot mt-2 font-semibold text-ink2">FitMate 1.0</p>
        <p className="t-cap mt-1 max-w-md text-ink3">
          No account, no tracking, no ads. FitMate gives general fitness guidance, not medical advice. Check with a doctor before starting if you have a health condition, are pregnant, or are returning from injury.
        </p>
      </div>

      {/* restore preview */}
      <Sheet
        open={!!restore}
        onClose={() => setRestore(null)}
        title={restore?.ok ? 'Restore this backup?' : 'Can’t restore this file'}
        footer={
          restore?.ok ? (
            <div className="flex gap-2">
              <Button variant="secondary" block onClick={() => setRestore(null)}>
                Cancel
              </Button>
              <Button variant="danger" block loading={restoring} onClick={() => void doRestore()}>
                Replace my data
              </Button>
            </div>
          ) : (
            <Button block onClick={() => setRestore(null)}>
              OK
            </Button>
          )
        }
      >
        {restore?.ok ? (
          <div className="t-sub space-y-3">
            {restore.exportedAt && <p className="text-ink2">Made {new Date(restore.exportedAt).toLocaleString()}</p>}
            <ul className="grid grid-cols-2 gap-2">
              {(Object.keys(restore.counts) as (keyof typeof COUNT_LABEL)[])
                .filter((k) => restore.counts[k] > 0)
                .map((k) => (
                  <li key={k} className="rounded-[10px] bg-card2 px-3 py-2">
                    <span className="tabular font-semibold">{restore.counts[k]}</span> <span className="text-ink2">{COUNT_LABEL[k]}</span>
                  </li>
                ))}
            </ul>
            {restore.skipped > 0 && <p className="text-orange">{restore.skipped} damaged or invalid entries will be skipped.</p>}
            <p className="text-ink2">Everything currently on this device will be replaced. Consider downloading a backup of it first.</p>
          </div>
        ) : (
          <p className="t-sub text-ink2">{restore?.error}</p>
        )}
      </Sheet>

      {/* clear all */}
      <ConfirmDialog
        open={clearOpen}
        onClose={() => {
          setClearOpen(false);
          setClearText('');
        }}
        title="Clear all data?"
        danger
        busy={busy}
        confirmLabel="Delete everything"
        onConfirm={async () => {
          if (clearText.trim().toUpperCase() !== 'DELETE') {
            toast('Type DELETE to confirm', 'error');
            return;
          }
          setBusy(true);
          await clearAllData();
          setBusy(false);
          setClearOpen(false);
          setClearText('');
          toast('All data cleared');
        }}
        message={
          <div className="space-y-3">
            <p>This permanently deletes every workout, measurement, check-in, routine and setting on this device. It cannot be undone.</p>
            <Button variant="secondary" block onClick={() => void exportJson()} icon={<FileJson className="size-5" />}>
              Download a backup first
            </Button>
            <Field label='Type "DELETE" to confirm' htmlFor="clear-confirm">
              <TextInput id="clear-confirm" value={clearText} autoComplete="off" autoCapitalize="characters" onChange={(e) => setClearText(e.target.value)} />
            </Field>
          </div>
        }
      />
    </div>
  );
}
