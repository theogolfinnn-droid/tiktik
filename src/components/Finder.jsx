import { useMemo, useState } from 'react';
import { ExternalLink, Search, X } from 'lucide-react';
import { useApp } from '../store';
import { Sheet } from './ui';
import { goTo } from './Layout';
import { matches } from '../lib/format';

const ADD_OPTIONS = [
  { id: 'item', icon: '🛒', label: 'Something to buy', route: 'shopping', intent: () => ({ click: '.fab' }) },
  { id: 'chore', icon: '🧹', label: 'Chore', route: 'chores', intent: () => ({ click: '.fab' }) },
  { id: 'recipe', icon: '🍲', label: 'Recipe', route: 'meals', intent: () => ({ tab: __t('Recipes'), focus: '.quick-add input' }) },
  { id: 'event', icon: '📅', label: 'Event', route: 'calendar', intent: () => ({ click: '.fab' }) },
  { id: 'bill', icon: '💶', label: 'Bill', route: 'bills', intent: () => ({ click: '.fab' }) },
  { id: 'watch', icon: '📺', label: 'Something to watch', route: 'watch', intent: () => ({ focus: '.watch-add input' }) },
  { id: 'trip', icon: '✈️', label: 'Trip', route: 'trips', intent: () => ({ click: '.trips-screen > .fab' }) },
  { id: 'plant', icon: '🪴', label: 'Plant', route: 'plants', intent: () => ({ click: '.fab' }) },
  { id: 'idea', icon: '💡', label: 'Idea for us', route: 'together', intent: () => ({ tab: __t('Things to do'), click: '.fab' }) },
  { id: 'place', icon: '⭐', label: 'Favorite place', route: 'together', intent: () => ({ tab: __t('★ Favorites'), click: '.fab' }) },
  { id: 'owed', icon: '💶', label: 'Money owed', route: 'owed', intent: () => ({ focus: '.quick-add input' }) },
  { id: 'todo', icon: '☑️', label: 'My to-do', route: 'mylist', intent: () => ({ tab: __t('To-do'), focus: '.quick-add input' }) },
  { id: 'note', icon: '📝', label: 'Note', route: 'mylist', intent: () => ({ tab: __t('Notes'), click: '.fab' }) },
  { id: 'schedule', icon: '📅', label: 'My schedule', route: 'schedule', intent: () => null },
];

export function AddSheet({ onClose }) {
  const pick = (o) => {
    onClose();
    goTo(o.route, o.intent());
  };
  return (
    <Sheet open onClose={onClose} title="Add">
      <div className="add-grid">
        {ADD_OPTIONS.map((o) => (
          <button key={o.id} className="add-tile" data-add={o.id} onClick={() => pick(o)}>
            <span className="add-emoji">{o.icon}</span>
            <span>{__t(o.label)}</span>
          </button>
        ))}
      </div>
    </Sheet>
  );
}

const readAthens = () => {
  try {
    return JSON.parse(localStorage.getItem('tiktik-athens-4') || 'null');
  } catch {
    return null;
  }
};

const ATHENS_GROUPS = ['music', 'concerts', 'theatre', 'standup', 'cinema', 'city'];

