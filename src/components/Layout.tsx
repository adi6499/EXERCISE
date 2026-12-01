import { NavLink, Outlet, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { BookOpen, CalendarDays, ChartLine, Dumbbell, House, Play, RefreshCw, Settings as SettingsIcon, Target, WifiOff, Wind } from 'lucide-react';
import { useEffect, useMemo, useRef } from 'react';
import { useActiveWorkout } from '../hooks/data';
import { applyUpdate, dismissToast, useOnline, usePwa, useToasts } from '../hooks/app';
import { cx } from './ui';
import { Logo } from './Logo';

/** Phone tab bar (five, like iOS). */
const MAIN = [
  { to: '/', label: 'Today', icon: House },
  { to: '/train', label: 'Train', icon: Dumbbell },
  { to: '/mind', label: 'Mind', icon: Wind },
  { to: '/progress', label: 'Progress', icon: ChartLine },
  { to: '/calendar', label: 'Calendar', icon: CalendarDays },
];
/** Sidebar on tablets and desktops has room for everything. */
const SIDEBAR = [
  { to: '/', label: 'Today', icon: House },
  { to: '/train', label: 'Train', icon: Dumbbell },
  { to: '/mind', label: 'Mind', icon: Wind },
  { to: '/library', label: 'Library', icon: BookOpen },
  { to: '/progress', label: 'Progress', icon: ChartLine },
  { to: '/calendar', label: 'Calendar', icon: CalendarDays },
];
const TAB_ROOTS = ['/', '/train', '/mind', '/library', '/progress', '/calendar', '/goals', '/settings'];
const EXTRA = [
  { to: '/goals', label: 'Goals', icon: Target },
  { to: '/settings', label: 'Settings', icon: SettingsIcon },
];

export function Layout() {
  const { pathname } = useLocation();
  const active = useActiveWorkout();
  const navigate = useNavigate();

  const navType = useNavigationType();
  const prevPath = useRef(pathname);
  const transition = useMemo(() => {
    const from = prevPath.current;
    if (from === pathname) return '';
    const root = (p: string) => '/' + (p.split('/')[1] ?? '');
    // switching tabs: a quick cross-fade; drilling in: slide from the right; going back: from the left
    if (TAB_ROOTS.includes(pathname) && root(from) !== root(pathname)) return 'page-tab';
    return navType === 'POP' ? 'page-pop' : 'page-push';
  }, [pathname, navType]);

  useEffect(() => {
    prevPath.current = pathname;
    window.scrollTo({ top: 0 });
  }, [pathname]);

  return (
    <div className="min-h-dvh md:pl-[88px] lg:pl-[252px]">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-xl focus:bg-card focus:px-4 focus:py-2">
        Skip to content
      </a>

      {/* Sidebar: icon rail on tablets, full sidebar on desktops */}
      <nav aria-label="Main" className="fixed inset-y-0 left-0 z-30 hidden w-[88px] flex-col border-r border-line bg-canvas px-3 pt-safe md:flex lg:w-[252px] lg:px-4">
        <div className="flex h-20 items-center justify-center gap-2.5 lg:justify-start lg:px-2">
          <Logo className="size-9" />
          <span className="hidden text-[20px] font-bold tracking-tight lg:inline">FitMate</span>
        </div>
        <ul className="space-y-1">
          {[...SIDEBAR, ...EXTRA].map((item, i) => (
            <li key={item.to} className={cx(i === SIDEBAR.length && 'mt-4 border-t border-line pt-4')}>
              <NavLink
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  cx(
                    'press flex h-12 flex-col items-center justify-center gap-0.5 rounded-[14px] text-[11px] font-medium lg:h-11 lg:flex-row lg:justify-start lg:gap-3 lg:px-3 lg:text-[15px]',
                    isActive ? 'bg-accent-soft text-accent' : 'text-ink2 hover-tint',
                  )
                }
              >
                <item.icon className="size-[22px] lg:size-5" aria-hidden />
                <span>{item.label}</span>
              </NavLink>
            </li>
          ))}
        </ul>
        {active && (
          <button
            type="button"
            onClick={() => navigate('/live')}
            className="press mt-auto mb-6 flex h-12 items-center justify-center gap-2 rounded-[14px] bg-accent text-[14px] font-semibold text-on-accent lg:justify-start lg:px-3"
          >
            <Play className="size-5 fill-current" aria-hidden />
            <span className="hidden lg:inline">Resume workout</span>
          </button>
        )}
      </nav>

      <main id="main" className="px-safe mx-auto w-full max-w-[1200px] mb-tabbar sm:px-6 lg:px-10">
        <div key={pathname} className={transition}>
          <Outlet />
        </div>
      </main>

      {/* Resume pill for phones */}
      {active && pathname !== '/live' && (
        <button
          type="button"
          onClick={() => navigate('/live')}
          className="press animate-enter fixed inset-x-4 z-30 flex h-12 items-center justify-center gap-2 rounded-full bg-accent text-[15px] font-semibold text-on-accent shadow-lg md:hidden"
          style={{ bottom: 'calc(4.9rem + env(safe-area-inset-bottom))' }}
        >
          <Play className="size-4 fill-current" aria-hidden />
          Workout in progress — Resume
        </button>
      )}

      {/* Tab bar for phones */}
      <nav aria-label="Main" className="material fixed inset-x-0 bottom-0 z-30 border-t border-line pb-safe md:hidden">
        <ul className="mx-auto flex max-w-lg px-safe">
          {MAIN.map((item) => (
            <li key={item.to} className="flex-1">
              <NavLink
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  cx('press flex h-[58px] flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium', isActive ? 'text-accent' : 'text-ink2')
                }
              >
                <item.icon className="size-[23px]" aria-hidden />
                {item.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      <StatusLayer />
    </div>
  );
}

/** Toasts, offline notice and update prompt. */
export function StatusLayer() {
  const toasts = useToasts();
  const online = useOnline();
  const pwa = usePwa();
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[70] flex flex-col items-center gap-2 px-4 pt-safe" aria-live="polite">
      <div className="h-2" />
      {!online && (
        <div className="pointer-events-auto animate-enter flex items-center gap-2 rounded-full bg-card px-4 py-2 text-[13px] font-medium text-ink2 shadow-lg hairline">
          <WifiOff className="size-4" aria-hidden /> Offline — everything still works
        </div>
      )}
      {pwa.needRefresh && (
        <div className="pointer-events-auto animate-enter flex items-center gap-3 rounded-full bg-card py-1.5 pl-4 pr-1.5 text-[14px] shadow-lg hairline">
          A new version is ready
          <button type="button" onClick={applyUpdate} className="press flex h-8 items-center gap-1.5 rounded-full bg-accent px-3 text-[13px] font-semibold text-on-accent">
            <RefreshCw className="size-3.5" aria-hidden /> Update
          </button>
        </div>
      )}
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          className={cx(
            'pointer-events-auto animate-enter flex max-w-md items-center gap-3 rounded-full bg-card py-2 pl-4 pr-2 text-[14px] font-medium shadow-lg hairline',
            t.tone === 'good' && 'text-accent',
            t.tone === 'error' && 'text-red',
          )}
        >
          <span className="py-0.5">{t.text}</span>
          {t.action ? (
            <button
              type="button"
              onClick={() => {
                t.action?.run();
                dismissToast(t.id);
              }}
              className="press h-8 rounded-full bg-card2 px-3 text-[13px] font-semibold text-ink"
            >
              {t.action.label}
            </button>
          ) : (
            <span className="w-1" />
          )}
        </div>
      ))}
    </div>
  );
}
