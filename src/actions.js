import {
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from './firebase';
import { track } from './lib/sync';
import { nextDueDate, parseDateStr } from './lib/dates';
import { MEMBER_COLORS } from './store';

let errorHandler = () => {};
export const setErrorHandler = (fn) => {
  errorHandler = fn;
};

const col = (ctx, name) => collection(db, 'households', ctx.hid, name);
const ref = (ctx, name, id) => doc(db, 'households', ctx.hid, name, id);
const now = () => Timestamp.now();

function log(batch, ctx, action, type, target, extra = {}) {
  batch.set(doc(col(ctx, 'activity')), {
    uid: ctx.uid,
    userName: ctx.userName,
    action,
    type,
    target,
    at: now(),
    ...extra,
  });
}

const commit = (batch) => track(batch.commit(), errorHandler);

export const DEFAULT_STORES = [
  { id: 'supermarket', name: 'Σούπερ μάρκετ', icon: '🛒' },
  { id: 'laiki', name: 'Λαϊκή', icon: '🥕' },
  { id: 'butcher', name: 'Κρεοπωλείο', icon: '🥩' },
  { id: 'pharmacy', name: 'Φαρμακείο', icon: '💊' },
  { id: 'other', name: 'Άλλο', icon: '📦' },
];

export const DEFAULT_NOTIFICATIONS = {
  enabled: true,
  newAssignments: true,
  dueSoon: true,
  overdue: true,
  recurring: true,
  athens: true,
  athensWatch: true,
  plants: true,
  calendar: true,
  bills: true,
};

function cleanItem(v) {
  const q = v.quantity === '' || v.quantity == null ? null : Number(String(v.quantity).replace(',', '.'));
  return {
    product: String(v.product || '').trim(),
    quantity: Number.isFinite(q) && q > 0 ? q : null,
    unit: String(v.unit || '').trim() || null,
    storeId: v.storeId || null,
    notes: String(v.notes || '').trim() || null,
  };
}

const purchaseFields = (ctx, purchased, t) =>
  purchased
    ? { purchased: true, purchasedBy: ctx.uid, purchasedAt: t }
    : { purchased: false, purchasedBy: null, purchasedAt: null };

export function addItem(ctx, v) {
  const b = writeBatch(db);
  const r = doc(col(ctx, 'items'));
  const t = now();
  const data = {
    ...cleanItem(v),
    ...purchaseFields(ctx, !!v.purchased, t),
    addedBy: ctx.uid,
    addedAt: t,
    updatedAt: serverTimestamp(),
  };
  b.set(r, data);
  log(b, ctx, 'added', 'item', data.product, { itemId: r.id });
  if (v.purchased) log(b, ctx, 'purchased', 'item', data.product, { itemId: r.id });
  commit(b);
  return r.id;
}

export function updateItem(ctx, item, v) {
  const b = writeBatch(db);
  const data = cleanItem(v);
  const toggled = !!v.purchased !== !!item.purchased;
  const changes = { ...data, updatedAt: serverTimestamp() };
  if (toggled) Object.assign(changes, purchaseFields(ctx, !!v.purchased, now()));
  b.update(ref(ctx, 'items', item.id), changes);
  log(b, ctx, 'edited', 'item', data.product, { itemId: item.id });
  if (toggled) log(b, ctx, v.purchased ? 'purchased' : 'restored', 'item', data.product, { itemId: item.id });
  commit(b);
}

export function setPurchased(ctx, item, purchased) {
  const b = writeBatch(db);
  b.update(ref(ctx, 'items', item.id), { ...purchaseFields(ctx, purchased, now()), updatedAt: serverTimestamp() });
  log(b, ctx, purchased ? 'purchased' : 'restored', 'item', item.product, { itemId: item.id });
  commit(b);
}

export function deleteItem(ctx, item) {
  const b = writeBatch(db);
  b.delete(ref(ctx, 'items', item.id));
  log(b, ctx, 'deleted', 'item', item.product, { itemId: item.id });
  commit(b);
}

export function addStore(ctx, name, icon, order) {
  const b = writeBatch(db);
  const r = doc(col(ctx, 'stores'));
  b.set(r, { name: name.trim(), icon: icon || '🏪', order, createdAt: now() });
  log(b, ctx, 'added', 'store', name.trim());
  commit(b);
  return r.id;
}

export function updateStore(ctx, store, changes) {
  const b = writeBatch(db);
  b.update(ref(ctx, 'stores', store.id), changes);
  if (changes.name && changes.name !== store.name) {
    log(b, ctx, 'renamed', 'store', changes.name, { details: `from ${store.name}` });
  }
  commit(b);
}

export function reorderStores(ctx, ordered) {
  const b = writeBatch(db);
  ordered.forEach((s, i) => {
    if (s.order !== i) b.update(ref(ctx, 'stores', s.id), { order: i });
  });
  commit(b);
}

export function deleteStore(ctx, store, affectedItems, moveTo) {
  const chunks = [];
  for (let i = 0; i < affectedItems.length; i += 400) chunks.push(affectedItems.slice(i, i + 400));
  chunks.forEach((chunk) => {
    const b = writeBatch(db);
    chunk.forEach((it) => b.update(ref(ctx, 'items', it.id), { storeId: moveTo.id, updatedAt: serverTimestamp() }));
    commit(b);
  });
  const b = writeBatch(db);
  b.delete(ref(ctx, 'stores', store.id));
  log(b, ctx, 'deleted', 'store', store.name, affectedItems.length ? { details: `${affectedItems.length} ${affectedItems.length === 1 ? 'product' : 'products'} moved to ${moveTo.name}` } : {});
  commit(b);
}

function cleanChore(v) {
  const dueDate = v.dueDate || null;
  const frequency = v.frequency || 'once';
  return {
    task: String(v.task || '').trim(),
    assignees: Array.isArray(v.assignees) ? v.assignees : [],
    dueDate,
    frequency,
    notes: String(v.notes || '').trim() || null,
    anchorDay: frequency === 'monthly' && dueDate ? parseDateStr(dueDate).getDate() : null,
  };
}

function completionWrites(b, ctx, chore, t) {
  const changes = { completed: true, completedBy: ctx.uid, completedAt: t, updatedAt: serverTimestamp() };
  if (chore.frequency && chore.frequency !== 'once') {
    const next = nextDueDate(chore.dueDate, chore.frequency, undefined, chore.anchorDay);
    const seriesId = chore.seriesId || chore.id;
    const nextId = `${seriesId}_${next}`;
    changes.nextId = nextId;
    b.set(ref(ctx, 'chores', nextId), {
      task: chore.task,
      assignees: chore.assignees || [],
      dueDate: next,
      frequency: chore.frequency,
      notes: chore.notes || null,
      anchorDay: chore.anchorDay || null,
      seriesId,
      generated: true,
      completed: false,
      completedBy: null,
      completedAt: null,
      createdBy: chore.createdBy || ctx.uid,
      assignedBy: chore.assignedBy || chore.createdBy || ctx.uid,
      createdAt: t,
      notified: { assigned: true },
      updatedAt: serverTimestamp(),
    });
  }
  return changes;
}

function restoreWrites(b, ctx, chore, allChores) {
  if (chore.nextId) {
    const next = allChores.find((c) => c.id === chore.nextId);
    if (!next || !next.completed) b.delete(ref(ctx, 'chores', chore.nextId));
  }
  return { completed: false, completedBy: null, completedAt: null, nextId: null, updatedAt: serverTimestamp() };
}

export function addChore(ctx, v) {
  const b = writeBatch(db);
  const r = doc(col(ctx, 'chores'));
  const t = now();
  const base = {
    ...cleanChore(v),
    seriesId: r.id,
    completed: false,
    completedBy: null,
    completedAt: null,
    createdBy: ctx.uid,
    assignedBy: ctx.uid,
    createdAt: t,
    notified: {},
    updatedAt: serverTimestamp(),
  };
  const data = v.completed ? { ...base, ...completionWrites(b, ctx, { ...base, id: r.id }, t) } : base;
  b.set(r, data);
  log(b, ctx, 'added', 'chore', base.task, { choreId: r.id });
  if (v.completed) log(b, ctx, 'completed', 'chore', base.task, { choreId: r.id });
  commit(b);
}

export function updateChore(ctx, chore, v, allChores) {
  const b = writeBatch(db);
  const data = cleanChore(v);
  const changes = { ...data, updatedAt: serverTimestamp() };
  const sameAssignees = [...(chore.assignees || [])].sort().join() === [...data.assignees].sort().join();
  if (!sameAssignees) {
    changes.assignedBy = ctx.uid;
    changes['notified.assigned'] = false;
  }
  if (data.dueDate !== chore.dueDate) {
    changes['notified.dueSoon'] = false;
    changes['notified.overdue'] = false;
  }
  const toggled = !!v.completed !== !!chore.completed;
  if (toggled) {
    const merged = { ...chore, ...data };
    Object.assign(changes, v.completed ? completionWrites(b, ctx, merged, now()) : restoreWrites(b, ctx, chore, allChores));
  }
  b.update(ref(ctx, 'chores', chore.id), changes);
  log(b, ctx, 'edited', 'chore', data.task, { choreId: chore.id });
  if (toggled) log(b, ctx, v.completed ? 'completed' : 'restored', 'chore', data.task, { choreId: chore.id });
  commit(b);
}

export function completeChore(ctx, chore) {
  const b = writeBatch(db);
  const changes = completionWrites(b, ctx, chore, now());
  b.update(ref(ctx, 'chores', chore.id), changes);
  log(b, ctx, 'completed', 'chore', chore.task, { choreId: chore.id });
  commit(b);
  return changes.nextId || null;
}

export function restoreChore(ctx, chore, allChores) {
  const b = writeBatch(db);
  b.update(ref(ctx, 'chores', chore.id), restoreWrites(b, ctx, chore, allChores));
  log(b, ctx, 'restored', 'chore', chore.task, { choreId: chore.id });
  commit(b);
}

export function deleteChore(ctx, chore) {
  const b = writeBatch(db);
  b.delete(ref(ctx, 'chores', chore.id));
  log(b, ctx, 'deleted', 'chore', chore.task, { choreId: chore.id });
  commit(b);
}

function genCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes, (x) => alphabet[x % alphabet.length]).join('');
}

const timezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Athens';

export async function createHousehold(user, householdName, displayName) {
  const hRef = doc(collection(db, 'households'));
  const code = genCode();
  const t = now();
  await setDoc(hRef, {
    name: householdName.trim() || 'Our home',
    members: [user.uid],
    memberInfo: { [user.uid]: { name: displayName, color: MEMBER_COLORS[0] } },
    inviteCode: code,
    timezone: timezone(),
    createdBy: user.uid,
    createdAt: t,
  });
  const b = writeBatch(db);
  DEFAULT_STORES.forEach((s, i) =>
    b.set(doc(db, 'households', hRef.id, 'stores', s.id), { name: s.name, icon: s.icon, order: i, createdAt: t })
  );
  DEFAULT_TOGETHER.forEach((c, i) =>
    b.set(doc(db, 'households', hRef.id, 'togetherCategories', c.id), { name: c.name, icon: c.icon, order: i, createdAt: t })
  );
  b.set(doc(db, 'invites', code), { householdId: hRef.id, createdBy: user.uid, createdAt: t });
  await b.commit();
  await setDoc(
    doc(db, 'users', user.uid),
    { householdId: hRef.id, displayName, email: user.email, notifications: DEFAULT_NOTIFICATIONS },
    { merge: true }
  );
}

