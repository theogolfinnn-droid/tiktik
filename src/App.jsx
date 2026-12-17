import { ROOT } from './root';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { signOut } from 'firebase/auth';
import { auth, isConfigured } from './firebase';
import { useApp } from './store';
import { useToast } from './components/ui';
import { Shell, useRoute } from './components/Layout';
import { setErrorHandler } from './actions';
import { useTheme } from './theme';
import { toJsDate } from './lib/dates';
import { AuthScreen, Onboarding } from './screens/Auth';
import Today from './screens/Today';
import { AddSheet, SearchSheet } from './components/Finder';

const Shopping = lazy(() => import('./screens/Shopping'));
const Purchased = lazy(() => import('./screens/Purchased'));
const Stores = lazy(() => import('./screens/Stores'));
const Chores = lazy(() => import('./screens/Chores'));
const Completed = lazy(() => import('./screens/Completed'));
const ActivityLog = lazy(() => import('./screens/ActivityLog'));
const Analytics = lazy(() => import('./screens/Analytics'));
const Settings = lazy(() => import('./screens/Settings'));
const Together = lazy(() => import('./screens/Together'));
const MyList = lazy(() => import('./screens/MyList'));
const Meals = lazy(() => import('./screens/Meals'));
const Owed = lazy(() => import('./screens/Owed'));
const Wheel = lazy(() => import('./screens/Wheel'));
const Athens = lazy(() => import('./screens/Athens'));
const Schedule = lazy(() => import('./screens/Schedule'));
const Plants = lazy(() => import('./screens/Plants'));
const Calendar = lazy(() => import('./screens/Calendar'));
const Trips = lazy(() => import('./screens/Trips'));
const Bills = lazy(() => import('./screens/Bills'));
const Watch = lazy(() => import('./screens/Watch'));

const GLOBAL_ADD = new Set(['today', 'athens', 'schedule', 'wheel', 'meals', 'analytics', 'activity']);

function ScreenSkeleton() {
  return (
    <div className="screen skeleton-screen" aria-busy="true">
      <div className="skel skel-bar" />
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className="skel skel-row" style={{ animationDelay: `${i * 80}ms` }} />
      ))}
    </div>
  );
}

const SCREENS = { shopping: Shopping, purchased: Purchased, stores: Stores, chores: Chores, completed: Completed, activity: ActivityLog, analytics: Analytics, settings: Settings, together: Together, mylist: MyList, meals: Meals, owed: Owed, wheel: Wheel, today: Today, athens: Athens, schedule: Schedule, plants: Plants, calendar: Calendar, trips: Trips, bills: Bills, watch: Watch };

function Splash() {
  return (
    <div className="splash">
      <img src={`${ROOT}icons/icon-192.png`} alt="TikTik" width="72" height="72" />
    </div>
  );
}

function NotConfigured() {
  return (
    <div className="auth">
      <div className="auth-card">
        <h2>TikTik isn't connected yet</h2>
        <p className="muted">The Firebase settings are missing from this build. Follow the setup steps in README.md, then rebuild.</p>
      </div>
    </div>
  );
}

function useAssignmentToasts() {
  const { chores, uid, memberMap } = useApp();
  const toast = useToast();
  const seen = useRef(null);
  useEffect(() => {
    if (!uid) return;
    if (seen.current === null) {
      if (chores.length) seen.current = new Set(chores.map((c) => c.id));
      return;
    }
    for (const c of chores) {
      if (seen.current.has(c.id)) continue;
      seen.current.add(c.id);
      const by = c.assignedBy || c.createdBy;
      const fresh = Date.now() - (toJsDate(c.createdAt)?.getTime() || 0) < 10 * 60 * 1000;
      if (!c.completed && !c.generated && fresh && by !== uid && (c.assignees || []).includes(uid)) {
        toast(`${memberMap[by]?.name || 'Your partner'} assigned you: ${c.task}`, { duration: 5000 });
      }
    }
  }, [chores, uid]);
}

function Main() {
  const [route, go] = useRoute();
  useAssignmentToasts();
  const [panel, setPanel] = useState(null);
  const Screen = SCREENS[route];
  useEffect(() => {
    const idle = window.requestIdleCallback || ((f) => setTimeout(f, 1500));
    idle(() => {
      import('./screens/Shopping');
      import('./screens/Chores');
      import('./screens/Meals');
      import('./screens/Together');
      import('./screens/Athens');
      import('./screens/MyList');
    });
  }, []);
  return (
    <Shell route={route} go={go} onSearch={() => setPanel('search')} onAdd={GLOBAL_ADD.has(route) ? () => setPanel('add') : null}>
      <Suspense fallback={<ScreenSkeleton />}>
        <Screen key={route} />
      </Suspense>
      {panel === 'search' && <SearchSheet onClose={() => setPanel(null)} />}
      {panel === 'add' && <AddSheet onClose={() => setPanel(null)} />}
    </Shell>
  );
}

export default function App() {
  useTheme();
  const toast = useToast();
  const { authUser, userDoc, household } = useApp();

  useEffect(() => {
    setErrorHandler((err) => {
      const text = err?.code === 'permission-denied' ? 'That change was rejected by the server (no permission).' : `Couldn't save: ${err?.message || 'unknown error'}`;
      toast(text, { tone: 'warn', duration: 5000 });
    });
  }, [toast]);

  if (!isConfigured) return <NotConfigured />;
  if (authUser === undefined) return <Splash />;
  if (authUser === null) return <AuthScreen />;
  if (userDoc === undefined) return <Splash />;
  if (!userDoc?.householdId || household === null) return <Onboarding key={authUser.uid} user={authUser} onSignOut={() => signOut(auth)} />;
  if (household === undefined) return <Splash />;
  return <Main />;
}
