import { useEffect, useMemo, useState } from 'react';
import { CalendarCheck, CalendarPlus, CalendarDays, Clapperboard, ExternalLink, Film, Landmark, Plus, Star, X as XIcon, BellRing, Heart, Loader2, MapPin, Music, Mic, RefreshCw, Tag, Theater, Trophy } from 'lucide-react';
import { auth } from '../firebase';
import { recipeAiUrl } from '../config';
import { useApp } from '../store';
import { Chips, Empty, SearchBar, Segmented, SelectFilter, useToast } from '../components/ui';
import { addIdea, saveAthensWatch } from '../actions';
import { LOCALE, addDays, todayStr } from '../lib/dates';
import { nextFreeMuseumDays } from '../lib/museums';
import { EventSheet } from './Calendar';

const CACHE = 'tiktik-athens-4';
const SEEN = 'tiktik-athens-seen';
const athensUrl = recipeAiUrl ? recipeAiUrl.replace(/\/+$/, '') + '/athens' : '';

const readCache = () => {
  try {
    return JSON.parse(localStorage.getItem(CACHE)) || null;
  } catch {
    return null;
  }
};

const dayLabel = (d, today) => {
  if (d === today) return __t('Today');
  if (d === addDays(today, 1)) return __t('Tomorrow');
  const [y, m, day] = d.split('-').map(Number);
  return new Date(y, m - 1, day).toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'short' });
};

const shortDay = (d, today) => {
  if (d === today) return __t('Today');
  if (d === addDays(today, 1)) return __t('Tomorrow');
  const [y, m, day] = d.split('-').map(Number);
  return new Date(y, m - 1, day).toLocaleDateString(LOCALE, { weekday: 'short', day: 'numeric' });
};

function useAthens() {
  const [data, setData] = useState(readCache);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = async (refresh = false) => {
    if (!athensUrl) return;
    if (!navigator.onLine) return setError(__t('You need internet for this.'));
    setBusy(true);
    setError('');
    try {
      const token = await auth.currentUser.getIdToken();
      const get = async (method, part) => {
        const res = await fetch(part ? `${athensUrl}?part=${part}` : athensUrl, { method, headers: { Authorization: `Bearer ${token}` } });
        const d = await res.json();
        if (!res.ok) throw new Error();
        return d;
      };
      let d;
      if (refresh) {
        await get('POST', 'a');
        await get('POST', 'c');
        d = await get('POST', 'b');
      } else d = await get('GET');
      setData(d);
      try {
        localStorage.setItem(CACHE, JSON.stringify(d));
      } catch {}
    } catch {
      setError(__t('Something went wrong. Try again.'));
    }
    setBusy(false);
  };

  useEffect(() => {
    const age = data?.updatedAt ? Date.now() - new Date(data.updatedAt).getTime() : Infinity;
    if (age > 30 * 60 * 1000) load();
  }, []);

  return { data, busy, error, load };
}

const norm = (t) => String(t || '').toLocaleLowerCase('el').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9α-ω]/g, '');

function useCinemaFilter(kind, id) {
  const [state, setState] = useState({ key: '', data: null, busy: false, error: false });
  const key = id && id !== 'all' ? `${kind}:${id}` : '';
  useEffect(() => {
    if (!key) return setState({ key: '', data: null, busy: false, error: false });
    let alive = true;
    setState({ key, data: null, busy: true, error: false });
    (async () => {
      try {
        const token = await auth.currentUser.getIdToken();
        const res = await fetch(`${athensUrl}/cinema?kind=${kind}&id=${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${token}` } });
        const d = await res.json();
        if (!res.ok) throw new Error();
        if (alive) setState({ key, data: { links: new Set(d.links), titles: new Set((d.titles || []).map(norm)) }, busy: false, error: false });
      } catch {
        if (alive) setState({ key, data: null, busy: false, error: true });
      }
    })();
    return () => {
      alive = false;
    };
  }, [key]);
  return state;
}

