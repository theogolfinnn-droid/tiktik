const toUTC = (s) => Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)));
const fromUTC = (ms) => new Date(ms).toISOString().slice(0, 10);
export const addDays = (s, n) => fromUTC(toUTC(s) + n * 86400000);
export const daysBetween = (a, b) => Math.round((toUTC(b) - toUTC(a)) / 86400000);
const lastDay = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
const pad = (n) => String(n).padStart(2, '0');

export const REPEATS = [
  { id: 'none', el: 'Δεν επαναλαμβάνεται' },
  { id: 'daily', el: 'Κάθε μέρα' },
  { id: 'weekly', el: 'Κάθε εβδομάδα' },
  { id: 'monthly', el: 'Κάθε μήνα' },
  { id: 'yearly', el: 'Κάθε χρόνο' },
];

export const REMINDERS = [
  { min: 0, el: 'Την ώρα του' },
  { min: 5, el: '5 λεπτά πριν' },
  { min: 15, el: '15 λεπτά πριν' },
  { min: 30, el: '30 λεπτά πριν' },
  { min: 60, el: '1 ώρα πριν' },
  { min: 120, el: '2 ώρες πριν' },
  { min: 1440, el: '1 μέρα πριν' },
  { min: 2880, el: '2 μέρες πριν' },
  { min: 10080, el: '1 εβδομάδα πριν' },
];

export const reminderText = (min) => REMINDERS.find((r) => r.min === min)?.el || (min % 1440 === 0 ? `${min / 1440} μέρες πριν` : min % 60 === 0 ? `${min / 60} ώρες πριν` : `${min} λεπτά πριν`);

export const EVENT_KINDS = [
  { id: 'event', icon: '📌', el: 'Γεγονός', color: '#2563eb' },
  { id: 'birthday', icon: '🎂', el: 'Γενέθλια', color: '#db2777' },
  { id: 'anniversary', icon: '💞', el: 'Επέτειος', color: '#e11d48' },
  { id: 'appointment', icon: '🩺', el: 'Ραντεβού', color: '#0891b2' },
  { id: 'work', icon: '💼', el: 'Δουλειά', color: '#4f46e5' },
  { id: 'social', icon: '🥂', el: 'Έξοδος', color: '#d97706' },
  { id: 'travel', icon: '✈️', el: 'Ταξίδι', color: '#059669' },
  { id: 'other', icon: '🗓️', el: 'Άλλο', color: '#64748b' },
];
export const kindOf = (id, custom = []) => custom.find((k) => k.id === id) || EVENT_KINDS.find((k) => k.id === id) || EVENT_KINDS[0];
export const evIcon = (ev, custom) => ev.icon || kindOf(ev.kind, custom).icon;
export const evColor = (ev, custom) => ev.color || kindOf(ev.kind, custom).color;
export const KIND_ICONS = ['📌', '🎂', '💞', '🩺', '🦷', '💊', '💼', '📚', '🎓', '🥂', '🍽️', '🎉', '🎭', '🎬', '🎵', '⚽', '🏋️', '🧘', '✈️', '🚗', '🏠', '🧹', '🐶', '🐱', '👶', '👪', '💇', '💅', '🛍️', '💰', '🧾', '📞', '💻', '🎮', '⛪', '🗳️', '🌱', '⭐'];
export const KIND_COLORS = ['#2563eb', '#db2777', '#e11d48', '#0891b2', '#4f46e5', '#d97706', '#059669', '#7c3aed', '#65a30d', '#64748b'];

export const isOvernight = (ev) => !ev.allDay && !!ev.date && ev.endDate === addDays(ev.date, 1) && !!ev.endTime && ev.endTime <= '12:00';

export function occursOn(ev, date) {
  const start = ev.date;
  if (!start || date < start) return false;
  if (ev.until && date > ev.until) return false;
  const span = ev.endDate && ev.endDate > start && !isOvernight(ev) ? daysBetween(start, ev.endDate) : 0;
  const rep = ev.repeat || 'none';
  for (let back = 0; back <= span; back++) {
    const d = addDays(date, -back);
    if (d < start) break;
    if (startsOn(ev, d, rep)) return true;
  }
  return false;
}

