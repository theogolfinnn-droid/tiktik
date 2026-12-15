const toUTC = (s) => Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)));
const days = (a, b) => Math.round((toUTC(b) - toUTC(a)) / 86400000);

export const SHOW_OPTIONS = [
  { id: 0, el: 'Την ημέρα που λήγει' },
  { id: 3, el: '3 μέρες πριν' },
  { id: 7, el: '1 εβδομάδα πριν' },
  { id: 14, el: '2 εβδομάδες πριν' },
  { id: -1, el: 'Πάντα (από τώρα)' },
];

export const showBefore = (b) => (b.showBefore == null || b.showBefore < 0 ? null : Number(b.showBefore));

export function billVisible(b, today) {
  if (b.paid) return false;
  const sb = showBefore(b);
  if (sb == null || !b.due) return true;
  return days(today, b.due) <= sb;
}

export function showsOn(b) {
  const sb = showBefore(b);
  if (sb == null || !b.due) return null;
  return new Date(toUTC(b.due) - sb * 86400000).toISOString().slice(0, 10);
}
