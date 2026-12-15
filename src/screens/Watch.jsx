import { useState } from 'react';
import { ExternalLink, Minus, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../store';
import { addWatch, deleteWatch, updateWatch } from '../actions';
import { Avatar, Chips, Empty, Field, Segmented, Sheet, useToast } from '../components/ui';
import { matches } from '../lib/format';

export const PLATFORMS = [
  { id: 'netflix', el: 'Netflix', icon: '🟥' },
  { id: 'disney', el: 'Disney+', icon: '🟦' },
  { id: 'hbo', el: 'HBO Max', icon: '🟪' },
  { id: 'prime', el: 'Prime Video', icon: '🔷' },
  { id: 'apple', el: 'Apple TV+', icon: '⬛' },
  { id: 'cosmote', el: 'Cosmote TV', icon: '🟩' },
  { id: 'vodafone', el: 'Vodafone TV', icon: '🔴' },
  { id: 'ert', el: 'ERTFLIX', icon: '🔵' },
  { id: 'youtube', el: 'YouTube', icon: '▶️' },
  { id: 'cinema', el: 'Σινεμά', icon: '🍿' },
  { id: 'other', el: 'Άλλο', icon: '📺' },
];
const plat = (id) => PLATFORMS.find((p) => p.id === id);
const STATUS = [
  { id: 'want', label: 'Want to watch' },
  { id: 'watching', label: 'Watching' },
  { id: 'done', label: 'Watched' },
];

export default function Watch() {
  const { watch, ctx, memberMap } = useApp();
  const toast = useToast();
  const [status, setStatus] = useState('want');
  const [type, setType] = useState('all');
  const [platform, setPlatform] = useState('all');
  const [q, setQ] = useState('');
  const [sheet, setSheet] = useState(null);
  const [draft, setDraft] = useState({ title: '', type: 'series', platform: '' });

  const inStatus = watch.filter((w) => (w.status || 'want') === status);
  const counts = Object.fromEntries(STATUS.map((s) => [s.id, watch.filter((w) => (w.status || 'want') === s.id).length]));
  const usedPlatforms = PLATFORMS.filter((p) => inStatus.some((w) => w.platform === p.id));
  const shown = inStatus
    .filter((w) => (type === 'all' || w.type === type) && (platform === 'all' || w.platform === platform) && (!q || matches(q, w.title, w.notes || '')))
    .sort((a, b) => (status === 'done' ? (b.doneAt?.toMillis?.() || 0) - (a.doneAt?.toMillis?.() || 0) : (b.addedAt?.toMillis?.() || 0) - (a.addedAt?.toMillis?.() || 0)));

  const add = (e) => {
    e.preventDefault();
    if (!draft.title.trim()) return;
    addWatch(ctx, { ...draft, status: status === 'done' ? 'want' : status });
    setDraft({ ...draft, title: '' });
  };
  const move = (w, s) => {
    const patch = { status: s };
    if (s === 'done') patch.doneAt = new Date();
    if (s === 'watching' && w.type === 'series' && !w.episode) patch.episode = 0;
    updateWatch(ctx, w, patch);
    toast(s === 'done' ? __tt('🎉 {0} watched', [w.title]) : s === 'watching' ? __tt('▶️ Started {0}', [w.title]) : __t('Back to the list'));
  };
  const nextEp = (w, d) => updateWatch(ctx, w, { episode: Math.max(0, (w.episode || 0) + d) });
  const nextSeason = (w) => updateWatch(ctx, w, { season: (w.season || 1) + 1, episode: 0 });

  return (
    <div className="screen watch-screen">
      <Segmented options={STATUS.map((s) => ({ id: s.id, label: `${__t(s.label)}${counts[s.id] ? ` ${counts[s.id]}` : ''}` }))} value={status} onChange={setStatus} />
      <form className="quick-add watch-add" onSubmit={add}>
        <select value={draft.type} onChange={(e) => setDraft({ ...draft, type: e.target.value })} aria-label="Type" className="watch-kind">
          <option value="series">📺</option>
          <option value="movie">🎬</option>
        </select>
        <input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder={__t('Title…')} enterKeyHint="done" aria-label="Title" />
        <select value={draft.platform} onChange={(e) => setDraft({ ...draft, platform: e.target.value })} aria-label="Where" className="watch-plat">
          <option value="">{__t('Where?')}</option>
          {PLATFORMS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.el}
            </option>
          ))}
        </select>
        <button className="quick-btn primary" disabled={!draft.title.trim()} aria-label="Add">
          <Plus size={18} />
        </button>
      </form>
      <div className="watch-filters">
        <Chips
          options={[
            { id: 'all', label: 'All' },
            { id: 'series', label: 'Series', icon: '📺' },
            { id: 'movie', label: 'Movies', icon: '🎬' },
          ]}
          value={type}
          onChange={setType}
        />
        {usedPlatforms.length > 1 && <Chips options={[{ id: 'all', label: 'Everywhere' }, ...usedPlatforms.map((p) => ({ id: p.id, label: p.el }))]} value={usedPlatforms.some((p) => p.id === platform) ? platform : 'all'} onChange={setPlatform} />}
        {inStatus.length > 8 && (
          <label className="search">
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={__t('Search')} />
          </label>
        )}
      </div>

      {shown.length === 0 && (
        <Empty
          icon={<span style={{ fontSize: 32 }}>{status === 'done' ? '🍿' : '📺'}</span>}
          title={status === 'want' ? 'What shall we watch?' : status === 'watching' ? 'Nothing in progress' : 'Nothing watched yet'}
          text={status === 'want' ? 'Add series and movies you want to watch together at home.' : status === 'watching' ? 'Press ▶️ on something from the list to start it.' : 'When you finish something, it lands here.'}
        />
      )}

      <ul className="watch-list">
        {shown.map((w) => {
          const p = plat(w.platform);
          return (
            <li key={w.id} className={`card watch-card ${w.status || 'want'}`}>
              <button className="watch-main" onClick={() => setSheet(w)}>
                <span className="watch-type">{w.type === 'movie' ? '🎬' : '📺'}</span>
                <span className="grow">
                  <strong>{w.title}</strong>
                  <span className="muted small">
                    {[p && `${p.icon} ${p.el}`, w.type === 'series' && w.status === 'watching' && __tt('S{0} · Ep {1}', [w.season || 1, w.episode || 0]), w.notes].filter(Boolean).join(' · ')}
                  </span>
                  {w.status === 'done' && w.ratings && (
                    <span className="watch-ratings">
                      {Object.entries(w.ratings).map(([u, r]) => (
                        <span key={u}>
                          <Avatar member={memberMap[u]} size={16} /> {'★'.repeat(r)}
                        </span>
                      ))}
                    </span>
                  )}
                </span>
                {memberMap[w.addedBy] && <Avatar member={memberMap[w.addedBy]} size={20} />}
              </button>
              <div className="watch-actions">
                {(w.status || 'want') === 'want' && (
                  <>
                    <button className="btn small primary" onClick={() => move(w, 'watching')}>
                      ▶️ {__t('Start')}
                    </button>
                    <button className="btn small" onClick={() => move(w, 'done')}>
                      ✓ {__t('Watched it')}
                    </button>
                  </>
                )}
                {w.status === 'watching' && (
                  <>
                    {w.type === 'series' && (
                      <>
                        <button className="icon-btn small" onClick={() => nextEp(w, -1)} aria-label="Previous episode">
                          <Minus size={14} />
                        </button>
                        <button className="btn small primary" onClick={() => nextEp(w, 1)}>
                          +1 {__t('episode')}
                        </button>
                        <button className="btn small" onClick={() => nextSeason(w)}>
                          {__t('Next season')}
                        </button>
                      </>
                    )}
                    <button className="btn small" onClick={() => move(w, 'done')}>
                      ✓ {__t('Finished')}
                    </button>
                  </>
                )}
                {w.status === 'done' && <RateRow w={w} />}
              </div>
            </li>
          );
        })}
      </ul>
      {sheet && <WatchSheet w={sheet} onClose={() => setSheet(null)} />}
    </div>
  );
}