export async function joinHousehold(user, code, displayName) {
  const clean = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const inv = await getDoc(doc(db, 'invites', clean));
  if (!inv.exists()) throw new Error('That invite code was not found. Check it and try again.');
  const hid = inv.data().householdId;
  try {
    await updateDoc(doc(db, 'households', hid), {
      members: arrayUnion(user.uid),
      [`memberInfo.${user.uid}`]: { name: displayName, color: MEMBER_COLORS[1] },
    });
  } catch (e) {
    if (e.code === 'permission-denied') throw new Error('This household already has two members.');
    throw e;
  }
  await setDoc(
    doc(db, 'users', user.uid),
    { householdId: hid, displayName, email: user.email, notifications: DEFAULT_NOTIFICATIONS },
    { merge: true }
  );
  try {
    sessionStorage.removeItem('tiktik-join');
    history.replaceState(null, '', window.location.pathname + window.location.hash);
  } catch {}
  const b = writeBatch(db);
  log(b, { hid, uid: user.uid, userName: displayName }, 'joined', 'household', 'the household');
  commit(b);
}

export function updateMemberInfo(ctx, info) {
  track(updateDoc(doc(db, 'households', ctx.hid), { [`memberInfo.${ctx.uid}`]: info }), errorHandler);
  track(setDoc(doc(db, 'users', ctx.uid), { displayName: info.name }, { merge: true }), errorHandler);
}

export function updateHouseholdName(ctx, name) {
  track(updateDoc(doc(db, 'households', ctx.hid), { name: name.trim() }), errorHandler);
}

export function saveAthensWatch(uid, list) {
  track(setDoc(doc(db, 'users', uid), { athensWatch: list }, { merge: true }), errorHandler);
}

export function updateNotificationPrefs(uid, prefs) {
  track(setDoc(doc(db, 'users', uid), { notifications: prefs }, { merge: true }), errorHandler);
}

async function endpointId(endpoint) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('').slice(0, 40);
}

export async function savePushSubscription(uid, sub) {
  const json = sub.toJSON();
  const id = await endpointId(json.endpoint);
  await setDoc(doc(db, 'users', uid, 'pushSubscriptions', id), {
    endpoint: json.endpoint,
    keys: json.keys,
    userAgent: navigator.userAgent,
    createdAt: now(),
  });
}

export async function removePushSubscription(uid, sub) {
  const id = await endpointId(sub.endpoint);
  await deleteDoc(doc(db, 'users', uid, 'pushSubscriptions', id));
}

const userCol = (uid, name) => collection(db, 'users', uid, name);

export function addTodo(uid, v) {
  const r = doc(userCol(uid, 'todos'));
  track(
    setDoc(r, {
      title: String(v.title || '').trim(),
      notes: String(v.notes || '').trim() || null,
      dueDate: v.dueDate || null,
      done: false,
      doneAt: null,
      createdAt: now(),
    }),
    errorHandler
  );
  return r.id;
}

export function updateTodo(uid, todo, changes, ctx) {
  const c = { ...changes };
  if ('title' in c) c.title = String(c.title).trim();
  if ('notes' in c) c.notes = String(c.notes || '').trim() || null;
  if ('dueDate' in c) c.dueDate = c.dueDate || null;
  if ('done' in c) c.doneAt = c.done ? now() : null;
  if ('shared' in c) c.shared = !!c.shared;
  track(updateDoc(doc(db, 'users', uid, 'todos', todo.id), c), errorHandler);
  if (ctx && (todo.shared || c.shared)) syncTodoEvent(ctx, { ...todo, ...c });
}

