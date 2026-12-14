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
  [/τυρ|cheese|γαλακτ|dairy/, '🧀'],
  [/αυγ|egg/, '🥚'],
  [/μελι|honey/, '🍯'],
  [/ελι|olive/, '🫒'],
  [/ξηρο|nuts|καρπ/, '🥜'],
  [/ζαχαρο|sweet|candy|γλυκ/, '🍰'],
  [/παγωτ|ice ?cream/, '🍦'],
  [/σοκολ|chocol/, '🍫'],
  [/μπυρ|beer/, '🍺'],
  [/τσαι|tea/, '🍵'],
  [/καλλυντ|beauty|hondos|sephora|notos|attica|cosmetic/, '💄'],
  [/μωρ|baby|βρεφ/, '👶'],
  [/παιχνιδ|toy|jumbo/, '🧸'],
  [/βιβλι|book|πολιτει|ιανος|public/, '📚'],
  [/χαρτοπωλ|stationer/, '✏️'],
  [/ρουχ|cloth|zara|h&m|fashion|ενδυμ/, '👕'],
  [/παπουτσ|shoe/, '👟'],
  [/καπν|tobacc/, '🚬'],
  [/βενζιν|καυσιμ|fuel|gas station|shell|bp|eko/, '⛽'],
  [/κηπ|garden|φυτ/, '🌱'],
  [/κινητ|phone|vodafone|cosmote|nova/, '📱'],
  [/υπολογ|computer|laptop/, '💻'],
  [/πουλερικ|κοτ|chicken|poultry/, '🍗'],
  [/θαλασσιν|seafood|γαριδ/, '🦐'],
  [/μπαχαρ|spice/, '🌶️'],
  [/φρουτ|fruit/, '🍎'],
  [/λαχαν|vegetable|green/, '🥬'],
  [/πιτσ|pizza/, '🍕'],
  [/ζαχαροπλαστ|pastry|patisserie/, '🧁'],
  [/εκκρεμ/, '🏪'],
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

export const STORE_ICON_GROUPS = [
  { label: 'Food', icons: ['🛒', '🧺', '🥕', '🍎', '🍇', '🍋', '🥬', '🌶️', '🥩', '🍗', '🐟', '🦐', '🥖', '🥐', '🧀', '🥛', '🥚', '🍯', '🫒', '🥜', '🍝', '🍕', '🌯', '🍣'] },
  { label: 'Drinks & sweets', icons: ['☕', '🍵', '🧃', '🍷', '🍺', '🥂', '🍫', '🍬', '🍰', '🧁', '🍦', '🍩'] },
  { label: 'Home & health', icons: ['💊', '🩺', '🧴', '🧼', '🧽', '🧻', '🪥', '💄', '👶', '🐾', '🐶', '🐱', '🌱', '💐'] },
  { label: 'Shops', icons: ['🏠', '🛋️', '🔧', '🪛', '🎨', '🔌', '💡', '📱', '💻', '👕', '👟', '👜', '🧸', '📚', '✏️', '🎁', '🗞️', '🚬', '⛽', '🚗', '🏬', '🏪', '📦', '⭐'] },
];

export const STORE_ICONS = STORE_ICON_GROUPS.flatMap((g) => g.icons);

export const PLACE_ICON_GROUPS = [
  { label: 'Food', icons: ['🍽️', '🍕', '🍔', '🌯', '🥙', '🍣', '🍜', '🍝', '🥗', '🥩', '🍗', '🐟', '🦐', '🦞', '🍛', '🌮', '🥘', '🍲', '🥟', '🍱', '🧆', '🥪', '🍖', '🥞', '🍳', '🌭', '🍟', '🫕'] },
  { label: 'Coffee & sweets', icons: ['☕', '🍵', '🧋', '🥐', '🧇', '🍰', '🧁', '🍦', '🍩', '🍪', '🍫', '🥧'] },
  { label: 'Drinks & nightlife', icons: ['🍸', '🍹', '🍷', '🍺', '🍻', '🥂', '🥃', '🍾', '🎧', '🪩', '🎷', '🎤'] },
  { label: 'Culture & fun', icons: ['🎭', '🎬', '🎨', '🏛️', '📚', '🎵', '🎲', '🎳', '🎮', '🎡', '🎪', '🖼️'] },
  { label: 'Outdoors & travel', icons: ['🌳', '🏖️', '🌊', '⛰️', '🥾', '🏕️', '🚲', '⛵', '🌅', '🏝️', '🌄', '🧺'] },
  { label: 'Shops & wellness', icons: ['🛍️', '👗', '💐', '🪴', '🧖', '💆', '💅', '🏋️', '🧘', '🏊', '📍', '⭐'] },
];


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

