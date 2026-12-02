import { Component, lazy, Suspense, type ReactNode } from 'react';
import { createHashRouter, Navigate, RouterProvider, useRouteError } from 'react-router-dom';
import { Layout } from './components/Layout';
import { Button, PageLoading } from './components/ui';
import Today from './pages/Today';
import { useSettings } from './hooks/data';
import { useApplyTheme } from './hooks/app';

const Train = lazy(() => import('./pages/Train'));
const CheckIn = lazy(() => import('./pages/CheckIn'));
const Live = lazy(() => import('./pages/Live'));
const Session = lazy(() => import('./pages/Session'));
const Library = lazy(() => import('./pages/Library'));
const ExerciseDetail = lazy(() => import('./pages/Library').then((m) => ({ default: m.ExerciseDetail })));
const RoutineEditor = lazy(() => import('./pages/RoutineEditor'));
const Progress = lazy(() => import('./pages/Progress'));
const Calendar = lazy(() => import('./pages/Calendar'));
const Goals = lazy(() => import('./pages/Goals'));
const Settings = lazy(() => import('./pages/Settings'));
const Mind = lazy(() => import('./pages/Mind'));
const MindStart = lazy(() => import('./pages/Mind').then((m) => ({ default: m.MindStart })));
const Calm = lazy(() => import('./pages/Calm'));
const Sounds = lazy(() => import('./pages/Sounds'));

const page = (el: ReactNode) => <Suspense fallback={<PageLoading />}>{el}</Suspense>;

function RouteError() {
  const err = useRouteError() as Error | undefined;
  return <Crash message={err?.message} />;
}

function Crash({ message }: { message?: string }) {
  return (
    <div className="grid min-h-dvh place-items-center p-6 text-center">
      <div className="max-w-sm">
        <p className="text-[20px] font-semibold">Something went wrong</p>
        <p className="mt-1 text-[15px] text-ink2">Your data is safe on this device. Reload to continue.</p>
        {message && <p className="mt-3 break-words text-[12px] text-ink3">{message}</p>}
        <Button className="mt-5" onClick={() => (window.location.hash = '#/') && window.location.reload()}>
          Reload FitMate
        </Button>
      </div>
    </div>
  );
}

/** Last-resort boundary so a rendering error never leaves a blank screen. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error?: Error }> {
  state: { error?: Error } = {};
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    return this.state.error ? <Crash message={this.state.error.message} /> : this.props.children;
  }
}

const router = createHashRouter([
  {
    path: '/live',
    element: page(<Live />),
    errorElement: <RouteError />,
  },
  {
    path: '/sound/:id',
    element: page(<Sounds />),
    errorElement: <RouteError />,
  },
  {
    path: '/calm/:id',
    element: page(<Calm />),
    errorElement: <RouteError />,
  },
  {
    path: '/',
    element: <Layout />,
    errorElement: <RouteError />,
    children: [
      { index: true, element: <Today /> },
      { path: 'train', element: page(<Train />) },
      { path: 'check-in', element: page(<CheckIn />) },
      { path: 'session/:id', element: page(<Session />) },
      { path: 'library', element: page(<Library />) },
      { path: 'library/:id', element: page(<ExerciseDetail />) },
      { path: 'routines/:id', element: page(<RoutineEditor />) },
      { path: 'progress', element: page(<Progress />) },
      { path: 'calendar', element: page(<Calendar />) },
      { path: 'goals', element: page(<Goals />) },
      { path: 'settings', element: page(<Settings />) },
      { path: 'mind', element: page(<Mind />) },
      { path: 'mind/:id', element: page(<MindStart />) },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
]);

export default function App() {
  const settings = useSettings();
  useApplyTheme(settings?.theme);
  return <RouterProvider router={router} />;
}
