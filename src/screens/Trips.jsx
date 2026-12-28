import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Check, ExternalLink, MapPin, Pencil, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../store';
import { addDebt, addTrip, addTripItem, addTripItems, deleteTrip, deleteTripItem, updateTrip, updateTripItem } from '../actions';
import { Avatar, Chips, CheckButton, Empty, Field, Segmented, Sheet, useConfirm, useToast } from '../components/ui';
import { todayStr } from '../lib/dates';
import { addDays, daysBetween } from '../lib/calendar';
import { BOOKING_TYPES } from '../lib/trips';
import TripImport, { takeSharedFiles } from './TripImport';
import { useAttachments } from '../components/Attachments';

const SEL_KEY = 'tiktik-trip';
const TAB_KEY = 'tiktik-trip-tab';
const dfmt = new Intl.DateTimeFormat('el-GR', { weekday: 'short', day: 'numeric', month: 'numeric' });
const sfmt = new Intl.DateTimeFormat('el-GR', { day: 'numeric', month: 'short' });
const dShort = (s) => (s ? dfmt.format(new Date(`${s}T12:00:00`)) : '');
const dRange = (a, b) => (a ? `${sfmt.format(new Date(`${a}T12:00:00`))}${b && b !== a ? ` – ${sfmt.format(new Date(`${b}T12:00:00`))}` : ''}` : '');
const euro = (n) => `€${(Number(n) || 0).toFixed(2)}`;

export { BOOKING_TYPES };
const btype = (id) => BOOKING_TYPES.find((b) => b.id === id) || BOOKING_TYPES[6];

const PACKING_BASICS = ['Διαβατήριο / ταυτότητα', 'Κάρτες & λίγα μετρητά', 'Φορτιστές', 'Power bank', 'Αντάπτορας πρίζας', 'Ακουστικά', 'Φάρμακα', 'Οδοντόβουρτσα & οδοντόκρεμα', 'Νεσεσέρ', 'Αντηλιακό', 'Γυαλιά ηλίου', 'Άνετα παπούτσια', 'Εσώρουχα & κάλτσες', 'Πιτζάμες', 'Ζακέτα / μπουφάν', 'Ομπρέλα'];

const SEEDS = [
  {
    trip: { name: 'Μαδρίτη & Ανδαλουσία', emoji: '🇪🇸', from: '2027-04-11', to: '2027-04-18' },
    items: [
      { kind: 'booking', type: 'flight', title: 'Αθήνα → Μαδρίτη', date: '2027-04-11', time: '06:55', notes: 'Άφιξη 09:55' },
      { kind: 'booking', type: 'hotel', title: 'Διαμονή στη Mairena del Aljarafe (Σεβίλλη)', date: '2027-04-14', endDate: '2027-04-16' },
      { kind: 'booking', type: 'flight', title: 'Μαδρίτη → Αθήνα', date: '2027-04-18', time: '20:00' },
      { kind: 'place', name: 'Κόρδοβα', city: 'Córdoba' },
      { kind: 'place', name: 'Σεβίλλη', city: 'Sevilla' },
      { kind: 'place', name: 'Γρανάδα', city: 'Granada' },
      { kind: 'place', name: 'Μάλαγα (παραλία)', city: 'Málaga' },
    ],
  },
];

const read = (k, d) => {
  try {
    return localStorage.getItem(k) ?? d;
  } catch {
    return d;
  }
};

export function tripStatus(t, today) {
  if (!t.from) return { text: __t('No dates yet'), state: 'none' };
  if (today < t.from) {
    const n = daysBetween(today, t.from);
    return { text: n === 1 ? __t('Tomorrow!') : __tt('in {0} days', [n]), state: 'soon', n };
  }
  if (today <= (t.to || t.from)) {
    const day = daysBetween(t.from, today) + 1;
    const total = daysBetween(t.from, t.to || t.from) + 1;
    return { text: __tt('Now! Day {0} of {1}', [day, total]), state: 'now' };
  }
  return { text: __t('Trip done'), state: 'past' };
}

