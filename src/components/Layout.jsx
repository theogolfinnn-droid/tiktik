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
  Sprout,
  Receipt,
  CalendarDays,
  Plane,
  Tv,
  ChevronLeft,
  Home,
  Plus,
  Search,
  UserRound,
} from 'lucide-react';
import { useApp } from '../store';
import { plantStatus, addDaysStr as addDaysLocal } from '../lib/plants';
import { billVisible } from '../lib/bills';
import { Avatar } from './ui';
import { todayStr } from '../lib/dates';
import { isOverdue } from '../lib/analytics';

export const ROUTES = {
  today: { title: 'Today', icon: Sun },
  shopping: { title: 'Shopping', icon: ShoppingCart },
  chores: { title: 'Chores', icon: ClipboardList },
  meals: { title: 'Meals', icon: UtensilsCrossed },
  plants: { title: 'Plants', icon: Sprout },
  bills: { title: 'Bills', icon: Receipt },
  calendar: { title: 'Calendar', icon: CalendarDays },
  trips: { title: 'Trips', icon: Plane },
  watch: { title: 'Watchlist', icon: Tv },
  together: { title: 'Ideas & places', icon: Heart },
  wheel: { title: 'Wheel', icon: Dices },
  owed: { title: 'Owed', icon: HandCoins },
  athens: { title: 'Athens', icon: Ticket },
  mylist: { title: 'My List', icon: ListTodo },
  schedule: { title: 'Schedule', icon: CalendarClock },
  purchased: { title: 'Purchased', icon: History },
  completed: { title: 'Completed Chores', icon: CheckCheck },
  stores: { title: 'Manage Stores', icon: Store },
  analytics: { title: 'Statistics', icon: BarChart3 },
  activity: { title: 'Activity', icon: Activity },
  settings: { title: 'Settings', icon: Settings },
};

export const SECTIONS = {
  today: { label: 'Today', title: 'Today', Icon: Sun, routes: ['today', 'calendar'] },
  home: { label: 'Home', title: 'Home', Icon: Home, routes: ['shopping', 'chores', 'meals', 'plants', 'bills'], extra: ['purchased', 'completed', 'stores'] },
  together: { label: 'Together', title: 'Together', Icon: Heart, routes: ['together', 'trips', 'watch', 'wheel', 'owed'] },
  athens: { label: 'Athens', title: 'Athens', Icon: Ticket, routes: ['athens'] },
  me: { label: 'Me', title: 'Me', Icon: UserRound, routes: ['mylist', 'schedule'] },
  insights: { label: 'Statistics', title: 'Statistics & history', Icon: BarChart3, routes: ['analytics', 'activity'], hidden: true },
  settings: { label: 'Settings', title: 'Settings', Icon: Settings, routes: ['settings'], hidden: true },
};

export const sectionOf = (r) => Object.keys(SECTIONS).find((k) => SECTIONS[k].routes.includes(r) || (SECTIONS[k].extra || []).includes(r)) || 'today';

const LAST_KEY = 'tiktik-last-sub';
const readLast = () => {
  try {
    return JSON.parse(localStorage.getItem(LAST_KEY) || '{}');
  } catch {
    return {};
  }
};

export const pendingIntent = { current: null };

export function goTo(r, intent) {
  pendingIntent.current = intent || null;
  if (window.location.hash === `#/${r}`) window.dispatchEvent(new Event('tiktik-intent'));
  else window.location.hash = `/${r}`;
}

const setNative = (el, value) => {
  const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
};

function runIntent() {
  const i = pendingIntent.current;
  if (!i) return;
  pendingIntent.current = null;
  let tries = 0;
  const attempt = () => {
    tries += 1;
    const root = document.querySelector('.content');
    if (i.tab) {
      const tab = [...(root?.querySelectorAll('.segmented button') || [])].find((b) => b.textContent.trim() === i.tab);
      if (!tab) {
        if (tries < 25) setTimeout(attempt, 120);
        return;
      }
      if (!tab.classList.contains('active') && tab.getAttribute('aria-selected') !== 'true' && tab.getAttribute('aria-pressed') !== 'true') {
        tab.click();
        i.tab = null;
        setTimeout(attempt, 180);
        return;
      }
      i.tab = null;
    }
    const target = i.search ? root?.querySelector('.search input') : i.click ? root?.querySelector(i.click) : i.focus ? root?.querySelector(i.focus) : null;
    if (!target) {
      if (tries < 20) setTimeout(attempt, 120);
      return;
    }
    if (i.search) setNative(target, i.search);
    else if (i.click) target.click();
    else target.focus();
    target.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  };
  setTimeout(attempt, 60);
}

