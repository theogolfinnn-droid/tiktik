import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, ChevronDown, Dices, ExternalLink, Heart, MapPin, Pencil, Plus, Settings2, Sparkles, Star, Trash2 } from 'lucide-react';
import { useApp } from '../store';
import { Avatar, CheckButton, Chips, Empty, Field, SearchBar, Segmented, SelectFilter, Sheet, Toggle, useConfirm, useToast } from '../components/ui';
import {
  addFavorite,
  addIdea,
  addTogetherCategory,
  deleteFavorite,
  deleteIdea,
  deleteTogetherCategory,
  FAVORITE_KINDS,
  favKinds,
  addFavoriteKind,
  updateFavoriteKind,
  deleteFavoriteKind,
  seedTogether,
  setIdeaDone,
  updateFavorite,
  updateIdea,
  updateTogetherCategory,
} from '../actions';
import { CATEGORY_ICONS, PLACE_ICON_GROUPS, isFoodCategory, mapsUrl, matches, normalize, parseNameArea, suggestCategoryIcon, suggestStoreIcon } from '../lib/format';
import { dueLabel, formatDate, parseDateStr, todayStr, toJsDate } from '../lib/dates';
import { confetti } from '../lib/confetti';

const VIEW_KEY = 'tiktik-together-view';

