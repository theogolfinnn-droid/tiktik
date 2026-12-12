import { useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  CheckCheck,
  ClipboardList,
  CloudOff,
  History,
  Menu,
  RefreshCw,
  Settings,
  ShoppingCart,
  Store,
  X,
  Check,
  Heart,
  ListTodo,
  UtensilsCrossed,
  HandCoins,
  Dices,
  Sun,
  Ticket,
  CalendarClock,
} from 'lucide-react';
import { useApp } from '../store';
import { Avatar } from './ui';
import { todayStr } from '../lib/dates';
import { isOverdue } from '../lib/analytics';

export const ROUTES = {
  today: { title: 'Today', icon: Sun },
  shopping: { title: 'Shopping', icon: ShoppingCart },
  chores: { title: 'Household Chores', icon: ClipboardList },
  together: { title: 'Together', icon: Heart },
  mylist: { title: 'My List', icon: ListTodo },
  meals: { title: 'Meals', icon: UtensilsCrossed },
  athens: { title: 'Athens', icon: Ticket },
  schedule: { title: 'Schedule', icon: CalendarClock },
  owed: { title: 'Owed', icon: HandCoins },
  wheel: { title: 'Spin the wheel', icon: Dices },
  purchased: { title: 'Purchased', icon: History },
  completed: { title: 'Completed Chores', icon: CheckCheck },
  stores: { title: 'Manage Stores', icon: Store },
  activity: { title: 'Activity Log', icon: Activity },
  analytics: { title: 'Analytics', icon: BarChart3 },
  settings: { title: 'Settings', icon: Settings },
};

const DRAWER = ['schedule', 'meals', 'athens', 'owed', 'wheel', 'purchased', 'completed', 'stores', 'activity', 'analytics', 'settings'];

export function useRoute() {
  const read = () => {
    const r = window.location.hash.replace(/^#\/?/, '');
    return ROUTES[r] ? r : 'today';
  };
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const on = () => {
      setRoute(read());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const go = (r) => {
    window.location.hash = `/${r}`;
  };
  return [route, go];
}

export function SyncBadge({ onClick, compact }) {
  const { syncInfo } = useApp();
  const { status, pendingCount } = syncInfo;
  const map = {
    synced: { icon: <Check size={14} strokeWidth={3} />, text: 'Synced' },
    syncing: { icon: <RefreshCw size={14} className="spin" />, text: 'Syncing' },
    pending: { icon: <CloudOff size={14} />, text: `${pendingCount} pending` },
    offline: { icon: <CloudOff size={14} />, text: 'Offline' },
  };
  const m = map[status];
  return (
    <button className={`sync-badge ${status}`} onClick={onClick} title={`Sync: ${m.text}`} aria-label={`Sync status: ${m.text}`}>
      {m.icon}
      {!compact && <span>{m.text}</span>}
    </button>
  );
}

export function Shell({ route, go, children }) {
  const { me, partner, household, items, chores, todos, ideas } = useApp();
  const [drawer, setDrawer] = useState(false);
  const pendingItems = items.filter((i) => !i.purchased).length;
  const today = todayStr();
  const myPending = chores.filter((c) => !c.completed).length;
  const overdue = chores.filter((c) => isOverdue(c, today)).length;
  const Title = ROUTES[route];
  const myTodos = todos.filter((t) => !t.done).length;
  const ideasCount = ideas.filter((i) => !i.done).length;
  const tabs = [
    { id: 'today', label: 'Today', Icon: Sun, badge: 0 },
    { id: 'shopping', label: 'Shopping', Icon: ShoppingCart, badge: pendingItems },
    { id: 'chores', label: 'Chores', Icon: ClipboardList, badge: myPending, danger: overdue > 0 },
    { id: 'together', label: 'Together', Icon: Heart, badge: 0 },
    { id: 'mylist', label: 'Mine', Icon: ListTodo, badge: myTodos },
  ];

  useEffect(() => setDrawer(false), [route]);

  return (
    <div className="shell">
      <header className="topbar">
        <button className="icon-btn" onClick={() => setDrawer(true)} aria-label="Open menu">
          <Menu size={22} />
        </button>
        <h1>{Title.title}</h1>
        <SyncBadge onClick={() => go('settings')} />
      </header>

      <main className="content">{children}</main>

      <nav className="bottombar">
        {tabs.map(({ id, label, Icon, badge, danger }) => (
          <button key={id} className={route === id ? 'active' : ''} onClick={() => go(id)} aria-label={label}>
            <span className="nav-icon">
              <Icon size={22} />
              {badge > 0 && <span className={`nav-badge ${danger ? 'danger' : ''}`}>{badge}</span>}
            </span>
            <span>{label}</span>
          </button>
        ))}
      </nav>

      {drawer && (
        <div className="drawer-backdrop" onMouseDown={(e) => e.target === e.currentTarget && setDrawer(false)}>
          <aside className="drawer" aria-label="Menu">
            <div className="drawer-head">
              <div className="brand">
                <img src={`${import.meta.env.BASE_URL}icons/icon-192.png`} alt="" width="36" height="36" />
                <div>
                  <strong>TikTik</strong>
                  <span>{household?.name}</span>
                </div>
              </div>
              <button className="icon-btn" onClick={() => setDrawer(false)} aria-label="Close menu">
                <X size={20} />
              </button>
            </div>
            <div className="drawer-members">
              <Avatar member={me} size={30} />
              {partner ? <Avatar member={partner} size={30} /> : <span className="muted small">Partner not joined yet</span>}
            </div>
            <div className="drawer-section">
              {['today', 'shopping', 'chores', 'together', 'mylist'].map((r) => (
                <DrawerLink key={r} r={r} route={route} go={go} />
              ))}
            </div>
            <div className="drawer-section">
              {DRAWER.map((r) => (
                <DrawerLink key={r} r={r} route={route} go={go} />
              ))}
            </div>
            <div className="drawer-foot">
              <SyncBadge onClick={() => go('settings')} />
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}

function DrawerLink({ r, route, go }) {
  const R = ROUTES[r];
  const Icon = R.icon;
  return (
    <button className={`drawer-link ${route === r ? 'active' : ''}`} onClick={() => go(r)}>
      <Icon size={20} />
      {R.title}
    </button>
  );
}