export function deleteTodos(uid, todos, ctx) {
  const b = writeBatch(db);
  todos.forEach((t) => {
    b.delete(doc(db, 'users', uid, 'todos', t.id));
    if (ctx && t.shared) b.delete(ref(ctx, 'events', `todo_${ctx.uid}_${t.id}`));
  });
  track(b.commit(), errorHandler);
}

function syncTodoEvent(ctx, t) {
  const r = ref(ctx, 'events', `todo_${ctx.uid}_${t.id}`);
  if (!t.shared || !t.dueDate || t.done) return track(deleteDoc(r), errorHandler);
  track(
    setDoc(r, {
      title: t.title,
      kind: 'other',
      icon: '☑️',
      color: '#475569',
      date: t.dueDate,
      endDate: null,
      allDay: true,
      time: null,
      endTime: null,
      repeat: 'none',
      until: null,
      reminders: [],
      notify: 'both',
      private: false,
      countYears: false,
      location: null,
      link: null,
      notes: t.notes || null,
      auto: 'todo',
      createdBy: ctx.uid,
      createdAt: now(),
      sent: {},
    }),
    errorHandler
  );
}

export const DEFAULT_TOGETHER = [
  { id: 'trips', name: 'Ταξίδια', icon: '✈️' },
  { id: 'movies', name: 'Ταινίες', icon: '🎬' },
  { id: 'theatre', name: 'Θέατρο', icon: '🎭' },
  { id: 'food', name: 'Εστιατόρια', icon: '🍽️' },
  { id: 'concerts', name: 'Συναυλίες', icon: '🎵' },
  { id: 'outings', name: 'Εκδρομές', icon: '🥾' },
];

export function seedTogether(ctx) {
  const b = writeBatch(db);
  DEFAULT_TOGETHER.forEach((c, i) => b.set(ref(ctx, 'togetherCategories', c.id), { name: c.name, icon: c.icon, order: i, createdAt: now() }));
  commit(b);
}

export function addTogetherCategory(ctx, name, icon, order) {
  const b = writeBatch(db);
  const r = doc(col(ctx, 'togetherCategories'));
  b.set(r, { name: name.trim(), icon: icon || '⭐', order, createdAt: now() });
  log(b, ctx, 'added', 'category', name.trim());
  commit(b);
  return r.id;
}

export function updateTogetherCategory(ctx, cat, changes) {
  const b = writeBatch(db);
  b.update(ref(ctx, 'togetherCategories', cat.id), changes);
  if (changes.name && changes.name !== cat.name) log(b, ctx, 'renamed', 'category', changes.name, { details: `from ${cat.name}` });
  commit(b);
}

export function deleteTogetherCategory(ctx, cat, items) {
  const b = writeBatch(db);
  items.slice(0, 450).forEach((it) => b.delete(ref(ctx, 'togetherItems', it.id)));
  b.delete(ref(ctx, 'togetherCategories', cat.id));
  log(b, ctx, 'deleted', 'category', cat.name, items.length ? { details: `with ${items.length} ${items.length === 1 ? 'idea' : 'ideas'}` } : {});
  commit(b);
}

function cleanIdea(v) {
  return {
    title: String(v.title || '').trim(),
    categoryId: v.categoryId || null,
    notes: String(v.notes || '').trim() || null,
    link: String(v.link || '').trim() || null,
    date: v.date || null,
  };
}

export function addIdea(ctx, v) {
  const b = writeBatch(db);
  const r = doc(col(ctx, 'togetherItems'));
  const data = { ...cleanIdea(v), done: false, doneAt: null, doneBy: null, addedBy: ctx.uid, addedAt: now() };
  b.set(r, data);
  log(b, ctx, 'added', 'idea', data.title);
  commit(b);
  return r.id;
}

export function updateIdea(ctx, idea, v) {
  const b = writeBatch(db);
  const data = cleanIdea(v);
  const changes = { ...data };
  const toggled = 'done' in v && !!v.done !== !!idea.done;
  if (toggled) Object.assign(changes, v.done ? { done: true, doneAt: now(), doneBy: ctx.uid } : { done: false, doneAt: null, doneBy: null });
  b.update(ref(ctx, 'togetherItems', idea.id), changes);
  log(b, ctx, toggled ? (v.done ? 'did' : 'restored') : 'edited', 'idea', data.title);
  commit(b);
}

export function setIdeaDone(ctx, idea, done) {
  const b = writeBatch(db);
  b.update(ref(ctx, 'togetherItems', idea.id), done ? { done: true, doneAt: now(), doneBy: ctx.uid } : { done: false, doneAt: null, doneBy: null });
  log(b, ctx, done ? 'did' : 'restored', 'idea', idea.title);
  commit(b);
}

export function deleteIdea(ctx, idea) {
  const b = writeBatch(db);
  b.delete(ref(ctx, 'togetherItems', idea.id));
  log(b, ctx, 'deleted', 'idea', idea.title);
  commit(b);
}

