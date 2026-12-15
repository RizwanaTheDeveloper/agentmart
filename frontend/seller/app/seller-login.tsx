'use client';
import { useState, type FormEvent } from 'react';

const otp = () => import('../lib/phone-otp');

export default function SellerLogin({ onSignedIn }: { onSignedIn: () => Promise<void> }) {
  const [email, setEmail] = useState(''), [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState('');
  // "Forgot password?": mobile number → SMS code → new password.
  const [resetting, setResetting] = useState(false), [phone, setPhone] = useState(''), [code, setCode] = useState('');
  const [codeSent, setCodeSent] = useState(false), [newPassword, setNewPassword] = useState(''), [confirm, setConfirm] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const response = await fetch('/api/app-auth/login', { method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email.trim(), password }) });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw Error(data.error || 'Could not sign in.');
      setPassword(''); await onSignedIn();
    } catch (error) { setError((error as Error).message); }
    finally { setBusy(false); }
  }

  function toggleReset() {
    setResetting(value => !value); setError(''); setNotice('');
    setCode(''); setCodeSent(false); setNewPassword(''); setConfirm('');
  }

  async function sendCode() {
    if (busy) return;
    if (!/^[6-9][0-9]{9}$/.test(phone.replace(/\D/g, '').slice(-10))) { setError('Enter a valid 10-digit mobile number.'); return; }
    setBusy(true); setError('');
    try { await (await otp()).sendPhoneCode(phone); setCodeSent(true); setNotice('We sent a 6-digit code by SMS.'); }
    catch (error) { setError((error as Error).message); }
    finally { setBusy(false); }
  }

  async function reset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy) return;
    if (!codeSent) { await sendCode(); return; }
    if (!/^\d{6}$/.test(code.trim())) { setError('Enter the 6-digit code from the SMS.'); return; }
    if (newPassword.length < 10) { setError('Use a password of at least 10 characters.'); return; }
    if (newPassword !== confirm) { setError('The passwords do not match.'); return; }
    setBusy(true); setError(''); setNotice('');
    try {
      const phoneProof = await (await otp()).confirmPhoneCode(code);
      const response = await fetch('/api/app-auth/reset', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ phoneProof, newPassword }) });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw Error(data.error || 'Could not reset the password.');
      toggleReset(); setPassword('');
      setNotice('Password changed. Sign in with your new password.');
    } catch (error) { setError((error as Error).message); setCode(''); setCodeSent(false); }
    finally { setBusy(false); }
  }

  if (resetting) return <form onSubmit={reset} className="form-grid">
    <p className="muted">Reset your password with the mobile number on your iSmart Realty account.</p>
    <label className="field">Mobile number<input aria-label="Mobile number" type="tel" inputMode="numeric" autoComplete="tel" required maxLength={14} value={phone} onChange={event => { setPhone(event.target.value); setCodeSent(false); }} disabled={busy} /></label>
    {codeSent && <>
      <label className="field">SMS code<input aria-label="SMS code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={event => setCode(event.target.value.replace(/\D/g, ''))} disabled={busy} /></label>
      <label className="field">New password<input aria-label="New password" type="password" autoComplete="new-password" minLength={10} maxLength={128} value={newPassword} onChange={event => setNewPassword(event.target.value)} disabled={busy} /></label>
      <label className="field">Confirm new password<input aria-label="Confirm new password" type="password" autoComplete="new-password" maxLength={128} value={confirm} onChange={event => setConfirm(event.target.value)} disabled={busy} /></label>
    </>}
    {notice && <p className="muted" role="status">{notice}</p>}
    {error && <p className="error" role="alert">{error}</p>}
    <button className="btn signin-primary" type="submit" disabled={busy}>{busy ? 'Please wait…' : codeSent ? 'Reset password' : 'Send code'}</button>
    {codeSent && <button className="btn secondary" type="button" onClick={sendCode} disabled={busy}>Send a new code</button>}
    <button className="text-btn" type="button" onClick={toggleReset} disabled={busy}>Back to sign in</button>
  </form>;

  return <form onSubmit={submit} className="form-grid">
    <label className="field">Email<input aria-label="Seller email" type="email" autoComplete="email" required maxLength={254} value={email} onChange={event => setEmail(event.target.value)} disabled={busy} /></label>
    <label className="field">Password<input aria-label="Seller password" type="password" autoComplete="current-password" required maxLength={128} value={password} onChange={event => setPassword(event.target.value)} disabled={busy} /></label>
    <button className="text-btn" type="button" onClick={toggleReset} disabled={busy} style={{ justifySelf: 'start' }}>Forgot password?</button>
    {notice && <p className="muted" role="status">{notice}</p>}
    {error && <p className="error" role="alert">{error}</p>}
    <button className="btn signin-primary" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in with iSmart Realty'}</button>
    <p className="muted">Use the seller account you created in the iSmart Realty app.</p>
  </form>;
}
