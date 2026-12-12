import { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Film, Heart, Loader2, Music, RefreshCw, Theater, Trophy } from 'lucide-react';
import { auth } from '../firebase';
import { recipeAiUrl } from '../config';
import { useApp } from '../store';
import { Chips, Empty, Segmented, useToast } from '../components/ui';
import { addIdea } from '../actions';
import { LOCALE, addDays, todayStr } from '../lib/dates';

const CACHE = 'tiktik-athens';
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
      const res = await fetch(athensUrl, { method: refresh ? 'POST' : 'GET', headers: { Authorization: `Bearer ${token}` } });
      const d = await res.json();
      if (!res.ok) throw new Error();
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

function Row({ title, meta, sub, link, onSave }) {
  return (
    <li className="row athens-row">
      <div className="row-main">
        <div className="row-title wrap">{title}</div>
        {meta && <div className="row-meta">{meta}</div>}
        {sub && <div className="row-note">{sub}</div>}
      </div>
      <div className="athens-actions">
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

export default function Athens() {
  const { ctx, togetherCats } = useApp();
  const toast = useToast();
  const { data, busy, error, load } = useAthens();
  const [tab, setTab] = useState('music');
  const [day, setDay] = useState('all');
  const [sport, setSport] = useState('all');
  const [onlyTop, setOnlyTop] = useState(true);
  const today = todayStr();

  const catId = (id, name) => togetherCats.find((c) => c.id === id)?.id || togetherCats.find((c) => c.name === name)?.id || null;
  const save = (v, cat, catName) => {
    addIdea(ctx, { ...v, categoryId: catId(cat, catName) });
    toast(__tt('Saved to Together: {0}', [v.title]));
  };

  const music = useMemo(() => (data?.music || []).filter((e) => e.date >= today).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || ''))), [data, today]);
  const musicDays = useMemo(() => [...new Set(music.map((e) => e.date))].sort(), [music]);
  const shownMusic = day === 'all' ? music : music.filter((e) => e.date === day);

  const matches = useMemo(
    () => (data?.matches || []).filter((m) => m.date >= today && (sport === 'all' || m.sport === sport) && (!onlyTop || m.top)),
    [data, today, sport, onlyTop]
  );
  const matchDays = [...new Set(matches.map((m) => m.date))].sort();

  if (!athensUrl) return <div className="screen" />;

  const updated = data?.updatedAt ? new Date(data.updatedAt).toLocaleString(LOCALE, { weekday: 'short', hour: '2-digit', minute: '2-digit' }) : null;

  return (
    <div className="screen athens">
      <Segmented
        options={[
          { id: 'music', label: 'Music' },
          { id: 'theatre', label: 'Theatre' },
          { id: 'cinema', label: 'Cinema' },
          { id: 'matches', label: 'Matches' },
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

      {data && tab === 'music' && (
        <>
          <Chips
            className="athens-days"
            options={[{ id: 'all', label: 'This week', count: music.length }, ...musicDays.map((d) => ({ id: d, label: shortDay(d, today), count: music.filter((e) => e.date === d).length }))]}
            value={musicDays.includes(day) ? day : 'all'}
            onChange={setDay}
          />
          {shownMusic.length ? (
            <ul className="list">
              {shownMusic.map((e) => (
                <Row
                  key={e.id}
                  title={e.title}
                  meta={[shortDay(e.date, today) + (e.time ? ` ${e.time}` : ''), e.venue].filter(Boolean).join(' · ')}
                  sub={[e.artists?.length ? e.artists.join(', ') : null, e.going ? __tt('{0} going', [e.going]) : null].filter(Boolean).join(' · ')}
                  link={e.link}
                  onSave={() => save({ title: e.title, notes: [e.venue, e.time].filter(Boolean).join(' · ') || null, link: e.link, date: e.date }, 'concerts', 'Συναυλίες')}
                />
              ))}
            </ul>
          ) : (
            <Empty icon={<Music size={34} />} title="No events found" text="Resident Advisor has nothing listed for these days yet." />
          )}
        </>
      )}

      {data && tab === 'theatre' &&
        (data.theatre?.length ? (
          <ul className="list">
            {data.theatre.map((p, i) => (
              <Row
                key={i}
                title={p.title}
                meta={[p.venue, p.dates].filter(Boolean).join(' · ')}
                link={p.link}
                onSave={() => save({ title: p.title, notes: [p.venue, p.dates].filter(Boolean).join(' · ') || null, link: p.link }, 'theatre', 'Θέατρο')}
              />
            ))}
          </ul>
        ) : (
          <Empty icon={<Theater size={34} />} title="No plays found" text="Try refreshing in a little while." />
        ))}

      {data && tab === 'cinema' &&
        (data.cinema?.length ? (
          <>
            <p className="hint-text">New films this week in Athens.</p>
            <ul className="list">
              {data.cinema.map((f, i) => (
                <Row
                  key={i}
                  title={f.original && f.original !== f.title ? `${f.title} · ${f.original}` : f.title}
                  meta={[f.genre, f.imdb ? `IMDb ${f.imdb}` : null].filter(Boolean).join(' · ')}
                  sub={f.info}
                  link={f.link}
                  onSave={() => save({ title: f.title, notes: f.genre || null, link: f.link }, 'movies', 'Ταινίες')}
                />
              ))}
            </ul>
          </>
        ) : (
          <Empty icon={<Film size={34} />} title="No films found" text="Try refreshing in a little while." />
        ))}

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
                      <Row key={i} title={`${m.sport === 'basketball' ? '🏀' : '⚽'} ${m.time} · ${m.match}`} meta={[m.channel, m.competition].filter(Boolean).join(' · ')} />
                    ))}
                </ul>
              </section>
            ))
          ) : (
            <Empty icon={<Trophy size={34} />} title="No matches found" text="TV listings come out day by day, so later days fill in as the week goes on." />
          )}
          <p className="hint-text">TV listings come out day by day, so later days fill in as the week goes on.</p>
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
