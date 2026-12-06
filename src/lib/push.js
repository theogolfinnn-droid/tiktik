import { vapidPublicKey } from '../config';
import { removePushSubscription, savePushSubscription } from '../actions';

export const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isStandalone = () => window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;

export function pushSupport() {
  if (!vapidPublicKey) return { ok: false, reason: 'Push reminders are not configured on the server yet.' };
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
  const reg = await navigator.serviceWorker.getRegistration();
  return reg ? reg.pushManager.getSubscription() : null;
}

export async function enablePush(uid) {
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('Notifications were blocked. Allow them in your phone settings for TikTik.');
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(vapidPublicKey) });
  }
  await savePushSubscription(uid, sub);
  return sub;
}

export async function disablePush(uid) {
  const sub = await currentSubscription();
  if (!sub) return;
  await removePushSubscription(uid, sub).catch(() => {});
  await sub.unsubscribe();
}