function startsOn(ev, d, rep) {
  const s = ev.date;
  if (d === s) return true;
  if (d < s) return false;
  if ((ev.skip || []).includes(d)) return false;
  if (rep === 'daily') return true;
  if (rep === 'weekly') return daysBetween(s, d) % 7 === 0;
  const [sy, sm, sd] = s.split('-').map(Number);
  const [y, m, dd] = d.split('-').map(Number);
  if (rep === 'monthly') return dd === Math.min(sd, lastDay(y, m - 1));
  if (rep === 'yearly') return m === sm && dd === Math.min(sd, lastDay(y, m - 1)) && y > sy;
  return false;
}

export function startsBetween(ev, from, to) {
  const out = [];
  const rep = ev.repeat || 'none';
  if (rep === 'none') {
    if (ev.date >= from && ev.date <= to) out.push(ev.date);
    return out;
  }
  let d = from < ev.date ? ev.date : from;
  const end = ev.until && ev.until < to ? ev.until : to;
  let guard = 0;
  while (d <= end && guard++ < 800) {
    if (startsOn(ev, d, rep)) out.push(d);
    d = addDays(d, 1);
  }
  return out;
}

export function eventsOn(events, date) {
  return events
    .filter((e) => occursOn(e, date))
    .sort((a, b) => Number(!a.allDay) - Number(!b.allDay) || (a.time || '').localeCompare(b.time || '') || (a.title || '').localeCompare(b.title || ''));
}

export function yearsSince(ev, date) {
  const y0 = Number(ev.date.slice(0, 4));
  const y = Number(date.slice(0, 4));
  return ev.repeat === 'yearly' && ev.countYears && y > y0 ? y - y0 : null;
}

export function zonedToUtcMs(dateStr, timeStr, tz) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = (timeStr || '09:00').split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date(guess))
      .map((p) => [p.type, p.value])
  );
  const asLocal = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute));
  return guess - (asLocal - guess);
}

export function dueReminders(ev, nowMs, tz, graceMs = 3 * 3600 * 1000) {
  const rems = (ev.reminders || []).filter((n) => Number.isFinite(n));
  if (!rems.length) return [];
  const maxBefore = Math.max(...rems);
  const today = fromUTC(nowMs + 3 * 3600 * 1000);
  const from = addDays(today, -2);
  const to = addDays(today, Math.ceil(maxBefore / 1440) + 2);
  const out = [];
  for (const occ of startsBetween(ev, from, to)) {
    const startMs = zonedToUtcMs(occ, ev.allDay ? '09:00' : ev.time || '09:00', tz);
    for (const min of rems) {
      const fireMs = ev.allDay && min >= 1440 ? zonedToUtcMs(addDays(occ, -Math.round(min / 1440)), '09:00', tz) : startMs - min * 60000;
      if (fireMs <= nowMs && fireMs > nowMs - graceMs) out.push({ key: `${occ}|${min}`, occ, min, startMs });
    }
  }
  return out;
}

export const timeRange = (ev) => (ev.allDay ? null : ev.endTime ? `${ev.time}–${ev.endTime}` : ev.time);
export const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function upcomingEvents(allEvents, today, days = 7) {
  const out = [];
  for (const e of allEvents) {
    for (const d of startsBetween(e, today, addDays(today, days))) out.push({ e, d });
    if (e.endDate && e.date < today && occursOn(e, today) && !out.some((x) => x.e === e)) out.push({ e, d: today });
  }
  return out.sort((a, b) => a.d.localeCompare(b.d) || Number(!a.e.allDay) - Number(!b.e.allDay) || (a.e.time || '').localeCompare(b.e.time || '')).map((x) => ({ ...x, inDays: daysBetween(today, x.d) }));
}