export const FAVORITE_KINDS = [
  { id: 'restaurant', label: 'Εστιατόρια', icon: '🍽️' },
  { id: 'cafe', label: 'Καφέ', icon: '☕' },
  { id: 'bar', label: 'Μπαρ', icon: '🍸' },
  { id: 'sweets', label: 'Γλυκά', icon: '🍰' },
  { id: 'place', label: 'Μέρη', icon: '📍' },
  { id: 'other', label: 'Άλλα', icon: '⭐' },
];

export const favKinds = (f) => (Array.isArray(f.kinds) && f.kinds.length ? f.kinds : f.kind ? [f.kind] : ['other']);

function cleanFavorite(v) {
  const kinds = Array.isArray(v.kinds) && v.kinds.length ? [...new Set(v.kinds)] : [v.kind || 'restaurant'];
  return {
    name: String(v.name || '').trim(),
    kinds,
    kind: kinds[0],
    area: String(v.area || '').trim() || null,
    cuisine: String(v.cuisine || '').trim() || null,
    notes: String(v.notes || '').trim() || null,
    link: String(v.link || '').trim() || null,
  };
}

export function addFavorite(ctx, v) {
  const b = writeBatch(db);
  const r = doc(col(ctx, 'favorites'));
  const data = { ...cleanFavorite(v), addedBy: ctx.uid, addedAt: now() };
  b.set(r, data);
  log(b, ctx, 'added', 'favorite', data.name);
  commit(b);
  return r.id;
}

export function updateFavorite(ctx, fav, v) {
  const b = writeBatch(db);
  const data = cleanFavorite(v);
  b.update(ref(ctx, 'favorites', fav.id), data);
  log(b, ctx, 'edited', 'favorite', data.name);
  commit(b);
}

export function deleteFavorite(ctx, fav) {
  const b = writeBatch(db);
  b.delete(ref(ctx, 'favorites', fav.id));
  log(b, ctx, 'deleted', 'favorite', fav.name);
  commit(b);
}

export function addDebt(ctx, v) {
  const b = writeBatch(db);
  const r = doc(col(ctx, 'debts'));
  const amount = Math.round(Number(String(v.amount).replace(',', '.')) * 100) / 100;
  const data = { reason: String(v.reason || '').trim() || 'Χρωστούμενο', amount, from: v.from, to: v.to, settled: false, settledAt: null, settledBy: null, addedBy: ctx.uid, addedAt: now() };
  b.set(r, data);
  log(b, ctx, 'added', 'debt', `${data.reason} (€${amount.toFixed(2)})`);
  commit(b);
}

export function updateDebt(ctx, debt, v) {
  const b = writeBatch(db);
  const amount = Math.round(Number(String(v.amount).replace(',', '.')) * 100) / 100;
  b.update(ref(ctx, 'debts', debt.id), { reason: String(v.reason || '').trim() || debt.reason, amount, from: v.from, to: v.to });
  log(b, ctx, 'edited', 'debt', `${v.reason} (€${amount.toFixed(2)})`);
  commit(b);
}

export function setDebtsSettled(ctx, debts, settled) {
  const b = writeBatch(db);
  const t = now();
  debts.forEach((d) => b.update(ref(ctx, 'debts', d.id), settled ? { settled: true, settledAt: t, settledBy: ctx.uid } : { settled: false, settledAt: null, settledBy: null }));
  log(b, ctx, settled ? 'settled' : 'restored', 'debt', debts.length === 1 ? `${debts[0].reason} (€${debts[0].amount.toFixed(2)})` : `${debts.length} debts`);
  commit(b);
}

export function deleteDebt(ctx, debt) {
  const b = writeBatch(db);
  b.delete(ref(ctx, 'debts', debt.id));
  log(b, ctx, 'deleted', 'debt', `${debt.reason} (€${debt.amount.toFixed(2)})`);
  commit(b);
}

function cleanRecipe(v) {
  return {
    name: String(v.name || '').trim(),
    ingredients: (v.ingredients || []).filter((i) => i.product),
    servings: Number(v.servings) > 0 ? Number(v.servings) : null,
    notes: String(v.notes || '').trim() || null,
    link: String(v.link || '').trim() || null,
  };
}

export function addRecipe(ctx, v) {
  const b = writeBatch(db);
  const r = doc(col(ctx, 'recipes'));
  const data = { ...cleanRecipe(v), addedBy: ctx.uid, addedAt: now() };
  b.set(r, data);
  log(b, ctx, 'added', 'recipe', data.name);
  commit(b);
  return r.id;
}

export function updateRecipe(ctx, recipe, v) {
  const b = writeBatch(db);
  const data = cleanRecipe(v);
  b.update(ref(ctx, 'recipes', recipe.id), data);
  log(b, ctx, 'edited', 'recipe', data.name);
  commit(b);
}

export function deleteRecipe(ctx, recipe) {
  const b = writeBatch(db);
  b.delete(ref(ctx, 'recipes', recipe.id));
  log(b, ctx, 'deleted', 'recipe', recipe.name);
  commit(b);
}

export function saveSchedule(ctx, patch) {
  track(setDoc(ref(ctx, 'schedules', ctx.uid), { ...patch, updatedAt: now() }, { merge: true }), errorHandler);
}

