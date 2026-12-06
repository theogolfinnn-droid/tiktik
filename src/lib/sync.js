import { waitForPendingWrites } from 'firebase/firestore';
import { db } from '../firebase';

let pendingOps = 0;
let lastSynced = null;
let lastError = null;
const listeners = new Set();

function emit() {
  const state = getSyncState();
  listeners.forEach((fn) => fn(state));
}

export function getSyncState() {
  return { pendingOps, lastSynced, lastError };
}

export function subscribeSync(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function track(promise, onError) {
  pendingOps += 1;
  emit();
  return promise
    .then((v) => {
      lastSynced = new Date();
      return v;
    })
    .catch((err) => {
      lastError = err;
      console.error(err);
      onError?.(err);
    })
    .finally(() => {
      pendingOps -= 1;
      emit();
    });
}

export function trackQueuedFromPreviousSession() {
  if (!db) return;
  track(waitForPendingWrites(db));
}

export function markSynced() {
  lastSynced = new Date();
  emit();
}
