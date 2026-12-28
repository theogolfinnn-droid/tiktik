import { doc, getDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { vapidPublicKey } from '../config';
import { removePushSubscription, savePushSubscription } from '../actions';

export const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isStandalone = () => window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;

export function pushSupport() {
  if (isIOS() && !isStandalone()) return { ok: false, reason: 'On iPhone, add TikTik to your Home Screen first (Share → Add to Home Screen), then open it from there.' };
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window))
    return { ok: false, reason: 'This browser does not support notifications.' };
  return { ok: true };
}

function urlBase64ToUint8Array(base64) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export async function currentSubscription() {
  if (!('serviceWorker' in navigator)) return null;
  const reg = (await navigator.serviceWorker.getRegistration()) || (await Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(() => r(null), 3000))]));
  return reg ? reg.pushManager.getSubscription() : null;
}

async function publicKey() {
  if (vapidPublicKey) return vapidPublicKey;
  const snap = await getDoc(doc(db, 'meta', 'vapid'));
  const key = snap.exists() ? snap.data().publicKey : null;
  if (!key) throw new Error('Reminders are not set up on the server yet. Try again later.');
  return key;
}

const OFF_KEY = 'tiktik-push-off';
const SYNC_KEY = 'tiktik-push-synced';

export async function healPush(uid) {
  try {
    if (!uid || !pushSupport().ok || Notification.permission !== 'granted') return null;
    if (localStorage.getItem(OFF_KEY) === '1') return null;
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    let fresh = false;
    if (!sub) {
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(await publicKey()) });
      fresh = true;
    }
    const mark = `${uid}|${sub.endpoint}|${new Date().toISOString().slice(0, 10)}`;
    if (fresh || localStorage.getItem(SYNC_KEY) !== mark) {
      await savePushSubscription(uid, sub);
      localStorage.setItem(SYNC_KEY, mark);
    }
    return sub;
  } catch {
    return null;
  }
}

export async function enablePush(uid) {
  const key = await publicKey();
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('Notifications were blocked. Allow them in your phone settings for TikTik.');
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(key) });
  }
  await savePushSubscription(uid, sub);
  localStorage.removeItem(OFF_KEY);
  return sub;
}

export async function disablePush(uid) {
  localStorage.setItem(OFF_KEY, '1');
  const sub = await currentSubscription();
  if (!sub) return;
  await removePushSubscription(uid, sub).catch(() => {});
  await sub.unsubscribe();
}