export function setMeal(ctx, date, slot, meal) {
  track(setDoc(ref(ctx, 'mealPlan', date), { [slot]: meal || null, date }, { merge: true }), errorHandler);
}

export function addIngredientsToShopping(ctx, ingredients, label) {
  const b = writeBatch(db);
  const t = now();
  ingredients.slice(0, 400).forEach((i) => {
    b.set(doc(col(ctx, 'items')), {
      product: i.product,
      quantity: i.quantity ?? null,
      unit: i.unit || null,
      storeId: i.storeId || null,
      notes: i.notes || null,
      purchased: false,
      purchasedBy: null,
      purchasedAt: null,
      addedBy: ctx.uid,
      addedAt: t,
      updatedAt: serverTimestamp(),
    });
  });
  log(b, ctx, 'added', 'item', `${ingredients.length} ${ingredients.length === 1 ? 'ingredient' : 'ingredients'}`, { details: label });
  commit(b);
}

export function addFavoriteKind(ctx, label, icon, order) {
  const b = writeBatch(db);
  const r = doc(col(ctx, 'favoriteKinds'));
  b.set(r, { label: label.trim(), icon: icon || '⭐', order, createdAt: now() });
  log(b, ctx, 'added', 'category', label.trim());
  commit(b);
  return r.id;
}

export function updateFavoriteKind(ctx, kind, patch) {
  track(updateDoc(ref(ctx, 'favoriteKinds', kind.id), patch), errorHandler);
}

export function deleteFavoriteKind(ctx, kind) {
  const b = writeBatch(db);
  b.delete(ref(ctx, 'favoriteKinds', kind.id));
  log(b, ctx, 'deleted', 'category', kind.label);
  commit(b);
}

export function addNote(uid, v) {
  const r = doc(userCol(uid, 'notes'));
  const t = now();
  track(setDoc(r, { title: String(v.title || '').trim(), body: String(v.body || ''), pinned: false, createdAt: t, updatedAt: t }), errorHandler);
  return r.id;
}

export function updateNote(uid, note, changes) {
  track(updateDoc(doc(db, 'users', uid, 'notes', note.id), { ...changes, updatedAt: now() }), errorHandler);
}

export function deleteNote(uid, note) {
  track(deleteDoc(doc(db, 'users', uid, 'notes', note.id)), errorHandler);
}

export function seedPlants(ctx, plants) {
  const b = writeBatch(db);
  plants.forEach((p, i) => {
    const { id, ...rest } = p;
    b.set(ref(ctx, 'plants', id), { ...rest, order: i, lastWatered: null, addedAt: now() }, { merge: true });
  });
  b.update(doc(db, 'households', ctx.hid), { plantsSeeded: true });
  commit(b);
}

export function addPlant(ctx, v, order) {
  const r = doc(col(ctx, 'plants'));
  const b = writeBatch(db);
  b.set(r, { ...v, order, lastWatered: v.lastWatered || null, addedAt: now() });
  log(b, ctx, 'added', 'plant', v.name);
  commit(b);
  return r.id;
}

export function updatePlant(ctx, plant, patch) {
  track(updateDoc(ref(ctx, 'plants', plant.id), patch), errorHandler);
}

export function deletePlant(ctx, plant) {
  const b = writeBatch(db);
  b.delete(ref(ctx, 'plants', plant.id));
  log(b, ctx, 'deleted', 'plant', plant.name);
  commit(b);
}

export function waterPlant(ctx, plant, date) {
  const b = writeBatch(db);
  const history = [{ date, by: ctx.uid }, ...(plant.history || []).filter((h) => h.date !== date)].sort((a, c) => c.date.localeCompare(a.date)).slice(0, 40);
  const latest = history[0];
  b.update(ref(ctx, 'plants', plant.id), { lastWatered: latest.date, lastBy: latest.by, history, snoozeUntil: null });
  log(b, ctx, 'watered', 'plant', plant.name);
  commit(b);
}

export function unwaterPlant(ctx, plant, date) {
  const history = (plant.history || []).filter((h) => h.date !== date);
  track(updateDoc(ref(ctx, 'plants', plant.id), { history, lastWatered: history[0]?.date || null, lastBy: history[0]?.by || null }), errorHandler);
}

const evRef = (ctx, ev) => (ev.private ? doc(db, 'users', ctx.uid, 'events', ev.id) : ref(ctx, 'events', ev.id));

function cleanEvent(v) {
  const reminders = [...new Set((v.reminders || []).map(Number).filter((n) => Number.isFinite(n)))].sort((a, b) => a - b);
  return {
    title: String(v.title || '').trim(),
    kind: v.kind || 'event',
    date: v.date,
    endDate: v.endDate && v.endDate > v.date ? v.endDate : null,
    allDay: !!v.allDay,
    time: v.allDay ? null : v.time || '09:00',
    endTime: v.allDay ? null : v.endTime || null,
    repeat: v.repeat || 'none',
    until: v.repeat && v.repeat !== 'none' && v.until ? v.until : null,
    reminders,
    notify: v.private ? 'me' : v.notify || 'both',
    private: !!v.private,
    countYears: !!v.countYears,
    icon: v.icon || null,
    color: v.color || null,
    link: v.link || null,
    location: String(v.location || '').trim() || null,
    notes: String(v.notes || '').trim() || null,
  };
}

