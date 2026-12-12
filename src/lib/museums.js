export function isFreeMuseumDay(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  const dow = date.getUTCDay();
  if (['3-6', '4-18', '5-18', '10-28'].includes(`${m}-${d}`)) return true;
  if (m === 9 && (dow === 0 || dow === 6)) {
    const lastSun = new Date(Date.UTC(y, 9, 0));
    lastSun.setUTCDate(lastSun.getUTCDate() - lastSun.getUTCDay());
    const sat = new Date(lastSun);
    sat.setUTCDate(sat.getUTCDate() - 1);
    if (date.getTime() === lastSun.getTime() || date.getTime() === sat.getTime()) return true;
  }
  return (m >= 11 || m <= 3) && dow === 0 && (d <= 7 || (d >= 15 && d <= 21));
}

export function nextFreeMuseumDays(fromStr, count = 3, horizon = 200) {
  const out = [];
  const [y, m, d] = fromStr.split('-').map(Number);
  const cur = new Date(Date.UTC(y, m - 1, d));
  for (let i = 0; i < horizon && out.length < count; i++) {
    const s = cur.toISOString().slice(0, 10);
    if (isFreeMuseumDay(s)) out.push(s);
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return out;
}
