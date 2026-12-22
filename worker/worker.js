const PROJECT_ID = 'tiktik-b347d';
const ALLOWED_ORIGINS = ['https://theogolfinnn-droid.github.io', 'http://localhost:5173', 'http://localhost:4173'];
const JWKS_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const MODEL = 'gemini-flash-latest';
const LIST_MODEL = 'gemini-flash-lite-latest';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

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
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

const reply = (body, status, origin) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...cors(origin) } });

const athensDate = (d = new Date(), plus = 0) => new Date(d.getTime() + plus * 86400000).toLocaleDateString('en-CA', { timeZone: 'Europe/Athens' });

function htmlToLinkedText(html, base) {
  const withLinks = html.replace(/<a\b[^>]*href="([^"#][^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, (m, href, inner) => {
    let url = href;
    try {
      url = new URL(href, base).href;
    } catch {}
    return `${inner} [${url}] `;
  });
  return htmlToText(withLinks);
}

async function callGemini(env, model, system, text, cfg, opts = {}) {
  const deadline = opts.deadlineMs ? Date.now() + opts.deadlineMs : null;
  const send = async (thinking) => {
    const ctrl = new AbortController();
    const left = deadline ? deadline - Date.now() : 0;
    if (deadline && left <= 0) return new Response('timeout', { status: 504 });
    const t = deadline ? setTimeout(() => ctrl.abort(), left) : null;
    try {
      return await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      signal: ctrl.signal,
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: opts.parts ? [...opts.parts, { text }] : [{ text }] }],
        generationConfig: { responseMimeType: 'application/json', ...cfg, ...(thinking ? { thinkingConfig: thinking } : {}) },
      }),
    });
    } catch {
      return new Response('timeout', { status: 504 });
    } finally {
      if (t) clearTimeout(t);
    }
  };
  const tries = opts.tries ?? 4;
  let thinking = { thinkingLevel: 'low' };
  let res;
  for (let attempt = 0; attempt < tries; attempt++) {
    res = await send(thinking);
    if (res.status === 400 && thinking?.thinkingLevel) {
      thinking = { thinkingBudget: 0 };
      res = await send(thinking);
    }
    if (res.status === 400 && thinking) {
      thinking = null;
      res = await send(thinking);
    }
    if (![500, 502, 503, 504, 524].includes(res.status)) return res;
    if (attempt === tries - 1 || (deadline && Date.now() > deadline - 2000)) break;
    await new Promise((r) => setTimeout(r, [1500, 4000, 8000][attempt] || 8000));
  }
  return res;
}

async function gemini(env, model, system, text, maxTokens = 16000) {
  const res = await callGemini(env, model, system, text, { temperature: 0.2, maxOutputTokens: maxTokens });
  if (!res.ok) throw new Error(`gemini ${res.status}`);
  const data = await res.json();
  const out = (data.candidates?.[0]?.content?.parts || []).map((p) => (p.thought ? '' : p.text || '')).join('');
  return JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1));
}

async function listModel(env, system, text) {
  try {
    return await gemini(env, env.LIST_MODEL || LIST_MODEL, system, text);
  } catch (e) {
    if (/gemini 429/.test(String(e))) throw e;
    try {
      return await gemini(env, env.LIST_MODEL || LIST_MODEL, system, text);
    } catch {
      return gemini(env, env.MODEL || MODEL, system, text);
    }
  }
}

async function page(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'text/html', 'Accept-Language': 'el-GR,el;q=0.9,en;q=0.8' } });
  if (!res.ok) throw new Error(`${new URL(url).host} ${res.status}`);
  return res.text();
}

const RA_QUERY = `query GET_EVENT_LISTINGS($filters: FilterInputDtoInput, $pageSize: Int, $page: Int) {
  eventListings(filters: $filters, pageSize: $pageSize, page: $page) {
    data { event { id date startTime endTime title contentUrl isTicketed attending venue { name } artists { name } } }
    totalResults
  }
}`;

