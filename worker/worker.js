const PROJECT_ID = 'tiktik-b347d';
const ALLOWED_ORIGINS = ['https://theogolfinnn-droid.github.io', 'http://localhost:5173', 'http://localhost:4173'];
const JWKS_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const MODEL = 'gemini-flash-latest';

const RULES = `Είσαι βοηθός που μετατρέπει συνταγές μαγειρικής σε συγκεκριμένη μορφή για την εφαρμογή TikTik. Γράφεις πάντα στα ελληνικά.

Κανόνες:
1. Κράτα μόνο ό,τι χρειάζεται για να μαγειρευτεί η συνταγή: όνομα, μερίδες, υλικά, εκτέλεση. Βγάλε εισαγωγές, ιστορίες, συντάκτες, φωτογράφους, πηγές, links, διαφημίσεις, «διαβάστε επίσης» και παραλλαγές.
2. Ξαναγράψε την εκτέλεση με δικά σου λόγια, σε αριθμημένες ενότητες με τίτλο (π.χ. «1. Προετοιμασία», «2. Σοτάρισμα», «3. Βράσιμο», «4. Τελείωμα») και κουκκίδες «• » από κάτω. Κενή γραμμή ανάμεσα στις ενότητες.
3. Αν η συνταγή δίνει χρόνους προετοιμασίας/μαγειρέματος, βάλε στην αρχή μια γραμμή «⏱ Προετοιμασία Χ λεπτά · Μαγείρεμα Υ λεπτά» και μετά κενή γραμμή.
4. Κάθε βήμα που διαρκεί κάποιο χρόνο έχει λεπτά. Αν η συνταγή είναι αόριστη («μέχρι να ροδίσει», «μέχρι να βράσει», «να μαλακώσει»), πρόσθεσε εκτίμηση, π.χ. «μέχρι να ροδίσει, περίπου 3–4 λεπτά».
5. Φωτιά στο μάτι της κουζίνας: κράτα τη διατύπωση της συνταγής και πρόσθεσε την κλίμακα 0–9 σε παρένθεση. Αντιστοίχιση: χαμηλή/σιγανή = 2 ή 3, χαμηλή προς μέτρια = 4, μέτρια = 5, μέτρια προς δυνατή = 6 ή 7, δυνατή = 8, πολύ δυνατή / να πάρει βράση = 9. Π.χ. «σε μέτρια φωτιά (5/9)». Ο φούρνος μένει σε °C χωρίς κλίμακα.
6. Μέσα στην εκτέλεση, κάθε ποσότητα υλικού που πρέπει να αλλάζει με τις μερίδες γράφεται με τον αριθμό σε άγκιστρα, π.χ. «Πρόσθεσε {200} ml νερό», «{2} κουταλιές ελαιόλαδο». Χρόνοι, θερμοκρασίες, φωτιά και αριθμοί βημάτων ΔΕΝ μπαίνουν σε άγκιστρα.
7. Στο τέλος μπορεί να υπάρχει μία γραμμή σερβιρίσματος. Τα συνοδευτικά σερβιρίσματος δεν μπαίνουν στα υλικά.
8. Υλικά: ένα αντικείμενο ανά υλικό, με product (κεφαλαίο το πρώτο γράμμα, προαιρετικά διευκρίνιση σε παρένθεση, π.χ. «Κρεμμύδι (μεγάλο)»), quantity (αριθμός ή null), unit (σύντομη μονάδα ή null: γρ., κιλό, ml, λίτρο, κ.σ., κ.γ., φλιτζάνι, σκελίδες, φύλλα, τεμ., πακέτο, κονσέρβα, ματσάκι) και store (ακριβώς ένα από τα καταστήματα της λίστας που σου δίνεται, το πιο λογικό: φρέσκα λαχανικά/φρούτα/μυρωδικά → λαϊκή αν υπάρχει, κρέας/κοτόπουλο → κρεοπωλείο αν υπάρχει, ψάρια → ιχθυοπωλείο αν υπάρχει, αλλιώς σούπερ μάρκετ). Το νερό δεν μπαίνει στα υλικά. Αλάτι/πιπέρι χωρίς ποσότητα έχουν quantity null.
9. Μερίδες: αν η συνταγή τις λέει, κράτα τες. Αν όχι, κάνε μια λογική εκτίμηση.

Απάντησε ΜΟΝΟ με JSON της μορφής:
{"name": "...", "servings": 4, "ingredients": [{"product": "...", "quantity": 250, "unit": "γρ.", "store": "..."}], "steps": "κείμενο εκτέλεσης με \\n για αλλαγή γραμμής"}
Αν το κείμενο δεν περιέχει συνταγή, απάντησε {"error": "no_recipe"}.`;

let jwksCache = null;

