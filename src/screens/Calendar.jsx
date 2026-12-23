import { useMemo, useRef, useState } from 'react';
import { Bell, ChevronDown, ChevronLeft, ChevronRight, ListFilter, Loader2, Lock, MapPin, Paperclip, Plus, Repeat, Trash2, Users } from 'lucide-react';
import { useApp } from '../store';
import { addEvent, addEventFile, deleteEvent, deleteEventFile, saveEventKinds, skipEventDate, updateEvent } from '../actions';
import { Attachments, prepareFile } from '../components/Attachments';
import { Chips, Field, Segmented, Sheet, Toggle, useConfirm } from '../components/ui';
import { todayStr } from '../lib/dates';
import { addDays, EVENT_KINDS, eventsOn, evColor, evIcon, isoDate, KIND_COLORS, KIND_ICONS, REMINDERS, reminderText, REPEATS, timeRange, yearsSince } from '../lib/calendar';
import { goTo } from '../components/Layout';

const MONTHS = ['Ιανουάριος', 'Φεβρουάριος', 'Μάρτιος', 'Απρίλιος', 'Μάιος', 'Ιούνιος', 'Ιούλιος', 'Αύγουστος', 'Σεπτέμβριος', 'Οκτώβριος', 'Νοέμβριος', 'Δεκέμβριος'];
const WEEK = ['Δε', 'Τρ', 'Τε', 'Πε', 'Πα', 'Σα', 'Κυ'];
const longFmt = new Intl.DateTimeFormat('el-GR', { weekday: 'long', day: 'numeric', month: 'long' });
const longDay = (s) => longFmt.format(new Date(`${s}T12:00:00`));
const VIEW_KEY = 'tiktik-cal-view';
const LAYER_KEY = 'tiktik-cal-layers';

const readJSON = (k, d) => {
  try {
    return JSON.parse(localStorage.getItem(k)) ?? d;
  } catch {
    return d;
  }
};

export function useCalendarItems() {
  const { allEvents, trips, tripItems, chores, bills, household, todos, eventFiles = [] } = useApp();
  const custom = household?.eventKinds || [];
  const withFiles = new Set(eventFiles.map((f) => f.attachmentOf));
  const layers = ({ trips: true, chores: true, bills: true, todos: true, ...readJSON(LAYER_KEY, {}) });
  return (date) => {
    const out = eventsOn(allEvents, date).map((e) => ({ type: 'event', id: `${e.id}`, ev: e, title: withFiles.has(e.id) ? `${e.title} 📎` : e.title, icon: evIcon(e, custom), color: evColor(e, custom), time: timeRange(e), years: yearsSince(e, date) }));
    if (layers.trips)
      trips
        .filter((t) => t.from && t.from <= date && (t.to || t.from) >= date)
        .forEach((t) => out.unshift({ type: 'trip', id: `t${t.id}`, trip: t, title: t.name, icon: t.emoji || '✈️', color: '#059669', time: t.from === date ? 'Αναχώρηση' : t.to === date ? 'Επιστροφή' : null }));
    if (layers.trips)
      tripItems
        .filter((b) => b.kind === 'booking' && b.date === date && b.type !== 'hotel')
        .forEach((b) => out.push({ type: 'trip', id: `k${b.id}`, title: b.title, icon: b.type === 'train' ? '🚆' : b.type === 'bus' ? '🚌' : b.type === 'car' ? '🚗' : b.type === 'ticket' ? '🎟' : '✈️', color: '#059669', time: b.time || null }));
    if (layers.bills) bills.filter((b) => !b.paid && b.due === date).forEach((b) => out.push({ type: 'bill', id: `b${b.id}`, title: `${b.name} · €${(b.amount || 0).toFixed(2)}`, icon: '💶', color: '#d97706' }));
    if (layers.todos) (todos || []).filter((t) => !t.done && !t.shared && t.dueDate === date).forEach((t) => out.push({ type: 'todo', id: `d${t.id}`, title: t.title, icon: '☑️', color: '#475569' }));
    if (layers.chores) chores.filter((c) => !c.completed && c.dueDate === date).forEach((c) => out.push({ type: 'chore', id: `c${c.id}`, title: c.task, icon: '🧹', color: '#64748b' }));
    return out;
  };
}