const inFilter = (f, film) => !f.data || f.data.links.has(film.link) || f.data.titles.has(norm(film.title));

const WHEN = [
  { id: 'all', label: 'Any day' },
  { id: 'today', label: 'Today' },
  { id: 'tomorrow', label: 'Tomorrow' },
  { id: 'weekend', label: 'This weekend' },
  { id: 'week', label: 'Next 7 days' },
];

function whenDays(when, today) {
  if (when === 'today') return [today];
  if (when === 'tomorrow') return [addDays(today, 1)];
  if (when === 'week') return Array.from({ length: 7 }, (_, i) => addDays(today, i));
  if (when === 'weekend') {
    const [y, m, d] = today.split('-').map(Number);
    const dow = new Date(y, m - 1, d).getDay();
    const toSat = (6 - dow + 7) % 7;
    const sat = dow === 0 ? addDays(today, -1) : addDays(today, toSat);
    return [sat, addDays(sat, 1)].filter((x) => x >= today);
  }
  return null;
}

function Shows({ plays, filters, save, cat, catName, Icon, searchLabel }) {
  const today = todayStr();
  const [which, setWhich] = useState('all');
  const [genre, setGenre] = useState('all');
  const [city, setCity] = useState('all');
  const [when, setWhen] = useState('all');
  const [tag, setTag] = useState('all');
  const [q, setQ] = useState('');
  const f = filters || { genre: [], city: [], tag: [] };
  const days = whenDays(when, today);
  const shown = plays.filter(
    (p) =>
      (which === 'all' || p.new) &&
      (genre === 'all' || p.genres?.includes(genre)) &&
      (city === 'all' || p.cities?.includes(city)) &&
      (tag === 'all' || p.tags?.includes(tag)) &&
      (!days || p.days?.some((d) => days.includes(d))) &&
      (!q || norm(`${p.title} ${p.venue}`).includes(norm(q)))
  );
  const nameOf = (list, id) => list.find((x) => x.id === id)?.name;
  return (
    <>
      <Chips
        options={[
          { id: 'all', label: 'All', count: plays.length },
          { id: 'new', label: 'New shows', count: plays.filter((p) => p.new).length },
        ]}
        value={which}
        onChange={setWhich}
      />
      <div className="filters athens-filters">
        {f.genre?.length > 0 && <SelectFilter value={genre} onChange={setGenre} icon={<Icon size={15} />} options={[{ id: 'all', label: 'Any genre' }, ...f.genre.map((x) => ({ id: x.id, label: x.name }))]} />}
        {f.city?.length > 0 && <SelectFilter value={city} onChange={setCity} icon={<MapPin size={15} />} options={[{ id: 'all', label: 'Any area' }, ...f.city.map((x) => ({ id: x.id, label: x.name }))]} />}
        <SelectFilter value={when} onChange={setWhen} icon={<CalendarDays size={15} />} options={WHEN} />
        {f.tag?.length > 0 && <SelectFilter value={tag} onChange={setTag} icon={<Tag size={15} />} options={[{ id: 'all', label: 'Any tag' }, ...f.tag.map((x) => ({ id: x.id, label: x.name }))]} />}
      </div>
      {plays.length > 10 && <SearchBar value={q} onChange={setQ} placeholder={searchLabel} />}
      {shown.length ? (
        <ul className="list">
          {shown.map((p, i) => (
            <Row
              key={p.link || i}
              title={p.title}
              meta={[p.new ? __t('New') : null, p.venue, p.dates].filter(Boolean).join(' · ')}
              sub={(p.genres || []).map((g) => nameOf(f.genre, g)).filter(Boolean).join(', ')}
              link={p.link}
              onSave={() => save({ title: p.title, notes: [p.venue, p.dates].filter(Boolean).join(' · ') || null, link: p.link }, cat, catName)}
              go={{ title: p.title, place: p.venue, link: p.link }}
            />
          ))}
        </ul>
      ) : (
        <Empty icon={<Icon size={34} />} title="Nothing found" text="Try other filters." />
      )}
    </>
  );
}

