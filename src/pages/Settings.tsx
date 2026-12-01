import { useEffect, useRef, useState } from 'react';
import { CloudOff, Download, FileJson, FileSpreadsheet, Moon, RefreshCw, Share, Smartphone, Sun, SunMoon, Trash2, Upload, Vibrate, Volume2, MonitorSmartphone } from 'lucide-react';
import { db } from '../db/db';
import { clearAllData, updateSettings } from '../db/repo';
import { buildBackup, metricsCsv, parseBackupText, restoreBackup, sessionsCsv, type ValidationResult } from '../engine/backup';
import { useSettings } from '../hooks/data';
import { applyUpdate, promptInstall, toast, useOnline, usePwa } from '../hooks/app';
import { downloadFile, isIOS, isStandalone, readFileText } from '../lib/device';
import { todayKey } from '../lib/dates';
import { Button, Card, ConfirmDialog, Field, PageHeader, PageLoading, SectionTitle, Segmented, Sheet, Stepper, TextInput, Toggle } from '../components/ui';

const COUNT_LABEL: Record<keyof NonNullable<ValidationResult['data']>, string> = {
  settings: 'settings',
  goals: 'goals',
  bodyMetrics: 'body entries',
  activity: 'step / skipping days',
  checkIns: 'check-ins',
  sessions: 'workouts',
  routines: 'routines',
  dayLogs: 'calendar marks',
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

  return (
    <div className="animate-enter mx-auto max-w-3xl">
      <PageHeader title="Settings" back={{ to: '/', label: 'Today' }} />
      <div className="space-y-3">
        <Card className="space-y-4">
          <SectionTitle className="-mx-1">Profile</SectionTitle>
          <Field label="First name" htmlFor="set-name" hint="Used only for the greeting on this device.">
            <TextInput
              id="set-name"
              value={name}
              maxLength={40}
              autoComplete="given-name"
              placeholder="Optional"
              onChange={(e) => setName(e.target.value)}
              onBlur={() => name.trim() !== settings.name && void updateSettings({ name: name.trim() }).then(() => toast('Saved', 'good'))}
            />
          </Field>
        </Card>

        <Card className="space-y-4">
          <SectionTitle className="-mx-1">Appearance & units</SectionTitle>
          <Segmented
            label="Theme"
            value={settings.theme}
            onChange={(v) => void updateSettings({ theme: v })}
            options={[
              { value: 'dark', label: <span className="inline-flex items-center gap-1.5"><Moon className="size-4" />Dark</span> },
              { value: 'light', label: <span className="inline-flex items-center gap-1.5"><Sun className="size-4" />Light</span> },
              { value: 'system', label: <span className="inline-flex items-center gap-1.5"><SunMoon className="size-4" />Auto</span> },
            ]}
          />
          <Segmented
            label="Units"
            value={settings.units}
            onChange={(v) => void updateSettings({ units: v })}
            options={[
              { value: 'metric', label: 'kg · cm' },
              { value: 'imperial', label: 'lb · in' },
            ]}
          />
        </Card>

        <Card>
          <SectionTitle className="-mx-1">Workouts</SectionTitle>
          <div className="divide-y divide-line">
            <Toggle icon={<Volume2 className="size-5" />} checked={settings.sound} onChange={(v) => void updateSettings({ sound: v })} label="Sounds" description="Soft beeps for rest and timers." />
            <Toggle icon={<Vibrate className="size-5" />} checked={settings.vibration} onChange={(v) => void updateSettings({ vibration: v })} label="Vibration" description="On phones that support it." />
            <Toggle icon={<Smartphone className="size-5" />} checked={settings.keepAwake} onChange={(v) => void updateSettings({ keepAwake: v })} label="Keep screen on" description="During a workout." />
            <div className="flex min-h-12 items-center justify-between gap-3 py-2">
              <span>
                <span className="block text-[16px]">Default rest</span>
                <span className="block text-[13px] text-ink2">For exercises you add to routines.</span>
              </span>
              <Stepper label="default rest" value={settings.restSeconds} min={10} max={180} step={5} format={(v) => `${v} s`} onChange={(v) => void updateSettings({ restSeconds: v })} />
            </div>
          </div>
        </Card>

        <Card className="space-y-3">
          <SectionTitle className="-mx-1">App</SectionTitle>
          <div className="flex items-center gap-3">
            <MonitorSmartphone className="size-5 shrink-0 text-ink2" aria-hidden />
            <p className="flex-1 text-[15px]">
              {installed ? 'Installed — opens like an app.' : pwa.canInstall ? 'Install FitMate for one-tap access and full-screen workouts.' : ios ? 'On iPhone or iPad: tap Share, then “Add to Home Screen”.' : 'Use your browser menu to install or add FitMate to your home screen.'}
            </p>
            {pwa.canInstall && !installed && (
              <Button size="sm" onClick={() => void promptInstall()} icon={<Download className="size-4" />}>
                Install
              </Button>
            )}
            {ios && !installed && <Share className="size-5 text-blue" aria-hidden />}
          </div>
          <div className="flex items-center gap-3">
            <CloudOff className="size-5 shrink-0 text-ink2" aria-hidden />
            <p className="flex-1 text-[15px]">
              {pwa.offlineReady ? 'Ready to work offline.' : import.meta.env.DEV ? 'Offline mode is enabled in the installed (built) app.' : 'Preparing offline mode…'}
              {!online && ' You are offline right now.'}
            </p>
          </div>
          {pwa.needRefresh && (
            <Button variant="tinted" onClick={applyUpdate} icon={<RefreshCw className="size-4" />}>
              Update to the new version
            </Button>
          )}
        </Card>

        <Card className="space-y-3">
          <SectionTitle className="-mx-1">Your data</SectionTitle>
          <p className="px-1 text-[14px] text-ink2">
            Everything is stored only on this device{storage ? ` (${storage})` : ''}. Download a backup regularly — and before clearing your browser data or changing phones.
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            <Button variant="secondary" onClick={() => void exportJson()} icon={<FileJson className="size-5" />}>
              Download backup (.json)
            </Button>
            <Button variant="secondary" onClick={() => fileRef.current?.click()} icon={<Upload className="size-5" />}>
              Restore from backup
            </Button>
            <Button variant="secondary" onClick={() => void exportCsv('body')} icon={<FileSpreadsheet className="size-5" />}>
              Body & activity (.csv)
            </Button>
            <Button variant="secondary" onClick={() => void exportCsv('workouts')} icon={<FileSpreadsheet className="size-5" />}>
              Workouts (.csv)
            </Button>
          </div>
          <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => void onFile(e.target.files?.[0])} aria-label="Choose backup file" />
          <Button variant="danger" block onClick={() => setClearOpen(true)} icon={<Trash2 className="size-5" />}>
            Clear all data
          </Button>
        </Card>

        <p className="px-4 pb-6 text-center text-[12px] leading-relaxed text-ink3">
          FitMate 1.0 · No account, no tracking, no ads. FitMate gives general fitness guidance, not medical advice. Check with a doctor before starting if you have a health condition, are pregnant, or are returning from injury.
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
          <div className="space-y-3 text-[15px]">
            {restore.exportedAt && <p className="text-ink2">Made {new Date(restore.exportedAt).toLocaleString()}</p>}
            <ul className="grid grid-cols-2 gap-2">
              {(Object.keys(restore.counts) as (keyof typeof COUNT_LABEL)[])
                .filter((k) => restore.counts[k] > 0)
                .map((k) => (
                  <li key={k} className="rounded-[12px] bg-card2 px-3 py-2">
                    <span className="tabular font-semibold">{restore.counts[k]}</span> <span className="text-ink2">{COUNT_LABEL[k]}</span>
                  </li>
                ))}
            </ul>
            {restore.skipped > 0 && <p className="text-orange">{restore.skipped} damaged or invalid entries will be skipped.</p>}
            <p className="text-ink2">Everything currently on this device will be replaced. Consider downloading a backup of it first.</p>
          </div>
        ) : (
          <p className="text-[15px] text-ink2">{restore?.error}</p>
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
