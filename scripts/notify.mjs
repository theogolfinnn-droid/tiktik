import { glassesText, plantStatus } from '../src/lib/plants.js';
import { addDays as calAddDays, daysBetween as calDays, dueReminders, kindOf, yearsSince } from '../src/lib/calendar.js';
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import * as webpushModule from 'web-push';

const webpush = webpushModule.default || webpushModule;

const { FIREBASE_SERVICE_ACCOUNT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, APP_URL, DRY_RUN } = process.env;

if (!FIREBASE_SERVICE_ACCOUNT) {
  console.log('Reminders not configured yet (missing FIREBASE_SERVICE_ACCOUNT secret). Skipping.');
  process.exit(0);
}

initializeApp({ credential: cert(JSON.parse(FIREBASE_SERVICE_ACCOUNT)) });
const db = getFirestore();

async function vapidKeys() {
  if (VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY) return { publicKey: VAPID_PUBLIC_KEY, privateKey: VAPID_PRIVATE_KEY };
  const privRef = db.doc('meta/vapid-private');
  const pubRef = db.doc('meta/vapid');
  const snap = await privRef.get();
  if (snap.exists) {
    const keys = snap.data();
    const pub = await pubRef.get();
    if (!pub.exists || pub.data().publicKey !== keys.publicKey) await pubRef.set({ publicKey: keys.publicKey });
    return keys;
  }
  const keys = webpush.generateVAPIDKeys();
  await privRef.set(keys);
  await pubRef.set({ publicKey: keys.publicKey });
  console.log('Generated new push keys.');
  return keys;
}

const keys = await vapidKeys();
webpush.setVapidDetails(VAPID_SUBJECT || 'mailto:tiktik@example.com', keys.publicKey, keys.privateKey);

const DEFAULT_PREFS = { enabled: true, newAssignments: true, dueSoon: true, overdue: true, recurring: true, athens: true, athensWatch: true, plants: true, calendar: true, bills: true };
const FEED_URL = process.env.ATHENS_FEED_URL || 'https://tiktik-recipes.theogolfinnn.workers.dev/athens/feed';
const ASSIGN_WINDOW_MS = 3 * 24 * 3600 * 1000;

function localParts(tz) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date())
      .map((p) => [p.type, p.value])
  );
  const today = `${parts.year}-${parts.month}-${parts.day}`;
  const d = new Date(Date.UTC(+parts.year, +parts.month - 1, +parts.day + 1));
  const tomorrow = d.toISOString().slice(0, 10);
  return { today, tomorrow, hour: Number(parts.hour) };
}

const dmy = (d) => `${Number(d.slice(8, 10))}/${Number(d.slice(5, 7))}`;
const dueText = (due, today, tomorrow) => (!due ? '' : due === today ? 'σήμερα' : due === tomorrow ? 'αύριο' : due < today ? `από ${dmy(due)}` : `στις ${dmy(due)}`);

let sent = 0;
let VERBOSE = false;

async function sendTo(member, kind, payload) {
  const prefs = { ...DEFAULT_PREFS, ...(member.prefs || {}) };
  if (!prefs.enabled || prefs[kind] === false) return;
  for (const sub of member.subs) {
    const body = JSON.stringify({ ...payload, url: `${APP_URL || '.'}/apps/main/#/${payload.route || 'chores'}` });
    if (DRY_RUN) {
      console.log(`[dry] → ${member.name}: ${payload.title} — ${payload.body}`);
      continue;
    }
    try {
      await webpush.sendNotification({ endpoint: sub.endpoint, keys: sub.keys }, body, { TTL: 6 * 3600 });
      sent += 1;
    } catch (err) {
      if (err.statusCode === 404 || err.statusCode === 410) await sub.ref.delete();
      else console.error('push failed', err.statusCode, err.body);
    }
  }
}

