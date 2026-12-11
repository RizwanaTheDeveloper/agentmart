import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { AppText as Text } from './AppText';
import { useAuth } from './auth/AuthProvider';
import { authClient } from './auth/client';
import { colors, themed } from './theme';
import { t } from './i18n';

// The buyer's own mobile number. It is sent with each enquiry so the seller can call back.
export default function MobileNumberForm() {
  const auth = useAuth(), saved = auth.session?.user.phone || '';
  const [phone, setPhone] = useState(saved), [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [error, setError] = useState('');
  const [previousSaved, setPreviousSaved] = useState(saved);
  if (saved !== previousSaved) { setPreviousSaved(saved); setPhone(saved); }
  const valid = /^[6-9][0-9]{9}$/.test(phone), changed = phone !== saved;

  async function save() {
    if (busy || !valid) return;
    setBusy(true); setError(''); setMessage('');
    try {
      await authClient.api('me', 'PATCH', { phone });
      await auth.refresh();
      setMessage(t('Mobile number saved. Sellers will see it when you send an enquiry.'));
    } catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  }

  return <View style={s.form}>
    <Text accessibilityRole="header" style={s.heading}>{t('Mobile number')}</Text>
    <Text style={s.note}>{t('Sellers use this to call you back about your enquiries.')}</Text>
    <TextInput accessibilityLabel={t('Mobile number')} placeholder={t('10-digit mobile number')} placeholderTextColor={colors.muted} value={phone} onChangeText={value => setPhone(value.replace(/\D/g, '').slice(0, 10))} keyboardType="number-pad" autoComplete="tel" maxLength={10} editable={!busy} style={s.input} />
    {!!phone && !valid && <Text style={s.error}>{t('Enter a valid 10-digit mobile number starting with 6, 7, 8 or 9.')}</Text>}
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy || !valid || !changed }} disabled={busy || !valid || !changed} onPress={() => void save()} style={[s.save, (busy || !valid || !changed) && { opacity: 0.5 }]}><Text style={s.saveText}>{busy ? t('Saving…') : saved ? t('Update mobile number') : t('Save mobile number')}</Text></Pressable>
    {!!message && <Text accessibilityRole="status" style={s.note}>{message}</Text>}{!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
  </View>;
}

const s = themed(() => StyleSheet.create({
  form: { gap: 12, borderTopWidth: 1, borderColor: colors.line, paddingTop: 20 }, heading: { fontSize: 18, fontWeight: '600', color: colors.ink }, note: { color: colors.muted, fontSize: 13, lineHeight: 20 },
  input: { minHeight: 48, padding: 12, borderWidth: 1, borderColor: colors.line, borderRadius: 8, color: colors.ink },
  save: { backgroundColor: colors.green, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 8 }, saveText: { color: 'white', fontWeight: '600' }, error: { color: colors.danger },
}));
