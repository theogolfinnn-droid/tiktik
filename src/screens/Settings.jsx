import { useEffect, useState } from 'react';
import { Bell, CloudOff, Copy, LogOut, Moon, RefreshCw, Share2, Smartphone, UserRound, Users, Check } from 'lucide-react';
import { sendPasswordResetEmail, signOut } from 'firebase/auth';
import { auth } from '../firebase';
import { useApp } from '../store';
import { Avatar, Segmented, Toggle, useConfirm, useToast } from '../components/ui';
import { DEFAULT_NOTIFICATIONS, updateHouseholdName, updateMemberInfo, updateNotificationPrefs } from '../actions';
import { currentSubscription, disablePush, enablePush, isIOS, isStandalone, pushSupport } from '../lib/push';
import { formatDateTime } from '../lib/dates';
import { useTheme } from '../theme';
import { lang, setLang } from '../i18n';

const COLORS = ['#6366f1', '#f97316', '#0ea5e9', '#ec4899', '#10b981', '#8b5cf6', '#ef4444', '#eab308'];

export default function Settings() {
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

  useEffect(() => {
    currentSubscription().then((s) => setSubscribed(!!s)).catch(() => {});
  }, []);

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
