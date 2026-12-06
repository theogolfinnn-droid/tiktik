const KEY = 'fake-firestore';

export class Timestamp {
  constructor(seconds, nanoseconds = 0) {
    this.seconds = seconds;
    this.nanoseconds = nanoseconds;
  }
  static now() {
    return Timestamp.fromMillis(Date.now());
  }
  static fromDate(d) {
    return Timestamp.fromMillis(d.getTime());
  }
  static fromMillis(ms) {
    return new Timestamp(Math.floor(ms / 1000), (ms % 1000) * 1e6);
  }
  toMillis() {
    return this.seconds * 1000 + Math.floor(this.nanoseconds / 1e6);
  }
  toDate() {
    return new Date(this.toMillis());
  }
}

const SERVER_TS = { __sentinel: 'serverTimestamp' };
export const serverTimestamp = () => SERVER_TS;
export const deleteField = () => ({ __sentinel: 'delete' });
export const arrayUnion = (...values) => ({ __sentinel: 'arrayUnion', values });

function load() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}', (k, v) => (v && typeof v === 'object' && '__ts' in v ? Timestamp.fromMillis(v.__ts) : v));
  } catch {
    return {};
  }
}
let store = load();
const save = () => localStorage.setItem(KEY, JSON.stringify(store, (k, v) => (v instanceof Timestamp || (v && typeof v === 'object' && 'seconds' in v && 'nanoseconds' in v) ? { __ts: v.seconds * 1000 + Math.floor(v.nanoseconds / 1e6) } : v)));

window.addEventListener('storage', (e) => {
  if (e.key === KEY) {
    store = load();
    notify();
  }
});

const listeners = new Set();
function notify() {
  queueMicrotask(() => listeners.forEach((l) => l()));
}

const autoId = () => Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 12);

export function initializeFirestore() {
  return { type: 'db' };
}
export const persistentLocalCache = () => ({});
export const persistentMultipleTabManager = () => ({});
export const getFirestore = () => ({ type: 'db' });

const join = (base, segs) => [base, ...segs].filter(Boolean).join('/');

export function collection(parent, ...segs) {
  const base = parent?.type === 'db' ? '' : parent.path;
  return { type: 'col', path: join(base, segs) };
}

export function doc(parent, ...segs) {
  if (parent.type === 'col' && segs.length === 0) {
    const id = autoId();
    return { type: 'doc', path: `${parent.path}/${id}`, id };
  }
  const base = parent?.type === 'db' ? '' : parent.path;
  const path = join(base, segs);
  return { type: 'doc', path, id: path.split('/').pop() };
}

export const orderBy = (field, dir = 'asc') => ({ kind: 'orderBy', field, dir });
export const limit = (n) => ({ kind: 'limit', n });
export const where = (field, op, value) => ({ kind: 'where', field, op, value });
export const query = (col, ...constraints) => ({ type: 'query', path: col.path, constraints });

const cmp = (a, b) => {
  const va = a instanceof Timestamp ? a.toMillis() : a;
  const vb = b instanceof Timestamp ? b.toMillis() : b;
  return va < vb ? -1 : va > vb ? 1 : 0;
};

function runQuery(q) {
  const prefix = q.path + '/';
  let docs = Object.keys(store)
    .filter((p) => p.startsWith(prefix) && !p.slice(prefix.length).includes('/'))
    .map((p) => ({ id: p.slice(prefix.length), data: store[p] }));
  for (const c of q.constraints || []) {
    if (c.kind === 'where' && c.op === '==') docs = docs.filter((d) => d.data[c.field] === c.value);
    if (c.kind === 'orderBy') docs.sort((a, b) => cmp(a.data[c.field], b.data[c.field]) * (c.dir === 'desc' ? -1 : 1));
    if (c.kind === 'limit') docs = docs.slice(0, c.n);
  }
  return docs;
}

const meta = { fromCache: false, hasPendingWrites: false };
const clone = (v) => (v == null ? v : JSON.parse(JSON.stringify(v), (k, x) => (x && typeof x === 'object' && 'seconds' in x && 'nanoseconds' in x ? new Timestamp(x.seconds, x.nanoseconds) : x)));

function docSnap(ref) {
  const data = store[ref.path];
  return { id: ref.id, ref, exists: () => data !== undefined, data: () => clone(data), metadata: meta };
}

export function onSnapshot(ref, a, b, c) {
  const [next, error] = typeof a === 'function' ? [a, b] : [b, c];
  const fire = () => {
    try {
      if (ref.type === 'doc') next(docSnap(ref));
      else {
        const docs = runQuery(ref.type === 'query' ? ref : { path: ref.path }).map((d) => ({ id: d.id, data: () => clone(d.data), metadata: meta }));
        next({ docs, size: docs.length, empty: !docs.length, metadata: meta });
      }
    } catch (e) {
      error?.(e);
    }
  };
  listeners.add(fire);
  queueMicrotask(fire);
  return () => listeners.delete(fire);
}

function resolveValue(v, prev) {
  if (v === SERVER_TS || v?.__sentinel === 'serverTimestamp') return Timestamp.now();
  if (v?.__sentinel === 'arrayUnion') {
    const arr = Array.isArray(prev) ? [...prev] : [];
    for (const x of v.values) if (!arr.includes(x)) arr.push(x);
    return arr;
  }
  return v;
}

function applySet(path, data, opts) {
  const base = opts?.merge ? { ...(store[path] || {}) } : {};
  for (const [k, v] of Object.entries(data)) {
    if (v?.__sentinel === 'delete') delete base[k];
    else base[k] = resolveValue(v, base[k]);
  }
  store[path] = base;
}

function applyUpdate(path, changes) {
  if (!store[path]) throw Object.assign(new Error(`No document to update: ${path}`), { code: 'not-found' });
  const d = { ...store[path] };
  for (const [k, v] of Object.entries(changes)) {
    const parts = k.split('.');
    let o = d;
    for (const p of parts.slice(0, -1)) {
      o[p] = { ...(o[p] || {}) };
      o = o[p];
    }
    const last = parts[parts.length - 1];
    if (v?.__sentinel === 'delete') delete o[last];
    else o[last] = resolveValue(v, o[last]);
  }
  store[path] = d;
}

const commitOps = (ops) => {
  for (const op of ops) {
    if (op.t === 'set') applySet(op.ref.path, op.data, op.opts);
    if (op.t === 'update') applyUpdate(op.ref.path, op.data);
    if (op.t === 'delete') delete store[op.ref.path];
  }
  save();
  notify();
  return new Promise((r) => setTimeout(r, 30));
};

export function writeBatch() {
  const ops = [];
  return {
    set: (ref, data, opts) => ops.push({ t: 'set', ref, data, opts }),
    update: (ref, data) => ops.push({ t: 'update', ref, data }),
    delete: (ref) => ops.push({ t: 'delete', ref }),
    commit: () => {
      try {
        return commitOps(ops);
      } catch (e) {
        return Promise.reject(e);
      }
    },
  };
}

export const setDoc = (ref, data, opts) => commitOps([{ t: 'set', ref, data, opts }]);
export const updateDoc = (ref, data) => {
  try {
    return commitOps([{ t: 'update', ref, data }]);
  } catch (e) {
    return Promise.reject(e);
  }
};
export const deleteDoc = (ref) => commitOps([{ t: 'delete', ref }]);
export const getDoc = async (ref) => docSnap(ref);
export const waitForPendingWrites = () => Promise.resolve();
