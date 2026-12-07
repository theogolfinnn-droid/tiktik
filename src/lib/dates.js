export function toDateStr(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseDateStr(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export const todayStr = (now = new Date()) => toDateStr(now);

export function addDays(s, n) {
  const d = parseDateStr(s);
  d.setDate(d.getDate() + n);
  return toDateStr(d);
}

export function addPeriod(s, frequency, anchorDay) {
  const d = parseDateStr(s);
  if (frequency === 'daily') d.setDate(d.getDate() + 1);
  else if (frequency === 'weekly') d.setDate(d.getDate() + 7);
  else if (frequency === 'monthly') {
    const want = anchorDay || d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + 1);
    const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(want, last));
  } else return null;
  return toDateStr(d);
}

export function nextDueDate(dueDate, frequency, today = todayStr(), anchorDay) {
  if (!frequency || frequency === 'once') return null;
  let next = addPeriod(dueDate || today, frequency, anchorDay);
  let guard = 0;
  while (next < today && guard++ < 1000) next = addPeriod(next, frequency, anchorDay);
  return next;
}

export function daysBetween(a, b) {
  return Math.round((parseDateStr(b) - parseDateStr(a)) / 86400000);
}

export function nextWeekday(target, today = todayStr()) {
  const d = parseDateStr(today);
  const diff = (target - d.getDay() + 7) % 7;
  return addDays(today, diff);
}

export const LOCALE = (() => {
  try {
    return typeof localStorage !== 'undefined' && (localStorage.getItem('tiktik-lang') || 'el') === 'el' ? 'el-GR' : 'en-GB';
  } catch {
    return 'en-GB';
  }
})();

const shortDate = new Intl.DateTimeFormat(LOCALE, { weekday: 'short', day: 'numeric', month: 'short' });
const longDate = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' });
const time = new Intl.DateTimeFormat(LOCALE, { hour: '2-digit', minute: '2-digit' });

export function dueLabel(dueDate, today = todayStr()) {
  if (!dueDate) return { text: 'No date', tone: 'muted' };
  const diff = daysBetween(today, dueDate);
  if (diff < 0) return { text: diff === -1 ? 'Overdue · yesterday' : `Overdue · ${-diff} days`, tone: 'danger' };
  if (diff === 0) return { text: 'Today', tone: 'warn' };
  if (diff === 1) return { text: 'Tomorrow', tone: 'info' };
  if (diff < 7) return { text: shortDate.format(parseDateStr(dueDate)).split(' ')[0].replace(',', ''), tone: 'muted' };
  return { text: shortDate.format(parseDateStr(dueDate)), tone: 'muted' };
}

export function toJsDate(ts) {
  if (!ts) return null;
  if (ts instanceof Date) return ts;
  if (typeof ts.toDate === 'function') return ts.toDate();
  if (typeof ts.seconds === 'number') return new Date(ts.seconds * 1000);
  return new Date(ts);
}

export function dayHeading(date, now = new Date()) {
  const s = toDateStr(date);
  const t = toDateStr(now);
  if (s === t) return 'Today';
  if (s === addDays(t, -1)) return 'Yesterday';
  if (date.getFullYear() === now.getFullYear()) return shortDate.format(date);
  return longDate.format(date);
}

export const formatTime = (d) => time.format(d);
export const formatDate = (d) => longDate.format(d);
export const formatDateTime = (d) => `${longDate.format(d)}, ${time.format(d)}`;

export function periodRange(period, custom = {}, now = new Date()) {
  const end = new Date(now);
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  switch (period) {
    case 'today':
      return { start, end };
    case '7d':
      start.setDate(start.getDate() - 6);
      return { start, end };
    case '30d':
      start.setDate(start.getDate() - 29);
      return { start, end };
    case '90d':
      start.setDate(start.getDate() - 89);
      return { start, end };
    case 'month':
      start.setDate(1);
      return { start, end };
    case '12m':
      start.setMonth(start.getMonth() - 11, 1);
      return { start, end };
    case 'custom': {
      const s = custom.from ? parseDateStr(custom.from) : new Date(0);
      const e = custom.to ? parseDateStr(custom.to) : new Date(now);
      e.setHours(23, 59, 59, 999);
      return { start: s, end: e };
    }
    default:
      return { start: new Date(0), end: new Date(8640000000000000) };
  }
}

export function inRange(date, range) {
  return !!date && date >= range.start && date <= range.end;
}

export const PERIODS = [
  { id: 'all', label: 'All time' },
  { id: 'today', label: 'Today' },
  { id: '7d', label: 'Last 7 days' },
  { id: '30d', label: 'Last 30 days' },
  { id: 'month', label: 'This month' },
  { id: 'custom', label: 'Custom…' },
];
