import { useEffect, useRef } from 'react';
import { signOut } from 'firebase/auth';
import { auth, isConfigured } from './firebase';
import { useApp } from './store';
import { useToast } from './components/ui';
import { Shell, useRoute } from './components/Layout';
import { setErrorHandler } from './actions';
import { useTheme } from './theme';
import { toJsDate } from './lib/dates';
import { AuthScreen, Onboarding } from './screens/Auth';
import Shopping from './screens/Shopping';
import Purchased from './screens/Purchased';
import Stores from './screens/Stores';
import Chores from './screens/Chores';
import Completed from './screens/Completed';
import ActivityLog from './screens/ActivityLog';
import Analytics from './screens/Analytics';
import Settings from './screens/Settings';
import Together from './screens/Together';
import MyList from './screens/MyList';
import Meals from './screens/Meals';
import Owed from './screens/Owed';
import Wheel from './screens/Wheel';
import Today from './screens/Today';
import Athens from './screens/Athens';
import Schedule from './screens/Schedule';

const SCREENS = { shopping: Shopping, purchased: Purchased, stores: Stores, chores: Chores, completed: Completed, activity: ActivityLog, analytics: Analytics, settings: Settings, together: Together, mylist: MyList, meals: Meals, owed: Owed, wheel: Wheel, today: Today, athens: Athens, schedule: Schedule };

function Splash() {
  return (
    <div className="splash">
      <img src={`${import.meta.env.BASE_URL}icons/icon-192.png`} alt="TikTik" width="72" height="72" />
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
  const Screen = SCREENS[route];
  return (
    <Shell route={route} go={go}>
      <Screen key={route} />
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
