const G = '[α-ωάέήίόύώϊϋΐΰa-z]*';
const NIGHT = new RegExp(`(προηγούμεν${G} (μέρα|ημέρα|βράδ${G})|από (το )?βράδυ|όλο το βράδυ|ολονυχτίς|όλη (τη |την )?νύχτα|overnight|night before|day before)`, 'i');
const DAYS = /(\d+(?:[.,]\d+)?)\s*(μέρ|ημέρ|day)/i;
const HOURS = /(\d+(?:[.,]\d+)?)(?:\s*[-–]\s*(\d+(?:[.,]\d+)?))?\s*(ώρ|ωρ|h\b|hr|hour)/i;
const WAIT = /(μουλι|μαριν|ψυγε|ξεκουρ|φουσκ|αφήν|αφήσ|αφηνουμε|ζύμ|προζύμ|σκεπ|κρυώσ|πήξ|πηξ|marin|soak|rest|refrig|chill|rise|proof|set)/i;

const num = (s) => Number(String(s).replace(',', '.'));

export function prepSteps(notes) {
  const out = [];
  String(notes || '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .forEach((line) => {
      const clean = line.replace(/^\d+[.)]\s*/, '');
      if (NIGHT.test(clean)) return out.push({ text: clean, hours: 12, night: true });
      if (/(μια|μία|μιας|one|a)\s+(μέρ|ημέρ|day)/i.test(clean)) return out.push({ text: clean, hours: 24 });
      const d = clean.match(DAYS);
      if (d && WAIT.test(clean)) return out.push({ text: clean, hours: Math.round(num(d[1]) * 24) });
      const h = clean.match(HOURS);
      if (h) {
        const hours = num(h[2] || h[1]);
        if (hours >= 3 || (hours >= 2 && WAIT.test(clean))) out.push({ text: clean, hours });
      }
    });
  return out;
}

export const MEAL_TIMES = { lunch: '14:00', dinner: '20:30' };

const pad = (n) => String(n).padStart(2, '0');

export function prepWhen(date, slot, step) {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = (MEAL_TIMES[slot] || '14:00').split(':').map(Number);
  if (step.night) {
    const prev = new Date(y, m - 1, d - 1);
    return { date: `${prev.getFullYear()}-${pad(prev.getMonth() + 1)}-${pad(prev.getDate())}`, time: '21:00' };
  }
  const t = new Date(y, m - 1, d, hh, mm);
  t.setMinutes(t.getMinutes() - Math.round(step.hours * 60) - 15);
  const rm = t.getMinutes() % 15;
  if (rm) t.setMinutes(t.getMinutes() - rm);
  if (t.getHours() >= 23 || t.getHours() < 7) {
    if (t.getHours() < 7) t.setDate(t.getDate() - 1);
    t.setHours(22, 0, 0, 0);
  }
  return { date: `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`, time: `${pad(t.getHours())}:${pad(t.getMinutes())}` };
}

export const leadText = (s) => (s.night ? 'από το προηγούμενο βράδυ' : s.hours >= 24 && s.hours % 24 === 0 ? `${s.hours / 24} ${s.hours === 24 ? 'μέρα' : 'μέρες'} πριν` : `${s.hours} ώρες πριν`);