function Cinema({ data, save }) {
  const [which, setWhich] = useState('all');
  const [category, setCategory] = useState('all');
  const [place, setPlace] = useState('all');
  const [area, setArea] = useState('all');
  const [q, setQ] = useState('');
  const f = data.cinemaFilters || { category: [], place: [], area: [] };
  const films = data.cinema || [];
  const fc = useCinemaFilter('category', category);
  const fp = useCinemaFilter('place', place);
  const fa = useCinemaFilter('area', area);
  const busy = fc.busy || fp.busy || fa.busy;
  const failed = fc.error || fp.error || fa.error;
  const shown = films.filter((m) => (which === 'all' || m.new) && inFilter(fc, m) && inFilter(fp, m) && inFilter(fa, m) && (!q || norm(`${m.title} ${m.original}`).includes(norm(q))));
  return (
    <>
      <Chips
        options={[
          { id: 'all', label: 'All', count: films.length },
          { id: 'new', label: 'New films', count: films.filter((m) => m.new).length },
        ]}
        value={which}
        onChange={setWhich}
      />
      <div className="filters athens-filters">
        {f.category?.length > 0 && <SelectFilter value={category} onChange={setCategory} icon={<Clapperboard size={15} />} options={[{ id: 'all', label: 'Any category' }, ...f.category.map((x) => ({ id: x.id, label: x.name }))]} />}
        {f.place?.length > 0 && <SelectFilter value={place} onChange={setPlace} icon={<Film size={15} />} options={[{ id: 'all', label: 'Any cinema' }, ...f.place.map((x) => ({ id: x.id, label: x.name }))]} />}
        {f.area?.length > 0 && <SelectFilter value={area} onChange={setArea} icon={<MapPin size={15} />} options={[{ id: 'all', label: 'Any area' }, ...f.area.map((x) => ({ id: x.id, label: x.name }))]} />}
      </div>
      {films.length > 10 && <SearchBar value={q} onChange={setQ} placeholder="Search film" />}
      {failed && <p className="notice warn">{__t('Something went wrong. Try again.')}</p>}
      {busy ? (
        <div className="athens-loading">
          <Loader2 size={22} className="spin" /> Looking at what's on…
        </div>
      ) : shown.length ? (
        <ul className="list">
          {shown.map((m, i) => (
            <Row
              key={m.link || i}
              title={m.original ? `${m.title} · ${m.original}` : m.title}
              meta={[m.new ? __t('New this week') : null, m.genre].filter(Boolean).join(' · ')}
              link={m.link}
              onSave={() => save({ title: m.title, notes: m.genre || null, link: m.link }, 'movies', 'Ταινίες')}
              go={{ title: `🎬 ${m.title}`, link: m.link }}
            />
          ))}
        </ul>
      ) : (
        <Empty icon={<Film size={34} />} title="No films found" text="Try other filters." />
      )}
    </>
  );
}

const KIND = {
  music: { icon: '🎧', label: 'Club & DJ' },
  concert: { icon: '🎸', label: 'Concert' },
  theatre: { icon: '🎭', label: 'Theatre' },
  standup: { icon: '🎤', label: 'Stand-up' },
  cinema: { icon: '🎬', label: 'Cinema' },
  city: { icon: '📍', label: 'City' },
};

const KIND_CAT = { music: ['concerts', 'Συναυλίες'], concert: ['concerts', 'Συναυλίες'], theatre: ['theatre', 'Θέατρο'], standup: ['standup', 'Stand-up'], cinema: ['movies', 'Ταινίες'], city: ['outings', 'Εκδρομές'] };

