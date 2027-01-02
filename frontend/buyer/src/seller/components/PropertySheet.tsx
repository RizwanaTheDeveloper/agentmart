// The "Property details" pop-up of seller/app/studio.tsx, with publish, delete, share and document-access
// decisions saved straight to the Seller server. Editing a listing still opens in the current Seller screen.
import { useState } from 'react';
import { Linking, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { canWrite, isAdmin } from '../../../../shared/seller-lib/access';
import { checks, details, type Item, type WorkspaceData } from '../../../../shared/seller-lib/model';
import { formatMoney } from '../../../../shared/currency-math';
import PropertyCover from './PropertyCover';
import { font, palettes } from '../lib/theme';
import SellerDialog, { dialogColours } from './SellerDialog';

type Props = { property: Item; data: WorkspaceData; origin: string; theme: 'light' | 'dark'; currency: string; perform: (action: string, values: object) => Promise<unknown>; onClose: () => void };
const maps = 'https://www.google.com/maps/search/?api=1&query=';

export default function PropertySheet({ property: p, data, origin, theme, currency, perform, onClose }: Props) {
  const x = dialogColours[theme], c = palettes[theme];
  const [step, setStep] = useState<'details' | 'publish' | 'delete'>('details');
  const [authorized, setAuthorized] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [now] = useState(() => Date.now());
  const records = (data.records || []) as any[];
  const item = p as any;
  const admin = isAdmin(data.user.role || ''), write = canWrite(data.user.role || '');
  const money = (value: number) => currency === 'INR' ? new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 1, notation: 'compact' }).format(value || 0) : formatMoney(value || 0, currency, null);
  const date = (iso?: string) => iso ? new Date(iso).toLocaleString('en-IN', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'Not scheduled';

  async function save(action: string, values: object, after?: () => void) {
    setBusy(true); setError('');
    try { await perform(action, values); after?.(); } catch (e) { setError((e as Error).message); }
    setBusy(false);
  }
  const button = (label: string, onPress: () => void, quiet = false, disabled = false) => <Pressable key={label} accessibilityRole="button" disabled={disabled || busy} onPress={onPress}
    style={[s.button, quiet ? { backgroundColor: x.quiet, borderColor: x.quietLine } : { backgroundImage: x.head, backgroundColor: c.violet }, (disabled || busy) && s.faded]}><Text style={[s.buttonText, quiet && { color: x.quietText }]}>{label}</Text></Pressable>;
  const problem = !!error && <Text accessibilityRole="alert" style={[s.text, { color: x.danger }]}>{error}</Text>;
  const heading = (text: string) => <Text style={[s.h3, { color: c.ink }]}>{text}</Text>;
  const muted = (text: string) => <Text style={[s.text, { color: x.text }]}>{text}</Text>;
  const fact = (label: string, value: unknown) => <View key={label} style={[s.fact, { borderColor: x.quietLine }]}><Text style={[s.factLabel, { color: x.text }]}>{label}</Text><Text style={[s.factValue, { color: c.ink }]}>{String(value || 'Not supplied')}</Text></View>;

  if (step === 'publish') {
    const blocked = !item.published && item.status !== 'Available';
    return <SellerDialog title={item.published ? 'Withdraw this listing?' : 'Ready to publish?'} theme={theme} onClose={() => setStep('details')}>
      {muted(item.published ? 'The property will remain in your private inventory.' : 'Publishing marks this listing as available for buyer discovery through a connected marketplace. This seller-only app does not include a public buyer catalogue.')}
      {blocked ? <Text accessibilityRole="alert" style={[s.text, { color: x.danger }]}>This listing can&apos;t be published yet because its availability is &quot;{item.status}&quot;. Set the availability to &quot;Available&quot; in Edit listing, then publish.</Text> : <>
        {!item.published && <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: authorized }} onPress={() => setAuthorized(v => !v)} style={s.check}>
          <Feather name={authorized ? 'check-square' : 'square'} size={20} color={c.violet} /><Text style={[s.text, s.grow, { color: c.ink }]}>I am authorized to advertise this property and have reviewed the listing facts.</Text></Pressable>}
      </>}
      <View style={s.actions}>{blocked ? button('Edit listing', () => { onClose(); router.replace('/seller'); })
        : button(item.published ? 'Withdraw listing' : 'Confirm publication', () => void save('publish', { id: p.id, version: item.version, published: !item.published, authorized: true }, () => setStep('details')), false, !item.published && !authorized)}</View>
      {problem}
    </SellerDialog>;
  }
  if (step === 'delete') return <SellerDialog title="Delete this record?" theme={theme} onClose={() => setStep('details')}>
    {muted(`This permanently removes the selected ${item.kind}. Related property records must be resolved first.`)}
    <View style={s.actions}>
      <Pressable accessibilityRole="button" disabled={busy} onPress={() => void save('delete', { id: p.id, version: item.version }, onClose)} style={[s.button, { backgroundColor: x.danger }]}><Text style={s.buttonText}>Delete record</Text></Pressable>
      {button('Keep record', () => setStep('details'), true)}
    </View>
    {problem}
  </SellerDialog>;

  const insights = Object.entries(details as Record<string, string>).filter(([key]) => item.insights?.[key]);
  const requests = records.filter(r => r.kind === 'docaccess' && r.propertyId === p.id).sort((a, b) => String(b.requestedAt).localeCompare(String(a.requestedAt)));
  const views = records.filter(r => r.kind === 'docview' && r.propertyId === p.id).sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 8);
  const originals = records.filter(r => r.kind === 'document' && r.propertyId === p.id).length;
  const assigned = data.members.find((m: any) => m.userId === item.assignedTo) as any;
  const pinned = item.lat !== null && item.lat !== undefined && item.lon !== null && item.lon !== undefined;

  return <SellerDialog title="Property details" theme={theme} onClose={onClose}>
    <View style={s.cover}><PropertyCover height={200} property={item} index={0} address={src => src.startsWith('/') ? origin + src : src} onOpen={() => undefined}>{null}</PropertyCover></View>
    <Text style={[s.eyebrow, { color: c.violet }]}>{item.type} / {item.purpose}</Text>
    <Text style={[s.h2, { color: c.ink }]}>{item.title}</Text>
    <View style={s.place}><Feather name="map-pin" size={16} color={x.text} /><Text style={[s.text, s.grow, s.flush, { color: x.text }]}>{item.village}, {item.city}</Text></View>
    <Text style={[s.price, { color: c.violet }]}>{money(item.price)}{item.purpose === 'Rent' ? <Text style={s.per}> / month</Text> : null}</Text>
    <View style={s.metrics}>{[[`${item.area} ${item.unit}`, 'Listed area'], [item.bhk ? `${item.bhk} BHK` : item.facing || 'Not supplied', item.bhk ? 'Bedrooms' : 'Facing'], [item.status, 'Availability'], [item.published ? 'Published' : 'Private draft', 'Listing visibility']].map(([value, label]) => <View key={label} style={[s.metric, { backgroundColor: x.quiet }]}><Text style={[s.factValue, { color: c.ink }]}>{value}</Text><Text style={[s.small, { color: x.text }]}>{label}</Text></View>)}</View>
    {!!item.description && <Text style={[s.text, { color: c.ink }]}>{item.description}</Text>}
    <View style={s.actions}>
      {write && button('Edit listing', () => { onClose(); router.replace('/seller'); })}
      {admin && button(item.published ? 'Withdraw listing' : 'Publish listing', () => { setError(''); setStep('publish'); }, true)}
      {button('Share details', () => void Share.share({ title: String(item.title), message: [item.title, `${item.village}, ${item.city}`, new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(item.price || 0), `${item.area} ${item.unit}`, 'Seller-supplied property facts.'].join('\n') }).catch(() => undefined), true)}
      {admin && <Pressable accessibilityRole="button" accessibilityLabel="Delete property" onPress={() => { setError(''); setStep('delete'); }} style={s.trash}><Feather name="trash-2" size={18} color={c.violet} /></Pressable>}
    </View>

    {heading('Property identity')}
    {([['District', item.district], ['Mandal', item.mandal], ['Plot code', item.plotCode], ['Survey', item.survey], ['Approval reference', item.approval], ['Road width', item.road ? `${item.road} m` : ''], ['Assigned agent', assigned?.name || 'Unassigned']] as const).map(([label, value]) => fact(label, value))}
    {heading('Detailed insights')}
    {insights.map(([key, label]) => fact(label, item.insights[key]))}
    {!Object.values(item.insights || {}).some(Boolean) && muted('Add optional plot, flat or project facts when editing the property.')}
    {pinned && <>
      {heading('Property location')}
      <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(`${maps}${item.lat},${item.lon}`)} style={s.link}><Text style={[s.linkText, { color: c.link }]}>Open directions</Text><Feather name="external-link" size={14} color={c.link} /></Pressable>
      {muted(`${item.lat}, ${item.lon} · ${item.geoSource || 'Seller-entered'} · ${item.geoConfirmed ? 'Seller-confirmed pin' : 'Pin not confirmed'}`)}
    </>}
    {heading('Private document review')}
    {checks.map(check => fact(check, item.checkStatus?.[check] || 'Not started'))}
    {!!item.privateNotes && <Text style={[s.note, { backgroundColor: x.quiet, color: c.ink }]}>{item.privateNotes}</Text>}

    {heading('Original document access')}
    {muted(originals ? `${originals} original documents on file. Buyers must ask first; you choose how long they can view. Viewing is in the iSmart Realty app only, with screenshots and screen recording blocked and a watermark with the buyer name.` : 'Upload documents first. Buyers can then ask to view the originals.')}
    {!requests.length && !!originals && muted('No buyer has asked to view the originals yet.')}
    {requests.map(r => {
      const status = r.status === 'Approved' ? (Date.parse(r.expiresAt) > now ? 'Approved' : 'Expired') : r.status;
      const decide = (decision: string, extra?: object) => void save('docaccess', { id: r.id, version: r.version, decision, ...extra });
      return <View key={r.id} style={[s.request, { borderColor: x.quietLine }]}>
        <Text style={[s.factValue, { color: c.ink }]}>{r.buyerName || 'Buyer'} · {status}</Text>
        <Text style={[s.small, { color: x.text }]}>Asked {date(r.requestedAt)}{status === 'Approved' ? ` · access until ${date(r.expiresAt)}` : ''}</Text>
        {write && <View style={s.actions}>
          {['Pending', 'Declined', 'Expired', 'Revoked'].includes(status) && ([[24, 'Allow 24 hours'], [72, '3 days'], [168, '7 days']] as const).map(([hours, label]) => button(label, () => decide('approve', { hours }), true))}
          {status === 'Pending' && button('Decline', () => decide('decline'), true)}
          {status === 'Approved' && button('Revoke access', () => decide('revoke'), true)}
        </View>}
      </View>;
    })}
    {views.length > 0 && <>{heading('Recent views')}{views.map(v => <Text key={v.id} style={[s.small, { color: x.text }]}>{v.buyerName || 'Buyer'} viewed {v.label} · {date(v.at)}</Text>)}</>}

    {heading('Listing-facts summary')}
    {muted(`${item.type} in ${item.village}, ${item.city}`)}
    {fact('Listed area', `${item.area} ${item.unit}`)}
    {fact('Asking price', `${money(item.price)}${item.purpose === 'Rent' ? ' per month' : ''}`)}
    {!!item.insights?.projectName && fact('Project', item.insights.projectName)}
    {!!item.facing && fact('Facing', item.facing)}
    {fact('Availability', item.status)}
    {problem}
    <View style={s.end} />
  </SellerDialog>;
}

