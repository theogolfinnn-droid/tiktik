export function formatQty(item) {
  const parts = [];
  if (item.quantity != null) parts.push(String(Number(item.quantity.toFixed ? item.quantity.toFixed(3) : item.quantity)));
  if (item.unit) parts.push(item.unit);
  return parts.join(' ');
}

export function parseQuickAdd(text) {
  const t = text.trim().replace(/\s+/g, ' ');
  const m = t.match(/^(.*\S)\s+(\d+(?:[.,]\d+)?)\s*([^\d\s][^\s]*)?$/u);
  if (!m) return { product: t, quantity: null, unit: null };
  return { product: m[1], quantity: Number(m[2].replace(',', '.')), unit: m[3] || null };
}

export const normalize = (s) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

export const matches = (q, ...fields) => {
  const n = normalize(q).trim();
  if (!n) return true;
  return fields.some((f) => normalize(f).includes(n));
};

const STORE_ICON_HINTS = [
  [/bak|φουρν|αρτοπ|ψωμ/, '🥖'],
  [/fish|ψαρ|ιχθ/, '🐟'],
  [/meat|butch|κρε/, '🥩'],
  [/pharm|φαρμ/, '💊'],
  [/fruit|veg|λαικ|μαναβ|οπωρ/, '🥕'],
  [/pet|κατοικ/, '🐾'],
  [/wine|liquor|κάβα|καβα|ποτ/, '🍷'],
  [/flower|ανθο|λουλ/, '💐'],
  [/coffee|καφ/, '☕'],
  [/hardware|diy|praktiker|σιδηρ|χρωμ/, '🔧'],
  [/ikea|home|σπιτ|οικιακ/, '🏠'],
  [/clean|καθαρ|απορρυπ/, '🧽'],
  [/electr|ηλεκτρ|κωτσοβ|public|plaisio/, '🔌'],
  [/kiosk|περιπτ/, '🗞️'],
  [/super|σουπερ|σκλαβεν|βασιλοπ|lidl|my market|μασουτ|\bab\b/, '🛒'],
];

export function suggestStoreIcon(name) {
  const n = normalize(name);
  for (const [re, icon] of STORE_ICON_HINTS) if (re.test(n)) return icon;
  return '🏪';
}

export const STORE_ICONS = ['🛒', '🥕', '🥩', '🐟', '🥖', '💊', '🧽', '🍷', '☕', '🐾', '💐', '🔧', '🏠', '🔌', '👕', '📚', '🎁', '🗞️', '🏪', '📦'];

export const UNIT_SUGGESTIONS = ['pcs', 'kg', 'g', 'Liters', 'ml', 'pack', 'bottle', 'box', 'bunch', 'τεμ.', 'κιλά', 'γρ.', 'λίτρα', 'πακέτο', 'μπουκάλι', 'κουτί', 'ματσάκι'];

const CATEGORY_HINTS = [
  [/ταξιδ|trip|travel|διακοπ/, '✈️'],
  [/ταιν|movie|film|σινεμ|cinema|σειρ|series/, '🎬'],
  [/θεατρ|theat|παραστ/, '🎭'],
  [/εστιατ|restaur|φαγητ|food|φαι/, '🍽️'],
  [/συναυλ|concert|μουσικ|music|live/, '🎵'],
  [/εκδρομ|hike|πεζοπ|βουν|φυσ/, '🥾'],
  [/βιβλ|book/, '📚'],
  [/μουσει|museum|εκθεσ|exhib|γκαλερ/, '🏛️'],
  [/παιχν|game/, '🎲'],
  [/θαλασσ|παραλ|beach|νησ/, '🏖️'],
  [/sport|αθλ|γυμν|γηπεδ/, '⚽'],
  [/σπιτ|home|diy|κηπ/, '🏡'],
];

export function suggestCategoryIcon(name) {
  const n = normalize(name);
  for (const [re, icon] of CATEGORY_HINTS) if (re.test(n)) return icon;
  return '⭐';
}

export const CATEGORY_ICONS = ['✈️', '🎬', '🎭', '🍽️', '🎵', '🥾', '📚', '🏛️', '🎲', '🏖️', '⚽', '🏡', '🍷', '☕', '🎨', '🎉', '💆', '🚗', '⛷️', '⭐'];

export const mapsUrl = (name, area) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([name, area].filter(Boolean).join(' '))}`;

export function parseNameArea(text) {
  const [name, ...rest] = text.split(',');
  return { name: name.trim(), area: rest.join(',').trim() || null };
}

export const isFoodCategory = (cat) => !!cat && (cat.id === 'food' || /εστιατ|restaur|φαγητ|food/.test(normalize(cat.name)));
