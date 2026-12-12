import { useState } from 'react';
import { CalendarClock, Copy, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../store';
import { Empty, Field, Segmented, Sheet, Toggle, useToast } from '../components/ui';
import { saveSchedule } from '../actions';
import { LOCALE } from '../lib/dates';

export const DAYS = [1, 2, 3, 4, 5, 6, 7];

export const MODES = {
  office: { icon: '🏢', label: 'Office' },
  wfh: { icon: '🏠', label: 'From home' },
  off: { icon: '🌴', label: 'Day off' },
};

export const todayIndex = (d = new Date()) => ((d.getDay() + 6) % 7) + 1;

export const dayName = (n, style = 'long') => {
  const base = new Date(2024, 0, n);
  return new Intl.DateTimeFormat(LOCALE, { weekday: style }).format(base);
};

const byTime = (a, b) => (a.start || '99').localeCompare(b.start || '99');

export function workLine(day) {
  if (!day?.mode) return null;
  const m = MODES[day.mode];
  if (!m) return null;
  const hours = day.mode !== 'off' && day.start ? ` ${day.start}${day.end ? `–${day.end}` : ''}` : '';
  return `${m.icon} ${__t(m.label)}${hours}`;
}

export function activitiesFor(schedule, n) {
  return (schedule?.activities || []).filter((a) => a.day === n).sort(byTime);
}

export const activityLine = (a) => `${a.start ? `${a.start}${a.end ? `–${a.end}` : ''} ` : ''}${a.title}`;

function DayCard({ n, schedule, isToday, onClick }) {
  const day = schedule?.days?.[n];
  const acts = activitiesFor(schedule, n);
  const work = workLine(day);
  return (
    <li className={`row sched-day ${isToday ? 'today' : ''} ${onClick ? 'clickable' : ''}`} onClick={onClick}>
      <div className="row-main">
        <div className="row-title">
          {dayName(n)}
          {isToday && <span className="sched-today">{__t('Today')}</span>}
        </div>
        <div className="row-meta">{work || <span className="muted">{__t('Nothing set')}</span>}</div>
        {acts.length > 0 && (
          <div className="sched-acts">
            {acts.map((a) => (
              <span key={a.id} className="sched-act">
                {activityLine(a)}
              </span>
            ))}
          </div>
        )}
      </div>
    </li>
  );
}

const newId = () => Math.random().toString(36).slice(2, 10);

function DaySheet({ n, schedule, onClose }) {
  const { ctx } = useApp();
  const toast = useToast();
  const cur = schedule?.days?.[n] || {};
  const [mode, setMode] = useState(cur.mode || 'none');
  const [start, setStart] = useState(cur.start || '09:00');
  const [end, setEnd] = useState(cur.end || '17:00');
  const [acts, setActs] = useState(activitiesFor(schedule, n));
  const [title, setTitle] = useState('');
  const [aStart, setAStart] = useState('');
  const [aEnd, setAEnd] = useState('');

  const dayValue = () => (mode === 'none' ? null : mode === 'off' ? { mode } : { mode, start: start || null, end: end || null });

  const addAct = () => {
    if (!title.trim()) return;
    setActs((l) => [...l, { id: newId(), day: n, title: title.trim(), start: aStart || null, end: aEnd || null }].sort(byTime));
    setTitle('');
    setAStart('');
    setAEnd('');
  };

  const pendingAct = () => (title.trim() ? [{ id: newId(), day: n, title: title.trim(), start: aStart || null, end: aEnd || null }] : []);

  const save = () => {
    const others = (schedule?.activities || []).filter((a) => a.day !== n);
    saveSchedule(ctx, { days: { ...(schedule?.days || {}), [n]: dayValue() }, activities: [...others, ...acts, ...pendingAct()] });
    onClose();
  };

  const copyWeekdays = () => {
    const days = { ...(schedule?.days || {}) };
    [1, 2, 3, 4, 5].forEach((d) => {
      days[d] = dayValue();
    });
    const others = (schedule?.activities || []).filter((a) => a.day !== n);
    saveSchedule(ctx, { days, activities: [...others, ...acts, ...pendingAct()] });
    toast(__t('Copied to Monday–Friday'));
    onClose();
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={dayName(n)}
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary grow" onClick={save}>
            Save
          </button>
        </>
      }
    >
      <div className="field">
        <span className="field-label">Work</span>
        <Segmented
          options={[
            { id: 'office', label: __t('Office') },
            { id: 'wfh', label: __t('Home') },
            { id: 'off', label: __t('Off') },
            { id: 'none', label: '—' },
          ]}
          value={mode}
          onChange={setMode}
        />
      </div>
      {(mode === 'office' || mode === 'wfh') && (
        <div className="sched-hours">
          <Field label="From">
            <input type="time" value={start} onChange={(e) => setStart(e.target.value)} />
          </Field>
          <Field label="Until">
            <input type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
          </Field>
        </div>
      )}
      {n <= 5 && mode !== 'none' && (
        <button className="link small sched-copy" onClick={copyWeekdays}>
          <Copy size={14} /> Same for Monday–Friday
        </button>
      )}

      <div className="field">
        <span className="field-label">Activities</span>
        {acts.length > 0 && (
          <ul className="list sched-act-list">
            {acts.map((a) => (
              <li key={a.id} className="row compact">
                <div className="row-main">
                  <div className="row-title">{activityLine(a)}</div>
                </div>
                <button className="icon-btn" onClick={() => setActs((l) => l.filter((x) => x.id !== a.id))} aria-label="Delete">
                  <Trash2 size={17} />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="sched-add">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Gym, English lesson" aria-label="Activity" onKeyDown={(e) => e.key === 'Enter' && addAct()} />
          <div className="sched-hours">
            <input type="time" value={aStart} onChange={(e) => setAStart(e.target.value)} aria-label="Starts" />
            <input type="time" value={aEnd} onChange={(e) => setAEnd(e.target.value)} aria-label="Ends" />
            <button className="btn small" onClick={addAct} disabled={!title.trim()}>
              <Plus size={16} /> Add
            </button>
          </div>
        </div>
      </div>
    </Sheet>
  );
}

export default function Schedule() {
  const { uid, me, partner, schedules, ctx } = useApp();
  const [who, setWho] = useState('me');
  const [edit, setEdit] = useState(null);
  const mine = schedules[uid];
  const theirs = partner ? schedules[partner.uid] : null;
  const t = todayIndex();
  const order = DAYS;

  return (
    <div className="screen schedule">
      {partner && (
        <Segmented
          options={[
            { id: 'me', label: me?.name || __t('Me') },
            { id: 'partner', label: partner.name },
          ]}
          value={who}
          onChange={setWho}
        />
      )}

      {who === 'me' ? (
        <>
          {partner && (
            <div className="card sched-share">
              <Toggle
                checked={!!mine?.shared}
                onChange={(v) => saveSchedule(ctx, { shared: v })}
                label={__tt('{0} can see my schedule', [partner.name])}
                hint={mine?.shared ? __t('Shown on their Today screen too.') : __t('Only you can see it.')}
              />
            </div>
          )}
          <p className="hint-text">Tap a day to set work hours, home or office, and your activities. It repeats every week.</p>
          <ul className="list">
            {order.map((n) => (
              <DayCard key={n} n={n} schedule={mine} isToday={n === t} onClick={() => setEdit(n)} />
            ))}
          </ul>
        </>
      ) : theirs ? (
        <ul className="list">
          {order.map((n) => (
            <DayCard key={n} n={n} schedule={theirs} isToday={n === t} />
          ))}
        </ul>
      ) : (
        <Empty icon={<CalendarClock size={34} />} title={__tt("{0} hasn't shared a schedule", [partner?.name || ''])} text="When they turn on sharing, it shows up here." />
      )}

      {edit && <DaySheet n={edit} schedule={mine} onClose={() => setEdit(null)} />}
    </div>
  );
}
