import { useState } from 'react';
import { Activity as ActivityIcon, BookOpen, HandCoins, ClipboardList, Home, ShoppingCart, Sparkles, Star, Store, Tag, User, Zap, Sprout, CalendarDays, Plane, Receipt, Tv } from 'lucide-react';
import { useApp } from '../store';
import { Avatar, Empty, SelectFilter } from '../components/ui';
import { formatTime, inRange, periodRange, toJsDate } from '../lib/dates';
import { groupByDay, PeriodFilter } from './Purchased';

const ACTIONS = [
  { id: 'all', label: 'All actions' },
  { id: 'added', label: 'Added' },
  { id: 'edited', label: 'Edited' },
  { id: 'purchased', label: 'Purchased' },
  { id: 'completed', label: 'Completed' },
  { id: 'did', label: 'Done together' },
  { id: 'settled', label: 'Settled' },
  { id: 'restored', label: 'Restored' },
  { id: 'renamed', label: 'Renamed' },
  { id: 'deleted', label: 'Deleted' },
  { id: 'joined', label: 'Joined' },
];

const TYPE_ICON = { item: ShoppingCart, chore: ClipboardList, store: Store, household: Home, idea: Sparkles, favorite: Star, category: Tag, debt: HandCoins, recipe: BookOpen, plant: Sprout, event: CalendarDays, trip: Plane, bill: Receipt, watch: Tv };
const TYPE_WORD = { item: '', chore: 'chore', store: 'store', household: '', idea: 'idea', favorite: 'favorite', category: 'category', debt: 'owed', recipe: 'recipe', plant: 'plant', event: 'event', trip: 'trip', bill: 'bill', watch: 'watchlist item' };
const ACTION_WORD = { did: 'did together:' };
const isEl = () => document.documentElement.lang !== 'en';
const EL_VERB = {
  added: 'πρόσθεσε',
  edited: 'επεξεργάστηκε',
  purchased: 'αγόρασε',
  completed: 'ολοκλήρωσε',
  restored: 'επανέφερε',
  renamed: 'μετονόμασε',
  deleted: 'διέγραψε',
  joined: 'μπήκε στο σπίτι',
  did: 'έκαναν μαζί:',
  settled: 'ξόφλησε',
  watered: 'πότισε',
  paid: 'πλήρωσε',
};
const EL_TYPE = { chore: 'τη δουλειά', store: 'το κατάστημα', idea: 'την ιδέα', favorite: 'το αγαπημένο', category: 'την κατηγορία', debt: 'το χρωστούμενο', recipe: 'τη συνταγή', plant: 'το φυτό', event: 'το γεγονός', trip: 'το ταξίδι', bill: 'τον λογαριασμό', watch: 'στη λίστα προβολής' };

export default function ActivityLog() {
  const { activity, members, memberMap, uid } = useApp();
  const [user, setUser] = useState('all');
  const [action, setAction] = useState('all');
  const [period, setPeriod] = useState('all');
  const [custom, setCustom] = useState({});
  const range = periodRange(period, custom);

  const filtered = activity
    .filter((a) => user === 'all' || a.uid === user)
    .filter((a) => action === 'all' || a.action === action)
    .filter((a) => period === 'all' || inRange(toJsDate(a.at), range));

  return (
    <div className="screen">
      <div className="filters">
        <SelectFilter value={user} onChange={setUser} icon={<User size={15} />} options={[{ id: 'all', label: 'Everyone' }, ...members.map((m) => ({ id: m.uid, label: m.name }))]} />
        <SelectFilter value={action} onChange={setAction} icon={<Zap size={15} />} options={ACTIONS} />
        <PeriodFilter period={period} setPeriod={setPeriod} custom={custom} setCustom={setCustom} />
      </div>
      {filtered.length === 0 ? (
        <Empty icon={<ActivityIcon size={34} />} title={activity.length ? 'No matches' : 'No activity yet'} text={activity.length ? 'Try different filters.' : 'Everything you both do shows up here.'} />
      ) : (
        groupByDay(filtered, (a) => toJsDate(a.at)).map((g) => (
          <section key={g.heading} className="group">
            <h3 className="group-head plain">{g.heading}</h3>
            <ul className="list activity-list">
              {g.list.map((a) => {
                const m = memberMap[a.uid] || { name: a.userName, color: '#94a3b8' };
                const Icon = TYPE_ICON[a.type] || ActivityIcon;
                const who = a.uid === uid && !isEl() ? 'You' : m.name || a.userName;
                const d = toJsDate(a.at);
                return (
                  <li key={a.id} className="row compact">
                    <Avatar member={m} size={28} />
                    <div className="row-main">
                      <div className="activity-text">
                        {isEl() ? (
                          <>
                            <strong>{who}</strong> {EL_VERB[a.action] || a.action} {a.type === 'household' ? '' : EL_TYPE[a.type] && a.action !== 'did' ? `${EL_TYPE[a.type]} ` : ''}
                            {a.type !== 'household' && <strong>{a.target}</strong>}
                          </>
                        ) : (
                          <>
                            <strong>{who}</strong> {ACTION_WORD[a.action] || a.action} {TYPE_WORD[a.type] && !ACTION_WORD[a.action] ? `${TYPE_WORD[a.type]} ` : ''}
                            <strong>{a.target}</strong>
                          </>
                        )}
                      </div>
                      <div className="row-meta">
                        {d ? formatTime(d) : ''}
                        {a.details ? ` · ${__t(a.details)}` : ''}
                      </div>
                    </div>
                    <Icon size={16} className={`type-icon ${a.action}`} />
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