export function addEvent(ctx, v) {
  const data = { ...cleanEvent(v), createdBy: ctx.uid, createdAt: now(), sent: {} };
  if (data.private) {
    const r = doc(userCol(ctx.uid, 'events'));
    track(setDoc(r, data), errorHandler);
    return { id: r.id, private: true };
  }
  const b = writeBatch(db);
  const r = doc(col(ctx, 'events'));
  b.set(r, data);
  log(b, ctx, 'added', 'event', data.title);
  commit(b);
  return { id: r.id, private: false };
}

const evCol = (ctx, ev) => (ev.private ? userCol(ctx.uid, 'events') : col(ctx, 'events'));

export function addEventFile(ctx, ev, f) {
  track(setDoc(doc(evCol(ctx, ev)), { attachmentOf: ev.id, name: f.name || null, mime: f.mime, data: f.data, thumb: f.thumb || null, createdBy: ctx.uid, createdAt: now() }), errorHandler);
}

export function deleteEventFile(ctx, f) {
  track(deleteDoc(f.private ? doc(db, 'users', ctx.uid, 'events', f.id) : ref(ctx, 'events', f.id)), errorHandler);
}

export function updateEvent(ctx, ev, v, files = []) {
  const data = cleanEvent(v);
  if (!!ev.private !== data.private) {
    deleteEvent(ctx, ev, true, files);
    const moved = addEvent(ctx, v);
    files.forEach((f) => addEventFile(ctx, moved, f));
    return moved;
  }
  track(updateDoc(evRef(ctx, ev), { ...data, sent: {} }), errorHandler);
  return ev;
}

export function skipEventDate(ctx, ev, date) {
  track(updateDoc(evRef(ctx, ev), { skip: arrayUnion(date) }), errorHandler);
}

export function deleteEvent(ctx, ev, silent, files = []) {
  files.forEach((f) => deleteEventFile(ctx, f));
  if (ev.private) return track(deleteDoc(evRef(ctx, ev)), errorHandler);
  const b = writeBatch(db);
  b.delete(evRef(ctx, ev));
  if (!silent) log(b, ctx, 'deleted', 'event', ev.title);
  commit(b);
}

export function addTrip(ctx, v, items = []) {
  const b = writeBatch(db);
  const r = doc(col(ctx, 'trips'));
  const data = { name: v.name.trim(), emoji: v.emoji || '✈️', from: v.from || null, to: v.to || null, notes: v.notes || null, createdBy: ctx.uid, createdAt: now() };
  b.set(r, data);
  items.forEach((it, i) => b.set(doc(col(ctx, 'tripItems')), { ...it, tripId: r.id, order: i, createdBy: ctx.uid, createdAt: now() }));
  log(b, ctx, 'added', 'trip', data.name);
  commit(b);
  return r.id;
}

export function updateTrip(ctx, trip, patch) {
  track(updateDoc(ref(ctx, 'trips', trip.id), patch), errorHandler);
}

export function deleteTrip(ctx, trip, items) {
  const b = writeBatch(db);
  b.delete(ref(ctx, 'trips', trip.id));
  items.forEach((it) => b.delete(ref(ctx, 'tripItems', it.id)));
  log(b, ctx, 'deleted', 'trip', trip.name);
  commit(b);
}

export function addTripItem(ctx, tripId, kind, v) {
  const r = doc(col(ctx, 'tripItems'));
  track(setDoc(r, { ...v, tripId, kind, createdBy: ctx.uid, createdAt: now() }), errorHandler);
  return r.id;
}

export function addTripItems(ctx, tripId, kind, list) {
  const b = writeBatch(db);
  list.forEach((v) => b.set(doc(col(ctx, 'tripItems')), { ...v, tripId, kind, createdBy: ctx.uid, createdAt: now() }));
  commit(b);
}

export function updateTripItem(ctx, item, patch) {
  track(updateDoc(ref(ctx, 'tripItems', item.id), patch), errorHandler);
}

export function deleteTripItem(ctx, item) {
  track(deleteDoc(ref(ctx, 'tripItems', item.id)), errorHandler);
}

const money = (n) => Math.round(Number(String(n ?? '').replace(',', '.')) * 100) / 100 || 0;

export function addBill(ctx, v) {
  const b = writeBatch(db);
  const data = { ...cleanBill(v), paid: false, createdBy: ctx.uid, createdAt: now() };
  b.set(doc(col(ctx, 'bills')), data);
  log(b, ctx, 'added', 'bill', data.name);
  commit(b);
}

function cleanBill(v) {
  return {
    name: String(v.name || '').trim(),
    category: v.category || 'other',
    amount: money(v.amount),
    due: v.due || null,
    repeat: v.repeat || 'none',
    split: v.split || 'half',
    shares: v.shares || null,
    showBefore: v.showBefore == null || v.showBefore === '' ? null : Number(v.showBefore),
    notes: String(v.notes || '').trim() || null,
  };
}

