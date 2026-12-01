import { useEffect, useState, useSyncExternalStore } from 'react';
import type { ThemePref } from '../data/types';

/* ---------------- tiny external store helper ---------------- */
function createStore<T>(initial: T) {
  let value = initial;
  const subs = new Set<() => void>();
  return {
    get: () => value,
    set: (v: T) => {
      value = v;
      subs.forEach((s) => s());
    },
    subscribe: (fn: () => void) => {
      subs.add(fn);
      return () => {
        subs.delete(fn);
      };
    },
  };
}

/* ---------------- theme ---------------- */
export function applyTheme(pref: ThemePref): void {
  const prefersDark = (() => {
    try {
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    } catch {
      return true;
    }
  })();
  const dark = pref === 'dark' || (pref === 'system' && prefersDark);
  const root = document.documentElement;
  root.classList.toggle('dark', dark);
  root.classList.toggle('light', !dark);
  document.getElementById('theme-color')?.setAttribute('content', dark ? '#000000' : '#f2f2f7');
  try {
    localStorage.setItem('fitmate-theme', pref);
  } catch {
    /* ignore */
  }
}

export function useApplyTheme(pref: ThemePref | undefined): void {
  useEffect(() => {
    if (!pref) return;
    applyTheme(pref);
    if (pref !== 'system') return;
    let mq: MediaQueryList | null = null;
    try {
      mq = window.matchMedia('(prefers-color-scheme: dark)');
    } catch {
      return;
    }
    const onChange = () => applyTheme('system');
    mq.addEventListener?.('change', onChange);
    return () => mq?.removeEventListener?.('change', onChange);
  }, [pref]);
}

/* ---------------- toasts ---------------- */
export interface Toast {
  id: number;
  text: string;
  tone: 'default' | 'good' | 'error';
  action?: { label: string; run: () => void };
}
const toastStore = createStore<Toast[]>([]);
let toastId = 1;

export function toast(text: string, tone: Toast['tone'] = 'default', action?: Toast['action'], ms = 3200): void {
  const t: Toast = { id: toastId++, text, tone, action };
  toastStore.set([...toastStore.get(), t].slice(-3));
  window.setTimeout(() => dismissToast(t.id), action ? Math.max(ms, 6000) : ms);
}
export function dismissToast(id: number): void {
  toastStore.set(toastStore.get().filter((t) => t.id !== id));
}
export function useToasts(): Toast[] {
  return useSyncExternalStore(toastStore.subscribe, toastStore.get, toastStore.get);
}

/* ---------------- PWA: install prompt, updates, offline ---------------- */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export interface PwaState {
  canInstall: boolean;
  needRefresh: boolean;
  offlineReady: boolean;
}
const pwaStore = createStore<PwaState>({ canInstall: false, needRefresh: false, offlineReady: false });
let deferredPrompt: BeforeInstallPromptEvent | null = null;
let updateSW: ((reload?: boolean) => Promise<void>) | null = null;

export function initPwa(): void {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    pwaStore.set({ ...pwaStore.get(), canInstall: true });
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    pwaStore.set({ ...pwaStore.get(), canInstall: false });
    toast('FitMate is installed', 'good');
  });
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return;
  import('virtual:pwa-register')
    .then(({ registerSW }) => {
      updateSW = registerSW({
        immediate: true,
        onNeedRefresh() {
          pwaStore.set({ ...pwaStore.get(), needRefresh: true });
        },
        onOfflineReady() {
          pwaStore.set({ ...pwaStore.get(), offlineReady: true });
          toast('FitMate now works offline', 'good');
        },
        onRegisteredSW(_url, reg) {
          if (reg?.active) pwaStore.set({ ...pwaStore.get(), offlineReady: true });
        },
      });
    })
    .catch(() => {
      /* service worker not available (e.g. private mode) — the app still works online */
    });
}

export async function promptInstall(): Promise<boolean> {
  if (!deferredPrompt) return false;
  await deferredPrompt.prompt();
  const choice = await deferredPrompt.userChoice;
  deferredPrompt = null;
  pwaStore.set({ ...pwaStore.get(), canInstall: false });
  return choice.outcome === 'accepted';
}

export function applyUpdate(): void {
  if (updateSW) void updateSW(true);
  else window.location.reload();
}

export function usePwa(): PwaState {
  return useSyncExternalStore(pwaStore.subscribe, pwaStore.get, pwaStore.get);
}

/* ---------------- environment ---------------- */
export function useOnline(): boolean {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}

export function useMediaQuery(query: string): boolean {
  const get = () => {
    try {
      return window.matchMedia(query).matches;
    } catch {
      return false;
    }
  };
  const [match, setMatch] = useState(get);
  useEffect(() => {
    let mq: MediaQueryList;
    try {
      mq = window.matchMedia(query);
    } catch {
      return;
    }
    const on = () => setMatch(mq.matches);
    on();
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, [query]);
  return match;
}

export function useReducedMotion(): boolean {
  return useMediaQuery('(prefers-reduced-motion: reduce)');
}

/** Re-render every `ms` (for clocks and countdowns). */
export function useNow(ms = 1000, active = true): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), ms);
    return () => window.clearInterval(id);
  }, [ms, active]);
  return now;
}

/** Small persisted value in sessionStorage (draft plans etc). Never throws. */
export function readSession<T>(key: string): T | undefined {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : undefined;
  } catch {
    return undefined;
  }
}
export function writeSession(key: string, value: unknown): void {
  try {
    if (value === undefined) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore */
  }
}