const fmtDay = (d) => {
  const [y, m, day] = d.split('-').map(Number);
  return new Date(y, m - 1, day).toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' });
};

function WatchEditor() {
  const { userDoc, uid } = useApp();
  const list = userDoc?.athensWatch || [];
  const [v, setV] = useState('');
  const add = () => {
    const t = v.trim();
    if (!t || list.some((x) => norm(x) === norm(t))) return setV('');
    saveAthensWatch(uid, [...list, t]);
    setV('');
  };
  return (
    <div className="card watch-card">
      <div className="watch-head">
        <Star size={16} /> <strong>{__t('I follow')}</strong>
        <span className="muted small">{__t('artists, comedians, venues, words')}</span>
      </div>
      {list.length > 0 && (
        <div className="watch-chips">
          {list.map((w) => (
            <span key={w} className="watch-chip">
              {w}
              <button onClick={() => saveAthensWatch(uid, list.filter((x) => x !== w))} aria-label="Remove">
                <XIcon size={13} />
              </button>
            </span>
          ))}
        </div>
      )}
      <form
        className="watch-add"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <input value={v} onChange={(e) => setV(e.target.value)} placeholder="e.g. Fisfis, Gazarte, techno" aria-label="Add something to follow" />
        <button className="btn small" disabled={!v.trim()}>
          <Plus size={16} /> Add
        </button>
      </form>
    </div>
  );
}

function NewsTab({ feed, save }) {
  const { userDoc } = useApp();
  const watch = (userDoc?.athensWatch || []).map(norm).filter(Boolean);
  const [kind, setKind] = useState('all');
  const [onlyWatch, setOnlyWatch] = useState(false);
  const [lastSeen] = useState(() => {
    try {
      return localStorage.getItem(SEEN) || '';
    } catch {
      return '';
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(SEEN, todayStr());
    } catch {}
  }, []);
  const isWatched = (x) => watch.some((w) => norm(`${x.title} ${x.sub}`).includes(w));
  const items = feed.filter((x) => (kind === 'all' || x.kind === kind) && (!onlyWatch || isWatched(x)));
  const days = [...new Set(items.map((x) => x.at))].sort().reverse();
  const counts = Object.fromEntries(Object.keys(KIND).map((k) => [k, feed.filter((x) => x.kind === k).length]));
  return (
    <>
      <WatchEditor />
      <Chips
        options={[
          { id: 'all', label: 'All', count: feed.length },
          ...Object.entries(KIND)
            .filter(([k]) => counts[k])
            .map(([k, v]) => ({ id: k, label: v.label, icon: v.icon, count: counts[k] })),
        ]}
        value={kind}
        onChange={setKind}
      />
      {watch.length > 0 && (
        <Segmented
          options={[
            { id: 'all', label: 'Everything new' },
            { id: 'watch', label: 'Only what I follow' },
          ]}
          value={onlyWatch ? 'watch' : 'all'}
          onChange={(x) => setOnlyWatch(x === 'watch')}
        />
      )}
      {items.length ? (
        days.map((d) => (
          <section key={d}>
            <h3 className="section-title">
              {d === todayStr() ? __t('Announced today') : d === addDays(todayStr(), -1) ? __t('Announced yesterday') : fmtDay(d)}
              {d > lastSeen && lastSeen && <span className="new-dot" />}
            </h3>
            <ul className="list">
              {items
                .filter((x) => x.at === d)
                .sort((a, b) => Number(isWatched(b)) - Number(isWatched(a)) || (b.score || 0) - (a.score || 0))
                .map((x) => (
                  <Row
                    key={`${x.kind}${x.id}`}
                    title={`${isWatched(x) ? '⭐ ' : ''}${KIND[x.kind]?.icon || ''} ${x.title}`}
                    meta={[x.free ? __t('Free') : null, String(x.sub || '').replace(/\d{4}-\d{2}-\d{2}/g, (m) => shortDate(m))].filter(Boolean).join(' · ')}
                    link={x.link}
                    onSave={() => save({ title: x.title, notes: x.sub || null, link: x.link, date: x.when || null }, ...(KIND_CAT[x.kind] || []))}
                    go={{ title: x.title, date: x.when, link: x.link }}
                  />
                ))}
            </ul>
          </section>
        ))
      ) : (
        <Empty icon={<BellRing size={34} />} title="Nothing new yet" text="New announcements show up here every day. The first ones arrive tomorrow." />
      )}
    </>
  );
}