export function SearchSheet({ onClose }) {
  const { items, chores, recipes, ideas, favorites, todos, notes, plants, allEvents, trips, bills, watch } = useApp();
  const [q, setQ] = useState('');
  const athens = useMemo(readAthens, []);
  const groups = useMemo(() => {
    if (q.trim().length < 2) return [];
    const has = (...fields) => matches(q, ...fields.filter(Boolean).map(String));
    const out = [
      { label: 'Shopping', icon: '🛒', list: items.filter((i) => has(i.product)).map((i) => ({ id: i.id, title: i.product, sub: i.purchased ? __t('Purchased') : null, route: i.purchased ? 'purchased' : 'shopping', intent: { search: i.product } })) },
      { label: 'Chores', icon: '🧹', list: chores.filter((c) => !c.completed && has(c.task)).map((c) => ({ id: c.id, title: c.task, route: 'chores' })) },
      { label: 'Calendar', icon: '📅', list: allEvents.filter((e) => has(e.title, e.location, e.notes)).map((e) => ({ id: e.id, title: e.title, sub: e.date, route: 'calendar' })) },
      { label: 'Trips', icon: '✈️', list: trips.filter((t) => has(t.name, t.notes)).map((t) => ({ id: t.id, title: `${t.emoji || ''} ${t.name}`, route: 'trips' })) },
      { label: 'Bills', icon: '💶', list: bills.filter((b) => !b.paid && has(b.name)).map((b) => ({ id: b.id, title: b.name, sub: b.due, route: 'bills' })) },
      { label: 'Watchlist', icon: '📺', list: watch.filter((w) => has(w.title, w.notes)).map((w) => ({ id: w.id, title: w.title, route: 'watch' })) },
      { label: 'Plants', icon: '🪴', list: plants.filter((p) => has(p.name, p.notes)).map((p) => ({ id: p.id, title: `${p.icon || ''} ${p.name}`, route: 'plants' })) },
      { label: 'Recipes', icon: '🍲', list: recipes.filter((r) => has(r.name, ...(r.ingredients || []).map((i) => i.product))).map((r) => ({ id: r.id, title: r.name, route: 'meals', intent: { tab: __t('Recipes'), search: r.name } })) },
      { label: 'Ideas', icon: '💡', list: ideas.filter((i) => has(i.title, i.notes)).map((i) => ({ id: i.id, title: i.title, sub: i.done ? __t('Done') : null, route: 'together', intent: { tab: __t('Things to do'), search: i.title } })) },
      { label: 'Favorite places', icon: '⭐', list: favorites.filter((f) => has(f.name, f.area, f.cuisine, f.notes)).map((f) => ({ id: f.id, title: f.name, sub: [f.area, f.cuisine].filter(Boolean).join(' · '), route: 'together', intent: { tab: __t('★ Favorites'), search: f.name } })) },
      { label: 'My List', icon: '☑️', list: todos.filter((t) => has(t.title, t.notes)).map((t) => ({ id: t.id, title: t.title, route: 'mylist', intent: { tab: __t('To-do') } })) },
      { label: 'Notes', icon: '📝', list: notes.filter((n) => has(n.title, n.body)).map((n) => ({ id: n.id, title: n.title || String(n.body || '').slice(0, 60), route: 'mylist', intent: { tab: __t('Notes') } })) },
    ];
    if (athens) {
      const ev = ATHENS_GROUPS.flatMap((k) => athens[k] || []).filter((e) => has(e.title, e.venue, e.place)).slice(0, 15);
      out.push({ label: 'Athens', icon: '🎟', list: ev.map((e) => ({ id: `${e.id}-${e.title}`, title: e.title, sub: [e.venue || e.place, e.date || e.from].filter(Boolean).join(' · '), link: e.link })) });
    }
    return out.filter((g) => g.list.length).map((g) => ({ ...g, list: g.list.slice(0, 8) }));
  }, [q, items, chores, recipes, ideas, favorites, todos, notes, plants, allEvents, trips, bills, watch, athens]);

  const open = (r) => {
    if (r.link) return window.open(r.link, '_blank', 'noopener');
    onClose();
    goTo(r.route, r.intent);
  };

  return (
    <Sheet open onClose={onClose} title="Search">
      <label className="search finder-input">
        <Search size={17} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Products, recipes, places, events…" type="search" autoFocus enterKeyHint="search" />
        {q && (
          <button className="icon-btn small" onClick={() => setQ('')} aria-label="Clear search">
            <X size={16} />
          </button>
        )}
      </label>
      {q.trim().length >= 2 && !groups.length && <p className="muted finder-empty">{__t('Nothing found')}</p>}
      {groups.map((g) => (
        <section key={g.label} className="finder-group">
          <h3 className="section-title">
            {g.icon} {__t(g.label)}
          </h3>
          <ul className="list">
            {g.list.map((r) => (
              <li key={r.id} className="row finder-row" onClick={() => open(r)}>
                <div className="grow">
                  <strong>{r.title}</strong>
                  {r.sub && <div className="muted small">{r.sub}</div>}
                </div>
                {r.link && <ExternalLink size={16} className="muted" />}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </Sheet>
  );
}
