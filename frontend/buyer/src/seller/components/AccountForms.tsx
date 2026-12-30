// Settings -> Change password and Delete account (seller/app/seller-settings.tsx). The Seller server checks the
// password with the iSmart Realty account service; the app keeps none of it.
import { useState } from 'react';
import { Alert, Pressable, Text } from 'react-native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { authClient } from '../../auth/client';
import { font, palettes } from '../lib/theme';
import { Action, Field, Meta, Problem, type Theme } from './SettingsPage';
import { sellerFetch } from '../hooks/useSellerWorkspace';

type Common = { theme: Theme; t: (text: string) => string; origin: string; account: string };

function ShowPasswords({ theme, t, show, one, onPress }: { theme: Theme; t: (text: string) => string; show: boolean; one?: boolean; onPress: () => void }) {
  const colour = theme === 'dark' ? '#E0B5E9' : '#6534DC';
  return <Pressable accessibilityRole="button" onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 36, alignSelf: 'flex-start' }}>
    <Feather name={show ? 'eye-off' : 'eye'} size={18} color={colour} /><Text style={{ fontFamily: font, fontWeight: '600', color: colour }}>{t(show ? (one ? 'Hide password' : 'Hide passwords') : (one ? 'Show password' : 'Show passwords'))}</Text>
  </Pressable>;
}

export function ChangePassword({ theme, t, origin, account, onDone }: Common & { onDone: () => void }) {
  const [current, setCurrent] = useState(''), [next, setNext] = useState(''), [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(''), [done, setDone] = useState(false);
  const c = palettes[theme];
  const short = next.length > 0 && next.length < 10, mismatch = confirm.length > 0 && confirm !== next, same = next.length > 0 && next === current;
  const ready = !!current && next.length >= 10 && confirm === next && !same;
  const typed = (set: (value: string) => void) => (value: string) => { set(value); setError(''); };
  async function save() {
    if (busy || !ready) return;
    setBusy(true); setError('');
    try {
      const token = await authClient.freshToken();
      const reply = await sellerFetch(origin, account, '/api/app-auth/password', { method: 'POST', body: JSON.stringify({ currentPassword: current, newPassword: next, ...(token ? { token } : {}) }) });
      const result = await reply.json().catch(() => ({})) as { error?: string };
      if (!reply.ok) throw Error(result.error || t('Could not change your password.'));
      setCurrent(''); setNext(''); setConfirm(''); setDone(true);
    } catch (cause) { setError((cause as Error).message || t('Could not change your password.')); }
    finally { setBusy(false); }
  }
  if (done) return <>
    <MaterialCommunityIcons name="check-circle-outline" size={48} color={c.violet} style={{ alignSelf: 'center' }} />
    <Text style={{ fontFamily: font, fontSize: 20, fontWeight: '700', textAlign: 'center', color: c.ink }}>{t('Password changed')}</Text>
    <Meta theme={theme}>{t('Use your new password the next time you sign in. Other devices signed in to your account have been signed out.')}</Meta>
    <Action label={t('Done')} onPress={onDone} />
  </>;
  const field = { theme, secureTextEntry: !show, maxLength: 128, editable: !busy };
  return <>
    <Meta theme={theme}>{t('Enter your current password, then choose a new one of at least 10 characters. Other devices signed in to your account will be signed out.')}</Meta>
    <Field {...field} label={t('Current password')} autoComplete="current-password" value={current} onChangeText={typed(setCurrent)} />
    <Field {...field} label={t('New password')} autoComplete="new-password" value={next} onChangeText={typed(setNext)}>
      {short && <Problem theme={theme}>{t('Use at least 10 characters.')}</Problem>}{same && <Problem theme={theme}>{t('Choose a password different from your current one.')}</Problem>}
    </Field>
    <Field {...field} label={t('Confirm new password')} autoComplete="new-password" value={confirm} onChangeText={typed(setConfirm)}>
      {mismatch && <Problem theme={theme}>{t('The passwords do not match.')}</Problem>}
    </Field>
    <ShowPasswords theme={theme} t={t} show={show} onPress={() => setShow(!show)} />
    {!!error && <Problem theme={theme}>{t(error)}</Problem>}
    <Action label={t(busy ? 'Saving…' : 'Change password')} disabled={busy || !ready} onPress={() => void save()} />
  </>;
}

export function DeleteAccount({ theme, t, origin, account, owner, onCancel, onDeleted }: Common & { owner: boolean; onCancel: () => void; onDeleted: () => void }) {
  const [password, setPassword] = useState(''), [show, setShow] = useState(false), [sure, setSure] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const c = palettes[theme];
  const ready = !!password && sure;
  async function remove() {
    if (busy || !ready) return;
    setBusy(true); setError('');
    try {
      const reply = await sellerFetch(origin, account, '/api/app-auth/delete', { method: 'POST', body: JSON.stringify({ password }) });
      const result = await reply.json().catch(() => ({})) as { error?: string; cleanup?: boolean };
      if (!reply.ok) throw Error(result.error || t('Could not delete your account.'));
      if (result.cleanup === false) Alert.alert(t('Your account is deleted, but some of your Seller Studio data could not be removed yet. Contact support so we can finish it.'));
      onDeleted();
    } catch (cause) { setError((cause as Error).message || t('Could not delete your account.')); setBusy(false); }
  }
  return <>
    <Meta theme={theme}><Text style={{ fontWeight: '700' }}>{t('This cannot be undone.')}</Text> {t(owner ? 'Your account, all your properties, enquiries, documents and your team’s access to this workspace will be permanently deleted.' : 'Your account will be permanently deleted and you will be removed from this workspace.')}</Meta>
    <Field theme={theme} label={t('Password')} autoComplete="current-password" secureTextEntry={!show} maxLength={128} editable={!busy} value={password} onChangeText={value => { setPassword(value); setError(''); }} />
    <ShowPasswords theme={theme} t={t} show={show} one onPress={() => setShow(!show)} />
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: sure }} disabled={busy} onPress={() => setSure(!sure)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 }}>
      <MaterialCommunityIcons name={sure ? 'checkbox-marked' : 'checkbox-blank-outline'} size={24} color={c.violet} />
      <Text style={{ flex: 1, fontFamily: font, color: c.ink }}>{t('I understand my account and data will be deleted permanently.')}</Text>
    </Pressable>
    {!!error && <Problem theme={theme}>{t(error)}</Problem>}
    <Action danger label={t(busy ? 'Deleting…' : 'Delete my account')} disabled={busy || !ready} onPress={() => void remove()} />
    <Pressable accessibilityRole="button" disabled={busy} onPress={onCancel} style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontFamily: font, fontWeight: '600', color: c.muted }}>{t('Cancel')}</Text></Pressable>
  </>;
}