export default function Trips() {
  const { trips, tripItems } = useApp();
  const [sel, setSel] = useState(() => read(SEL_KEY, null));
  const [form, setForm] = useState(null);
  const [imp, setImp] = useState(null);
  const today = todayStr();
  const trip = trips.find((t) => t.id === sel);
  useEffect(() => {
    if (!/[?&]share=1/.test(window.location.hash)) return;
    window.history.replaceState(null, '', window.location.hash.replace(/[?&]share=1/, ''));
    takeSharedFiles().then((shared) => {
      if (shared.files.length || shared.text) setImp(shared);
    });
  }, []);
  const choose = (id) => {
    setSel(id);
    try {
      if (id) localStorage.setItem(SEL_KEY, id);
      else localStorage.removeItem(SEL_KEY);
    } catch {}
  };

  const importer = imp && <TripImport initial={imp} onClose={() => setImp(null)} onDone={choose} />;

  if (trip)
    return (
      <>
        <TripDetail trip={trip} items={tripItems.filter((i) => i.tripId === trip.id)} onBack={() => choose(null)} onImport={() => setImp({})} />
        {importer}
      </>
    );

  const upcoming = trips.filter((t) => !t.to || t.to >= today).sort((a, b) => (a.from || '9').localeCompare(b.from || '9'));
  const past = trips.filter((t) => t.to && t.to < today).sort((a, b) => b.to.localeCompare(a.to));

  return (
    <div className="screen trips-screen">
      {trips.length === 0 && (
        <Empty icon={<span style={{ fontSize: 34 }}>✈️</span>} title="Your trips" text="Day-by-day plan, bookings, packing list, places to see and shared expenses — all in one place." />
      )}
      <button className="btn import-btn" onClick={() => setImp({})}>
        📩 {__t('Add from email / screenshots')}
      </button>
      <SeedButtons show={trips.length === 0} onCreated={choose} />
      {upcoming.map((t) => (
        <TripCard key={t.id} t={t} today={today} onOpen={() => choose(t.id)} items={tripItems.filter((i) => i.tripId === t.id)} />
      ))}
      {past.length > 0 && <h3 className="section-title">{__t('Past trips')}</h3>}
      {past.map((t) => (
        <TripCard key={t.id} t={t} today={today} onOpen={() => choose(t.id)} items={tripItems.filter((i) => i.tripId === t.id)} />
      ))}
      <button className="fab" onClick={() => setForm({})} aria-label="New trip">
        <Plus size={26} />
      </button>
      {form && <TripForm onClose={() => setForm(null)} onCreated={choose} />}
      {importer}
    </div>
  );
}

function SeedButtons({ show, onCreated }) {
  const { ctx } = useApp();
  if (!show) return null;
  return (
    <div className="seed-row">
      {SEEDS.map((s) => (
        <button key={s.trip.name} className="btn primary" onClick={() => onCreated(addTrip(ctx, s.trip, s.items))}>
          {s.trip.emoji} {__tt('Start with: {0}', [s.trip.name])}
        </button>
      ))}
    </div>
  );
}

function TripCard({ t, today, onOpen, items }) {
  const st = tripStatus(t, today);
  const packing = items.filter((i) => i.kind === 'packing');
  const bookings = items.filter((i) => i.kind === 'booking').length;
  return (
    <button className={`card trip-card state-${st.state}`} onClick={onOpen}>
      <span className="trip-emoji">{t.emoji || '✈️'}</span>
      <span className="grow">
        <strong>{t.name}</strong>
        <span className="trip-dates">{dRange(t.from, t.to)}</span>
        <span className="trip-meta">
          {bookings > 0 && `🎫 ${bookings} · `}
          {packing.length > 0 && `🧳 ${packing.filter((p) => p.done).length}/${packing.length}`}
        </span>
      </span>
      <span className={`trip-count ${st.state}`}>{st.text}</span>
    </button>
  );
}