const ACT_KINDS = {
  music: { icon: '🎶', label: 'Music' },
  exhibition: { icon: '🖼', label: 'Exhibitions' },
  kids: { icon: '🧸', label: 'For kids' },
  theatre: { icon: '🎭', label: 'Performances' },
  walk: { icon: '🚶', label: 'Walks & tours' },
  market: { icon: '🛍', label: 'Markets' },
  workshop: { icon: '✂️', label: 'Workshops' },
  cinema: { icon: '🎬', label: 'Screenings' },
  talk: { icon: '🎙', label: 'Talks' },
  sport: { icon: '🏃', label: 'Sport' },
  festive: { icon: '✨', label: 'Festive' },
  other: { icon: '📍', label: 'Other' },
};

const spanDays = (e) => (e.from && e.to ? Math.round((Date.parse(e.to) - Date.parse(e.from)) / 86400000) : 0);

function CityTab({ items, save }) {
  const today = todayStr();
  const [kind, setKind] = useState('all');
  const [when, setWhen] = useState('all');
  const [onlyFree, setOnlyFree] = useState(false);
  const days = whenDays(when, today);
  const free = nextFreeMuseumDays(today, 3);
  const kindOf = (e) => (ACT_KINDS[e.kind] ? e.kind : 'other');
  const matchesWhen = (e) => !days || days.some((d) => (!e.from || e.from <= d) && (!e.to || e.to >= d));
  const base = items.filter((e) => (!e.to || e.to >= today) && (!onlyFree || e.free) && matchesWhen(e));
  const shown = base.filter((e) => kind === 'all' || kindOf(e) === kind);
  const ongoing = shown.filter((e) => spanDays(e) >= 2 && e.from <= today);
  const dated = shown.filter((e) => !ongoing.includes(e));
  const groups = [...new Set(dated.map((e) => (e.from < today ? today : e.from)))].sort();
  const counts = {};
  base.forEach((e) => (counts[kindOf(e)] = (counts[kindOf(e)] || 0) + 1));
  const row = (e, long) => (
    <Row
      key={e.id}
      title={`${ACT_KINDS[kindOf(e)].icon} ${e.title}`}
      meta={[e.free ? __t('Free') : null, long ? __tt('until {0}', [shortDate(e.to)]) : e.to && e.to !== e.from ? `${shortDate(e.from)} – ${shortDate(e.to)}` : null, e.time && e.endTime ? `${e.time}–${e.endTime}` : e.time, e.place, e.area].filter(Boolean).join(' · ')}
      link={e.link}
      onSave={() => save({ title: e.title, notes: [e.place, e.area, e.time].filter(Boolean).join(' · ') || null, link: e.link, date: long ? null : e.from }, 'outings', 'Εκδρομές')}
      go={{ title: e.title, date: long ? null : e.from, time: e.time, endTime: e.endTime, place: [e.place, e.area].filter(Boolean).join(', '), link: e.link }}
    />
  );
  return (
    <>
      <div className="card museum-card">
        <Landmark size={18} />
        <div>
          <strong>{__t('Free entry to public museums')}</strong>
          <div className="muted small">{free.map((d) => (d === today ? __t('Today') : fmtDay(d))).join(' · ')}</div>
        </div>
      </div>
      <div className="filters athens-filters">
        <SelectFilter value={when} onChange={setWhen} icon={<CalendarDays size={15} />} options={WHEN} />
        <button className={`chip ${onlyFree ? 'active' : ''}`} onClick={() => setOnlyFree(!onlyFree)} aria-pressed={onlyFree}>
          🆓 {__t('Free only')}
        </button>
      </div>
      <Chips
        options={[{ id: 'all', label: 'All', count: base.length }, ...Object.entries(ACT_KINDS).filter(([k]) => counts[k]).map(([k, v]) => ({ id: k, label: v.label, icon: v.icon, count: counts[k] }))]}
        value={counts[kind] || kind === 'all' ? kind : 'all'}
        onChange={setKind}
      />
      {shown.length === 0 && <Empty icon={<Landmark size={34} />} title="Nothing found" text="Try other filters." />}
      {groups.map((d) => (
        <section key={d}>
          <h3 className="section-title">{d === today ? __t('Today') : d === addDays(today, 1) ? __t('Tomorrow') : fmtDay(d)}</h3>
          <ul className="list">{dated.filter((e) => (e.from < today ? today : e.from) === d).map((e) => row(e, false))}</ul>
        </section>
      ))}
      {ongoing.length > 0 && (
        <section>
          <h3 className="section-title">{__t('Running now')}</h3>
          <ul className="list">{ongoing.map((e) => row(e, true))}</ul>
        </section>
      )}
    </>
  );
}