async function raGraph(body) {
  const res = await fetch('https://ra.co/graphql', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': UA, Referer: 'https://ra.co/events/gr/athens', Origin: 'https://ra.co' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`ra ${res.status}`);
  const data = await res.json();
  if (data.errors?.length) throw new Error(`ra ${data.errors[0].message}`.slice(0, 200));
  return data.data;
}

async function raAreaId(env) {
  if (env.RA_AREA_ID) return Number(env.RA_AREA_ID);
  try {
    const d = await raGraph({ query: 'query A($u: String, $c: String) { area(areaUrlName: $u, countryUrlCode: $c) { id name } }', variables: { u: 'athens', c: 'gr' } });
    if (d?.area?.id) return Number(d.area.id);
  } catch {}
  const html = await page('https://ra.co/events/gr/athens');
  const m = html.match(/"Area:(\d+)"[^]*?"urlName":"athens"/) || html.match(/"id":"(\d+)","name":"Athens"/) || html.match(/"areaId":"?(\d+)/);
  if (!m) throw new Error('ra area not found');
  return Number(m[1]);
}

async function collectMusic(env) {
  const from = athensDate();
  const to = athensDate(new Date(), 365);
  try {
    const area = await raAreaId(env);
    const out = [];
    for (let p = 1; p <= 6; p++) {
      const d = await raGraph({
        query: RA_QUERY,
        variables: { filters: { areas: { eq: area }, listingDate: { gte: `${from}T00:00:00.000Z`, lte: `${to}T23:59:59.000Z` } }, pageSize: 100, page: p },
      });
      const rows = d.eventListings?.data || [];
      rows.forEach(({ event: e }) => {
        if (!e) return;
        out.push({
          id: `ra${e.id}`,
          title: e.title,
          date: String(e.date || '').slice(0, 10),
          time: String(e.startTime || '').slice(11, 16) || null,
          start: e.startTime ? String(e.startTime).slice(0, 19) : null,
          end: e.endTime ? String(e.endTime).slice(0, 19) : null,
          venue: e.venue?.name || null,
          artists: (e.artists || []).map((a) => a.name).slice(0, 8),
          going: e.attending || 0,
          link: e.contentUrl ? `https://ra.co${e.contentUrl}` : null,
        });
      });
      if (out.length >= (d.eventListings?.totalResults || 0) || rows.length < 100) break;
    }
    const seen = new Set();
    return out.filter((e) => !seen.has(e.id) && seen.add(e.id)).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
  } catch (err) {
    const html = await page('https://ra.co/events/gr/athens');
    const r = await listModel(
      env,
      `Από τη σελίδα του Resident Advisor για την Αθήνα, βγάλε τα events από ${from} και μετά. Απάντησε JSON {"items":[{"title":"","date":"YYYY-MM-DD","time":"ώρα έναρξης HH:MM ή null","endTime":"ώρα λήξης HH:MM μόνο αν αναφέρεται, αλλιώς null","venue":"","artists":[],"link":"πλήρες URL ή null"}]}. Σημερινή ημερομηνία ${from}.`,
      htmlToLinkedText(html, 'https://ra.co').slice(0, 60000)
    );
    return (r.items || []).map((e, i) => ({ id: `rag${i}`, going: 0, ...e }));
  }
}

const decode = (t) =>
  String(t || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&rsquo;|&lsquo;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&[a-z]+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();


const athensTime = (iso) => {
  const d = new Date(iso);
  return {
    date: d.toLocaleDateString('en-CA', { timeZone: 'Europe/Athens' }),
    time: d.toLocaleTimeString('en-GB', { timeZone: 'Europe/Athens', hour: '2-digit', minute: '2-digit' }),
  };
};

function filterNames(html) {
  const map = {};
  for (const m of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)) {
    const f = m[1].match(/data-filter="\.([A-Za-z0-9_]+)"/);
    if (f && !map[f[1]]) map[f[1]] = decode(m[2]);
  }
  return map;
}

const TAGS = ['children', 'christmas', 'offer', 'tagfest', 'womendirectors', 'ontour'];

async function collectMoreList(url) {
  const html = await page(url);
  const names = filterNames(html);
  const today = athensDate();
  const until = athensDate(new Date(), 60);
  const out = [];
  const seen = new Set();
  for (const chunk of html.split('<article').slice(1)) {
    const end = chunk.indexOf('</article>');
    const art = end > 0 ? chunk.slice(0, end) : chunk;
    const link0 = art.match(/class="play-template__main"[^>]*href="([^"]+)"/)?.[1] || art.match(/href="([^"]+)"[^>]*class="play-template__main"/)?.[1];
    if (!link0) continue;
    const classes = (art.match(/class="([^"]*)"/)?.[1] || '').split(/\s+/);
    const allDays = new Set();
    const atticaDays = new Set();
    const prefixes = new Set();
    classes.forEach((c) => {
      const m = c.match(/^([A-Za-z0-9_]+?)d(20\d{2})(\d{2})(\d{2})$/);
      if (m) {
        const d = `${m[2]}-${m[3]}-${m[4]}`;
        prefixes.add(m[1]);
        allDays.add(d);
        if (m[1] === 'area1') atticaDays.add(d);
      } else prefixes.add(c);
    });
    const region = art.match(/addressRegion"\s+content="([^"]*)"/)?.[1] || '';
    if (!prefixes.has('area1') && !/Αττικ/i.test(region)) continue;
    const title = decode(art.match(/playinfo__title[^>]*>([\s\S]*?)<\/h3>/)?.[1]);
    if (!title) continue;
    const link = new URL(link0, 'https://www.more.com').href;
    if (seen.has(link)) continue;
    seen.add(link);
    const venue = decode(art.match(/PlayVenue[^>]*>([\s\S]*?)<\/span>/)?.[1]);
    const area = art.match(/addressLocality"\s+content="([^"]*)"/)?.[1] || '';
    const tokens = [...prefixes];
    const days = atticaDays.size ? atticaDays : allDays;
    out.push({
      title,
      venue: [venue, area].filter(Boolean).join(', ') || null,
      dates: decode(art.match(/playinfo__date[^>]*>([\s\S]*?)<\/time>/)?.[1]),
      link,
      new: tokens.includes('newShow'),
      genres: tokens.filter((t) => /^(theater|music)[a-z]+$/.test(t) && names[t]),
      tags: tokens.filter((t) => TAGS.includes(t) && names[t]),
      cities: tokens.filter((t) => /^city\d+$/.test(t) && names[t]),
      days: [...days].filter((d) => d >= today && d <= until).sort(),
    });
  }
  if (!out.length) throw new Error(`${new URL(url).pathname} no shows`);
  const used = (key) => [...new Set(out.flatMap((p) => p[key]))].map((id) => ({ id, name: names[id] })).sort((x, y) => x.name.localeCompare(y.name, 'el'));
  return { items: out.slice(0, 600), filters: { genre: used('genres'), tag: used('tags'), city: used('cities') } };
}

const collectTheatre = () => collectMoreList('https://www.more.com/gr-el/tickets/theater/');
const collectStandup = () => collectMoreList('https://www.more.com/gr-el/tickets/stand-up-comedy/');
const collectConcerts = () => collectMoreList('https://www.more.com/gr-el/tickets/music/');

const TIA = 'https://www.thisisathens.org';
const CITY_TAGS = [
  ['free', 'free=1'],
  ['exhibitions', 'category=exhibitions'],
];

function tiaCards(html) {
  const out = [];
  for (const m of html.matchAll(/<a href="(\/events\/[^"?#]+)"[^>]*class="[^"]*events-hover[^"]*"[^>]*>([\s\S]*?)<\/a>/g)) {
    const times = [...m[2].matchAll(/datetime="(\d{4}-\d{2}-\d{2})/g)].map((x) => x[1]);
    const title = decode(m[2].match(/<h3[^>]*>([\s\S]*?)<\/h3>/)?.[1]);
    const ps = [...m[2].matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)].map((x) => decode(x[1]));
    if (!title) continue;
    out.push({ id: `tia${m[1].split('/').pop()}`, title, from: times[0] || null, to: times[1] || times[0] || null, area: ps[ps.length - 1] && !/\d/.test(ps[ps.length - 1]) ? ps[ps.length - 1] : null, link: `${TIA}${m[1]}` });
  }
  return out;
}

async function tiaList(query, maxPages) {
  const all = new Map();
  for (let p = 0; p < maxPages; p++) {
    const html = await page(`${TIA}/events?${query ? `${query}&` : ''}page=${p}`);
    const cards = tiaCards(html);
    let added = 0;
    cards.forEach((c) => {
      if (!all.has(c.id)) {
        all.set(c.id, c);
        added += 1;
      }
    });
    if (!added || !html.includes(`page=${p + 1}`)) break;
  }
  return [...all.values()];
}

const CIA = 'https://cultureisathens.gr';
const ACTIVITY_KINDS = 'music (συναυλία/μουσική), exhibition (έκθεση), kids (για παιδιά), theatre (θέατρο/χορός/παράσταση), walk (βόλτα/ξενάγηση/γιορτινή διαδρομή), market (αγορά/bazaar), workshop (εργαστήρι), cinema (προβολή), talk (ομιλία/συζήτηση/βιβλίο), sport (αθλητικό/τρέξιμο/πατινάζ), festive (γιορτινή εγκατάσταση/φωταγώγηση/χωριό), other';

function activityRules(today) {
  return `Σημερινή ημερομηνία ${today}. Βγάλε ΣΥΓΚΕΚΡΙΜΕΝΕΣ δραστηριότητες που μπορεί να πάει κάποιος στην Αθήνα, όχι γενικές κατηγορίες ή περιγραφές προγραμμάτων. Αν ένα κείμενο είναι ομπρέλα με πολλές εκδηλώσεις (π.χ. «Christmas in Athens: Concerts» με λίστα ημερομηνιών), βγάλε ΚΑΘΕ εκδήλωση της λίστας ξεχωριστά με τη δική της ημερομηνία, ώρα και τόπο. Παράλειψε εκδηλώσεις κλειστές για το κοινό (π.χ. επισκέψεις σε νοσοκομεία) και ό,τι έχει ήδη τελειώσει. Τίτλος στα ελληνικά (κράτα τα κύρια ονόματα όπως είναι), σύντομος και περιγραφικός, π.χ. «Χριστουγεννιάτικη μουσική βόλτα στο Σύνταγμα». Απάντησε JSON {"items":[{"title":"","from":"YYYY-MM-DD","to":"YYYY-MM-DD ή ίδιο με from","time":"HH:MM ή null","place":"χώρος ή πλατεία ή null","area":"γειτονιά ή null","free":true/false/null,"kind":"ένα από: ${ACTIVITY_KINDS}","link":"πλήρες URL της σελίδας της εκδήλωσης ή null"}]}.`;
}

function isUmbrella(e) {
  const span = e.from && e.to ? (Date.parse(e.to) - Date.parse(e.from)) / 86400000 : 0;
  return /christmas in athens|across the city|programme|program\b|festival|season/i.test(e.title) || (!e.area && span > 6);
}

async function collectCity(env) {
  const today = athensDate();
  const base = await tiaList('', 7);
  const map = new Map(base.map((e) => [e.id, { ...e, tags: [] }]));
  for (const [tag, q] of CITY_TAGS) {
    try {
      for (const e of await tiaList(q, 3)) {
        if (!map.has(e.id)) map.set(e.id, { ...e, tags: [] });
        map.get(e.id).tags.push(tag);
      }
    } catch {}
  }
  const current = [...map.values()].filter((e) => !e.to || e.to >= today);
  const umbrellas = current.filter(isUmbrella).slice(0, 8);
  const plain = current.filter((e) => !umbrellas.includes(e));
  const out = plain.map((e) => ({
    id: e.id,
    title: e.title,
    from: e.from,
    to: e.to,
    time: null,
    place: null,
    area: e.area,
    free: e.tags.includes('free'),
    kind: e.tags.includes('exhibitions') ? 'exhibition' : null,
    link: e.link,
    src: 'tia',
  }));

  const texts = [];
  for (const u of umbrellas) {
    try {
      const html = await page(u.link);
      const main = html.slice(Math.max(0, html.search(/<article|<main/)), html.search(/<footer/) > 0 ? html.search(/<footer/) : undefined);
      texts.push(`### ${u.title} (${u.link})${u.tags.includes('free') ? ' [δωρεάν]' : ''}\n${htmlToText(main).slice(0, 7000)}`);
    } catch {}
  }
  try {
    for (let p = 1; p <= 3; p++) {
      const html = await page(`${CIA}/event-listing-1/${p > 1 ? `page/${p}/` : ''}`);
      const seg = html.slice(Math.max(0, html.indexOf('gt-event-style')));
      if (!seg.includes('gt-event-style')) break;
      texts.push(`### cultureisathens.gr σελίδα ${p} (Δήμος Αθηναίων, οι περισσότερες δωρεάν)\n${htmlToLinkedText(seg.slice(0, 120000), CIA).slice(0, 15000)}`);
      if (!html.includes(`event-listing-1/page/${p + 1}/`)) break;
    }
  } catch {}

  const chunks = [];
  let cur = '';
  for (const t of texts) {
    if ((cur + t).length > 40000 && cur) {
      chunks.push(cur);
      cur = '';
    }
    cur += `${t}\n\n`;
  }
  if (cur) chunks.push(cur);
  for (const [ci, chunk] of chunks.slice(0, 3).entries()) {
    try {
      const r = await listModel(env, activityRules(today), chunk);
      (r.items || []).forEach((x, i) => {
        if (!x.title || !x.from || (x.to || x.from) < today) return;
        out.push({ id: `act${ci}-${i}-${x.from}`, title: x.title, from: x.from, to: x.to || x.from, time: x.time || null, endTime: x.endTime || null, place: x.place || null, area: x.area || null, free: x.free === true, kind: x.kind || 'other', link: x.link || null, src: 'act' });
      });
    } catch {}
  }

  const seen = new Set();
  const items = out
    .filter((e) => {
      const k = `${e.title.toLowerCase()}|${e.from}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .sort((a, b) => `${a.from}${a.time || ''}`.localeCompare(`${b.from}${b.time || ''}`));
  if (!items.length) throw new Error('no city activities');
  return items;
}

const LIFO = 'https://www.lifo.gr';

function segment(html, startRe, endMarker) {
  const i = html.search(startRe);
  if (i < 0) return '';
  const j = html.indexOf(endMarker, i + 50);
  return html.slice(i, j > 0 ? j : i + 200000);
}

async function collectCinema() {
  const html = await page(`${LIFO}/guide/cinema/this-week-movies`);
  const newSeg = segment(html, /class="view view-city-guide-cinema-filters-new-movies/, 'class="view ');
  const fresh = new Map();
  for (const m of newSeg.matchAll(/<a href="(\/guide\/cinema\/movies\/[^"]+)" class="menu-box">([\s\S]*?)<\/a>/g)) {
    fresh.set(m[1], { genre: decode(m[2].match(/menu-event-cat[^>]*>([\s\S]*?)<\/span>/)?.[1]) || null });
  }
  const allSeg = segment(html, /class="view view-city-guide-movies-cinema-filters/, 'class="view view-city-guide-movies-current-filters');
  const list = allSeg.slice(allSeg.indexOf('by-title'), allSeg.indexOf('</ul>', allSeg.indexOf('by-title')));
  const films = [];
  const seen = new Set();
  for (const m of list.matchAll(/<a href="([^"]+)"[^>]*class="name[^"]*"[^>]*>([\s\S]*?)<\/a>/g)) {
    if (seen.has(m[1])) continue;
    seen.add(m[1]);
    const title = decode(m[2].match(/movie--title">([\s\S]*?)<\/span>/)?.[1]);
    const original = decode(m[2].match(/movie--original-title">([\s\S]*?)<\/span>/)?.[1]);
    if (!title) continue;
    films.push({ title, original: original && original !== title ? original : null, link: new URL(m[1], LIFO).href, new: fresh.has(m[1]), genre: fresh.get(m[1])?.genre || null });
  }
  if (!films.length) throw new Error('lifo no films');
  films.sort((x, y) => (y.new - x.new) || x.title.localeCompare(y.title, 'el'));
  const opts = (kind) => {
    const map = new Map();
    for (const m of html.matchAll(new RegExp(`<a[^>]*href="/guide/cinema/${kind}/([^"/?#]+)"[^>]*>([\\s\\S]*?)</a>`, 'g'))) {
      const name = decode(m[2]);
      if (name && !map.has(m[1])) map.set(m[1], name);
    }
    return [...map].map(([id, name]) => ({ id, name }));
  };
  return { items: films, filters: { category: opts('category'), place: opts('place'), area: opts('area') } };
}

async function cinemaFilter(env, kind, id) {
  if (!['category', 'place', 'area'].includes(kind) || !/^[a-z0-9-]+$/i.test(id)) throw new Error('bad filter');
  const key = `cf2:${kind}:${id}`;
  const cached = await env.ATHENS?.get(key, 'json');
  if (cached) return cached;
  const html = await page(`${LIFO}/guide/cinema/${kind}/${id}`);
  const seg = segment(html, /class="view view-city-guide-movies-(per-area|per-cinema|current-pages)/, 'class="view view-city-guide-cinema-filters-new-movies');
  const links = [...new Set([...seg.matchAll(/href="(?:https:\/\/www\.lifo\.gr)?(\/guide\/cinema\/movies\/[^"#?]+)"/g)].map((m) => `${LIFO}${m[1]}`))];
  const titles = [...new Set([...seg.matchAll(/title="([^"]+)"/g)].map((m) => decode(m[1])))];
  if (!seg) throw new Error('lifo filter page changed');
  const out = { links, titles };
  if (env.ATHENS && (links.length || titles.length)) await env.ATHENS.put(key, JSON.stringify(out), { expirationTtl: 6 * 3600 });
  return out;
}

const ESPN_LEAGUES = [
  ['gre.1', 'Super League'],
  ['uefa.champions', 'Champions League'],
  ['uefa.europa', 'Europa League'],
  ['uefa.europa.conf', 'Conference League'],
  ['eng.1', 'Premier League'],
  ['esp.1', 'La Liga'],
  ['ita.1', 'Serie A'],
  ['ger.1', 'Bundesliga'],
  ['fra.1', 'Ligue 1'],
];

async function collectMatches(env, previous = []) {
  const today = athensDate();
  const until = athensDate(new Date(), 7);
  const months = [...new Set([today, until].map((d) => d.slice(0, 7).replace('-', '')))];
  const items = [];
  const errors = [];
  await Promise.all(
    ESPN_LEAGUES.flatMap(([lg, name]) =>
      months.map(async (mo) => {
        try {
          const res = await fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/${lg}/scoreboard?dates=${mo}`);
          if (!res.ok) throw new Error(`${lg} ${res.status}`);
          const j = await res.json();
          for (const e of j.events || []) {
            const c = e.competitions?.[0];
            if (c?.status?.type?.completed) continue;
            const { date, time } = athensTime(e.date);
            if (date < today || date > until) continue;
            const home = c?.competitors?.find((t) => t.homeAway === 'home')?.team?.displayName;
            const away = c?.competitors?.find((t) => t.homeAway === 'away')?.team?.displayName;
            if (!home || !away) continue;
            items.push({ id: `espn${e.id}`, date, time, sport: 'football', home, away, competition: name, league: lg });
          }
        } catch (err) {
          errors.push(String(err.message || err));
        }
      })
    )
  );
  try {
    const season = Number(today.slice(0, 4)) - (Number(today.slice(5, 7)) < 8 ? 1 : 0);
    const res = await fetch(`https://api-live.euroleague.net/v2/competitions/E/seasons/E${season}/games`);
    const j = await res.json();
    for (const g of j.data || []) {
      if (g.played || !g.utcDate) continue;
      const { date, time } = athensTime(g.utcDate);
      if (date < today || date > until) continue;
      items.push({ id: `el${g.identifier || g.gameCode}`, date, time, sport: 'basketball', home: g.local?.club?.name, away: g.road?.club?.name, competition: 'EuroLeague', league: 'euroleague' });
    }
  } catch (err) {
    errors.push(`euroleague ${err.message || err}`);
  }
  let greekBasket = [];
  try {
    const html = await page('https://sportstar.gr/athlitiko-programma-tv/');
    const r = await listModel(
      env,
      `Από το αθλητικό πρόγραμμα, βγάλε ΜΟΝΟ αγώνες μπάσκετ ελληνικού πρωταθλήματος ή κυπέλλου (Basket League, Elite League, Κύπελλο). Σημερινή ημερομηνία ${today}. Απάντησε JSON {"items":[{"date":"YYYY-MM-DD","time":"HH:MM","match":"Ομάδα Α - Ομάδα Β","competition":""}]}.`,
      htmlToText(html).slice(0, 60000)
    );
    greekBasket = (r.items || []).filter((m) => m.match && m.date >= today).map((m, i) => ({ id: `gbl${m.date}${i}`, date: m.date, time: m.time, sport: 'basketball', match: m.match, competition: m.competition || 'Basket League', top: true }));
  } catch {}
  const teams = [...new Set(items.flatMap((m) => [m.home, m.away]))];
  let names = {};
  let top = new Set();
  try {
    const r = await listModel(
      env,
      'Σου δίνω ονόματα ομάδων και μια λίστα αγώνων. 1) Γράψε κάθε όνομα ομάδας όπως το γράφουν τα ελληνικά αθλητικά μέσα (π.χ. Olympiacos → Ολυμπιακός, Real Madrid → Ρεάλ Μαδρίτης, Bayern Munich → Μπάγερν Μονάχου). 2) Διάλεξε τα «μεγάλα ματς»: όλα με ελληνική ομάδα, όλα της Super League, ντέρμπι και αναμετρήσεις μεγάλων ομάδων στα ευρωπαϊκά πρωταθλήματα και κύπελλα, και μεγάλες αναμετρήσεις της EuroLeague. Απάντησε JSON {"names":{"English":"Ελληνικά"},"top":["id"]}.',
      JSON.stringify({ teams, matches: items.map((m) => ({ id: m.id, match: `${m.home} - ${m.away}`, competition: m.competition })) })
    );
    names = r.names || {};
    top = new Set(r.top || []);
  } catch {}
  const greek = /olympiac|panathinaikos|paok|aek|aris|ofi|asteras|atromitos|volos|levadiakos|panetolikos|panserraikos|kifisia|larissa|kalamata|iraklis|lamia|athens|peristeri|promitheas|kolossos|karditsa|maroussi/i;
  const out = items.map((m) => ({
    id: m.id,
    date: m.date,
    time: m.time,
    sport: m.sport,
    match: `${names[m.home] || m.home} - ${names[m.away] || m.away}`,
    competition: m.competition,
    top: top.has(m.id) || m.league === 'gre.1' || greek.test(`${m.home} ${m.away}`),
  }));
  const keys = new Set(out.map((m) => `${m.date}${m.match}`));
  const extra = greekBasket.filter((m) => !keys.has(`${m.date}${m.match}`));
  const keptGbl = previous.filter((m) => m.id?.startsWith('gbl') && m.date >= today && !extra.some((x) => x.date === m.date));
  const all = [...out, ...extra, ...keptGbl].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  if (!all.length && errors.length) throw new Error(errors.join('; ').slice(0, 200));
  return all;
}

const KIND_OF = { music: 'music', concerts: 'concert', theatre: 'theatre', standup: 'standup', cinema: 'cinema', city: 'city' };

function announceItem(kind, x) {
  if (kind === 'music') return { id: x.id, title: x.title, sub: [x.venue, x.date].filter(Boolean).join(' · '), when: x.date, link: x.link, score: x.going || 0 };
  if (kind === 'cinema') return { id: x.link, title: x.title, sub: x.genre || x.original || '', link: x.link, score: x.new ? 5 : 0 };
  if (kind === 'city') return { id: `${x.title}|${x.from}`, title: x.title, sub: [x.place || x.area, x.from && x.to && x.from !== x.to ? `${x.from} → ${x.to}` : x.from, x.time].filter(Boolean).join(' · '), when: x.from, link: x.link, free: !!x.free, score: x.free ? 3 : 1 };
  return { id: x.link, title: x.title, sub: [x.venue, x.dates].filter(Boolean).join(' · '), when: x.days?.[0] || null, link: x.link, score: x.new ? 4 : 1 };
}

async function announce(env, key, list, feed, today) {
  if (!env.ATHENS || !Array.isArray(list) || !list.length) return;
  const kind = KIND_OF[key];
  const items = list.map((x) => announceItem(kind, x)).filter((x) => x.id);
  const seenKey = key === 'city' ? 'seen:city2' : `seen:${key}`;
  const seen = await env.ATHENS.get(seenKey, 'json');
  const ids = new Set(seen || []);
  if (seen) {
    const fresh = items.filter((x) => !ids.has(x.id));
    if (fresh.length < 150) fresh.forEach((x) => feed.push({ ...x, kind, at: today }));
  }
  items.forEach((x) => ids.add(x.id));
  await env.ATHENS.put(seenKey, JSON.stringify([...ids].slice(-5000)));
}

async function refreshAthens(env, part = 'all') {
  const prev = (await env.ATHENS?.get('data', 'json')) || {};
  const next = { ...prev, errors: { ...(prev.errors || {}) } };
  const today = athensDate();
  const oldFeed = (await env.ATHENS?.get('feed', 'json')) || [];
  const fresh = [];
  const store = async (key, fn, withFilters) => {
    try {
      const v = await fn();
      const list = withFilters ? v.items : v;
      if (Array.isArray(list) && (list.length || !prev[key]?.length)) {
        next[key] = list;
        if (withFilters) next[`${key}Filters`] = v.filters;
        if (KIND_OF[key]) await announce(env, key, list, fresh, today);
      }
      delete next.errors[key];
    } catch (e) {
      next.errors[key] = String(e.message || e).slice(0, 200);
    }
  };
  if (part === 'all' || part === 'a') {
    await store('music', () => collectMusic(env));
    await store('theatre', () => collectTheatre(), true);
    await store('standup', () => collectStandup(), true);
    await store('concerts', () => collectConcerts(), true);
    await store('cinema', () => collectCinema(), true);
  }
  if (part === 'all' || part === 'b') {
    await store('matches', () => collectMatches(env, prev.matches || []));
  }
  if (part === 'all' || part === 'c') {
    await store('city', () => collectCity(env));
  }
  const cutoff = athensDate(new Date(), -21);
  const known = new Set(oldFeed.map((x) => `${x.kind}:${x.id}`));
  const feed = [...fresh.filter((x) => !known.has(`${x.kind}:${x.id}`)), ...oldFeed].filter((x) => x.at >= cutoff).slice(0, 800);
  next.updatedAt = new Date().toISOString();
  if (env.ATHENS) {
    await env.ATHENS.put('data', JSON.stringify(next));
    await env.ATHENS.put('feed', JSON.stringify(feed));
  }
  return { ...next, feed };
}

const TRIP_RULES = `Είσαι βοηθός που διαβάζει email/επιβεβαιώσεις κρατήσεων ταξιδιού (κείμενο, screenshots, PDF) και βγάζει καταχωρήσεις για μια εφαρμογή ταξιδιών.
Επέστρεψε ΜΟΝΟ JSON: {"items":[...],"newTrips":[...]}.
Κάθε item: {"type":"flight|train|bus|hotel|car|ticket|other","title":"σύντομος τίτλος στα ελληνικά, π.χ. «Θεσσαλονίκη → Βουκουρέστι», «Vila Ada», «Μουσείο Πράδο»","date":"YYYY-MM-DD (αναχώρηση/check-in/ημέρα)","time":"HH:MM ή null (ώρα αναχώρησης/έναρξης, τοπική όπως γράφει)","endDate":"YYYY-MM-DD ή null (check-out, επιστροφή ενοικίασης)","ref":"κωδικός κράτησης/πτήσης ή null","cost":αριθμός σε ευρώ ή null,"link":"URL της κράτησης αν φαίνεται ή null","notes":"σύντομες χρήσιμες λεπτομέρειες στα ελληνικά: εταιρεία, αριθμός πτήσης, ώρα άφιξης, διεύθυνση, ώρες check-in/out, αποσκευές, όροι ακύρωσης","sources":[δείκτες αρχείων 0,1,... από τα οποία προέκυψε],"tripId":"id υπάρχοντος ταξιδιού που ταιριάζει στις ημερομηνίες ή null","newTrip":"κλειδί από newTrips αν δεν ταιριάζει κανένα υπάρχον, αλλιώς null"}.
Κανόνες:
- Κάθε σκέλος πτήσης ξεχωριστό item (πήγαινε και επιστροφή = 2). Ανταπόκριση με ίδια κράτηση: ένα item ανά πτήση.
- Διαμονή (ξενοδοχείο, Airbnb, Booking): ένα item type hotel με date=check-in και endDate=check-out.
- Εισιτήρια μουσείων/συναυλιών/εκδρομών/δραστηριοτήτων: type ticket. Ενοικίαση αυτοκινήτου: car (date παραλαβή, endDate επιστροφή).
- Αν πολλά screenshots δείχνουν την ίδια κράτηση, βγάλε ΕΝΑ item με όλα τα sources.
- Μην επινοείς στοιχεία. Μην γράφεις PIN, κωδικούς πρόσβασης, στοιχεία κάρτας ή διαβατηρίου.
- Το cost είναι το συνολικό ποσό της κράτησης για αυτό το item, μετατρεμμένο σε ευρώ μόνο αν το γράφει σε ευρώ, αλλιώς null και γράψε το ποσό με το νόμισμα στις notes.
- newTrips: [{"key":"t1","name":"π.χ. «Βουκουρέστι & Κισινάου»","emoji":"σημαία προορισμού","from":"YYYY-MM-DD","to":"YYYY-MM-DD"}] μόνο για items που δεν πέφτουν σε υπάρχον ταξίδι (ημερομηνίες εντός ή έως 2 μέρες πριν/μετά). Ομαδοποίησε κοντινές ημερομηνίες στο ίδιο νέο ταξίδι.
- Αν δεν βρεις καμία κράτηση: {"items":[],"newTrips":[],"error":"no_booking"}.`;

async function importTrips(env, body) {
  const files = (body.files || []).slice(0, 12).filter((f) => /^(image\/(png|jpeg|webp|heic|heif)|application\/pdf)$/.test(f.mime) && typeof f.data === 'string');
  const text = String(body.text || '').slice(0, 60000);
  if (!files.length && !text.trim()) return { status: 400, data: { error: 'empty' } };
  const trips = (body.trips || []).slice(0, 40).map((t) => `${t.id}: ${t.name} (${t.from || '?'} – ${t.to || '?'})`).join('\n');
  const parts = files.map((f) => ({ inline_data: { mime_type: f.mime, data: f.data } }));
  const prompt = `Σήμερα: ${body.today || ''}\nΥπάρχοντα ταξίδια:\n${trips || '(κανένα)'}\nΑρχεία: ${files.length} (δείκτες 0–${Math.max(0, files.length - 1)})\n\nΚείμενο:\n${text || '(μόνο αρχεία)'}`;
  const cfg = { temperature: 0.1, maxOutputTokens: 8000 };
  let res = await callGemini(env, env.MODEL || MODEL, TRIP_RULES, prompt, cfg, { deadlineMs: 55000, tries: 2, parts });
  if (!res.ok && res.status !== 400) res = await callGemini(env, env.LIST_MODEL || LIST_MODEL, TRIP_RULES, prompt, cfg, { deadlineMs: 45000, tries: 2, parts });
  if (!res.ok) return { status: 502, data: { error: res.status === 429 ? 'quota' : res.status >= 500 ? 'busy' : 'ai_failed', status: res.status } };
  const data = await res.json();
  const out = (data.candidates?.[0]?.content?.parts || []).map((p) => (p.thought ? '' : p.text || '')).join('');
  try {
    const r = JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1));
    return { status: 200, data: { items: Array.isArray(r.items) ? r.items : [], newTrips: Array.isArray(r.newTrips) ? r.newTrips : [], error: r.error || null } };
  } catch {
    return { status: 502, data: { error: 'parse_failed' } };
  }
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });
    if (!['GET', 'POST'].includes(request.method)) return reply({ error: 'method' }, 405, origin);
    if (!env.GEMINI_API_KEY) return reply({ error: 'not_configured' }, 500, origin);
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '');
    if (path === '/athens/feed' && request.method === 'GET') {
      const feed = (await env.ATHENS?.get('feed', 'json')) || [];
      return new Response(JSON.stringify({ feed }), { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'max-age=300' } });
    }

    const token = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    let user;
    try {
      user = await verifyFirebaseToken(token);
    } catch {
      return reply({ error: 'unauthorized' }, 401, origin);
    }
    if (!(await checkHousehold(token, user.sub, env))) return reply({ error: 'forbidden' }, 403, origin);

    if (path === '/athens/cinema') {
      const q = new URL(request.url).searchParams;
      try {
        return reply(await cinemaFilter(env, q.get('kind'), q.get('id')), 200, origin);
      } catch (e) {
        return reply({ error: String(e.message || e) }, 502, origin);
      }
    }
    if (path === '/athens') {
      if (request.method === 'POST') return reply(await refreshAthens(env, url.searchParams.get('part') || 'all'), 200, origin);
      const data = await env.ATHENS?.get('data', 'json');
      if (!data) return reply(await refreshAthens(env, 'a'), 200, origin);
      const feed = (await env.ATHENS.get('feed', 'json')) || [];
      return reply({ ...data, feed }, 200, origin);
    }
    if (request.method !== 'POST') return reply({ error: 'method' }, 405, origin);

    let body;
    try {
      body = await request.json();
    } catch {
      return reply({ error: 'bad_request' }, 400, origin);
    }
    if (path === '/trips/import') {
      const r = await importTrips(env, body);
      return reply(r.data, r.status, origin);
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
    const prompt = `Καταστήματα που υπάρχουν: ${stores.join(', ') || 'Σούπερ μάρκετ'}\n\nΣυνταγή:\n${text}`;
    let res = await callGemini(env, model, RULES, prompt, { temperature: 0.3, maxOutputTokens: 8000 }, { deadlineMs: 45000, tries: 2 });
    if (!res.ok && res.status !== 400) res = await callGemini(env, env.LIST_MODEL || LIST_MODEL, RULES, prompt, { temperature: 0.3, maxOutputTokens: 8000 }, { deadlineMs: 50000, tries: 2 });
    if (!res.ok) return reply({ error: res.status === 429 ? 'quota' : res.status >= 500 ? 'busy' : 'ai_failed', status: res.status }, 502, origin);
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
  async scheduled(event, env, ctx) {
    const minute = new Date(event.scheduledTime).getUTCMinutes();
    ctx.waitUntil(refreshAthens(env, minute >= 30 ? 'b' : minute >= 15 ? 'c' : 'a'));
  },
};