function TripForm({ trip, onClose, onCreated }) {
  const { ctx, tripItems } = useApp();
  const confirm = useConfirm();
  const [v, setV] = useState(() => ({ name: trip?.name || '', emoji: trip?.emoji || '✈️', from: trip?.from || '', to: trip?.to || '', notes: trip?.notes || '' }));
  const set = (k) => (e) => setV({ ...v, [k]: e.target.value });
  const save = () => {
    if (!v.name.trim()) return;
    const data = { ...v, to: v.to && v.from && v.to < v.from ? v.from : v.to };
    if (trip) updateTrip(ctx, trip, { name: data.name.trim(), emoji: data.emoji, from: data.from || null, to: data.to || null, notes: data.notes || null });
    else onCreated?.(addTrip(ctx, data));
    onClose();
  };
  const remove = async () => {
    if (await confirm({ title: __tt('Delete {0}?', [trip.name]), message: __t('The whole trip with its bookings, list and expenses will be deleted.'), danger: true, confirmLabel: __t('Delete') })) {
      deleteTrip(ctx, trip, tripItems.filter((i) => i.tripId === trip.id));
      onCreated?.(null);
      onClose();
    }
  };
  return (
    <Sheet
      open
      onClose={onClose}
      title={trip ? 'Edit trip' : 'New trip'}
      footer={
        <>
          {trip && (
            <button className="btn ghost danger-text" onClick={remove} aria-label="Delete trip">
              <Trash2 size={16} />
            </button>
          )}
          <button className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary grow" onClick={save} disabled={!v.name.trim()}>
            Save
          </button>
        </>
      }
    >
      <div className="event-form">
        <div className="event-row">
          <input className="emoji-input" value={v.emoji} onChange={set('emoji')} aria-label="Emoji" maxLength={8} />
          <input className="event-title grow" value={v.name} onChange={set('name')} placeholder={__t('e.g. Λισαβόνα')} autoFocus={!trip} aria-label="Trip name" />
        </div>
        <div className="event-row">
          <Field label="From">
            <input type="date" value={v.from} onChange={set('from')} />
          </Field>
          <Field label="Until">
            <input type="date" value={v.to} min={v.from} onChange={set('to')} />
          </Field>
        </div>
        <Field label="Notes">
          <textarea rows={2} value={v.notes} onChange={set('notes')} />
        </Field>
      </div>
    </Sheet>
  );
}

const TAB_ICONS = { plan: '🗓️', booking: '🎫', packing: '🧳', place: '📍', expense: '💶' };
const TABS = [
  { id: 'plan', label: 'Plan' },
  { id: 'booking', label: 'Bookings' },
  { id: 'packing', label: 'Packing' },
  { id: 'place', label: 'Places' },
  { id: 'expense', label: 'Expenses' },
];

function TripDetail({ trip, items, onBack, onImport }) {
  const [tab, setTabState] = useState(() => read(TAB_KEY, 'plan'));
  const [edit, setEdit] = useState(false);
  const [itemSheet, setItemSheet] = useState(null);
  const today = todayStr();
  const st = tripStatus(trip, today);
  const setTab = (t) => {
    setTabState(t);
    try {
      localStorage.setItem(TAB_KEY, t);
    } catch {}
  };
  const of = (k) => items.filter((i) => i.kind === k);
  return (
    <div className="screen trip-detail">
      <div className="trip-head">
        <button className="icon-btn" onClick={onBack} aria-label="All trips">
          <ArrowLeft size={20} />
        </button>
        <span className="trip-emoji">{trip.emoji || '✈️'}</span>
        <div className="grow">
          <h2>{trip.name}</h2>
          <span className="muted small">
            {dRange(trip.from, trip.to)} · <span className={`trip-count ${st.state}`}>{st.text}</span>
          </span>
        </div>
        <button className="icon-btn" onClick={() => setEdit(true)} aria-label="Edit trip">
          <Pencil size={18} />
        </button>
      </div>
      {trip.notes && <p className="trip-notes">{trip.notes}</p>}
      <div className="trip-tabs">
        <Chips options={TABS.map((t) => ({ id: t.id, label: __t(t.label), icon: TAB_ICONS[t.id], count: t.id !== 'plan' && of(t.id).length ? of(t.id).length : null }))} value={tab} onChange={setTab} />
      </div>
      {tab === 'plan' && <PlanTab trip={trip} items={items} open={setItemSheet} />}
      {tab === 'booking' && <BookingTab trip={trip} list={of('booking')} open={setItemSheet} onImport={onImport} />}
      {tab === 'packing' && <PackingTab trip={trip} list={of('packing')} />}
      {tab === 'place' && <PlacesTab trip={trip} list={of('place')} open={setItemSheet} />}
      {tab === 'expense' && <ExpensesTab trip={trip} list={of('expense')} open={setItemSheet} />}
      {edit && <TripForm trip={trip} onClose={() => setEdit(false)} onCreated={(id) => id === null && onBack()} />}
      {itemSheet && <ItemSheet trip={trip} {...itemSheet} onClose={() => setItemSheet(null)} />}
    </div>
  );
}

function tripDays(trip) {
  if (!trip.from) return [];
  const n = Math.min(60, daysBetween(trip.from, trip.to || trip.from));
  return Array.from({ length: n + 1 }, (_, i) => addDays(trip.from, i));
}

