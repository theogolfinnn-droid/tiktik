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

const DEFAULT_PREFS = { enabled: true, newAssignments: true, dueSoon: true, overdue: true, recurring: true };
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

const dueText = (due, today, tomorrow) => (!due ? '' : due === today ? 'today' : due === tomorrow ? 'tomorrow' : due < today ? `since ${due}` : `on ${due}`);

let sent = 0;

async function sendTo(member, kind, payload) {
  const prefs = { ...DEFAULT_PREFS, ...(member.prefs || {}) };
  if (!prefs.enabled || prefs[kind] === false) return;
  for (const sub of member.subs) {
    const body = JSON.stringify({ ...payload, url: `${APP_URL || '.'}/#/chores` });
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
            title: 'New chore for you',
            body: `${members[by]?.name || 'Your partner'} assigned you: ${c.task}${due ? ` (due ${due})` : ''}`,
            tag: `assign-${doc.id}`,
          });
        }
      }
      updates['notified.assigned'] = true;
    }

    if (daytime && c.dueDate) {
      if (c.dueDate < today) {
        if (!n.overdue) {
          for (const m of targets) await sendTo(m, 'overdue', { title: 'Overdue chore', body: `${c.task} was due ${due}.`, tag: `chore-${doc.id}` });
          updates['notified.overdue'] = true;
          updates['notified.dueSoon'] = true;
          updates['notified.recurring'] = true;
        }
      } else if (c.dueDate <= tomorrow) {
        if (c.generated && !n.recurring) {
          for (const m of targets) await sendTo(m, 'recurring', { title: 'Recurring chore is back', body: `${c.task} is due ${due}.`, tag: `chore-${doc.id}` });
          updates['notified.recurring'] = true;
          updates['notified.dueSoon'] = true;
        } else if (!n.dueSoon) {
          for (const m of targets) await sendTo(m, 'dueSoon', { title: `Due ${due}`, body: c.task, tag: `chore-${doc.id}` });
          updates['notified.dueSoon'] = true;
        }
      }
    }

    if (Object.keys(updates).length && !DRY_RUN) await doc.ref.update(updates);
  }
}

const households = await db.collection('households').get();
for (const h of households.docs) {
  try {
    await processHousehold(h);
  } catch (err) {
    console.error(`household ${h.id} failed`, err);
  }
}
console.log(`Checked ${households.size} household(s), sent ${sent} notification(s).`);
process.exit(0);
