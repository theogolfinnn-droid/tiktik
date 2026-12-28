import { ROOT } from '../root';
import { useEffect, useState } from 'react';
import { Bell, ChevronRight, CloudOff, Copy, LogOut, Moon, RefreshCw, Share2, Smartphone, UserRound, Users, Check } from 'lucide-react';
import { sendPasswordResetEmail, signOut } from 'firebase/auth';
import { auth, db } from '../firebase';
import { collection, doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { useApp } from '../store';
import { Avatar, Segmented, Sheet, Toggle, useConfirm, useToast } from '../components/ui';
import { DEFAULT_NOTIFICATIONS, updateHouseholdName, updateMemberInfo, updateNotificationPrefs } from '../actions';
import { currentSubscription, disablePush, enablePush, healPush, isIOS, isStandalone, pushSupport } from '../lib/push';
import { formatDateTime } from '../lib/dates';
import { useTheme } from '../theme';
import { APPS } from '../components/Layout';
import { lang, setLang } from '../i18n';

const COLORS = ['#6366f1', '#f97316', '#0ea5e9', '#ec4899', '#10b981', '#8b5cf6', '#ef4444', '#eab308'];

export default function Settings() {
  const [appsOpen, setAppsOpen] = useState(false);
  const { me, partner, household, authUser, userDoc, ctx, syncInfo } = useApp();
  const toast = useToast();
  const confirm = useConfirm();
  const [theme, setTheme] = useTheme();
  const [name, setName] = useState(me?.name || '');
  const [hhName, setHhName] = useState(household?.name || '');
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);
  const prefs = { ...DEFAULT_NOTIFICATIONS, ...(userDoc?.notifications || {}) };
  const support = pushSupport();

  const [serverDevices, setServerDevices] = useState(null);
  useEffect(() => {
    healPush(ctx.uid)
      .then(() => currentSubscription())
      .then((s) => setSubscribed(!!s))
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (!ctx.uid) return;
    return onSnapshot(
      collection(db, 'users', ctx.uid, 'pushSubscriptions'),
      (snap) => setServerDevices(snap.size),
      () => {}
    );
  }, [ctx.uid]);

  const setPref = (k) => (val) => updateNotificationPrefs(ctx.uid, { ...prefs, [k]: val });

  const togglePush = async () => {
    setBusy(true);
    try {
      if (subscribed) {
        await disablePush(ctx.uid);
        setSubscribed(false);
        toast('Notifications off on this device');
      } else {
        await enablePush(ctx.uid);
        setSubscribed(true);
        if (!prefs.enabled) setPref('enabled')(true);
        toast('Notifications on for this device');
      }
    } catch (e) {
      toast(e.message || 'Could not change notifications', { tone: 'warn', duration: 5000 });
    } finally {
      setBusy(false);
    }
  };

  const saveName = () => {
    const n = name.trim();
    if (n && n !== me.name) {
      updateMemberInfo(ctx, { name: n, color: me.color });
      toast('Name updated');
    }
  };

  const shareInvite = async () => {
    const link = `${window.location.origin}${window.location.pathname}?join=${household.inviteCode}`;
    const text = `Join our home on TikTik 🏠\n${link}\nInvite code: ${household.inviteCode}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'TikTik invite', text });
        return;
      } catch {}
    }
    await navigator.clipboard?.writeText(text);
    toast('Invite link copied');
  };

  const logout = async () => {
    const msg = syncInfo.pendingCount > 0 ? `${syncInfo.pendingCount} change(s) haven't synced yet and will be lost if you sign out now.` : undefined;
    if (await confirm({ title: 'Sign out?', message: msg, confirmLabel: 'Sign out', danger: !!msg })) {
      await disablePush(ctx.uid).catch(() => {});
      await signOut(auth);
    }
  };

  const status = {
    synced: 'Everything is synced',
    syncing: `Syncing ${syncInfo.pendingCount} change(s)…`,
    pending: `${syncInfo.pendingCount} change(s) saved on this phone, waiting for internet`,
    offline: 'Offline — changes are saved on this phone',
  }[syncInfo.status];

  return (
    <div className="screen settings">
      <section className="card">
        <h3>
          <UserRound size={18} /> Profile
        </h3>
        <div className="profile-row">
          <Avatar member={me} size={48} />
          <div className="grow">
            <input className="plain-input" value={name} onChange={(e) => setName(e.target.value)} onBlur={saveName} aria-label="Your name" />
            <span className="muted small">{authUser?.email}</span>
          </div>
        </div>
        <div className="color-row" aria-label="Your color">
          {COLORS.map((c) => (
            <button key={c} className={`color-dot ${me?.color === c ? 'active' : ''}`} style={{ background: c }} onClick={() => updateMemberInfo(ctx, { name: me.name, color: c })} aria-label={`Color ${c}`}>
              {me?.color === c && <Check size={14} color="#fff" strokeWidth={3} />}
            </button>
          ))}
        </div>
      </section>

      <section className="card">
        <h3>
          <Users size={18} /> Household
        </h3>
        <input className="plain-input" value={hhName} onChange={(e) => setHhName(e.target.value)} onBlur={() => hhName.trim() && hhName !== household.name && updateHouseholdName(ctx, hhName)} aria-label="Household name" />
        <div className="members">
          <div className="member">
            <Avatar member={me} size={30} /> {me?.name} <span className="muted small">(you)</span>
          </div>
          {partner ? (
            <div className="member">
              <Avatar member={partner} size={30} /> {partner.name}
            </div>
          ) : (
            <div className="invite">
              <p>Send your partner the invite link. They create an account and join automatically, or enter this code.</p>
              <div className="invite-code">
                <code>{household.inviteCode}</code>
                <button className="btn small" onClick={shareInvite}>
                  {navigator.share ? <Share2 size={16} /> : <Copy size={16} />} Share
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      <button className="card settings-link" onClick={() => setAppsOpen(true)}>
        <Smartphone size={18} />
        <span className="grow">
          <strong>{__t('Separate apps')}</strong>
          <span className="muted small">{__t('Put any part of TikTik on your phone as its own app')}</span>
        </span>
        <ChevronRight size={18} />
      </button>
      {appsOpen && (
      <Sheet open onClose={() => setAppsOpen(false)} title={__t('Separate apps')}>
        <p className="muted small">Each part of TikTik can sit on your phone as its own app with its own icon. Open one and add it to the home screen. Everything stays in sync with the full app.</p>
        {[
          ['section', __t('Whole sections')],
          ['sub', __t('Single parts')],
        ].map(([kind, label]) => (
          <div key={kind}>
            <p className="app-group">{label}</p>
            <div className="app-list">
              {Object.entries(APPS)
                .filter(([, a]) => a.kind === kind)
                .map(([k, a]) => (
                  <a key={k} className="app-tile" href={browserHref(`${ROOT}apps/${k}/`)} target="_blank" rel="noopener">
                    <img src={`${ROOT}icons/${k}-192.png`} alt="" width="44" height="44" />
                    {a.name}
                  </a>
                ))}
            </div>
          </div>
        ))}
        <p className="muted small">{isIOS() ? __t('iPhone: tap the app → it opens in Safari → Share ⬆️ → Add to Home Screen (keep «Open as Web App» on). Then open it from the new icon and sign in once.') : __t('Android: tap the app → it opens in Chrome → menu ⋮ → Install app (or the Install button). Then open it from the new icon.')}</p>
      </Sheet>
      )}

      <section className="card">
        <h3>
          <Bell size={18} /> Notifications
        </h3>
        {support.ok ? (
          <button className={`btn ${subscribed ? 'ghost' : 'primary'} full`} onClick={togglePush} disabled={busy}>
            {subscribed ? 'Turn off on this device' : 'Turn on for this device'}
          </button>
        ) : (
          <p className="notice">{support.reason}</p>
        )}
        {serverDevices != null && (
          <p className="muted small">{serverDevices === 1 ? __t('Reminders are sent to 1 of your devices.') : __tt('Reminders are sent to {0} of your devices.', [serverDevices])}</p>
        )}
        <PushTest subscribed={subscribed} />
        <Toggle label="Reminders" hint="Master switch for all reminders" checked={prefs.enabled} onChange={setPref('enabled')} />
        <Toggle label="New chores assigned to me" checked={prefs.newAssignments} onChange={setPref('newAssignments')} disabled={!prefs.enabled} />
        <Toggle label="Chores due today or tomorrow" checked={prefs.dueSoon} onChange={setPref('dueSoon')} disabled={!prefs.enabled} />
        <Toggle label="Overdue chores" checked={prefs.overdue} onChange={setPref('overdue')} disabled={!prefs.enabled} />
        <Toggle label="Recurring chores coming back" checked={prefs.recurring} onChange={setPref('recurring')} disabled={!prefs.enabled} />
        <Toggle label="What's new in Athens" hint="One summary each morning around 10:00" checked={prefs.athens} onChange={setPref('athens')} disabled={!prefs.enabled} />
        <Toggle label="Calendar reminders" hint="The notifications you set on each event" checked={prefs.calendar} onChange={setPref('calendar')} disabled={!prefs.enabled} />
        <Toggle label="Bills" hint="3 days before, on the day, and if overdue" checked={prefs.bills} onChange={setPref('bills')} disabled={!prefs.enabled} />
        <Toggle label="Plant watering" hint="In the morning, when a plant needs checking" checked={prefs.plants} onChange={setPref('plants')} disabled={!prefs.enabled} />
        <Toggle label="Things I follow in Athens" hint="Right away, when something on your list is announced" checked={prefs.athensWatch} onChange={setPref('athensWatch')} disabled={!prefs.enabled} />
      </section>

      <section className="card">
        <h3>{syncInfo.online ? <RefreshCw size={18} /> : <CloudOff size={18} />} Sync</h3>
        <div className={`sync-status ${syncInfo.status}`}>
          <span className="dot" />
          {status}
        </div>
        <p className="muted small">
          Connection: {syncInfo.online ? __t('online') : __t('offline')}
          {syncInfo.lastSynced ? ` · last synced ${formatDateTime(syncInfo.lastSynced)}` : ''}
        </p>
        {syncInfo.lastError && <p className="notice warn">Last error: {syncInfo.lastError.message}</p>}
      </section>

      <section className="card">
        <h3>🌍 Language</h3>
        <Segmented
          options={[
            { id: 'el', label: 'Ελληνικά' },
            { id: 'en', label: 'English' },
          ]}
          value={lang}
          onChange={(l) => l !== lang && setLang(l)}
        />
      </section>

      <section className="card">
        <h3>
          <Moon size={18} /> Appearance
        </h3>
        <Segmented
          options={[
            { id: 'system', label: 'System' },
            { id: 'light', label: 'Light' },
            { id: 'dark', label: 'Dark' },
          ]}
          value={theme}
          onChange={setTheme}
        />
      </section>

      {!isStandalone() && (
        <section className="card">
          <h3>
            <Smartphone size={18} /> Install on your phone
          </h3>
          <p className="muted small">
            {isIOS()
              ? 'In Safari tap Share, then “Add to Home Screen”. TikTik then opens from its own icon.'
              : 'In Chrome open the ⋮ menu and choose “Install app” or “Add to Home screen”.'}
          </p>
        </section>
      )}

      <section className="card">
        <h3>Account</h3>
        <button
          className="btn ghost full"
          onClick={async () => {
            await sendPasswordResetEmail(auth, authUser.email);
            toast('Password reset email sent');
          }}
        >
          Change password
        </button>
        <button className="btn ghost danger-text full" onClick={logout}>
          <LogOut size={18} /> Sign out
        </button>
      </section>
      <p className="hint-text center">TikTik v1.0</p>
    </div>
  );
}

function PushTest({ subscribed }) {
  const { authUser, userDoc } = useApp();
  const [state, setState] = useState(null);
  const t = userDoc?.testPushAt?.toMillis?.() || 0;
  const done = userDoc?.testPushDone?.toMillis?.() || 0;
  const res = userDoc?.testPushResult;
  const waiting = t > done && Date.now() - t < 6 * 3600 * 1000;
  const run = async () => {
    setState('local');
    try {
      const reg = await navigator.serviceWorker?.ready;
      if (reg && Notification.permission === 'granted') await reg.showNotification('🔔 TikTik', { body: __t('This device can show notifications.'), tag: 'local-test', icon: `${ROOT}icons/icon-192.png` });
    } catch {}
    await setDoc(doc(db, 'users', authUser.uid), { testPushAt: serverTimestamp() }, { merge: true });
    setState('sent');
  };
  const perm = typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';
  return (
    <div className="push-test">
      <div className="muted small">
        {__t('This device')}: {perm === 'granted' ? '✅' : perm === 'denied' ? '⛔' : '❔'} {__t(perm === 'granted' ? 'notifications allowed' : perm === 'denied' ? 'notifications blocked in browser settings' : 'notifications not allowed yet')}
        {perm === 'granted' && (subscribed ? ` · ${__t('connected for reminders')}` : ` · ${__t('not connected — press Turn on')}`)}
      </div>
      <button className="btn small" onClick={run} disabled={!subscribed || waiting || state === 'local'}>
        🔔 {__t('Send a test notification')}
      </button>
      {waiting && <div className="muted small">{__t('Sent to the server. It arrives within about 5 minutes.')}</div>}
      {!waiting && res && done > 0 && (
        <div className="muted small">
          {res.delivered > 0 ? __tt('Last test: delivered to {0} of {1} devices.', [res.delivered, res.devices]) : __tt('Last test: no device received it ({0} registered). Press Turn on again on this device.', [res.devices])}
        </div>
      )}
    </div>
  );
}

const standalone = () => { try { return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true; } catch { return false; } };
function browserHref(url) {
  if (!standalone()) return url;
  const u = new URL(url, window.location.href);
  if (isIOS()) return `x-safari-${u.href}`;
  if (/android/i.test(navigator.userAgent)) return `intent://${u.host}${u.pathname}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(u.href)};end`;
  return u.href;
}