async function loadMember(uid, info) {
  const [userSnap, subsSnap] = await Promise.all([db.doc(`users/${uid}`).get(), db.collection(`users/${uid}/pushSubscriptions`).get()]);
  return {
    uid,
    name: info?.name || 'Your partner',
    prefs: userSnap.data()?.notifications,
    data: userSnap.data() || {},
    ref: userSnap.ref,
    subs: subsSnap.docs.map((d) => ({ ...d.data(), ref: d.ref })),
  };
}

async function processHousehold(hSnap) {
  const h = hSnap.data();
  const tz = h.timezone || 'Europe/Athens';
  const { today, tomorrow, hour } = localParts(tz);
  const daytime = hour >= 8 && hour < 21;
  const awake = hour >= 7 && hour < 23;
  const members = Object.fromEntries(await Promise.all((h.members || []).map(async (uid) => [uid, await loadMember(uid, h.memberInfo?.[uid])])));
  if (VERBOSE) console.log(`members: ${Object.values(members).map((m, i) => `#${i + 1} devices=${m.subs.length} enabled=${m.prefs?.enabled !== false}`).join(', ')}`);
  for (const m of Object.values(members)) {
    const t = m.data.testPushAt?.toMillis?.() || 0;
    const done = m.data.testPushDone?.toMillis?.() || 0;
    if (t > done && Date.now() - t < 6 * 3600 * 1000) {
      const before = sent;
      for (const sub of m.subs) {
        try {
          if (!DRY_RUN) await webpush.sendNotification({ endpoint: sub.endpoint, keys: sub.keys }, JSON.stringify({ title: '✅ Οι ειδοποιήσεις δουλεύουν', body: 'Αυτή είναι η δοκιμαστική ειδοποίηση του TikTik.', tag: 'test', url: `${APP_URL || '.'}/apps/main/#/settings` }), { TTL: 3600 });
          sent += 1;
        } catch (err) {
          if (err.statusCode === 404 || err.statusCode === 410) await sub.ref.delete();
          else console.error('test push failed', err.statusCode);
        }
      }
      if (!DRY_RUN) await m.ref.set({ testPushDone: new Date(), testPushResult: { devices: m.subs.length, delivered: sent - before, at: new Date() } }, { merge: true });
    }
  }
  for (const m of Object.values(members)) {
    try {
      await processAthens(m, today, tomorrow, hour);
    } catch (err) {
      console.error('athens', m.uid, err);
    }
  }
  try {
    await processEvents(hSnap, h, members, tz, today);
  } catch (err) {
    console.error('events', err);
  }
  try {
    await processBills(hSnap, members, today, hour);
  } catch (err) {
    console.error('bills', err);
  }
  try {
    await processPlants(hSnap, members, today, hour);
  } catch (err) {
    console.error('plants', err);
  }
  const chores = await hSnap.ref.collection('chores').where('completed', '==', false).get();

  for (const doc of chores.docs) {
    const c = doc.data();
    const n = c.notified || {};
    const targets = (c.assignees?.length ? c.assignees : h.members || []).map((u) => members[u]).filter(Boolean);
    const updates = {};
    const due = dueText(c.dueDate, today, tomorrow);

    if (!n.assigned && awake) {
      const by = c.assignedBy || c.createdBy;
      const created = c.createdAt?.toMillis?.() || 0;
      if (Date.now() - created < ASSIGN_WINDOW_MS) {
        for (const m of targets.filter((m) => m.uid !== by && (c.assignees || []).includes(m.uid))) {
          await sendTo(m, 'newAssignments', {
            title: '🧹 Νέα δουλειά για σένα',
            body: `${members[by]?.name || 'Ο/Η σύντροφός σου'}: ${c.task}${due ? ` (${due})` : ''}`,
            tag: `assign-${doc.id}`,
          });
        }
      }
      updates['notified.assigned'] = true;
    }

    if (daytime && c.dueDate) {
      if (c.dueDate < today) {
        if (!n.overdue) {
          for (const m of targets) await sendTo(m, 'overdue', { title: '⚠️ Καθυστερημένη δουλειά', body: `${c.task} — έπρεπε ${due}`, tag: `chore-${doc.id}` });
          updates['notified.overdue'] = true;
          updates['notified.dueSoon'] = true;
          updates['notified.recurring'] = true;
        }
      } else if (c.dueDate <= tomorrow) {
        if (c.generated && !n.recurring) {
          for (const m of targets) await sendTo(m, 'recurring', { title: '🔁 Ξανά η ώρα για', body: `${c.task} — ${due}`, tag: `chore-${doc.id}` });
          updates['notified.recurring'] = true;
          updates['notified.dueSoon'] = true;
        } else if (!n.dueSoon) {
          for (const m of targets) await sendTo(m, 'dueSoon', { title: `🧹 Δουλειά για ${due}`, body: c.task, tag: `chore-${doc.id}` });
          updates['notified.dueSoon'] = true;
        }
      }
    }

    if (Object.keys(updates).length && !DRY_RUN) await doc.ref.update(updates);
  }
}

const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const KIND_EMOJI = { music: '🎧', concert: '🎸', theatre: '🎭', standup: '🎤', cinema: '🎬', city: '📍' };

function freeMuseumDay(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  const dow = date.getUTCDay();
  const md = `${m}-${d}`;
  if (['3-6', '4-18', '5-18', '10-28'].includes(md)) return true;
  if (m === 9 && (dow === 0 || dow === 6)) {
    const lastSun = new Date(Date.UTC(y, 9, 0));
    lastSun.setUTCDate(lastSun.getUTCDate() - lastSun.getUTCDay());
    const sat = new Date(lastSun);
    sat.setUTCDate(sat.getUTCDate() - 1);
    if (date.getTime() === lastSun.getTime() || date.getTime() === sat.getTime()) return true;
  }
  if ((m >= 11 || m <= 3) && dow === 0 && (d <= 7 || (d >= 15 && d <= 21))) return true;
  return false;
}

let feedCache;
async function athensFeed() {
  if (feedCache !== undefined) return feedCache;
  try {
    const res = await fetch(FEED_URL);
    feedCache = res.ok ? (await res.json()).feed || [] : [];
  } catch {
    feedCache = [];
  }
  return feedCache;
}

const doneAthens = new Set();
async function processAthens(member, today, tomorrow, hour) {
  if (doneAthens.has(member.uid) || !member.subs.length) return;
  doneAthens.add(member.uid);
  const prefs = { ...DEFAULT_PREFS, ...(member.prefs || {}) };
  if (!prefs.enabled) return;
  const feed = await athensFeed();
  const watch = (member.data.athensWatch || []).map(norm).filter(Boolean);
  const matches = (x) => watch.some((w) => norm(`${x.title} ${x.sub}`).includes(w));
  const updates = {};

  if (prefs.athensWatch !== false && watch.length && hour >= 9 && hour < 23) {
    const alerted = new Set(member.data.athensAlerted || []);
    const hits = feed.filter((x) => matches(x) && !alerted.has(`${x.kind}:${x.id}`));
    if (hits.length) {
      if (hits.length <= 3) {
        for (const x of hits) await sendTo(member, 'athensWatch', { title: `⭐ ${KIND_EMOJI[x.kind] || ''} ${x.title}`, body: x.sub || 'Νέα ανακοίνωση', tag: `watch-${x.kind}-${x.id}`.slice(0, 60), route: 'athens' });
      } else {
        await sendTo(member, 'athensWatch', { title: `⭐ ${hits.length} νέα που παρακολουθείς`, body: hits.slice(0, 4).map((x) => x.title).join(' · '), tag: 'watch-many', route: 'athens' });
      }
      hits.forEach((x) => alerted.add(`${x.kind}:${x.id}`));
      updates.athensAlerted = [...alerted].slice(-400);
    }
  }

  if (prefs.athens !== false && hour >= 10 && hour < 22 && member.data.athensDigest !== today) {
    const since = member.data.athensDigest || '';
    const items = feed.filter((x) => x.at > since || (!since && x.at === today));
    const lines = [];
    if (freeMuseumDay(today)) lines.push('🏛 Σήμερα δωρεάν είσοδος στα δημόσια μουσεία');
    else if (freeMuseumDay(tomorrow)) lines.push('🏛 Αύριο δωρεάν είσοδος στα δημόσια μουσεία');
    if (items.length || lines.length) {
      const sorted = [...items].sort((a, b) => Number(matches(b)) - Number(matches(a)) || Number(!!b.free) - Number(!!a.free) || (b.score || 0) - (a.score || 0));
      const top = sorted.slice(0, 4).map((x) => `${matches(x) ? '⭐' : KIND_EMOJI[x.kind] || ''} ${x.title}`);
      await sendTo(member, 'athens', {
        title: items.length ? `🎟 ${items.length} ${items.length === 1 ? 'νέο' : 'νέα'} στην Αθήνα` : '🏛 Δωρεάν μουσεία',
        body: [...lines, ...top].join('\n'),
        tag: `athens-${today}`,
        route: 'athens',
      });
    }
    updates.athensDigest = today;
  }

  if (Object.keys(updates).length && !DRY_RUN) await member.ref.set(updates, { merge: true });
}

const WD = ['Κυρ', 'Δευ', 'Τρί', 'Τετ', 'Πέμ', 'Παρ', 'Σάβ'];
const shortDay = (d) => {
  const [y, m, dd] = d.split('-').map(Number);
  return `${WD[new Date(Date.UTC(y, m - 1, dd)).getUTCDay()]} ${dd}/${m}`;
};

function eventBody(ev, r, today) {
  const n = calDays(today, r.occ);
  const day = n === 0 ? 'Σήμερα' : n === 1 ? 'Αύριο' : shortDay(r.occ);
  const parts = [];
  if (ev.allDay) parts.push(day);
  else {
    const mins = Math.round((r.startMs - Date.now()) / 60000);
    const lead = mins <= 1 ? 'Τώρα' : mins < 60 ? `Σε ${mins}′` : mins < 24 * 60 ? `Σε ${Math.round(mins / 60)} ${Math.round(mins / 60) === 1 ? 'ώρα' : 'ώρες'}` : null;
    parts.push([lead, `${day} ${ev.time}${ev.endTime ? `–${ev.endTime}` : ''}`].filter(Boolean).join(' · '));
  }
  if (ev.location) parts.push(`📍 ${ev.location}`);
  return parts.join(' · ');
}

async function remindEvents(snap, targetsFor, tz, today) {
  const nowMs = Date.now();
  for (const d of snap.docs) {
    const ev = { id: d.id, ...d.data() };
    if (ev.attachmentOf || !ev.date) continue;
    const due = dueReminders(ev, nowMs, tz).filter((r) => !ev.sent?.[r.key]);
    if (!due.length) continue;
    const targets = targetsFor(ev);
    const byOcc = {};
    due.forEach((r) => (byOcc[r.occ] = byOcc[r.occ] && byOcc[r.occ].min < r.min ? byOcc[r.occ] : r));
    for (const r of Object.values(byOcc)) {
      const yrs = yearsSince(ev, r.occ);
      for (const m of targets) {
        await sendTo(m, 'calendar', {
          title: `${ev.icon || kindOf(ev.kind).icon} ${ev.title}${yrs ? ` · ${yrs} ${yrs === 1 ? 'χρόνος' : 'χρόνια'}` : ''}`,
          body: eventBody(ev, r, today),
          tag: `ev-${ev.id}-${r.occ}`.slice(0, 60),
          route: 'calendar',
        });
      }
    }
    const cutoff = calAddDays(today, -40);
    const sent = Object.fromEntries(Object.entries(ev.sent || {}).filter(([k]) => k.split('|')[0] >= cutoff));
    due.forEach((r) => (sent[r.key] = true));
    if (!DRY_RUN) await d.ref.update({ sent });
  }
}

async function processEvents(hSnap, h, members, tz, today) {
  const shared = await hSnap.ref.collection('events').get();
  await remindEvents(shared, (ev) => (ev.notify === 'me' ? [members[ev.createdBy]] : Object.values(members)).filter(Boolean), tz, today);
  for (const m of Object.values(members)) {
    const mine = await m.ref.collection('events').get();
    await remindEvents(mine, () => [m], tz, today);
  }
}

async function processBills(hSnap, members, today, hour) {
  if (hour < 10 || hour >= 21) return;
  const snap = await hSnap.ref.collection('bills').where('paid', '==', false).get();
  for (const d of snap.docs) {
    const b = d.data();
    if (!b.due) continue;
    const n = calDays(today, b.due);
    const sb = b.showBefore == null || b.showBefore < 0 ? 3 : Math.min(3, b.showBefore);
    const stage = n < 0 ? 'overdue' : n === 0 ? 'today' : n <= sb ? 'soon' : null;
    if (!stage || b.notified?.[stage]) continue;
    const amount = b.amount ? ` · €${Number(b.amount).toFixed(2)}` : '';
    const title = stage === 'overdue' ? `⚠️ Ληξιπρόθεσμος: ${b.name}` : stage === 'today' ? `💶 Λήγει σήμερα: ${b.name}` : `💶 ${b.name}: λήγει ${n === 1 ? 'αύριο' : `σε ${n} μέρες`}`;
    for (const m of Object.values(members)) await sendTo(m, 'bills', { title, body: `${shortDay(b.due)}${amount}`, tag: `bill-${d.id}`, route: 'bills' });
    const notified = { ...(b.notified || {}), [stage]: true, ...(stage !== 'soon' ? { soon: true } : {}), ...(stage === 'overdue' ? { today: true } : {}) };
    if (!DRY_RUN) await d.ref.update({ notified });
  }
}

async function processPlants(hSnap, members, today, hour) {
  if (hour < 9 || hour >= 21) return;
  const pending = Object.values(members).filter((m) => m.subs.length && m.data.plantsDigest !== today);
  if (!pending.length) return;
  const snap = await hSnap.ref.collection('plants').get();
  const list = snap.docs.map((d) => ({ id: d.id, ...d.data() })).map((p) => ({ p, st: plantStatus(p, today) }));
  const late = list.filter((x) => x.st.state === 'late');
  const check = list.filter((x) => x.st.state === 'check');
  for (const m of pending) {
    if (late.length || check.length) {
      const line = (x) => `${x.p.icon || '🪴'} ${x.p.name} · ${glassesText(x.st.s.gMin, x.st.s.gMax).split(' · ')[0]}`;
      await sendTo(m, 'plants', {
        title: late.length ? `💧 ${late.length + check.length} φυτά για πότισμα` : `🌱 Έλεγξε το χώμα σε ${check.length} ${check.length === 1 ? 'φυτό' : 'φυτά'}`,
        body: ['Τεστ δαχτύλου πρώτα:', ...[...late, ...check].slice(0, 6).map(line)].join('\n'),
        tag: `plants-${today}`,
        route: 'plants',
      });
    }
    if (!DRY_RUN) await m.ref.set({ plantsDigest: today }, { merge: true });
  }
}

const LOOP_MS = Number(process.env.LOOP_MINUTES || 0) * 60000;
const STEP_MS = Number(process.env.LOOP_STEP_MINUTES || 5) * 60000;
const VERBOSE_ENV = process.env.VERBOSE === '1';
const started = Date.now();
let pass = 0;
while (true) {
  pass += 1;
  VERBOSE = VERBOSE_ENV && pass === 1;
  const before = sent;
  const households = await db.collection('households').get();
  for (const h of households.docs) {
    try {
      await processHousehold(h);
    } catch (err) {
      console.error(`household ${h.id} failed`, err);
    }
  }
  console.log(`Pass ${pass}: checked ${households.size} household(s), sent ${sent - before} notification(s).`);
  const next = started + pass * STEP_MS;
  if (!LOOP_MS || next - started >= LOOP_MS) break;
  await new Promise((r) => setTimeout(r, Math.max(1000, next - Date.now())));
}
process.exit(0);
