export const SEASON_IDS = ['spring', 'summer', 'autumn', 'winter'];
export const SEASON_INFO = {
  spring: { icon: '🌸', el: 'Άνοιξη' },
  summer: { icon: '☀️', el: 'Καλοκαίρι' },
  autumn: { icon: '🍂', el: 'Φθινόπωρο' },
  winter: { icon: '❄️', el: 'Χειμώνας' },
};

export function seasonOf(dateStr) {
  const m = Number(dateStr.slice(5, 7));
  if (m >= 3 && m <= 5) return 'spring';
  if (m >= 6 && m <= 8) return 'summer';
  if (m >= 9 && m <= 11) return 'autumn';
  return 'winter';
}

const toUTC = (s) => Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)));
export const addDaysStr = (s, n) => new Date(toUTC(s) + n * 86400000).toISOString().slice(0, 10);
export const diffDays = (a, b) => Math.round((toUTC(b) - toUTC(a)) / 86400000);

const FRAC = { 0.25: '¼', 0.5: '½', 0.75: '¾' };
const glass = (n) => {
  const whole = Math.floor(n);
  const f = FRAC[Math.round((n - whole) * 100) / 100] || '';
  return whole ? `${whole}${f}` : f || '0';
};

export function glassesText(min, max) {
  if (min == null) return '';
  const val = max != null && max !== min ? `${glass(min)}–${glass(max)}` : glass(min);
  const top = max ?? min;
  const unit = top > 1 ? 'ποτήρια' : 'ποτήρι';
  const ml = (n) => (n * 250 >= 1000 ? `${String(Math.round(n * 25) / 100).replace('.', ',')} l` : `${Math.floor((n * 250) / 5) * 5} ml`);
  const mlText = max != null && max !== min ? `${ml(min)}–${ml(max)}` : ml(min);
  return `${val} ${unit} · ${mlText}`;
}

export function intervalText(s) {
  if (!s) return '';
  const { min, max } = s;
  if (min % 7 === 0 && max % 7 === 0 && min >= 14) return min === max ? `κάθε ${min / 7} εβδομάδες` : `κάθε ${min / 7}–${max / 7} εβδομάδες`;
  return min === max ? `κάθε ${min} μέρες` : `κάθε ${min}–${max} μέρες`;
}

export function plantStatus(p, today) {
  const season = seasonOf(today);
  const s = p.seasons?.[season];
  if (!s) return { season, state: 'none' };
  if (!p.lastWatered) return { season, s, state: 'unknown' };
  let check = addDaysStr(p.lastWatered, s.min);
  const waterBy = addDaysStr(p.lastWatered, s.max);
  if (p.snoozeUntil && p.snoozeUntil > check) check = p.snoozeUntil;
  let state = 'ok';
  if (today >= check) state = today > waterBy && (!p.snoozeUntil || today >= p.snoozeUntil) ? 'late' : 'check';
  return { season, s, state, check, waterBy, since: diffDays(p.lastWatered, today), inDays: diffDays(today, check) };
}

export const GENERAL_TIPS = [
  'Τεστ δαχτύλου πριν ποτίσεις: ποτίζεις μόνο αν το χώμα έχει στεγνώσει.',
  'Νερό σε θερμοκρασία δωματίου, στο χώμα, όχι στα φύλλα.',
  'Άδειασε το πιατάκι μετά από 15–20 λεπτά.',
  'Βαθιά και αραιά, όχι λίγο-λίγο.',
  'Κίτρινα φύλλα = συνήθως πολύ νερό.',
  'Τυλιγμένα φύλλα = συνήθως λίγο νερό ή ξηρός αέρας.',
];

const S = (min, max, gMin, gMax, note) => ({ min, max, gMin, gMax: gMax ?? gMin, ...(note ? { note } : {}) });

export const DEFAULT_PLANTS = [
  {
    id: 'strelitzia',
    name: 'Στρελίτσια',
    icon: '🦜',
    dry: 'στεγνό πάνω 3–5 εκ.',
    seasons: { spring: S(6, 8, 3, 4), summer: S(4, 6, 4, 5), autumn: S(7, 10, 3, 4), winter: S(8, 12, 3) },
  },
  {
    id: 'monstera',
    name: 'Μονστέρα',
    icon: '🌿',
    dry: 'στεγνό πάνω 4–5 εκ.',
    seasons: { spring: S(6, 8, 2, 3), summer: S(5, 7, 3), autumn: S(8, 10, 2, 3), winter: S(10, 14, 2) },
  },
  {
    id: 'dracaena',
    name: 'Δράκαινα',
    icon: '🌴',
    dry: 'στεγνό πάνω 4–5 εκ.',
    seasons: { spring: S(8, 10, 2), summer: S(6, 8, 2, 3), autumn: S(10, 12, 2), winter: S(12, 16, 1, 2, 'αν βρέχει, καθόλου') },
  },
  {
    id: 'sansevieria',
    name: 'Σανσεβιέρια',
    icon: '🪴',
    dry: 'στεγνό εντελώς',
    seasons: { spring: S(10, 14, 0.5, 1), summer: S(7, 10, 1), autumn: S(14, 18, 0.5, 1), winter: S(21, 28, 0.5) },
  },
  {
    id: 'pothos',
    name: 'Πόθος (νεαρά βλαστάρια)',
    icon: '🍃',
    dry: 'στεγνό πάνω 5–6 εκ.',
    seasons: { spring: S(7, 10, 0.5, 1), summer: S(5, 7, 1), autumn: S(8, 10, 0.5), winter: S(10, 14, 0.5) },
  },
  {
    id: 'succulents',
    name: 'Μικρά παχύφυτα',
    icon: '🌱',
    dry: 'στεγνό εντελώς',
    seasons: { spring: S(10, 14, 0.25), summer: S(7, 10, 0.25, 0.5), autumn: S(14, 21, 0.25), winter: S(21, 28, 0.25) },
  },
  {
    id: 'opuntia',
    name: 'Φραγκόσυκο',
    icon: '🌵',
    dry: 'στεγνό εντελώς',
    seasons: { spring: S(10, 14, 0.5, 1), summer: S(7, 10, 1), autumn: S(14, 21, 0.5), winter: S(30, 30, 0.5, 0.5, '1 φορά τον μήνα ή καθόλου, αν δεν βρέχει') },
  },
  {
    id: 'radiator-cacti',
    name: 'Κάκτοι στο καλοριφέρ',
    icon: '😎',
    dry: 'στεγνό εντελώς',
    notes: 'Η ποσότητα είναι για τον καθένα.',
    seasons: { spring: S(14, 21, 0.25), summer: S(10, 14, 0.25, 0.5), autumn: S(21, 21, 0.25), winter: S(21, 28, 0.25) },
  },
  {
    id: 'pitaya',
    name: 'Πιτάγια (γλάστρα με πεταλούδες)',
    icon: '🐉',
    dry: 'στεγνό πάνω 2–3 εκ.',
    notes: 'Κάκτος της ζούγκλας: θέλει λίγο περισσότερο νερό από τους κάκτους της ερήμου, αλλά ποτέ μουσκεμένο χώμα.',
    seasons: { spring: S(7, 10, 0.5), summer: S(5, 7, 0.5, 1), autumn: S(10, 14, 0.5), winter: S(14, 21, 0.25, 0.5) },
  },
];