export default function Together() {
  const { togetherCats, loaded, ctx } = useApp();
  const [view, setViewState] = useState(() => {
    try {
      return localStorage.getItem(VIEW_KEY) || 'ideas';
    } catch {
      return 'ideas';
    }
  });
  const setView = (v) => {
    setViewState(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {}
  };
  const seeded = useRef(false);

  useEffect(() => {
    if (loaded.togetherCategories && togetherCats.length === 0 && !seeded.current) {
      seeded.current = true;
      seedTogether(ctx);
    }
  }, [loaded.togetherCategories, togetherCats.length]);

  return (
    <div className="screen">
      <Segmented
        options={[
          { id: 'ideas', label: 'Things to do' },
          { id: 'favorites', label: '★ Favorites' },
        ]}
        value={view}
        onChange={setView}
      />
      {view === 'ideas' ? <Ideas /> : <Favorites />}
    </div>
  );
}

function Ideas() {
  const { togetherCats, ideas, memberMap, ctx } = useApp();
  const toast = useToast();
  const [cat, setCat] = useState('all');
  const [q, setQ] = useState('');
  const [text, setText] = useState('');
  const [quickCat, setQuickCat] = useState(null);
  const [sheet, setSheet] = useState(null);
  const [manage, setManage] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const catMap = Object.fromEntries(togetherCats.map((c) => [c.id, c]));
  const today = todayStr();

  useEffect(() => {
    if (cat !== 'all' && !catMap[cat]) setCat('all');
  }, [togetherCats]);

  const pending = ideas.filter((i) => !i.done);
  const counts = {};
  for (const i of pending) counts[i.categoryId] = (counts[i.categoryId] || 0) + 1;
  const visible = (list) => list.filter((i) => cat === 'all' || i.categoryId === cat).filter((i) => matches(q, i.title, i.notes));
  const sortIdeas = (a, b) => (a.date || '9999').localeCompare(b.date || '9999') || (toJsDate(b.addedAt)?.getTime() || 0) - (toJsDate(a.addedAt)?.getTime() || 0);
  const shown = visible(pending).sort(sortIdeas);
  const done = visible(ideas.filter((i) => i.done)).sort((a, b) => (toJsDate(b.doneAt)?.getTime() || 0) - (toJsDate(a.doneAt)?.getTime() || 0));
  const targetCat = quickCat || (cat !== 'all' ? cat : togetherCats[0]?.id);
  const target = catMap[targetCat];

  const groups =
    cat === 'all'
      ? [...togetherCats.map((c) => ({ cat: c, list: shown.filter((i) => i.categoryId === c.id) })), { cat: { id: 'none', name: 'Other', icon: '⭐' }, list: shown.filter((i) => !catMap[i.categoryId]) }].filter((g) => g.list.length)
      : [{ cat: catMap[cat], list: shown, flat: true }];

  const submit = (e) => {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    addIdea(ctx, { title: t, categoryId: targetCat });
    toast(`Added to ${target?.name || 'ideas'}`);
    setText('');
    setQuickCat(null);
  };

  const markDone = (idea) => {
    setIdeaDone(ctx, idea, true);
    confetti();
    const food = isFoodCategory(catMap[idea.categoryId]);
    toast(`🎉 ${idea.title} — done together!`, {
      duration: 6000,
      action: food
        ? { label: '★ Favorite', onClick: () => (addFavorite(ctx, { name: idea.title, kinds: ['restaurant'], notes: idea.notes, link: idea.link }), toast('Added to Favorites')) }
        : { label: 'Undo', onClick: () => setIdeaDone(ctx, idea, false) },
    });
  };

  const chipOptions = [{ id: 'all', label: 'All', count: pending.length }, ...togetherCats.map((c) => ({ id: c.id, label: c.name, icon: c.icon, count: counts[c.id] || 0 }))];

  return (
    <>
      <form className="quick-add" onSubmit={submit}>
        <label className="quick-store" title="Category">
          <span>{target?.icon || '⭐'}</span>
          <select value={targetCat || ''} onChange={(e) => (e.target.value === '__new' ? setManage(true) : setQuickCat(e.target.value))} aria-label="Category">
            {togetherCats.map((c) => (
              <option key={c.id} value={c.id}>
                {c.icon} {c.name}
              </option>
            ))}
            <option value="__new">➕ {__t('New category…')}</option>
          </select>
        </label>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={`Add to ${target?.name || 'ideas'}…`} aria-label="Quick add idea" enterKeyHint="done" />
        {text.trim() ? (
          <button className="quick-btn primary" type="submit" aria-label="Add">
            <Plus size={20} />
          </button>
        ) : (
          <button className="quick-btn" type="button" onClick={() => setSheet({ draft: { categoryId: targetCat } })} aria-label="Add with details">
            <Pencil size={17} />
          </button>
        )}
      </form>

      <div className="chips-row">
        <Chips options={chipOptions} value={cat} onChange={setCat} />
        <button className="chip dashed add-cat-chip" onClick={() => setManage(true)}>
          <Plus size={14} /> Category
        </button>
        <button className="icon-btn" onClick={() => setManage(true)} aria-label="Edit categories" title="Edit categories">
          <Settings2 size={19} />
        </button>
      </div>
      {pending.length > 6 && <SearchBar value={q} onChange={setQ} placeholder="Search ideas" />}

      {shown.length === 0 ? (
        <Empty
          icon={<Sparkles size={34} />}
          title={pending.length ? 'Nothing here yet' : 'Your shared wish list'}
          text={pending.length ? 'Add the first idea for this category above.' : 'Trips, films, plays, restaurants: jot down anything you want to do together.'}
        />
      ) : (
        groups.map((g) => (
          <section key={g.cat.id} className="group">
            {!g.flat && (
              <h3 className="group-head">
                <span className="group-icon">{g.cat.icon}</span>
                {g.cat.name}
                <span className="group-count">{g.list.length}</span>
              </h3>
            )}
            <ul className="list">
              {g.list.map((i) => {
                const when = i.date ? dueLabel(i.date, today) : null;
                return (
                  <li key={i.id} className="row" onClick={() => setSheet({ idea: i })}>
                    <CheckButton checked={false} onClick={() => markDone(i)} label={`We did ${i.title}`} />
                    <div className="row-main">
                      <div className="row-title wrap">{i.title}</div>
                      {(when || i.notes || i.link) && (
                        <div className="row-meta">
                          {when && (
                            <span className={`tag ${i.date < today ? 'muted' : 'info'}`}>
                              <CalendarDays size={11} /> {i.date < today ? formatDate(parseDateStr(i.date)) : when.text}
                            </span>
                          )}
                          {i.link && <ExternalLink size={13} />}
                          {i.notes && <span className="row-note">{i.notes}</span>}
                        </div>
                      )}
                    </div>
                    <Avatar member={memberMap[i.addedBy]} size={22} />
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}

      {done.length > 0 && (
        <section className="group">
          <button className="group-head plain" onClick={() => setShowDone((s) => !s)} aria-expanded={showDone}>
            <ChevronDown size={16} className={showDone ? '' : 'rot'} /> Done together
            <span className="group-count">{done.length}</span>
          </button>
          {showDone && (
            <ul className="list">
              {done.map((i) => (
                <li key={i.id} className="row done" onClick={() => setSheet({ idea: i })}>
                  <span className="row-emoji">{catMap[i.categoryId]?.icon || '⭐'}</span>
                  <div className="row-main">
                    <div className="row-title">{i.title}</div>
                    <div className="row-meta">{toJsDate(i.doneAt) ? formatDate(toJsDate(i.doneAt)) : ''}</div>
                  </div>
                  <Heart size={16} className="done-heart" />
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <button className="fab" onClick={() => setSheet({ draft: { categoryId: targetCat } })} aria-label="Add idea">
        <Plus size={26} />
      </button>
      {sheet && <IdeaSheet idea={sheet.idea} draft={sheet.draft} onClose={() => setSheet(null)} />}
      {manage && <CategoriesSheet onClose={() => setManage(false)} />}
    </>
  );
}

function IdeaSheet({ idea, draft, onClose }) {
  const { togetherCats, favorites, ctx, nameOf } = useApp();
  const toast = useToast();
  const confirm = useConfirm();
  const [v, setV] = useState(() =>
    idea ? { title: idea.title, categoryId: idea.categoryId, date: idea.date || '', link: idea.link || '', notes: idea.notes || '', done: !!idea.done } : { title: '', date: '', link: '', notes: '', ...draft }
  );
  const set = (k) => (e) => setV((p) => ({ ...p, [k]: e?.target ? e.target.value : e }));
  const [newCat, setNewCat] = useState(null);
  const createCat = () => {
    const n = (newCat || '').trim();
    if (!n) return setNewCat(null);
    const existing = togetherCats.find((c) => normalize(c.name) === normalize(n));
    const id = existing ? existing.id : addTogetherCategory(ctx, n, suggestCategoryIcon(n), togetherCats.length);
    setV((p) => ({ ...p, categoryId: id }));
    setNewCat(null);
  };
  const valid = v.title?.trim();
  const cat = togetherCats.find((c) => c.id === v.categoryId);
  const alreadyFav = idea && favorites.some((f) => normalize(f.name) === normalize(idea.title));

  const save = (e) => {
    e?.preventDefault();
    if (!valid) return;
    if (idea) updateIdea(ctx, idea, v);
    else addIdea(ctx, v);
    toast(idea ? 'Saved' : 'Added');
    onClose();
  };
  const remove = async () => {
    if (await confirm({ title: `Delete “${idea.title}”?`, confirmLabel: 'Delete', danger: true })) {
      deleteIdea(ctx, idea);
      onClose();
    }
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={idea ? 'Edit idea' : 'New idea'}
      footer={
        <>
          {idea && (
            <button className="btn ghost danger-text" onClick={remove}>
              <Trash2 size={18} /> Delete
            </button>
          )}
          <button className="btn primary grow" onClick={save} disabled={!valid}>
            {idea ? 'Save' : 'Add'}
          </button>
        </>
      }
    >
      <form className="form" onSubmit={save}>
        <Field label="What">
          <input value={v.title} onChange={set('title')} placeholder="e.g. Weekend in Marseille" autoFocus={!idea} />
        </Field>
        <div className="field">
          <span className="field-label">Category</span>
          <div className="store-picker">
            {togetherCats.map((c) => (
              <button type="button" key={c.id} className={`chip ${v.categoryId === c.id ? 'active' : ''}`} onClick={() => set('categoryId')(c.id)}>
                <span className="chip-icon">{c.icon}</span>
                {c.name}
              </button>
            ))}
            {newCat === null ? (
              <button type="button" className="chip dashed" onClick={() => setNewCat('')}>
                <Plus size={14} /> New category
              </button>
            ) : (
              <span className="new-kind">
                <span className="new-kind-icon">{newCat.trim() ? suggestCategoryIcon(newCat) : '⭐'}</span>
                <input
                  value={newCat}
                  onChange={(e) => setNewCat(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      createCat();
                    }
                  }}
                  placeholder="e.g. Μουσεία"
                  autoFocus
                  aria-label="New category name"
                />
                <button type="button" className="quick-btn primary" onClick={createCat} disabled={!newCat.trim()} aria-label="Add category">
                  <Plus size={18} />
                </button>
              </span>
            )}
          </div>
        </div>
        <Field label="Date (optional)">
          <input type="date" value={v.date} onChange={set('date')} />
        </Field>
        <Field label="Link (optional)" hint="Tickets, booking, trailer, menu…">
          <input value={v.link} onChange={set('link')} inputMode="url" placeholder="https://" />
        </Field>
        <Field label="Notes">
          <textarea rows={2} value={v.notes} onChange={set('notes')} placeholder="Optional" />
        </Field>
        {idea && <Toggle label="Done together" checked={v.done} onChange={set('done')} />}
        {idea?.link && (
          <a className="btn ghost full" href={idea.link} target="_blank" rel="noreferrer">
            <ExternalLink size={17} /> Open link
          </a>
        )}
        {idea && isFoodCategory(cat) && !alreadyFav && (
          <button
            type="button"
            className="btn ghost full"
            onClick={() => {
              addFavorite(ctx, { name: idea.title, kinds: ['restaurant'], notes: idea.notes, link: idea.link });
              toast('Added to Favorites');
            }}
          >
            <Star size={17} /> Add to Favorites
          </button>
        )}
        {idea && (
          <p className="meta-line">
            Added by {nameOf(idea.addedBy)}
            {idea.done && idea.doneAt ? ` · done ${formatDate(toJsDate(idea.doneAt))}` : ''}
          </p>
        )}
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}

function CategoriesSheet({ onClose }) {
  const { togetherCats, ideas, ctx } = useApp();
  const confirm = useConfirm();
  const toast = useToast();
  const [name, setName] = useState('');
  const [iconFor, setIconFor] = useState(null);

  const add = (e) => {
    e.preventDefault();
    const n = name.trim();
    if (!n) return;
    if (togetherCats.some((c) => normalize(c.name) === normalize(n))) return toast(`${n} already exists`, { tone: 'warn' });
    addTogetherCategory(ctx, n, suggestCategoryIcon(n), togetherCats.length);
    setName('');
  };
  const remove = async (c) => {
    const list = ideas.filter((i) => i.categoryId === c.id);
    if (await confirm({ title: `Delete ${c.name}?`, message: list.length ? list.length === 1 ? 'Its 1 idea will be deleted too.' : `Its ${list.length} ideas will be deleted too.` : undefined, confirmLabel: 'Delete', danger: true })) {
      deleteTogetherCategory(ctx, c, list);
    }
  };

  return (
    <Sheet open onClose={onClose} title="Categories">
      <form className="quick-add flat" onSubmit={add}>
        <span className="quick-store static">{name.trim() ? suggestCategoryIcon(name) : '⭐'}</span>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="New category, e.g. Μουσεία" aria-label="New category" />
        <button className="quick-btn primary" disabled={!name.trim()} aria-label="Add category">
          <Plus size={20} />
        </button>
      </form>
      <ul className="list plain-list">
        {togetherCats.map((c) => (
          <li key={c.id} className="row compact">
            <button className="store-icon-btn" onClick={() => setIconFor(iconFor === c.id ? null : c.id)} aria-label={`Change icon for ${c.name}`}>
              {c.icon}
            </button>
            <input
              className="inline-name"
              defaultValue={c.name}
              onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== c.name && updateTogetherCategory(ctx, c, { name: e.target.value.trim() })}
              aria-label="Category name"
            />
            <button className="icon-btn danger-text" onClick={() => remove(c)} aria-label={`Delete ${c.name}`}>
              <Trash2 size={17} />
            </button>
            {iconFor === c.id && (
              <div className="icon-grid inline">
                {CATEGORY_ICONS.map((ic) => (
                  <button
                    key={ic}
                    className={`icon-choice ${c.icon === ic ? 'active' : ''}`}
                    onClick={() => {
                      updateTogetherCategory(ctx, c, { icon: ic });
                      setIconFor(null);
                    }}
                  >
                    {ic}
                  </button>
                ))}
              </div>
            )}
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

const suggestKindIcon = (label) => (suggestCategoryIcon(label) === '⭐' ? suggestStoreIcon(label) : suggestCategoryIcon(label));

function useAllKinds() {
  const { favoriteKinds } = useApp();
  return useMemo(
    () => [
      ...FAVORITE_KINDS,
      ...[...favoriteKinds].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)).map((k) => ({ id: k.id, label: k.label, icon: k.icon, custom: true, doc: k })),
    ],
    [favoriteKinds]
  );
}

function Favorites() {
  const { favorites, ctx, memberMap } = useApp();
  const toast = useToast();
  const allKinds = useAllKinds();
  const [kind, setKind] = useState('all');
  const [area, setArea] = useState('all');
  const [q, setQ] = useState('');
  const [text, setText] = useState('');
  const [sheet, setSheet] = useState(null);
  const [pick, setPick] = useState(null);
  const kindMap = Object.fromEntries(allKinds.map((k) => [k.id, k]));
  const iconOf = (f) => kindMap[favKinds(f)[0]]?.icon || '⭐';

  const areas = useMemo(() => {
    const m = {};
    for (const f of favorites) if (f.area) m[f.area.trim()] = (m[f.area.trim()] || 0) + 1;
    return Object.entries(m).sort((a, b) => a[0].localeCompare(b[0], 'el'));
  }, [favorites]);

  const counts = {};
  for (const f of favorites) for (const k of favKinds(f)) counts[k] = (counts[k] || 0) + 1;
  const filtered = favorites
    .filter((f) => kind === 'all' || favKinds(f).includes(kind))
    .filter((f) => area === 'all' || normalize(f.area || '') === normalize(area))
    .filter((f) => matches(q, f.name, f.area, f.cuisine, f.notes))
    .sort((a, b) => a.name.localeCompare(b.name, 'el'));
  const quickKind = kind === 'all' ? 'restaurant' : kind;

  const submit = (e) => {
    e.preventDefault();
    const parsed = parseNameArea(text);
    if (!parsed.name) return;
    addFavorite(ctx, { ...parsed, area: parsed.area || (area !== 'all' ? area : null), kinds: [quickKind] });
    toast(`★ ${parsed.name} saved`);
    setText('');
  };

  const surprise = () => {
    if (!filtered.length) return;
    let next = filtered[Math.floor(Math.random() * filtered.length)];
    if (filtered.length > 1 && next.id === pick?.id) next = filtered.find((f) => f.id !== pick.id);
    setPick(next);
  };

  const chipOptions = [{ id: 'all', label: 'All', count: favorites.length }, ...allKinds.filter((k) => counts[k.id] || kind === k.id).map((k) => ({ id: k.id, label: k.label, icon: k.icon, count: counts[k.id] || 0 }))];

  return (
    <>
      <form className="quick-add" onSubmit={submit}>
        <span className="quick-store static">{kindMap[quickKind]?.icon || '⭐'}</span>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Name, Area" aria-label="Quick add favorite" enterKeyHint="done" />
        {text.trim() ? (
          <button className="quick-btn primary" type="submit" aria-label="Save">
            <Plus size={20} />
          </button>
        ) : (
          <button className="quick-btn" type="button" onClick={() => setSheet({ draft: { kinds: [quickKind], area: area !== 'all' ? area : '' } })} aria-label="Add with details">
            <Pencil size={17} />
          </button>
        )}
      </form>

      {favorites.length > 0 && <Chips options={chipOptions} value={kind} onChange={(k) => (setKind(k), setPick(null))} />}
      {favorites.length > 0 && (
        <div className="filters">
          <SelectFilter
            value={area}
            onChange={(a) => (setArea(a), setPick(null))}
            icon={<MapPin size={15} />}
            options={[{ id: 'all', label: 'All areas' }, ...areas.map(([a, n]) => ({ id: a, label: `${a} (${n})` }))]}
          />
          <button className="btn small surprise" onClick={surprise} disabled={!filtered.length}>
            <Dices size={17} /> Pick for us
          </button>
        </div>
      )}
      {favorites.length > 6 && <SearchBar value={q} onChange={setQ} placeholder="Search name, cuisine, notes" />}

      {pick && (
        <div className="pick-card">
          <span className="pick-emoji">{iconOf(pick)}</span>
          <div className="grow">
            <span className="pick-label">How about…</span>
            <strong>{pick.name}</strong>
            <span className="muted small">{[pick.area, pick.cuisine].filter(Boolean).join(' · ')}</span>
          </div>
          <a className="icon-btn" href={pick.link || mapsUrl(pick.name, pick.area)} target="_blank" rel="noreferrer" aria-label="Open in maps">
            <MapPin size={19} />
          </a>
          <button className="icon-btn" onClick={surprise} aria-label="Pick again">
            <Dices size={19} />
          </button>
        </div>
      )}

      {favorites.length === 0 ? (
        <Empty icon={<Star size={34} />} title="Your favorite places" text="Save the restaurants, cafés and bars you love, so next time you just open the list. Type “Name, Area” above." />
      ) : filtered.length === 0 ? (
        <Empty icon={<Star size={34} />} title="No matches" text="Try a different category or area." />
      ) : (
        <ul className="list">
          {filtered.map((f) => (
            <li key={f.id} className="row" onClick={() => setSheet({ fav: f })}>
              <span className="row-emoji">{iconOf(f)}</span>
              <div className="row-main">
                <div className="row-title">{f.name}</div>
                <div className="row-meta">
                  {favKinds(f)
                    .map((k) => kindMap[k])
                    .filter(Boolean)
                    .map((k) => (
                      <span key={k.id} className="tag muted">
                        {k.icon} {k.label}
                      </span>
                    ))}
                  {[f.area, f.cuisine].filter(Boolean).length > 0 && <span>{[f.area, f.cuisine].filter(Boolean).join(' · ')}</span>}
                </div>
              </div>
              <Avatar member={memberMap[f.addedBy]} size={20} />
              <a className="icon-btn" href={f.link || mapsUrl(f.name, f.area)} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} aria-label={`Open ${f.name} in maps`}>
                <MapPin size={18} />
              </a>
            </li>
          ))}
        </ul>
      )}

      <button className="fab" onClick={() => setSheet({ draft: { kinds: [quickKind], area: area !== 'all' ? area : '' } })} aria-label="Add favorite">
        <Plus size={26} />
      </button>
      {sheet && <FavoriteSheet fav={sheet.fav} draft={sheet.draft} onClose={() => setSheet(null)} />}
    </>
  );
}

function FavoriteSheet({ fav, draft, onClose }) {
  const { ctx, favorites, favoriteKinds, favorites: all } = useApp();
  const toast = useToast();
  const confirm = useConfirm();
  const allKinds = useAllKinds();
  const [v, setV] = useState(() =>
    fav
      ? { name: fav.name, kinds: favKinds(fav), area: fav.area || '', cuisine: fav.cuisine || '', notes: fav.notes || '', link: fav.link || '' }
      : { name: '', kinds: ['restaurant'], area: '', cuisine: '', notes: '', link: '', ...draft }
  );
  const [newKind, setNewKind] = useState(null);
  const [newIcon, setNewIcon] = useState(null);
  const [iconFor, setIconFor] = useState(null);
  const set = (k) => (e) => setV((p) => ({ ...p, [k]: e?.target ? e.target.value : e }));
  const valid = v.name?.trim() && v.kinds.length;
  const areas = useMemo(() => [...new Set(favorites.map((f) => f.area).filter(Boolean))], [favorites]);
  const cuisines = useMemo(() => [...new Set(favorites.map((f) => f.cuisine).filter(Boolean))], [favorites]);

  const toggleKind = (id) => setV((p) => ({ ...p, kinds: p.kinds.includes(id) ? p.kinds.filter((k) => k !== id) : [...p.kinds, id] }));

  const createKind = (e) => {
    e?.preventDefault();
    const label = (newKind || '').trim();
    if (!label) return setNewKind(null);
    const existing = allKinds.find((k) => normalize(k.label) === normalize(label));
    if (existing) {
      if (!v.kinds.includes(existing.id)) toggleKind(existing.id);
    } else {
      const id = addFavoriteKind(ctx, label, newIcon || suggestKindIcon(label), favoriteKinds.length);
      setV((p) => ({ ...p, kinds: [...p.kinds, id] }));
    }
    setNewKind(null);
    setNewIcon(null);
  };

  const removeKind = async (k) => {
    const used = all.filter((f) => favKinds(f).includes(k.id)).length;
    if (await confirm({ title: `Delete category ${k.label}?`, message: used ? used === 1 ? '1 place keeps its other categories.' : `${used} places keep their other categories.` : undefined, confirmLabel: 'Delete', danger: true })) {
      deleteFavoriteKind(ctx, k.doc);
      setV((p) => ({ ...p, kinds: p.kinds.filter((x) => x !== k.id) }));
    }
  };

  const save = (e) => {
    e?.preventDefault();
    if (!valid) return;
    if (fav) updateFavorite(ctx, fav, v);
    else addFavorite(ctx, v);
    toast(fav ? 'Saved' : `★ ${v.name.trim()} saved`);
    onClose();
  };
  const remove = async () => {
    if (await confirm({ title: `Remove ${fav.name} from favorites?`, confirmLabel: 'Remove', danger: true })) {
      deleteFavorite(ctx, fav);
      onClose();
    }
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={fav ? 'Edit favorite' : 'New favorite'}
      footer={
        <>
          {fav && (
            <button className="btn ghost danger-text" onClick={remove}>
              <Trash2 size={18} /> Remove
            </button>
          )}
          <button className="btn primary grow" onClick={save} disabled={!valid}>
            Save
          </button>
        </>
      }
    >
      <form className="form" onSubmit={save}>
        <Field label="Name">
          <input value={v.name} onChange={set('name')} autoFocus={!fav} placeholder="e.g. Σαλέ" />
        </Field>
        <div className="field">
          <span className="field-label">Categories (pick one or more)</span>
          <div className="store-picker">
            {allKinds.map((k) => (
              <span key={k.id} className="chip-wrap">
                <button type="button" className={`chip ${v.kinds.includes(k.id) ? 'active' : ''}`} onClick={() => toggleKind(k.id)} aria-pressed={v.kinds.includes(k.id)}>
                  <span
                    className="chip-icon"
                    onClick={(e) => {
                      if (!k.custom) return;
                      e.stopPropagation();
                      setIconFor(iconFor === k.id ? null : k.id);
                    }}
                  >
                    {k.icon}
                  </span>
                  {k.label}
                </button>
                {k.custom && (
                  <button type="button" className="chip-x" onClick={() => removeKind(k)} aria-label={`Delete category ${k.label}`}>
                    ×
                  </button>
                )}
              </span>
            ))}
            {newKind === null ? (
              <button type="button" className="chip dashed" onClick={() => setNewKind('')}>
                <Plus size={14} /> New category
              </button>
            ) : (
              <span className="new-kind">
                <span className="new-kind-icon">{newIcon || (newKind.trim() ? suggestKindIcon(newKind) : '⭐')}</span>
                <input
                  value={newKind}
                  onChange={(e) => setNewKind(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && createKind(e)}
                  placeholder="e.g. Καφέ-μπαρ"
                  autoFocus
                  aria-label="New category name"
                />
                <button type="button" className="quick-btn primary" onClick={createKind} disabled={!newKind.trim()} aria-label="Add category">
                  <Plus size={18} />
                </button>
              </span>
            )}
          </div>
          {(newKind !== null || iconFor) && (
            <div className="icon-groups">
              <span className="muted small">{iconFor ? __t('Pick an icon') : __t('Pick an icon for the new category')}</span>
              {PLACE_ICON_GROUPS.map((g) => (
                <div key={g.label} className="icon-grid inline">
                  {g.icons.map((ic) => (
                    <button
                      type="button"
                      key={ic}
                      className={`icon-choice ${(iconFor ? allKinds.find((k) => k.id === iconFor)?.icon : newIcon) === ic ? 'active' : ''}`}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        if (iconFor) {
                          const k = allKinds.find((x) => x.id === iconFor);
                          if (k?.doc) updateFavoriteKind(ctx, k.doc, { icon: ic });
                          setIconFor(null);
                        } else setNewIcon(ic);
                      }}
                    >
                      {ic}
                    </button>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="field-row">
          <Field label="Area">
            <input value={v.area} onChange={set('area')} list="fav-areas" placeholder="e.g. Κουκάκι" />
            <datalist id="fav-areas">
              {areas.map((a) => (
                <option key={a} value={a} />
              ))}
            </datalist>
          </Field>
          <Field label="Cuisine / style">
            <input value={v.cuisine} onChange={set('cuisine')} list="fav-cuisines" placeholder="e.g. Ιταλικό" />
            <datalist id="fav-cuisines">
              {cuisines.map((a) => (
                <option key={a} value={a} />
              ))}
            </datalist>
          </Field>
        </div>
        <Field label="Notes" hint="What to order, booking tips…">
          <textarea rows={2} value={v.notes} onChange={set('notes')} />
        </Field>
        <Field label="Link (optional)" hint="Leave empty to open Google Maps by name">
          <input value={v.link} onChange={set('link')} inputMode="url" placeholder="https://" />
        </Field>
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}