export function useRoute() {
  const read = () => {
    const r = window.location.hash.replace(/^#\/?/, '').split('?')[0];
    return ROUTES[r] ? r : 'today';
  };
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const on = () => {
      const r = read();
      setRoute(r);
      window.scrollTo(0, 0);
      const sec = sectionOf(r);
      if (SECTIONS[sec].routes.includes(r)) {
        const last = readLast();
        last[sec] = r;
        try {
          localStorage.setItem(LAST_KEY, JSON.stringify(last));
        } catch {}
      }
      runIntent();
    };
    window.addEventListener('hashchange', on);
    window.addEventListener('tiktik-intent', runIntent);
    return () => {
      window.removeEventListener('hashchange', on);
      window.removeEventListener('tiktik-intent', runIntent);
    };
  }, []);
  const go = (r, intent) => goTo(r, intent);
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

export function Shell({ route, go, children, onSearch, onAdd }) {
  const { me, partner, household, items, chores, todos, plants, bills } = useApp();
  const [drawer, setDrawer] = useState(false);
  const today = todayStr();
  const pendingItems = items.filter((i) => !i.purchased).length;
  const dueChores = chores.filter((c) => !c.completed && c.dueDate && c.dueDate <= today).length;
  const overdue = chores.filter((c) => isOverdue(c, today)).length;
  const myTodos = todos.filter((t) => !t.done).length;
  const billsDue = bills.filter((b) => billVisible(b, today) && b.due && b.due <= addDaysLocal(today, 3)).length;
  const thirsty = plants.filter((p) => ['late', 'check'].includes(plantStatus(p, today).state)).length;
  const section = sectionOf(route);
  const S = SECTIONS[section];
  const badges = { shopping: pendingItems, chores: dueChores, mylist: myTodos, plants: thirsty, bills: billsDue };
  const tabs = ['today', 'home', 'together', 'athens', 'me'].map((id) => ({
    id,
    ...SECTIONS[id],
    badge: id === 'home' ? pendingItems + dueChores + thirsty + billsDue : id === 'me' ? myTodos : 0,
    danger: id === 'home' && overdue > 0,
  }));
  const openSection = (id) => {
    const last = readLast()[id];
    const sec = SECTIONS[id];
    go(sec.routes.includes(last) ? last : sec.routes[0]);
  };
  const subs = S.routes.length > 1 ? S.routes : null;
  const isSub = !S.routes.includes(route);

  useEffect(() => setDrawer(false), [route]);

  return (
    <div className="shell" data-section={section}>
      <header className="topbar">
        <button className="icon-btn" onClick={() => setDrawer(true)} aria-label="Open menu">
          <Menu size={22} />
        </button>
        <h1>{isSub ? ROUTES[route].title : S.title}</h1>
        <button className="icon-btn" onClick={onSearch} aria-label="Search everything" title="Search">
          <Search size={21} />
        </button>
        <SyncBadge compact onClick={() => go('settings')} />
      </header>

      {subs && !isSub && (
        <nav className="subtabs" aria-label={S.title}>
          {subs.map((r) => {
            const Icon = ROUTES[r].icon;
            return (
              <button key={r} className={route === r ? 'active' : ''} onClick={() => go(r)} aria-current={route === r ? 'page' : undefined}>
                <Icon size={15} />
                <span>{ROUTES[r].title}</span>
                {badges[r] > 0 && <span className={`sub-badge ${r === 'chores' && overdue ? 'danger' : ''}`}>{badges[r]}</span>}
              </button>
            );
          })}
        </nav>
      )}
      {isSub && (
        <nav className="subtabs back">
          <button onClick={() => openSection(section)}>
            <ChevronLeft size={18} /> <span>{S.title}</span>
          </button>
        </nav>
      )}

      <main className="content" key={route}>
        {children}
      </main>

      {onAdd && (
        <button className="fab global-fab" onClick={onAdd} aria-label="Add something">
          <Plus size={26} />
        </button>
      )}

      <nav className="bottombar">
        {tabs.map(({ id, label, Icon, badge, danger }) => (
          <button key={id} className={section === id ? 'active' : ''} data-sec={id} onClick={() => (section === id && S.routes.includes(route) ? go(S.routes[0]) : openSection(id))} aria-label={label}>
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
            {['today', 'home', 'together', 'athens', 'me'].map((id) => (
              <div className="drawer-section" key={id} data-sec={id}>
                {SECTIONS[id].routes.length > 1 && <span className="drawer-label">{__t(SECTIONS[id].label)}</span>}
                {SECTIONS[id].routes.map((r) => (
                  <DrawerLink key={r} r={r} route={route} go={go} />
                ))}
              </div>
            ))}
            <div className="drawer-section">
              <span className="drawer-label">{__t('More')}</span>
              {['purchased', 'completed', 'stores', 'analytics', 'settings'].map((r) => (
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
