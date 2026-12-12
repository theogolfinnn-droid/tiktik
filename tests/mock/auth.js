const KEY = 'fake-auth';
const USERS = 'fake-auth-users';
let current = JSON.parse(localStorage.getItem(KEY) || 'null');
const listeners = new Set();
const users = () => JSON.parse(localStorage.getItem(USERS) || '{}');
const emit = () => {
  localStorage.setItem(KEY, JSON.stringify(current));
  listeners.forEach((l) => l(current));
};

export const getAuth = () => ({ get currentUser() { return current ? { ...current, getIdToken: async () => 'mock-token' } : null; } });
export function onAuthStateChanged(auth, cb) {
  listeners.add(cb);
  setTimeout(() => cb(current), 10);
  return () => listeners.delete(cb);
}
export async function createUserWithEmailAndPassword(auth, email, password) {
  const all = users();
  if (all[email]) throw Object.assign(new Error('exists'), { code: 'auth/email-already-in-use' });
  const user = { uid: 'u_' + Math.random().toString(36).slice(2, 10), email, displayName: null };
  all[email] = { ...user, password };
  localStorage.setItem(USERS, JSON.stringify(all));
  current = user;
  emit();
  return { user };
}
export async function signInWithEmailAndPassword(auth, email, password) {
  const u = users()[email];
  if (!u || u.password !== password) throw Object.assign(new Error('bad'), { code: 'auth/invalid-credential' });
  const { password: _, ...user } = u;
  current = user;
  emit();
  return { user };
}
export async function updateProfile(user, { displayName }) {
  const all = users();
  all[user.email].displayName = displayName;
  localStorage.setItem(USERS, JSON.stringify(all));
  current = { ...current, displayName };
  localStorage.setItem(KEY, JSON.stringify(current));
}
export async function signOut() {
  current = null;
  emit();
}
export async function sendPasswordResetEmail() {}
