import { ROOT } from '../root';
import { useState } from 'react';
import { createUserWithEmailAndPassword, sendPasswordResetEmail, signInWithEmailAndPassword, updateProfile } from 'firebase/auth';
import { auth } from '../firebase';
import { Field } from '../components/ui';
import { createHousehold, joinHousehold } from '../actions';

const AUTH_ERRORS = {
  'auth/invalid-credential': 'Wrong email or password.',
  'auth/wrong-password': 'Wrong email or password.',
  'auth/user-not-found': 'No account with that email.',
  'auth/email-already-in-use': 'An account with this email already exists. Sign in instead.',
  'auth/weak-password': 'Password needs at least 6 characters.',
  'auth/invalid-email': 'That email address looks wrong.',
  'auth/network-request-failed': 'No internet connection. The first sign-in needs internet.',
  'auth/too-many-requests': 'Too many attempts. Wait a minute and try again.',
};
const msg = (e) => AUTH_ERRORS[e.code] || e.message;

function Brand({ sub }) {
  return (
    <div className="auth-brand">
      <img src={`${ROOT}icons/icon-192.png`} alt="" width="72" height="72" />
      <h1>TikTik</h1>
      <p>{sub}</p>
    </div>
  );
}

export function AuthScreen() {
  const invited = inviteFromUrl();
  const [mode, setMode] = useState(invited ? 'signup' : 'signin');
  const [v, setV] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setV((p) => ({ ...p, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'signup') {
        try {
          sessionStorage.setItem('tiktik-signup-name', v.name.trim());
        } catch {}
        const cred = await createUserWithEmailAndPassword(auth, v.email.trim(), v.password);
        await updateProfile(cred.user, { displayName: v.name.trim() });
      } else {
        await signInWithEmailAndPassword(auth, v.email.trim(), v.password);
      }
    } catch (err) {
      setError(msg(err));
    } finally {
      setBusy(false);
    }
  };

  const reset = async () => {
    if (!v.email.trim()) return setError('Type your email first.');
    try {
      await sendPasswordResetEmail(auth, v.email.trim());
      setInfo('Password reset email sent.');
      setError('');
    } catch (err) {
      setError(msg(err));
    }
  };

  return (
    <div className="auth">
      <Brand sub={invited ? 'You were invited to a shared home. Create your account to join.' : 'Shopping & chores, shared.'} />
      <form className="auth-card form" onSubmit={submit}>
        {mode === 'signup' && (
          <Field label="Your name">
            <input value={v.name} onChange={set('name')} required autoComplete="name" placeholder="e.g. Evridiki" />
          </Field>
        )}
        <Field label="Email">
          <input type="email" value={v.email} onChange={set('email')} required autoComplete="email" inputMode="email" />
        </Field>
        <Field label="Password">
          <input type="password" value={v.password} onChange={set('password')} required minLength={6} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} />
        </Field>
        {error && <p className="notice warn">{error}</p>}
        {info && <p className="notice">{info}</p>}
        <button className="btn primary full" disabled={busy}>
          {busy ? 'Please wait…' : mode === 'signup' ? 'Create account' : 'Sign in'}
        </button>
        {mode === 'signin' && (
          <button type="button" className="link" onClick={reset}>
            Forgot password?
          </button>
        )}
      </form>
      <p className="auth-switch">
        {mode === 'signin' ? 'New here?' : 'Already have an account?'}{' '}
        <button className="link" onClick={() => (setMode(mode === 'signin' ? 'signup' : 'signin'), setError(''))}>
          {mode === 'signin' ? 'Create an account' : 'Sign in'}
        </button>
      </p>
    </div>
  );
}

const inviteFromUrl = () => {
  try {
    const c = new URLSearchParams(window.location.search).get('join');
    if (c) sessionStorage.setItem('tiktik-join', c.toUpperCase());
    return sessionStorage.getItem('tiktik-join') || '';
  } catch {
    return '';
  }
};

export function Onboarding({ user, onSignOut }) {
  const invited = inviteFromUrl();
  const [mode, setMode] = useState(invited ? 'join' : 'choose');
  const [name, setName] = useState(() => {
    try {
      return user.displayName || sessionStorage.getItem('tiktik-signup-name') || '';
    } catch {
      return user.displayName || '';
    }
  });
  const [home, setHome] = useState('Our home');
  const [code, setCode] = useState(invited);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (fn) => {
    setError('');
    if (!name.trim()) return setError('Add your name first.');
    if (!navigator.onLine) return setError('You need internet for this first step.');
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };

  return (
    <div className="auth">
      <Brand sub="One last step: set up your home." />
      <div className="auth-card form">
        <Field label="Your name">
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        {mode === 'choose' && (
          <div className="onboard-choices">
            <button className="choice" onClick={() => setMode('create')}>
              <strong>🏠 Start a new home</strong>
              <span>You'll get a code to invite your partner.</span>
            </button>
            <button className="choice" onClick={() => setMode('join')}>
              <strong>🔑 Join with a code</strong>
              <span>Your partner already set it up.</span>
            </button>
          </div>
        )}
        {mode === 'create' && (
          <>
            <Field label="Home name">
              <input value={home} onChange={(e) => setHome(e.target.value)} />
            </Field>
            <button className="btn primary full" disabled={busy} onClick={() => run(() => createHousehold(user, home, name.trim()))}>
              {busy ? 'Creating…' : 'Create home'}
            </button>
          </>
        )}
        {mode === 'join' && (
          <>
            <Field label="Invite code">
              <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="ABC123" className="code-input" maxLength={8} autoCapitalize="characters" />
            </Field>
            <button className="btn primary full" disabled={busy || code.trim().length < 6} onClick={() => run(() => joinHousehold(user, code, name.trim()))}>
              {busy ? 'Joining…' : 'Join home'}
            </button>
          </>
        )}
        {error && <p className="notice warn">{error}</p>}
        {mode !== 'choose' && (
          <button className="link" onClick={() => setMode('choose')}>
            Back
          </button>
        )}
      </div>
      <p className="auth-switch">
        Signed in as {user.email} ·{' '}
        <button className="link" onClick={onSignOut}>
          Sign out
        </button>
      </p>
    </div>
  );
}