const shortDate = (d) => {
  const [y, m, day] = d.split('-').map(Number);
  return new Date(y, m - 1, day).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' });
};

function Row({ title, meta, sub, link, onSave, go }) {
  const { allEvents } = useApp();
  const inCal = !!go && allEvents.some((ev) => (link && ev.link === link) || (ev.title === go.title && (!go.date || ev.date === go.date)));
  return (
    <li className="row athens-row">
      <div className="row-main">
        <div className="row-title wrap">{title}</div>
        {meta && <div className="row-meta">{meta}</div>}
        {sub && <div className="row-note">{sub}</div>}
      </div>
      <div className="athens-actions">
        {go && (
          <button className={`icon-btn ${inCal ? 'in-cal' : ''}`} onClick={() => openGo(go)} aria-label={inCal ? 'In the calendar' : "I'm going — add to calendar"} title={inCal ? 'In the calendar' : "I'm going — add to calendar"}>
            {inCal ? <CalendarCheck size={18} /> : <CalendarPlus size={18} />}
          </button>
        )}
        {onSave && (
          <button className="icon-btn" onClick={onSave} aria-label="Save to Together" title="Save to Together">
            <Heart size={18} />
          </button>
        )}
        {link && (
          <a className="icon-btn" href={link} target="_blank" rel="noreferrer" aria-label="Open link" title="Open link">
            <ExternalLink size={18} />
          </a>
        )}
      </div>
    </li>
  );
}

let openGo = () => {};

function goPreset(g) {
  const today = todayStr();
  const date = g.date && g.date >= today ? g.date : today;
  const time = /^\d{1,2}:\d{2}/.test(g.time || '') ? g.time.slice(0, 5).padStart(5, '0') : null;
  const endIso = g.end && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(g.end) ? g.end : null;
  const endTime = endIso ? endIso.slice(11, 16) : /^\d{1,2}:\d{2}$/.test(g.endTime || '') ? g.endTime.padStart(5, '0') : '';
  const endDate = endIso && endIso.slice(0, 10) > date ? endIso.slice(0, 10) : '';
  return { title: g.title, date, endDate, allDay: !time, time: time || '20:00', endTime, location: g.place || '', link: g.link || '', kind: 'social', reminders: time ? [1440, 120] : [0], notify: 'both', private: false };
}

