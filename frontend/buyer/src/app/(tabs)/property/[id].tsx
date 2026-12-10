import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image, KeyboardAvoidingView, Linking, Platform, Pressable, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import { buyerApi } from '../../../api';
import { AppText as Text } from '../../../AppText';
import { Empty, Primary, PropertyArt, Screen, money } from '../../../components';
import { useAuth } from '../../../auth/AuthProvider';
import { useBuyer } from '../../../state';
import PropertyFacts from '../../../PropertyFacts';
import NearbyLandmarks from '../../../NearbyLandmarks';
import { colors, styles as s, themed } from '../../../theme';
import { t } from '../../../i18n';

export default function PropertyDetails() {
  const { id } = useLocalSearchParams<{ id: string }>(), store = useBuyer(), account = useAuth();
  // Signed in to AgentMart counts as signed in: the buyer link is made automatically when the enquiry is sent.
  const signedIn = !!store.session || !!account.session || account.restoring;
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false), [error, setError] = useState('');
  const [focus, setFocus] = useState(false);
  const requestId = useRef('');
  // WhatsApp needs the full number, which the server only gives to a signed-in buyer at the moment they tap the button.
  async function whatsapp() {
    if (!p) return;
    setError('');
    try {
      // Already signed in to AgentMart: link silently. Only ask to sign in when there is no account session at all.
      const active = await store.ensureSession();
      if (!active) { router.push({ pathname: '/login', params: { workspace: 'buyer', mode: 'login' } }); return; }
      const contact = await buyerApi<{ seller: string; phone: string }>(`contact?id=${encodeURIComponent(p.id)}`, { token: active.token });
      const text = `Hello${contact.seller ? ` ${contact.seller}` : ''}, I am interested in "${p.title}" (${p.locality}, ${p.city}) listed on AgentMart. Please share more details.`;
      await Linking.openURL(`https://wa.me/91${contact.phone}?text=${encodeURIComponent(text)}`);
    } catch (e) { setError((e as Error).message || t('Could not open WhatsApp.')); }
  }
  const { width } = useWindowDimensions();
  const p = store.listings.find(p => p.id === id);
  async function send() {
    if (sending || !p) return;
    setSending(true); setError('');
    requestId.current ||= `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    try { const chatId = await store.sendEnquiry(p.id, message, requestId.current); setMessage(''); requestId.current = ''; router.push({ pathname: '/chats', params: { id: chatId } }); }
    catch (e) { setError((e as Error).message); }
    finally { setSending(false); }
  }
  if (!p) return <Screen><Empty title={t('Property not found.')} message={t('Return to Discover to explore available properties.')} /></Screen>;
  const saved = store.saved.includes(p.id);
  return <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}><Screen><Text style={s.eyebrow}>{store.live ? t('PUBLISHED PROPERTY') : t('FICTIONAL SAMPLE LISTING')}</Text><View style={{ height: Math.round(Math.min(340, Math.max(180, width * 0.55))), borderRadius: 14, overflow: 'hidden' }}>{p.photo ? <Image source={{ uri: p.photo }} accessibilityLabel={p.title} style={{ width: '100%', height: '100%' }} resizeMode="cover" /> : <PropertyArt property={p} />}</View><Text style={s.location}>{p.locality}, {p.city}</Text><Text accessibilityRole="header" style={s.title}>{p.title}</Text><View style={s.row}><Text style={s.price}>{money(p.price)}</Text>{p.purpose === 'Rent' && <Text style={s.location}>{t('per month')}</Text>}</View><Text style={s.facts}>{t(p.type)} · {p.area} {p.unit} · {t('{facing} facing', { facing: t(p.facing) })} · {t(p.purpose === 'Rent' ? 'For rent' : 'For sale')}</Text><PropertyFacts property={p} /><NearbyLandmarks property={p} /><Text style={s.heading}>{t('A little more about this place')}</Text><Text style={s.subtitle}>{p.description}</Text><View style={{ gap: 10 }}>{p.highlights.map(text => <Text key={text} style={s.subtitle}>✓ {text}</Text>)}</View><Pressable accessibilityRole="button" accessibilityState={{ selected: saved, disabled: !store.ready }} disabled={!store.ready} onPress={() => store.save(p.id)} style={s.chip}><Text style={[s.textButtonText, saved && { color: colors.saved }]}>{saved ? `♥ ${t('Saved to your shortlist')}` : `♡ ${t('Save to your shortlist')}`}</Text></Pressable><View style={s.panel}><Text style={s.heading}>{t('Contact the seller')}</Text><View style={cc.card}><View style={cc.avatar}><Text style={cc.initial}>{(p.seller || 'S').trim().charAt(0).toUpperCase()}</Text></View><View style={{ flex: 1, gap: 2 }}><Text style={cc.name}>{p.seller || t('Seller')}</Text><View style={cc.pill}><Ionicons name="call" size={12} color={colors.green} /><Text style={cc.pillText}>{p.contact ? p.contact.replace(/X/g, '•') : t('Mobile number not provided')}</Text></View></View></View><Text style={s.subtitle}>{t('Chat securely inside AgentMart without sharing your number, or message the seller on WhatsApp.')}</Text>{store.enquiries.some(e => e.propertyId === p.id) && <Primary label={t('Open existing chat')} onPress={() => router.push({ pathname: '/chats', params: { id: store.enquiries.find(e => e.propertyId === p.id)!.id } })} />}<Pressable accessibilityRole="button" accessibilityLabel={t('Message the seller on WhatsApp')} disabled={!store.live || !p.contact} onPress={() => void whatsapp()} style={({ pressed }) => [cc.whatsapp, pressed && cc.pressed, (!store.live || !p.contact) && { opacity: 0.45 }]}><Ionicons name="logo-whatsapp" size={20} color="white" /><Text style={cc.whatsappText}>{store.session ? t('Message on WhatsApp') : t('Sign in to message on WhatsApp')}</Text></Pressable><View style={cc.divider} /><Text style={s.filterLabel}>{t('Your message')}</Text><TextInput accessibilityLabel="Your questions" placeholder={t('Ask about documents or the property…')} placeholderTextColor={colors.muted} value={message} onChangeText={value => { setMessage(value); requestId.current = ''; }} editable={!sending} multiline maxLength={2000} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)} style={[s.message, cc.input, focus && cc.inputOn]} /><Primary label={store.live ? sending ? t('Sending...') : signedIn ? t('Start chat with seller') : t('Sign in to chat') : t('Demo enquiries cannot be sent')} disabled={!store.live || sending || !store.ready || (signedIn && !message.trim())} onPress={() => { if (signedIn) void send(); else router.push({ pathname: '/login', params: { workspace: 'buyer', mode: 'login' } }); }} />{!!error && <Text accessibilityRole="alert" style={s.subtitle}>{error}</Text>}<Primary label={t('Save enquiry draft')} disabled={sending || !store.ready || !message.trim()} onPress={async () => { setSending(true); setError(''); try { await store.addDraft(p.id, message); setMessage(''); router.navigate('/drafts'); } catch (e) { setError((e as Error).message); } finally { setSending(false); } }} /></View><Text style={s.location}>{store.live ? p.photo ? t('Seller-supplied photograph. Publication does not establish ownership or legal verification.') : t('Illustrations are not property photographs. Publication does not establish ownership or legal verification.') : t('Fictional listing for preview. Illustrations are not photographs. No availability, ownership or legal verification is implied.')}</Text></Screen></KeyboardAvoidingView>;
}

const cc = themed(() => StyleSheet.create({
  whatsapp: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, minHeight: 52, borderRadius: 14, backgroundColor: '#1FA855', paddingHorizontal: 18, boxShadow: '0 6px 16px rgba(31,168,85,0.30)' },
  whatsappText: { color: 'white', fontSize: 16, fontWeight: '700' },
  pressed: { opacity: 0.88, transform: [{ scale: 0.98 }] },
  card: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.line, padding: 14, boxShadow: '0 4px 14px rgba(15,23,42,0.07)' },
  avatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.deep, alignItems: 'center', justifyContent: 'center' },
  initial: { color: 'white', fontSize: 20, fontWeight: '700' },
  name: { color: colors.ink, fontSize: 17, fontWeight: '700' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', backgroundColor: colors.soft, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, marginTop: 4 },
  pillText: { color: colors.ink, fontSize: 13, fontWeight: '600', letterSpacing: 1 },
  divider: { height: 1, backgroundColor: colors.line, marginVertical: 4 },
  input: { borderRadius: 14, backgroundColor: '#fbfcfe' },
  inputOn: { borderColor: colors.green, backgroundColor: colors.surface, boxShadow: '0 0 0 0 3px rgba(29,95,214,0.15)' },
}));
