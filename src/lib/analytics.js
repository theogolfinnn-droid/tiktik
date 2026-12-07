import { inRange, LOCALE, parseDateStr, toDateStr, toJsDate, todayStr } from './dates.js';

const countBy = (list, keyFn) => {
  const out = {};
  for (const x of list) {
    const k = keyFn(x);
    if (k == null) continue;
    out[k] = (out[k] || 0) + 1;
  }
  return out;
};

export function shoppingStats(items, range) {
  const added = items.filter((i) => inRange(toJsDate(i.addedAt), range));
  const purchased = items.filter((i) => i.purchased && inRange(toJsDate(i.purchasedAt), range));
  const pending = items.filter((i) => !i.purchased);
  return {
    total: added.length,
    pending: pending.length,
    purchased: purchased.length,
    byStore: countBy(purchased, (i) => i.storeId || 'none'),
    byUser: countBy(purchased, (i) => i.purchasedBy),
    addedByUser: countBy(added, (i) => i.addedBy),
    purchasedDates: purchased.map((i) => toJsDate(i.purchasedAt)),
  };
}

const choreDate = (c) => (c.dueDate ? parseDateStr(c.dueDate) : toJsDate(c.createdAt));

export function isOverdue(c, today = todayStr()) {
  return !c.completed && !!c.dueDate && c.dueDate < today;
}

export function choreStats(chores, range, today = todayStr()) {
  const now = new Date();
  const inPeriod = chores.filter((c) =>
    c.completed ? inRange(toJsDate(c.completedAt), range) : inRange(choreDate(c), range) && choreDate(c) <= now
  );
  const completedInPeriod = inPeriod.filter((c) => c.completed);
  const completedEvents = chores.filter((c) => c.completed && inRange(toJsDate(c.completedAt), range));
  const pending = chores.filter((c) => !c.completed);
  const assigned = {};
  for (const c of inPeriod) for (const uid of c.assignees || []) assigned[uid] = (assigned[uid] || 0) + 1;
  const pendingBy = {};
  for (const c of pending) for (const uid of c.assignees || []) pendingBy[uid] = (pendingBy[uid] || 0) + 1;
  return {
    total: inPeriod.length,
    pending: pending.length,
    completed: completedInPeriod.length,
    overdue: chores.filter((c) => isOverdue(c, today)).length,
    rate: inPeriod.length ? Math.round((completedInPeriod.length / inPeriod.length) * 100) : null,
    assigned,
    pendingBy,
    completedBy: countBy(completedEvents, (c) => c.completedBy),
    completedDates: completedEvents.map((c) => toJsDate(c.completedAt)),
  };
}

function weekStart(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}

const monthFmt = new Intl.DateTimeFormat(LOCALE, { month: 'short' });
const dayFmt = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short' });

export function timeBuckets(dates, mode, range, now = new Date(), maxBuckets = 12) {
  const valid = dates.filter(Boolean);
  const end = range.end > now ? now : range.end;
  let start = range.start;
  if (start.getTime() <= 0) start = valid.length ? new Date(Math.min(...valid.map((d) => d.getTime()))) : end;
  const buckets = [];
  if (mode === 'week') {
    let cur = weekStart(end);
    const first = weekStart(start);
    while (cur >= first && buckets.length < maxBuckets) {
      buckets.unshift({ key: toDateStr(cur), label: dayFmt.format(cur), start: new Date(cur), count: 0 });
      cur = new Date(cur);
      cur.setDate(cur.getDate() - 7);
    }
    for (const d of valid) {
      const k = toDateStr(weekStart(d));
      const b = buckets.find((x) => x.key === k);
      if (b) b.count += 1;
    }
  } else {
    let cur = new Date(end.getFullYear(), end.getMonth(), 1);
    const first = new Date(start.getFullYear(), start.getMonth(), 1);
    while (cur >= first && buckets.length < maxBuckets) {
      const label = cur.getMonth() === 0 || buckets.length === 0 ? `${monthFmt.format(cur)} ${String(cur.getFullYear()).slice(2)}` : monthFmt.format(cur);
      buckets.unshift({ key: `${cur.getFullYear()}-${cur.getMonth()}`, label, start: new Date(cur), count: 0 });
      cur = new Date(cur.getFullYear(), cur.getMonth() - 1, 1);
    }
    for (const d of valid) {
      const b = buckets.find((x) => x.key === `${d.getFullYear()}-${d.getMonth()}`);
      if (b) b.count += 1;
    }
  }
  return buckets;
}

export function memberComparison(members, items, chores, activity, range) {
  return members.map((m) => ({
    ...m,
    added: items.filter((i) => i.addedBy === m.uid && inRange(toJsDate(i.addedAt), range)).length,
    purchased: items.filter((i) => i.purchased && i.purchasedBy === m.uid && inRange(toJsDate(i.purchasedAt), range)).length,
    choresDone: chores.filter((c) => c.completed && c.completedBy === m.uid && inRange(toJsDate(c.completedAt), range)).length,
    actions: activity.filter((a) => a.uid === m.uid && inRange(toJsDate(a.at), range)).length,
  }));
}