export const CATEGORY_ICONS = ['✈️', '🎬', '🎭', '🍽️', '🎵', '🎸', '🎧', '🥾', '📚', '🏛️', '🖼️', '🎲', '🎳', '🎮', '🏖️', '🏕️', '⛰️', '🌳', '🚲', '⚽', '🏀', '🏊', '🧘', '🏡', '🍷', '🍸', '☕', '🍰', '🎨', '🎉', '🎤', '🎪', '💆', '🛍️', '🚗', '⛷️', '📸', '🧩', '🎁', '⭐'];

export const mapsUrl = (name, area) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([name, area].filter(Boolean).join(' '))}`;

export function parseNameArea(text) {
  const [name, ...rest] = text.split(',');
  return { name: name.trim(), area: rest.join(',').trim() || null };
}

const FOOD_ICONS = new Set(['🍽️', '🍕', '🍔', '🌯', '🥙', '🍣', '🍜', '🥗', '🍝', '🥩', '🍗', '🐟', '🦐', '🍛', '🌮', '🥘', '🍲', '🍤', '🥟', '🍱', '🧆', '🥪', '🍖', '🦞', '🥞', '🍳']);
export const isFoodKind = (k) => !!k && (FOOD_ICONS.has(k.icon) || /εστιατ|ταβερν|ψητοπ|σουβλ|πιτσ|pizza|burger|μπεργκ|μεζε|ψαρ|φαγ|κουζιν|sushi|σουσι|brunch|μπραντς|street food|γυρ|κρεπ|ουζερ|τσιπουρ|ασιατ|ιταλ|μεξικ|ινδικ|κινεζ|γιαπων|vegan|βιγκαν|seafood|grill|ψητ|restaurant|food/.test(normalize(k.label || k.name || '')));
export const isFoodCategory = (cat) => !!cat && (cat.id === 'food' || /εστιατ|restaur|φαγητ|food/.test(normalize(cat.name)));

export function scaleAmount(q, factor) {
  if (q == null || q === '') return q;
  const v = Number(q) * factor;
  if (!Number.isFinite(v)) return q;
  if (v >= 20) return Math.round(v);
  if (v >= 5) return Math.round(v * 2) / 2;
  return Math.round(v * 4) / 4;
}

export function formatAmount(v) {
  if (v == null || v === '') return '';
  const whole = Math.floor(v);
  const frac = Math.round((v - whole) * 4) / 4;
  const sym = { 0.25: '¼', 0.5: '½', 0.75: '¾' }[frac];
  if (!frac) return String(whole);
  if (sym) return whole ? `${whole}${sym}` : sym;
  return String(Number(v.toFixed(2)));
}

export const scaleIngredients = (list = [], factor = 1) =>
  list.map((i) => ({ ...i, quantity: i.quantity == null ? null : scaleAmount(i.quantity, factor) }));

export function splitScaledText(text = '', factor = 1) {
  const parts = [];
  const re = /\{\s*([\d]+(?:[.,]\d+)?)\s*\}/g;
  let last = 0;
  let m;
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push({ text: text.slice(last, m.index) });
    parts.push({ amount: formatAmount(scaleAmount(Number(m[1].replace(',', '.')), factor)), scaled: factor !== 1 });
    last = re.lastIndex;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}
