'use client';
import { useState, type FormEvent } from 'react';

export default function SellerLogin({ onSignedIn }: { onSignedIn: () => Promise<void> }) {
  const [email, setEmail] = useState(''), [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy) return;
    setBusy(true); setError('');
    try {
      const response = await fetch('/api/app-auth/login', { method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email.trim(), password }) });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw Error(data.error || 'Could not sign in.');
      setPassword(''); await onSignedIn();
    } catch (error) { setError((error as Error).message); }
    finally { setBusy(false); }
  }
  return <form onSubmit={submit} className="form-grid">
    <label className="field">Email<input aria-label="Seller email" type="email" autoComplete="email" required maxLength={254} value={email} onChange={event => setEmail(event.target.value)} disabled={busy} /></label>
    <label className="field">Password<input aria-label="Seller password" type="password" autoComplete="current-password" required maxLength={128} value={password} onChange={event => setPassword(event.target.value)} disabled={busy} /></label>
    {error && <p className="error" role="alert">{error}</p>}
    <button className="btn signin-primary" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in with Estanexa'}</button>
    <p className="muted">Use the seller account you created in the Estanexa app.</p>
  </form>;
}