function RateRow({ w }) {
  const { ctx, uid } = useApp();
  const mine = w.ratings?.[uid] || 0;
  return (
    <span className="rate-row" aria-label="Your rating">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} className={`star ${n <= mine ? 'on' : ''}`} onClick={() => updateWatch(ctx, w, { [`ratings.${uid}`]: n })} aria-label={`${n}`}>
          ★
        </button>
      ))}
    </span>
  );
}

function WatchSheet({ w, onClose }) {
  const { ctx } = useApp();
  const [v, setV] = useState({ title: w.title, type: w.type || 'movie', platform: w.platform || '', notes: w.notes || '', link: w.link || '', status: w.status || 'want', season: w.season || 1, episode: w.episode || 0 });
  const set = (k) => (e) => setV({ ...v, [k]: e?.target ? e.target.value : e });
  const save = () => {
    if (!v.title.trim()) return;
    updateWatch(ctx, w, { ...v, title: v.title.trim(), platform: v.platform || null, notes: v.notes || null, link: v.link || null, season: v.type === 'series' ? Number(v.season) || 1 : null, episode: v.type === 'series' ? Number(v.episode) || 0 : null });
    onClose();
  };
  return (
    <Sheet
      open
      onClose={onClose}
      title={w.title}
      footer={
        <>
          <button
            className="btn ghost danger-text"
            onClick={() => {
              deleteWatch(ctx, w);
              onClose();
            }}
            aria-label="Delete"
          >
            <Trash2 size={16} />
          </button>
          <button className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary grow" onClick={save}>
            Save
          </button>
        </>
      }
    >
      <div className="event-form">
        <Field label="Title">
          <input value={v.title} onChange={set('title')} />
        </Field>
        <Segmented
          options={[
            { id: 'series', label: '📺 Series' },
            { id: 'movie', label: '🎬 Movie' },
          ]}
          value={v.type}
          onChange={set('type')}
        />
        <Segmented options={STATUS.map((s) => ({ id: s.id, label: s.label }))} value={v.status} onChange={set('status')} />
        <div className="chips wrap">
          {PLATFORMS.map((p) => (
            <button type="button" key={p.id} className={`chip small ${v.platform === p.id ? 'active' : ''}`} onClick={() => setV({ ...v, platform: v.platform === p.id ? '' : p.id })}>
              {p.icon} {p.el}
            </button>
          ))}
        </div>
        {v.type === 'series' && (
          <div className="event-row">
            <Field label="Season">
              <input inputMode="numeric" value={v.season} onChange={set('season')} />
            </Field>
            <Field label="Episode">
              <input inputMode="numeric" value={v.episode} onChange={set('episode')} />
            </Field>
          </div>
        )}
        <Field label="Notes">
          <input value={v.notes} onChange={set('notes')} placeholder={__t('e.g. Σοφία recommended it')} />
        </Field>
        <Field label="Link">
          <input value={v.link} onChange={set('link')} type="url" placeholder="https://" />
        </Field>
        {v.link && (
          <a className="btn small" href={v.link} target="_blank" rel="noopener noreferrer">
            <ExternalLink size={14} /> {__t('Open')}
          </a>
        )}
      </div>
    </Sheet>
  );
}