export function updateBill(ctx, bill, v) {
  track(updateDoc(ref(ctx, 'bills', bill.id), cleanBill(v)), errorHandler);
}

export function deleteBill(ctx, bill) {
  const b = writeBatch(db);
  b.delete(ref(ctx, 'bills', bill.id));
  log(b, ctx, 'deleted', 'bill', bill.name);
  commit(b);
}

const REPEAT_MONTHS = { monthly: 1, '2m': 2, '3m': 3, '6m': 6, yearly: 12 };
export function nextBillDue(due, repeat) {
  const n = REPEAT_MONTHS[repeat];
  if (!due || !n) return null;
  const [y, m, d] = due.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  t.setUTCDate(Math.min(d, last));
  return t.toISOString().slice(0, 10);
}

export function billShares(bill, members) {
  const ids = members.map((m) => m.uid);
  if (bill.split === 'payer') return null;
  if (bill.split === 'custom' && bill.shares) return bill.shares;
  return Object.fromEntries(ids.map((id) => [id, 100 / ids.length]));
}

export function payBill(ctx, bill, { paidBy, date, amount, members, label }) {
  const b = writeBatch(db);
  const amt = money(amount ?? bill.amount);
  const patch = { paid: true, paidBy, paidDate: date, amount: amt, paidAt: now() };
  const shares = billShares(bill, members);
  if (shares) {
    for (const m of members) {
      if (m.uid === paidBy) continue;
      const part = Math.round(((amt * (shares[m.uid] || 0)) / 100) * 100) / 100;
      if (part > 0) {
        const dr = doc(col(ctx, 'debts'));
        b.set(dr, { reason: label, amount: part, from: m.uid, to: paidBy, settled: false, settledAt: null, settledBy: null, addedBy: ctx.uid, addedAt: now(), billId: bill.id });
        patch.debtIds = [...(patch.debtIds || []), dr.id];
      }
    }
  }
  b.update(ref(ctx, 'bills', bill.id), patch);
  const next = nextBillDue(bill.due, bill.repeat);
  if (next) b.set(doc(col(ctx, 'bills')), { ...cleanBill(bill), due: next, paid: false, createdBy: ctx.uid, createdAt: now(), prevId: bill.id });
  log(b, ctx, 'paid', 'bill', `${bill.name} (€${amt.toFixed(2)})`);
  commit(b);
}

export function unpayBill(ctx, bill, nextBill) {
  const b = writeBatch(db);
  b.update(ref(ctx, 'bills', bill.id), { paid: false, paidBy: null, paidDate: null, paidAt: null, debtIds: [] });
  (bill.debtIds || []).forEach((id) => b.delete(ref(ctx, 'debts', id)));
  if (nextBill) b.delete(ref(ctx, 'bills', nextBill.id));
  commit(b);
}

export function addWatch(ctx, v) {
  const b = writeBatch(db);
  const data = { title: v.title.trim(), type: v.type || 'movie', platform: v.platform || null, status: v.status || 'want', season: v.type === 'series' ? 1 : null, episode: v.type === 'series' ? 0 : null, notes: v.notes || null, link: v.link || null, addedBy: ctx.uid, addedAt: now() };
  b.set(doc(col(ctx, 'watch')), data);
  log(b, ctx, 'added', 'watch', data.title);
  commit(b);
}

export function updateWatch(ctx, w, patch) {
  track(updateDoc(ref(ctx, 'watch', w.id), patch), errorHandler);
}

export function deleteWatch(ctx, w) {
  track(deleteDoc(ref(ctx, 'watch', w.id)), errorHandler);
}

export function saveEventKinds(ctx, list) {
  track(updateDoc(doc(db, 'households', ctx.hid), { eventKinds: list }), errorHandler);
}

export function syncPrepEvents(ctx, date, slot, dishes, recipeMap, prepSteps, prepWhen) {
  const b = writeBatch(db);
  let n = 0;
  for (const dish of dishes) {
    const r = dish.recipeId && recipeMap[dish.recipeId];
    if (!r) continue;
    for (const step of prepSteps(r.notes)) {
      if (n >= 8) break;
      const when = prepWhen(date, slot, step);
      const short = step.text.length > 70 ? `${step.text.slice(0, 67)}…` : step.text;
      b.set(ref(ctx, 'events', `prep_${date}_${slot}_${n}`), {
        title: `${r.name}: ${short}`,
        kind: 'other',
        icon: '⏰',
        color: '#d97706',
        date: when.date,
        endDate: null,
        allDay: false,
        time: when.time,
        endTime: null,
        repeat: 'none',
        until: null,
        reminders: [0],
        notify: 'both',
        private: false,
        countYears: false,
        location: null,
        link: null,
        notes: `${slot === 'dinner' ? 'Για το βραδινό' : 'Για το μεσημεριανό'} της ${date.slice(8, 10)}/${date.slice(5, 7)}`,
        auto: 'prep',
        createdBy: ctx.uid,
        createdAt: now(),
        sent: {},
      });
      n += 1;
    }
  }
  for (let i = n; i < 8; i++) b.delete(ref(ctx, 'events', `prep_${date}_${slot}_${i}`));
  commit(b);
}