function PlanTab({ trip, items, open }) {
  const { ctx } = useApp();
  const [adding, setAdding] = useState(null);
  const days = tripDays(trip);
  const plans = items.filter((i) => i.kind === 'plan');
  const bookings = items.filter((i) => i.kind === 'booking');
  if (!days.length) return <Empty icon={<span style={{ fontSize: 30 }}>🗓️</span>} title="Add dates first" text="Set when you go and come back to plan each day." />;
  return (
    <div className="plan-days">
      {days.map((d, i) => {
        const dayItems = [
          ...bookings.filter((b) => b.date === d).map((b) => ({ ...b, _icon: btype(b.type).icon, _title: b.title, _sort: b.time || '00:00' })),
          ...bookings.filter((b) => b.type === 'hotel' && b.endDate === d).map((b) => ({ ...b, id: `${b.id}-out`, _icon: '🧳', _title: `${__t('Check-out')}: ${b.title}`, _sort: '10:00', _orig: b })),
          ...plans.filter((p) => p.date === d).map((p) => ({ ...p, _icon: p.done ? '✅' : '📍', _title: p.title, _sort: p.time || '99:99' })),
        ].sort((a, b) => a._sort.localeCompare(b._sort));
        const stay = bookings.find((b) => b.type === 'hotel' && b.date <= d && (b.endDate || b.date) > d);
        return (
          <section key={d} className="plan-day card">
            <div className="plan-day-head">
              <strong>
                {__tt('Day {0}', [i + 1])} · {dShort(d)}
              </strong>
              {stay && <span className="muted small plan-stay">🏨 {stay.title}</span>}
              {adding !== d && (
                <button type="button" className="plan-add" onClick={() => setAdding(d)} aria-label={__t('Add to this day…')}>
                  <Plus size={16} />
                </button>
              )}
            </div>
            {dayItems.length > 0 && (
              <ul className="plan-items">
                {dayItems.map((it) => (
                  <li key={it.id} onClick={() => open({ item: it._orig || items.find((x) => x.id === it.id), kind: it.kind })}>
                    <span className="plan-time">{it._sort !== '99:99' && it._sort !== '00:00' ? it.time || '' : ''}</span>
                    <span>{it._icon}</span>
                    <span className="grow">
                      {it._title}
                      {it.place && <span className="muted small"> · {it.place}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {adding === d && <QuickAdd autoFocus placeholder={__t('Add to this day…')} withTime onAdd={(title, time) => addTripItem(ctx, trip.id, 'plan', { title, time: time || null, date: d, done: false })} />}
          </section>
        );
      })}
    </div>
  );
}

function QuickAdd({ placeholder, onAdd, withTime, autoFocus }) {
  const [text, setText] = useState('');
  const [time, setTime] = useState('');
  const submit = (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    onAdd(text.trim(), time);
    setText('');
    setTime('');
  };
  return (
    <form className="trip-quick" onSubmit={submit}>
      {withTime && <input type="time" value={time} onChange={(e) => setTime(e.target.value)} aria-label="Time" />}
      <input value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} enterKeyHint="done" aria-label={placeholder} autoFocus={autoFocus} />
      <button className="quick-btn primary" disabled={!text.trim()} aria-label="Add">
        <Plus size={18} />
      </button>
    </form>
  );
}

function BookingTab({ list, open, onImport }) {
  const { tripItems } = useApp();
  const clipped = new Set(tripItems.filter((f) => f.kind === 'file').map((f) => f.itemId));
  const sorted = [...list].sort((a, b) => `${a.date || '9'}${a.time || ''}`.localeCompare(`${b.date || '9'}${b.time || ''}`));
  const total = list.reduce((s, b) => s + (Number(b.cost) || 0), 0);
  return (
    <>
      {sorted.length === 0 && <Empty icon={<span style={{ fontSize: 30 }}>🎫</span>} title="No bookings yet" text="Flights, trains, stays, tickets: with confirmation codes and links, so you have everything at hand." />}
      <ul className="trip-list">
        {sorted.map((b) => (
          <li key={b.id} className="card trip-row" onClick={() => open({ item: b, kind: 'booking' })}>
            <span className="trip-row-icon">{btype(b.type).icon}</span>
            <span className="grow">
              <strong>
                {b.title}
                {clipped.has(b.id) && ' 📎'}
              </strong>
              <span className="muted small">
                {[b.date && `${dShort(b.date)}${b.time ? ` ${b.time}` : ''}`, b.endDate && `→ ${dShort(b.endDate)}`, b.ref && `#${b.ref}`, b.cost && euro(b.cost)].filter(Boolean).join(' · ')}
              </span>
              {b.notes && <span className="muted small">{b.notes}</span>}
            </span>
            {b.link && (
              <a href={b.link} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="icon-btn" aria-label="Open link">
                <ExternalLink size={16} />
              </a>
            )}
          </li>
        ))}
      </ul>
      {onImport && (
        <button className="btn import-btn" onClick={onImport}>
          📩 {__t('Add from email / screenshots')}
        </button>
      )}
      {total > 0 && <p className="trip-total">{__tt('Bookings total: {0}', [euro(total)])}</p>}
      <button className="fab" onClick={() => open({ kind: 'booking' })} aria-label="New booking">
        <Plus size={26} />
      </button>
    </>
  );
}

function PackingTab({ trip, list }) {
  const { ctx, uid, members, memberMap } = useApp();
  const [who, setWho] = useState('all');
  const shown = list.filter((p) => who === 'all' || p.who === who || p.who === 'both' || !p.who).sort((a, b) => Number(!!a.done) - Number(!!b.done) || (a.text || '').localeCompare(b.text || ''));
  const done = list.filter((p) => p.done).length;
  const addBasics = () => {
    const have = new Set(list.map((p) => p.text));
    addTripItems(ctx, trip.id, 'packing', PACKING_BASICS.filter((t) => !have.has(t)).map((text) => ({ text, who: 'both', done: false })));
  };
  return (
    <>
      <div className="pack-top">
        <Segmented options={[{ id: 'all', label: 'All' }, ...members.map((m) => ({ id: m.uid, label: m.uid === uid ? __t('Mine') : m.name }))]} value={who} onChange={setWho} />
        {list.length > 0 && (
          <div className="pack-progress">
            <span style={{ width: `${(done / list.length) * 100}%` }} />
          </div>
        )}
      </div>
      <QuickAdd placeholder={__t('Add to the suitcase…')} onAdd={(text) => addTripItem(ctx, trip.id, 'packing', { text, who: who === 'all' ? 'both' : who, done: false })} />
      {list.length < 5 && (
        <button className="btn small" onClick={addBasics}>
          🧳 {__t('Add the basics')}
        </button>
      )}
      <ul className="list pack-list">
        {shown.map((p) => (
          <li key={p.id} className={`row ${p.done ? 'done' : ''}`}>
            <CheckButton checked={!!p.done} onClick={() => updateTripItem(ctx, p, { done: !p.done })} label={p.text} />
            <span className="grow">{p.text}</span>
            {p.who && p.who !== 'both' && memberMap[p.who] && <Avatar member={memberMap[p.who]} size={20} />}
            <button className="icon-btn small" onClick={() => updateTripItem(ctx, p, { who: p.who === 'both' || !p.who ? uid : 'both' })} aria-label="Change whose it is" title="Mine / both">
              {p.who === 'both' || !p.who ? '👥' : '👤'}
            </button>
            <button className="icon-btn small" onClick={() => deleteTripItem(ctx, p)} aria-label="Delete">
              <Trash2 size={14} />
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

function PlacesTab({ trip, list, open }) {
  const { ctx } = useApp();
  const sorted = [...list].sort((a, b) => Number(!!a.visited) - Number(!!b.visited) || (a.city || '').localeCompare(b.city || ''));
  return (
    <>
      <QuickAdd placeholder={__t('A place you want to see…')} onAdd={(name) => addTripItem(ctx, trip.id, 'place', { name, visited: false })} />
      <ul className="list">
        {sorted.map((p) => (
          <li key={p.id} className={`row ${p.visited ? 'done' : ''}`}>
            <CheckButton checked={!!p.visited} onClick={() => updateTripItem(ctx, p, { visited: !p.visited })} label={p.name} />
            <span className="grow" onClick={() => open({ item: p, kind: 'place' })}>
              <strong>{p.name}</strong>
              {(p.city || p.notes) && <span className="muted small"> {[p.city, p.notes].filter(Boolean).join(' · ')}</span>}
            </span>
            <a className="icon-btn small" href={p.link || `https://www.google.com/maps/search/${encodeURIComponent([p.name, p.city].filter(Boolean).join(' '))}`} target="_blank" rel="noopener noreferrer" aria-label="Open in maps">
              <MapPin size={16} />
            </a>
          </li>
        ))}
      </ul>
    </>
  );
}

function ExpensesTab({ trip, list, open }) {
  const { ctx, uid, members, memberMap } = useApp();
  const toast = useToast();
  const open2 = list.filter((e) => !e.settled);
  const total = list.reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const balance = useMemo(() => {
    const bal = Object.fromEntries(members.map((m) => [m.uid, 0]));
    for (const e of open2) {
      const amt = Number(e.amount) || 0;
      if (!(e.paidBy in bal)) continue;
      if (e.split === 'payer') continue;
      const share = amt / members.length;
      bal[e.paidBy] += amt;
      members.forEach((m) => (bal[m.uid] -= share));
    }
    return bal;
  }, [open2, members]);
  const creditor = members.find((m) => balance[m.uid] > 0.004);
  const debtor = members.find((m) => balance[m.uid] < -0.004);
  const owed = creditor ? Math.round(balance[creditor.uid] * 100) / 100 : 0;
  const settle = () => {
    addDebt(ctx, { reason: `${trip.emoji || '✈️'} ${trip.name}`, amount: owed, from: debtor.uid, to: creditor.uid });
    open2.forEach((e) => updateTripItem(ctx, e, { settled: true }));
    toast(__t('Moved to Owed'));
  };
  const [v, setV] = useState({ title: '', amount: '', paidBy: uid, split: 'half' });
  const add = (e) => {
    e.preventDefault();
    const amount = Number(String(v.amount).replace(',', '.'));
    if (!v.title.trim() || !amount) return;
    addTripItem(ctx, trip.id, 'expense', { title: v.title.trim(), amount, paidBy: v.paidBy, split: v.split, date: todayStr(), settled: false });
    setV({ ...v, title: '', amount: '' });
  };
  return (
    <>
      <div className="card exp-summary">
        <div>
          <span className="muted small">{__t('Total spent')}</span>
          <strong>{euro(total)}</strong>
        </div>
        <div>
          {creditor && debtor ? (
            <>
              <span className="muted small">{__tt('{0} owes {1}', [debtor.uid === uid ? __t('You') : debtor.name, creditor.uid === uid ? __t('you') : creditor.name])}</span>
              <strong>{euro(owed)}</strong>
            </>
          ) : (
            <span className="muted small">{__t('All even ✨')}</span>
          )}
        </div>
        {creditor && debtor && (
          <button className="btn small" onClick={settle}>
            {__t('Move to Owed')}
          </button>
        )}
      </div>
      <form className="exp-form card" onSubmit={add}>
        <input value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} placeholder={__t('What, e.g. Δείπνο')} aria-label="Expense" />
        <input value={v.amount} onChange={(e) => setV({ ...v, amount: e.target.value })} placeholder="€" inputMode="decimal" aria-label="Amount" className="exp-amount" />
        <select value={v.paidBy} onChange={(e) => setV({ ...v, paidBy: e.target.value })} aria-label="Paid by">
          {members.map((m) => (
            <option key={m.uid} value={m.uid}>
              {__tt('paid by {0}', [m.uid === uid ? __t('me') : m.name])}
            </option>
          ))}
        </select>
        <select value={v.split} onChange={(e) => setV({ ...v, split: e.target.value })} aria-label="Split">
          <option value="half">{__t('Split 50/50')}</option>
          <option value="payer">{__t('Only theirs')}</option>
        </select>
        <button className="btn primary" disabled={!v.title.trim() || !v.amount}>
          <Plus size={16} /> {__t('Add')}
        </button>
      </form>
      <ul className="list">
        {[...list]
          .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
          .map((e) => (
            <li key={e.id} className={`row ${e.settled ? 'done' : ''}`} onClick={() => open({ item: e, kind: 'expense' })}>
              <span className="grow">
                <strong>{e.title}</strong>
                <span className="muted small">
                  {' '}
                  · {memberMap[e.paidBy]?.name} {e.split === 'payer' ? `· ${__t('only theirs')}` : ''} {e.settled ? `· ${__t('settled')}` : ''}
                </span>
              </span>
              <strong>{euro(e.amount)}</strong>
            </li>
          ))}
      </ul>
    </>
  );
}

const ITEM_FIELDS = {
  plan: [
    ['title', 'What'],
    ['date', 'Date', 'date'],
    ['time', 'Time', 'time'],
    ['place', 'Place'],
    ['notes', 'Notes'],
  ],
  booking: [
    ['title', 'Title, e.g. Αθήνα → Μαδρίτη'],
    ['date', 'Date', 'date'],
    ['time', 'Time', 'time'],
    ['endDate', 'Until (check-out / return)', 'date'],
    ['ref', 'Confirmation code'],
    ['cost', 'Cost €', 'decimal'],
    ['link', 'Link', 'url'],
    ['notes', 'Notes'],
  ],
  place: [
    ['name', 'Name'],
    ['city', 'City'],
    ['link', 'Link', 'url'],
    ['notes', 'Notes'],
  ],
  expense: [
    ['title', 'What'],
    ['amount', 'Amount €', 'decimal'],
    ['date', 'Date', 'date'],
  ],
};

function ItemSheet({ trip, item, kind, onClose }) {
  const { ctx, members, uid, tripItems } = useApp();
  const [v, setV] = useState(() => item || { type: 'flight', date: trip.from || '', paidBy: uid, split: 'half' });
  const isNew = !item;
  const fields = ITEM_FIELDS[kind] || [];
  const mainKey = fields[0][0];
  const attached = item ? tripItems.filter((f) => f.kind === 'file' && f.itemId === item.id) : [];
  const att = useAttachments(attached);
  const save = () => {
    if (!String(v[mainKey] || '').trim()) return;
    const data = Object.fromEntries(
      Object.entries(v)
        .filter(([k]) => !k.startsWith('_') && !['id', 'tripId', 'kind', 'createdAt', 'createdBy'].includes(k))
        .map(([k, x]) => [k, (k === 'cost' || k === 'amount') && x !== '' && x != null ? Number(String(x).replace(',', '.')) || 0 : x === '' ? null : x])
    );
    const itemId = isNew ? addTripItem(ctx, trip.id, kind, data) : (updateTripItem(ctx, item, data), item.id);
    att.removedFiles.forEach((f) => deleteTripItem(ctx, f));
    att.pending.forEach((f) => addTripItem(ctx, trip.id, 'file', { itemId, name: f.name, mime: f.mime, data: f.data, thumb: f.thumb }));
    onClose();
  };
  const remove = () => {
    deleteTripItem(ctx, item);
    attached.forEach((f) => deleteTripItem(ctx, f));
    onClose();
  };
  const titles = { plan: 'Plan', booking: 'Booking', place: 'Place', expense: 'Expense' };
  return (
    <Sheet
      open
      onClose={onClose}
      title={titles[kind]}
      footer={
        <>
          {!isNew && (
            <button className="btn ghost danger-text" onClick={remove} aria-label="Delete">
              <Trash2 size={16} />
            </button>
          )}
          <button className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary grow" onClick={save}>
            <Check size={16} /> Save
          </button>
        </>
      }
    >
      <div className="event-form">
        {kind === 'booking' && (
          <div className="chips wrap">
            {BOOKING_TYPES.map((b) => (
              <button type="button" key={b.id} className={`chip small ${v.type === b.id ? 'active' : ''}`} onClick={() => setV({ ...v, type: b.id })}>
                {b.icon} {b.el}
              </button>
            ))}
          </div>
        )}
        {fields.map(([k, label, type]) => (
          <Field key={k} label={__t(label)}>
            <input type={type === 'decimal' ? 'text' : type || 'text'} inputMode={type === 'decimal' ? 'decimal' : undefined} value={v[k] ?? ''} onChange={(e) => setV({ ...v, [k]: e.target.value })} />
          </Field>
        ))}
        {kind === 'booking' && att.field}
        {kind === 'expense' && (
          <div className="event-row">
            <Field label="Paid by">
              <select value={v.paidBy} onChange={(e) => setV({ ...v, paidBy: e.target.value })}>
                {members.map((m) => (
                  <option key={m.uid} value={m.uid}>
                    {m.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Split">
              <select value={v.split || 'half'} onChange={(e) => setV({ ...v, split: e.target.value })}>
                <option value="half">{__t('Split 50/50')}</option>
                <option value="payer">{__t('Only theirs')}</option>
              </select>
            </Field>
          </div>
        )}
      </div>
    </Sheet>
  );
}