export default function Athens() {
  const [goSheet, setGoSheet] = useState(null);
  openGo = (g) => setGoSheet(goPreset(g));
  const { ctx, togetherCats } = useApp();
  const toast = useToast();
  const { data, busy, error, load } = useAthens();
  const [tab, setTab] = useState('new');
  const [day, setDay] = useState('all');
  const [sport, setSport] = useState('all');
  const [onlyTop, setOnlyTop] = useState(true);
  const today = todayStr();

  const catId = (id, name) => togetherCats.find((c) => c.id === id)?.id || togetherCats.find((c) => c.name === name)?.id || null;
  const save = (v, cat, catName) => {
    addIdea(ctx, { ...v, categoryId: (cat && catId(cat, catName)) || (cat === 'standup' ? catId('theatre', 'Θέατρο') : null) });
    toast(__tt('Saved to Together: {0}', [v.title]));
  };

  const nowMs = Date.now();
  const isLive = (e) => {
    const st = e.start ? Date.parse(e.start) : NaN;
    const en = e.end ? Date.parse(e.end) : NaN;
    return st <= nowMs && en > nowMs && en - st <= 48 * 3600 * 1000;
  };
  const music = useMemo(
    () =>
      (data?.music || [])
        .filter((e) => (e.date >= today && e.date <= addDays(today, 6)) || isLive(e))
        .sort((a, b) => Number(isLive(b)) - Number(isLive(a)) || (a.date + (a.time || '')).localeCompare(b.date + (b.time || ''))),
    [data, today]
  );
  const liveCount = music.filter(isLive).length;
  const musicDays = useMemo(() => [...new Set(music.map((e) => e.date))].sort(), [music]);
  const shownMusic = day === 'all' ? music : day === 'live' ? music.filter(isLive) : music.filter((e) => e.date === day && !isLive(e));

  const matches = useMemo(
    () => (data?.matches || []).filter((m) => m.date >= today && m.date <= addDays(today, 7) && (sport === 'all' || m.sport === sport) && (!onlyTop || m.top)),
    [data, today, sport, onlyTop]
  );
  const matchDays = [...new Set(matches.map((m) => m.date))].sort();

  if (!athensUrl) return <div className="screen" />;

  const updated = data?.updatedAt ? new Date(data.updatedAt).toLocaleString(LOCALE, { weekday: 'short', hour: '2-digit', minute: '2-digit' }) : null;

  return (
    <div className="screen athens">
      {goSheet && <EventSheet preset={goSheet} date={goSheet.date} onClose={() => setGoSheet(null)} />}
      <Chips
        className="athens-tabs"
        options={[
          { id: 'new', label: 'Latest', icon: '🆕' },
          { id: 'music', label: 'Club & DJ', icon: '🎧' },
          { id: 'concerts', label: 'Concerts', icon: '🎸' },
          { id: 'theatre', label: 'Theatre', icon: '🎭' },
          { id: 'standup', label: 'Stand-up', icon: '🎤' },
          { id: 'cinema', label: 'Cinema', icon: '🎬' },
          { id: 'city', label: 'City & free', icon: '📍' },
          { id: 'matches', label: 'Matches', icon: '⚽' },
        ]}
        value={tab}
        onChange={setTab}
      />

      {!data && busy && (
        <div className="athens-loading">
          <Loader2 size={22} className="spin" /> Looking at what's on…
        </div>
      )}
      {error && <p className="notice warn">{error}</p>}

      {data && tab === 'new' && <NewsTab feed={data.feed || []} save={save} />}

      {data && tab === 'concerts' && <Shows key="concerts" plays={data.concerts || []} filters={data.concertsFilters} save={save} cat="concerts" catName="Συναυλίες" Icon={Music} searchLabel={__t('Search artist or venue')} />}

      {data && tab === 'city' && <CityTab items={data.city || []} save={save} />}

      {data && tab === 'music' && (
        <>
          <Chips
            className="athens-days"
            options={[
              { id: 'all', label: 'This week', count: music.length },
              ...(liveCount ? [{ id: 'live', label: 'On now', icon: '🔴', count: liveCount }] : []),
              ...musicDays.filter((d) => d >= today).map((d) => ({ id: d, label: shortDay(d, today), count: music.filter((e) => e.date === d && !isLive(e)).length })),
            ]}
            value={musicDays.includes(day) || (day === 'live' && liveCount) ? day : 'all'}
            onChange={setDay}
          />
          {shownMusic.length ? (
            <ul className="list">
              {shownMusic.map((e) => (
                <Row
                  key={e.id}
                  title={e.title}
                  meta={[isLive(e) ? `🔴 ${__t('On now')}${e.end ? ` · ${__tt('until {0}', [e.end.slice(11, 16)])}` : ''}` : shortDay(e.date, today) + (e.time ? ` ${e.time}${e.end ? `–${e.end.slice(11, 16)}` : ''}` : ''), e.venue].filter(Boolean).join(' · ')}
                  sub={[e.artists?.length ? e.artists.join(', ') : null, e.going ? __tt('{0} going', [e.going]) : null].filter(Boolean).join(' · ')}
                  link={e.link}
                  onSave={() => save({ title: e.title, notes: [e.venue, e.time].filter(Boolean).join(' · ') || null, link: e.link, date: e.date }, 'concerts', 'Συναυλίες')}
                  go={{ title: e.title, date: e.date, time: e.time, end: e.end, place: e.venue, link: e.link }}
                />
              ))}
            </ul>
          ) : (
            <Empty icon={<Music size={34} />} title="No events found" text="Resident Advisor has nothing listed for these days yet." />
          )}
        </>
      )}

      {data && tab === 'theatre' && <Shows key="theatre" plays={data.theatre || []} filters={data.theatreFilters} save={save} cat="theatre" catName="Θέατρο" Icon={Theater} searchLabel={__t('Search title or theatre')} />}

      {data && tab === 'standup' && <Shows key="standup" plays={data.standup || []} filters={data.standupFilters} save={save} cat="standup" catName="Stand-up" Icon={Mic} searchLabel={__t('Search comedian or venue')} />}

      {data && tab === 'cinema' && <Cinema data={data} save={save} />}

      {data && tab === 'matches' && (
        <>
          <div className="chips-row">
            <Chips
              options={[
                { id: 'all', label: 'All' },
                { id: 'football', label: 'Football', icon: '⚽' },
                { id: 'basketball', label: 'Basketball', icon: '🏀' },
              ]}
              value={sport}
              onChange={setSport}
            />
          </div>
          <Segmented
            options={[
              { id: 'top', label: 'Big games' },
              { id: 'all', label: 'Everything' },
            ]}
            value={onlyTop ? 'top' : 'all'}
            onChange={(v) => setOnlyTop(v === 'top')}
          />
          {matches.length ? (
            matchDays.map((d) => (
              <section key={d}>
                <h3 className="section-title">{dayLabel(d, today)}</h3>
                <ul className="list">
                  {matches
                    .filter((m) => m.date === d)
                    .map((m, i) => (
                      <Row key={m.id || i} title={`${m.sport === 'basketball' ? '🏀' : '⚽'} ${m.time} · ${m.match}`} meta={m.competition} go={{ title: `${m.sport === 'basketball' ? '🏀' : '⚽'} ${m.match}`, date: m.date, time: m.time }} />
                    ))}
                </ul>
              </section>
            ))
          ) : (
            <Empty icon={<Trophy size={34} />} title="No matches found" text="Nothing in the next 7 days with these filters." />
          )}
        </>
      )}

      {data && (
        <div className="athens-foot">
          {updated && <span>{__tt('Updated {0}', [updated])}</span>}
          <button className="link small" onClick={() => load(true)} disabled={busy}>
            {busy ? <Loader2 size={14} className="spin" /> : <RefreshCw size={14} />} Refresh
          </button>
        </div>
      )}
    </div>
  );
}