const b64urlToBytes = (s) => {
  s = s.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
};
const b64urlToJson = (s) => JSON.parse(new TextDecoder().decode(b64urlToBytes(s)));

async function verifyFirebaseToken(token) {
  const [h, p, sig] = token.split('.');
  if (!h || !p || !sig) throw new Error('bad token');
  const header = b64urlToJson(h);
  const payload = b64urlToJson(p);
  const now = Math.floor(Date.now() / 1000);
  if (payload.aud !== PROJECT_ID || payload.iss !== `https://securetoken.google.com/${PROJECT_ID}`) throw new Error('wrong project');
  if (!payload.sub || payload.exp < now || payload.iat > now + 300) throw new Error('expired');
  if (!jwksCache || jwksCache.until < Date.now()) {
    const res = await fetch(JWKS_URL);
    jwksCache = { keys: (await res.json()).keys, until: Date.now() + 3600 * 1000 };
  }
  const jwk = jwksCache.keys.find((k) => k.kid === header.kid);
  if (!jwk) throw new Error('unknown key');
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64urlToBytes(sig), new TextEncoder().encode(`${h}.${p}`));
  if (!ok) throw new Error('bad signature');
  return payload;
}

async function checkHousehold(token, uid, env) {
  if (!env.HOUSEHOLD_ID) return true;
  const url = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/users/${uid}`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) return false;
  const doc = await res.json();
  return doc?.fields?.householdId?.stringValue === env.HOUSEHOLD_ID;
}

function htmlToText(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<(nav|footer|header|aside|form)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<\/(p|div|li|h\d|tr)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&rsquo;|&lsquo;/g, "'")
    .replace(/&[a-z]+;/gi, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}

function jsonLdRecipe(html) {
  const blocks = [...html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
  for (const b of blocks) {
    try {
      const data = JSON.parse(b);
      const all = [].concat(data['@graph'] || data);
      const r = all.find((x) => [].concat(x['@type']).includes('Recipe'));
      if (r) return JSON.stringify({ name: r.name, recipeYield: r.recipeYield, prepTime: r.prepTime, cookTime: r.cookTime, recipeIngredient: r.recipeIngredient, recipeInstructions: r.recipeInstructions });
    } catch {}
  }
  return null;
}

async function sourceText(input) {
  const trimmed = input.trim();
  if (!/^https?:\/\/\S+$/i.test(trimmed)) return trimmed.slice(0, 20000);
  const res = await fetch(trimmed, { headers: { 'User-Agent': 'Mozilla/5.0 (TikTik recipe import)', Accept: 'text/html' } });
  if (!res.ok) throw new Error('fetch_failed');
  const html = await res.text();
  const ld = jsonLdRecipe(html);
  return ((ld ? `Δομημένα δεδομένα συνταγής:\n${ld}\n\n` : '') + `Κείμενο σελίδας:\n${htmlToText(html)}`).slice(0, 24000);
}

function cors(origin) {
  return {
    'Access-Control-Allow-Origin': ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

const reply = (body, status, origin) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...cors(origin) } });

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });
    if (request.method !== 'POST') return reply({ error: 'method' }, 405, origin);
    if (!env.GEMINI_API_KEY) return reply({ error: 'not_configured' }, 500, origin);

    const token = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    let user;
    try {
      user = await verifyFirebaseToken(token);
    } catch {
      return reply({ error: 'unauthorized' }, 401, origin);
    }
    if (!(await checkHousehold(token, user.sub, env))) return reply({ error: 'forbidden' }, 403, origin);

    let body;
    try {
      body = await request.json();
    } catch {
      return reply({ error: 'bad_request' }, 400, origin);
    }
    const input = String(body.input || '').slice(0, 50000);
    const stores = (body.stores || []).map((s) => String(s)).slice(0, 50);
    if (!input.trim()) return reply({ error: 'empty' }, 400, origin);

    let text;
    try {
      text = await sourceText(input);
    } catch {
      return reply({ error: 'fetch_failed' }, 422, origin);
    }

    const model = env.MODEL || MODEL;
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: RULES }] },
        contents: [{ role: 'user', parts: [{ text: `Καταστήματα που υπάρχουν: ${stores.join(', ') || 'Σούπερ μάρκετ'}\n\nΣυνταγή:\n${text}` }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.3, maxOutputTokens: 8000 },
      }),
    });
    if (!res.ok) return reply({ error: res.status === 429 ? 'quota' : 'ai_failed', status: res.status }, 502, origin);
    const data = await res.json();
    const out = (data.candidates?.[0]?.content?.parts || []).map((p) => (p.thought ? '' : p.text || '')).join('');
    try {
      const recipe = JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1));
      if (recipe.error) return reply({ error: recipe.error }, 422, origin);
      return reply({ recipe }, 200, origin);
    } catch {
      return reply({ error: 'parse_failed' }, 502, origin);
    }
  },
};