const s = StyleSheet.create({
  cover: { borderRadius: 16, overflow: 'hidden', marginBottom: 14 },
  eyebrow: { fontFamily: font, fontSize: 12, fontWeight: '700', textTransform: 'uppercase' },
  h2: { fontFamily: font, fontSize: 21.6, fontWeight: '800', marginVertical: 4 },
  h3: { fontFamily: font, fontSize: 16, fontWeight: '800', marginTop: 18, marginBottom: 8 },
  place: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  price: { fontFamily: font, fontSize: 24, fontWeight: '800', marginTop: 8 },
  per: { fontSize: 13, fontWeight: '400' },
  text: { fontFamily: font, fontSize: 14, lineHeight: 22, marginBottom: 10 },
  flush: { marginBottom: 0 },
  grow: { flex: 1 },
  small: { fontFamily: font, fontSize: 12, lineHeight: 18 },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 8, marginVertical: 12 },
  metric: { width: '48.5%', padding: 12, borderRadius: 14, gap: 2 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginVertical: 8 },
  button: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderWidth: 1, borderColor: 'transparent', borderRadius: 13 },
  buttonText: { fontFamily: font, fontSize: 13, fontWeight: '600', color: '#FFFFFF' },
  faded: { opacity: 0.6 },
  trash: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  check: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', minHeight: 44 },
  fact: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 9, borderBottomWidth: 1 },
  factLabel: { flex: 1, fontFamily: font, fontSize: 13 },
  factValue: { flexShrink: 1, fontFamily: font, fontSize: 14, fontWeight: '700' },
  note: { fontFamily: font, fontSize: 13, lineHeight: 20, padding: 12, borderRadius: 12, marginTop: 10 },
  request: { paddingVertical: 10, borderBottomWidth: 1 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 },
  linkText: { fontFamily: font, fontSize: 13, fontWeight: '600' },
  end: { height: 20 },
});