export default function Calendar() {
  const today = todayStr();
  const [cursor, setCursor] = useState(() => today.slice(0, 7));
  const [selected, setSelected] = useState(today);
  const [view, setView] = useState(() => readJSON(VIEW_KEY, 'month'));
  const [layers, setLayers] = useState(() => ({ trips: true, chores: true, bills: true, todos: true, ...readJSON(LAYER_KEY, {}) }));
  const [sheet, setSheet] = useState(null);
  const [showLayers, setShowLayers] = useState(false);
  const itemsOn = useCalendarItems();
  const hiddenLayers = ['trips', 'bills', 'chores', 'todos'].filter((k) => !layers[k]).length;
  const weekStart = addDays(selected, -((new Date(`${selected}T12:00:00`).getDay() + 6) % 7));
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  const setV = (v) => {
    setView(v);
    localStorage.setItem(VIEW_KEY, JSON.stringify(v));
  };
  const toggleLayer = (k) => {
    const n = { ...layers, [k]: !layers[k] };
    setLayers(n);
    localStorage.setItem(LAYER_KEY, JSON.stringify(n));
  };

  const [y, m] = cursor.split('-').map(Number);
  const first = `${cursor}-01`;
  const startOffset = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const gridStart = addDays(first, -startOffset);
  const cells = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  const rows = cells[35].slice(0, 7) === cursor ? 6 : 5;
  const shift = (n) => {
    if (view === 'week') {
      const d = addDays(selected, n * 7);
      setSelected(d);
      setCursor(d.slice(0, 7));
      return;
    }
    const d = new Date(y, m - 1 + n, 1);
    setCursor(isoDate(d).slice(0, 7));
  };
  const goToday = () => {
    setCursor(today.slice(0, 7));
    setSelected(today);
  };

  const open = (item, date) => {
    if (item.type === 'event') setSheet({ ev: item.ev, date });
    else if (item.type === 'trip') goTo('trips');
    else if (item.type === 'bill') goTo('bills');
    else if (item.type === 'chore') goTo('chores');
    else if (item.type === 'todo') goTo('mylist');
  };

  const agendaDays = useMemo(() => Array.from({ length: 90 }, (_, i) => addDays(today, i)), [today]);
  const selItems = itemsOn(selected);

  return (
    <div className="screen calendar-screen">
      <div className="cal-head">
        <button className="icon-btn" onClick={() => shift(-1)} aria-label="Previous month">
          <ChevronLeft size={20} />
        </button>
        <h2>
          {view === 'week' ? weekLabel(weekDays[0], weekDays[6]) : `${MONTHS[m - 1]} ${y}`}
        </h2>
        <button className="icon-btn" onClick={() => shift(1)} aria-label="Next month">
          <ChevronRight size={20} />
        </button>
        <button className="btn small" onClick={goToday}>
          Today
        </button>
        <button className={`icon-btn cal-filter ${showLayers ? 'on' : ''}`} onClick={() => setShowLayers((x) => !x)} aria-label="What to show" title="What to show">
          <ListFilter size={19} />
          {hiddenLayers > 0 && <span className="cal-filter-dot" />}
        </button>
      </div>
      <Segmented
        options={[
          { id: 'month', label: 'Month' },
          { id: 'week', label: 'Week' },
          { id: 'agenda', label: 'List' },
        ]}
        value={view}
        onChange={setV}
      />
      {showLayers && <div className="cal-layers">
        {[
          ['trips', '✈️', 'Trips'],
          ['bills', '💶', 'Bills'],
          ['chores', '🧹', 'Chores'],
          ['todos', '☑️', 'To-do'],
        ].map(([k, icon, label]) => (
          <button key={k} className={`chip small ${layers[k] ? 'active' : ''}`} onClick={() => toggleLayer(k)} aria-pressed={layers[k]}>
            {icon} {__t(label)}
          </button>
        ))}
      </div>}

      {view === 'month' && (
        <>
          <div className="cal-grid" role="grid">
            {WEEK.map((w) => (
              <div key={w} className="cal-wd">
                {w}
              </div>
            ))}
            {cells.slice(0, rows * 7).map((d) => {
              const items = itemsOn(d);
              const out = d.slice(0, 7) !== cursor;
              return (
                <button key={d} className={`cal-cell ${out ? 'out' : ''} ${d === today ? 'today' : ''} ${d === selected ? 'sel' : ''}`} onClick={() => setSelected(d)} onDoubleClick={() => setSheet({ date: d })}>
                  <span className="cal-num">{Number(d.slice(8))}</span>
                  <span className="cal-dots">
                    {items.slice(0, 4).map((it) => (
                      <span key={it.id} className="cal-dot" style={{ '--c': it.color }} />
                    ))}
                    {items.length > 4 && <span className="cal-more">+{items.length - 4}</span>}
                  </span>
                </button>
              );
            })}
          </div>
          <section className="cal-day">
            <h3 className="section-title">{selected === today ? `${__t('Today')} · ${longDay(selected)}` : longDay(selected)}</h3>
            {selItems.length === 0 ? (
              <button className="cal-empty" onClick={() => setSheet({ date: selected })}>
                <Plus size={16} /> {__t('Nothing yet — add something')}
              </button>
            ) : (
              <ul className="cal-list">
                {selItems.map((it) => (
                  <CalRow key={it.id} it={it} onClick={() => open(it, selected)} />
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      {view === 'week' && (
        <div className="cal-week">
          {weekDays.map((d) => {
            const items = itemsOn(d);
            return (
              <section key={d} className={`cal-week-day ${d === today ? 'today' : ''}`}>
                <h3 className="section-title" onClick={() => setSheet({ date: d })}>
                  {d === today ? `${__t('Today')} · ` : ''}
                  {longDay(d)}
                  <Plus size={15} className="cal-week-add" />
                </h3>
                {items.length > 0 && (
                  <ul className="cal-list">
                    {items.map((it) => (
                      <CalRow key={it.id} it={it} onClick={() => open(it, d)} />
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}

      {view === 'agenda' && (
        <div className="cal-agenda">
          {agendaDays.map((d) => {
            const items = itemsOn(d);
            if (!items.length) return null;
            return (
              <section key={d}>
                <h3 className="section-title">
                  {d === today ? `${__t('Today')} · ` : d === addDays(today, 1) ? `${__t('Tomorrow')} · ` : ''}
                  {longDay(d)}
                </h3>
                <ul className="cal-list">
                  {items.map((it) => (
                    <CalRow key={it.id} it={it} onClick={() => open(it, d)} />
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}

      <button className="fab" onClick={() => setSheet({ date: selected < today && view === 'agenda' ? today : selected })} aria-label="New event">
        <Plus size={26} />
      </button>
      {sheet && <EventSheet ev={sheet.ev} date={sheet.date} onClose={() => setSheet(null)} />}
    </div>
  );
}

const sfmt = (d) => new Date(`${d}T12:00:00`).toLocaleDateString('el-GR', { day: 'numeric', month: 'short' });
function weekLabel(a, b) {
  return `${sfmt(a)} – ${sfmt(b)}`;
}

function CalRow({ it, onClick }) {
  const e = it.ev;
  return (
    <li className="cal-row" style={{ '--c': it.color }} onClick={onClick}>
      <span className="cal-bar" />
      <span className="cal-icon">{it.icon}</span>
      <span className="grow">
        <strong>
          {it.title}
          {it.years ? ` · ${it.years} ${it.years === 1 ? 'χρόνος' : 'χρόνια'}` : ''}
        </strong>
        <span className="cal-sub">
          {it.time || (e?.allDay ? __t('All day') : '')}
          {e?.location && (
            <>
              {' '}
              · <MapPin size={11} /> {e.location}
            </>
          )}
          {e?.repeat && e.repeat !== 'none' && <Repeat size={11} className="cal-ic" />}
          {e?.reminders?.length > 0 && <Bell size={11} className="cal-ic" />}
          {e?.private && <Lock size={11} className="cal-ic" />}
        </span>
      </span>
    </li>
  );
}

const DEFAULTS = {
  birthday: { allDay: true, repeat: 'yearly', reminders: [0, 10080], countYears: true },
  anniversary: { allDay: true, repeat: 'yearly', reminders: [0, 1440], countYears: true },
};

export function EventSheet({ ev, date, preset, onClose }) {
  const { ctx, partner, household, eventFiles = [] } = useApp();
  const saved = ev ? eventFiles.filter((f) => f.attachmentOf === ev.id) : [];
  const [removed, setRemoved] = useState([]);
  const [pending, setPending] = useState([]);
  const [reading, setReading] = useState(false);
  const fileInput = useRef(null);
  const files = [...saved.filter((f) => !removed.includes(f.id)), ...pending];
  const [more, setMore] = useState(() => !!ev && !!(ev.notes || ev.endDate || (ev.repeat && ev.repeat !== 'none')));
  const addFiles = async (list) => {
    setReading(true);
    const ready = [];
    for (const f of [...list].filter((x) => /^image\//.test(x.type) || x.type === 'application/pdf').slice(0, 6)) {
      try {
        const p = await prepareFile(f);
        if (p.keep) ready.push({ id: `p${Date.now()}${ready.length}`, name: p.name, mime: p.mime, data: p.keep, thumb: p.thumb || null, _new: true });
      } catch {}
    }
    setPending((x) => [...x, ...ready]);
    setReading(false);
  };
  const custom = household?.eventKinds || [];
  const [newKind, setNewKind] = useState(null);
  const confirm = useConfirm();
  const isNew = !ev;
  const [v, setVals] = useState(() =>
    ev
      ? { ...ev, reminders: ev.reminders || [] }
      : { title: '', kind: 'event', date, endDate: '', allDay: false, time: '10:00', endTime: '11:00', repeat: 'none', until: '', reminders: [30], notify: 'both', private: false, countYears: false, location: '', notes: '', link: '', ...(preset || {}) }
  );
  const set = (k) => (e) => setVals((p) => ({ ...p, [k]: e?.target ? (e.target.type === 'checkbox' ? e.target.checked : e.target.value) : e }));
  const setKind = (k) => {
    if (k === '__new') return setNewKind({ el: '', icon: '⭐', color: KIND_COLORS[(custom.length + 7) % KIND_COLORS.length] });
    const ck = custom.find((c) => c.id === k);
    setVals((p) => {
      const d = isNew && DEFAULTS[k] ? DEFAULTS[k] : {};
      return { ...p, kind: k, icon: ck ? ck.icon : null, color: ck ? ck.color : null, ...d };
    });
  };
  const createKind = () => {
    const el = newKind.el.trim();
    if (!el) return setNewKind(null);
    const id = `c${Date.now().toString(36)}`;
    saveEventKinds(ctx, [...custom, { id, el, icon: newKind.icon, color: newKind.color }]);
    setVals((p) => ({ ...p, kind: id, icon: newKind.icon, color: newKind.color }));
    setNewKind(null);
  };
  const removeKind = async (k) => {
    if (await confirm({ title: __tt('Delete category {0}?', [k.el]), message: __t('Events already in it stay as they are.'), danger: true, confirmLabel: __t('Delete') })) saveEventKinds(ctx, custom.filter((c) => c.id !== k.id));
  };
  const toggleRem = (min) => setVals((p) => ({ ...p, reminders: p.reminders.includes(min) ? p.reminders.filter((x) => x !== min) : [...p.reminders, min] }));
  const remOptions = v.allDay ? [{ min: 0, el: 'Το πρωί (09:00)' }, ...REMINDERS.filter((r) => r.min >= 1440)] : REMINDERS;
  const valid = v.title.trim() && v.date;
  const moreSummary = [
    v.reminders.length ? `🔔 ${v.reminders.map((n) => remOptions.find((r) => r.min === n)?.el || reminderText(n)).join(', ')}` : '🔕',
    v.private ? '🔒' : '👥',
    v.repeat && v.repeat !== 'none' ? `🔁 ${REPEATS.find((r) => r.id === v.repeat)?.el || ''}` : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const save = () => {
    if (!valid) return;
    const kept = saved.filter((f) => !removed.includes(f.id));
    const target = isNew ? addEvent(ctx, v) : updateEvent(ctx, ev, v, kept);
    saved.filter((f) => removed.includes(f.id)).forEach((f) => deleteEventFile(ctx, f));
    if (target) pending.forEach((f) => addEventFile(ctx, target, f));
    onClose();
  };
  const remove = async () => {
    if (ev.repeat && ev.repeat !== 'none' && date !== ev.date) {
      const onlyThis = await confirm({ title: __t('Delete repeating event'), message: __t('Delete only this date, or every repeat?'), confirmLabel: __t('Only this date'), cancelLabel: __t('All of them') });
      if (onlyThis) {
        skipEventDate(ctx, ev, date);
        return onClose();
      }
      if (!(await confirm({ title: __tt('Delete {0}?', [ev.title]), danger: true, confirmLabel: __t('Delete all') }))) return;
    } else if (!(await confirm({ title: __tt('Delete {0}?', [ev.title]), danger: true, confirmLabel: __t('Delete') }))) return;
    deleteEvent(ctx, ev, false, saved);
    onClose();
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={isNew ? 'New event' : 'Edit event'}
      footer={
        <>
          {!isNew && (
            <button className="btn ghost danger-text" onClick={remove} aria-label="Delete event">
              <Trash2 size={16} />
            </button>
          )}
          <button className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary grow" onClick={save} disabled={!valid}>
            Save
          </button>
        </>
      }
    >
      <div className="event-form">
        <input className="event-title" value={v.title} onChange={set('title')} placeholder={__t('Title, e.g. Γενέθλια Μαρίας')} autoFocus={isNew} aria-label="Title" />
        <Chips options={[...EVENT_KINDS, ...custom].map((k) => ({ id: k.id, label: k.el, icon: k.icon })).concat([{ id: '__new', label: __t('New category'), icon: '➕' }])} value={v.kind} onChange={setKind} className="wrap" />
        {custom.some((c) => c.id === v.kind) && (
          <button type="button" className="link small danger-text" onClick={() => removeKind(custom.find((c) => c.id === v.kind))}>
            {__t('Delete this category')}
          </button>
        )}
        {newKind && (
          <div className="kind-new card">
            <div className="event-row">
              <span className="kind-preview" style={{ background: newKind.color }}>
                {newKind.icon}
              </span>
              <input className="grow" value={newKind.el} onChange={(e) => setNewKind({ ...newKind, el: e.target.value })} placeholder={__t('Category name, e.g. Γυμναστική')} autoFocus aria-label="Category name" />
            </div>
            <div className="icon-grid inline">
              {KIND_ICONS.map((ic) => (
                <button type="button" key={ic} className={`icon-choice ${newKind.icon === ic ? 'active' : ''}`} onClick={() => setNewKind({ ...newKind, icon: ic })}>
                  {ic}
                </button>
              ))}
            </div>
            <div className="color-row">
              {KIND_COLORS.map((c) => (
                <button type="button" key={c} className={`color-dot ${newKind.color === c ? 'active' : ''}`} style={{ background: c }} onClick={() => setNewKind({ ...newKind, color: c })} aria-label={c} />
              ))}
            </div>
            <div className="event-row">
              <button type="button" className="btn ghost" onClick={() => setNewKind(null)}>
                {__t('Cancel')}
              </button>
              <button type="button" className="btn primary" onClick={createKind} disabled={!newKind.el.trim()}>
                {__t('Add category')}
              </button>
            </div>
          </div>
        )}
        <Toggle label="All day" checked={v.allDay} onChange={(c) => setVals((p) => ({ ...p, allDay: c, reminders: c ? [0] : [30] }))} />
        <div className="event-row">
          <Field label="Date">
            <input type="date" value={v.date} onChange={set('date')} />
          </Field>
          {!v.allDay && (
            <>
              <Field label="From">
                <input type="time" value={v.time || ''} onChange={set('time')} />
              </Field>
              <Field label="Until">
                <input type="time" value={v.endTime || ''} onChange={set('endTime')} />
              </Field>
            </>
          )}
        </div>
        <Field label="Place">
          <input value={v.location || ''} onChange={set('location')} placeholder="Optional" />
        </Field>
        {v.link && (
          <a className="btn small" href={v.link} target="_blank" rel="noopener noreferrer">
            🔗 {__t('Open link')}
          </a>
        )}
        <button type="button" className="more-toggle" onClick={() => setMore((x) => !x)} aria-expanded={more}>
          <span>{more ? __t('Fewer options') : __t('More options')}</span>
          <span className="muted small">{moreSummary}</span>
          <ChevronDown size={18} className={more ? 'flip' : ''} />
        </button>
        {more && (
          <>
        <Field label="Ends on (for events lasting several days)">
          <input type="date" value={v.endDate || ''} min={v.date} onChange={set('endDate')} />
        </Field>
        <div className="event-row">
          <Field label="Repeat">
            <select value={v.repeat} onChange={set('repeat')}>
              {REPEATS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.el}
                </option>
              ))}
            </select>
          </Field>
          {v.repeat !== 'none' && (
            <Field label="Until (optional)">
              <input type="date" value={v.until || ''} min={v.date} onChange={set('until')} />
            </Field>
          )}
        </div>
        {v.repeat === 'yearly' && <Toggle label="Count the years" hint="e.g. «Επέτειος · 5 χρόνια»" checked={v.countYears} onChange={set('countYears')} />}

        <div className="field">
          <span className="field-label">
            <Bell size={14} /> {__t('Notifications')}
          </span>
          <div className="chips wrap">
            {remOptions.map((r) => (
              <button type="button" key={r.min} className={`chip small ${v.reminders.includes(r.min) ? 'active' : ''}`} onClick={() => toggleRem(r.min)} aria-pressed={v.reminders.includes(r.min)}>
                {r.el}
              </button>
            ))}
          </div>
          {v.reminders.length === 0 && <span className="field-hint">{__t('No notification for this event')}</span>}
        </div>

        <div className="field">
          <span className="field-label">{__t('Who sees it')}</span>
          <Segmented
            options={[
              { id: 'shared', label: '👥 Both of us' },
              { id: 'private', label: '🔒 Only me' },
            ]}
            value={v.private ? 'private' : 'shared'}
            onChange={(x) => setVals((p) => ({ ...p, private: x === 'private' }))}
          />
        </div>
        {!v.private && partner && (
          <div className="field">
            <span className="field-label">
              <Users size={14} /> {__t('Notify')}
            </span>
            <Segmented
              options={[
                { id: 'both', label: 'Both of us' },
                { id: 'me', label: 'Only me' },
              ]}
              value={v.notify}
              onChange={set('notify')}
            />
          </div>
        )}
        <Field label="Notes">
          <textarea rows={2} value={v.notes || ''} onChange={set('notes')} />
        </Field>
          </>
        )}
        <div className="field">
          <span className="field-label">{__t('Tickets & files')}</span>
          <Attachments files={files} onRemove={(f) => (f._new ? setPending((x) => x.filter((y) => y.id !== f.id)) : setRemoved((x) => [...x, f.id]))} />
          <button type="button" className="btn small" onClick={() => fileInput.current?.click()} disabled={reading}>
            {reading ? <Loader2 size={15} className="spin" /> : <Paperclip size={15} />} {__t('Add screenshot or file')}
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="image/*,application/pdf"
            multiple
            hidden
            onChange={(e) => {
              addFiles(e.target.files || []);
              e.target.value = '';
            }}
          />
        </div>
        {!isNew && v.reminders.length > 0 && <p className="muted small">{v.reminders.map(reminderText).join(' · ')}</p>}
      </div>
    </Sheet>
  );
}

