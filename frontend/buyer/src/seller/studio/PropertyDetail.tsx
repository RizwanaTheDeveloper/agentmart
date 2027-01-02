// One property in full: photos, the listing facts, private review, and the original-document access requests (as the web detail sheet).
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Alert, Image, Linking, ScrollView, Share, Switch, useWindowDimensions, View } from 'react-native';
import { AppText as Text } from '../../AppText';
import { colors } from '../../theme';
import { money } from '../../components';
import { propertyDetailLabels } from '../../../../shared/property-fields';
import { GOOGLE_MAPS_SEARCH_URL } from '../../../../shared/seller/constants';
import type { Perform, SellerWorkspace } from '../workspace';
import { Badge, Button, Fact, Section, Sheet } from './common';
import SellerMap from './SellerMap';
import { visibilityOf, type Item } from './property-view';
import { attempt, canWrite, checks, isAdmin, personName, recordsOf, located, type Notify } from './model';
import { st } from './styles';

type Props = {
  property: Item; workspace: SellerWorkspace; perform: Perform; notify: Notify;
  onClose: () => void; onEdit: (property: Item) => void; onAddEnquiry: (property: Item) => void;
};

// Whether a buyer's access to an original document is live now, or has run out.
function liveStatus(request: Item) {
  if (request.status === 'Approved') return Date.parse(request.expiresAt) > Date.now() ? 'Approved' : 'Expired';
  return request.status as string;
}
const accessWindows: [number, string][] = [[24, 'Allow 24 hours'], [72, '3 days'], [168, '7 days']];

export function PropertyDetail({ property: p, workspace, perform, notify, onClose, onEdit, onAddEnquiry }: Props) {
  const { records, members, user } = workspace;
  const { width } = useWindowDimensions();
  const [publishing, setPublishing] = useState(false), [authorized, setAuthorized] = useState(false), [busy, setBusy] = useState(false);
  const admin = isAdmin(user.role), writable = canWrite(user.role);
  const photos: string[] = (Array.isArray(p.photos) ? p.photos : []).filter((src: unknown): src is string => typeof src === 'string' && !!src && !src.startsWith('agentmart-video:'));
  if (!photos.length && typeof p.photo === 'string' && p.photo && !p.photo.startsWith('agentmart-video:')) photos.push(p.photo);
  const requests = recordsOf(records, 'docaccess').filter(record => record.propertyId === p.id).sort((a, b) => String(b.requestedAt).localeCompare(String(a.requestedAt)));
  const views = recordsOf(records, 'docview').filter(record => record.propertyId === p.id).sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 8);
  const documentCount = recordsOf(records, 'document').filter(record => record.propertyId === p.id).length;
  const insights = Object.entries(propertyDetailLabels).filter(([key]) => p.insights?.[key]);
  const hasLocation = located(p);

  // Writes go through perform. The sheet closes itself after a delete, and shows the reply in a toast.
  async function write(action: string, values: Record<string, unknown>, success: string) {
    setBusy(true);
    const result = await attempt(() => perform(action, values), notify, success);
    setBusy(false);
    return result;
  }
  async function togglePublish() {
    const done = await write('publish', { id: p.id, version: p.version, published: !p.published, authorized: true }, p.published ? 'Listing withdrawn' : 'Listing published');
    if (done) { setPublishing(false); setAuthorized(false); }
  }
  function confirmDelete() {
    Alert.alert('Delete this record?', `This permanently removes the property "${p.title}". Related property records must be resolved first.`, [
      { text: 'Keep record', style: 'cancel' },
      { text: 'Delete record', style: 'destructive', onPress: async () => { if (await write('delete', { id: p.id, version: p.version }, 'Record deleted')) onClose(); } },
    ]);
  }
  function share() {
    const text = [p.title, `${p.village}, ${p.city}`, money(Number(p.price) || 0), `${p.area} ${p.unit}`, 'Seller-supplied property facts.'].join('\n');
    void Share.share({ title: p.title, message: text }).catch(() => notify('Could not open the share menu on this device.'));
  }

  return <Sheet title="Property details" onClose={onClose}>
    <ScrollView contentContainerStyle={st.scroll} keyboardShouldPersistTaps="handled">
      {photos.length
        ? <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} style={{ borderRadius: 16 }}>
          {photos.map((src, index) => <Image key={index} source={{ uri: src }} accessibilityLabel={`${p.title} photo ${index + 1}`}
            style={{ width: width - 32, height: 220, backgroundColor: colors.soft, borderRadius: 16, marginRight: photos.length > 1 ? 8 : 0 }} resizeMode="cover" />)}
        </ScrollView>
        : <View style={{ height: 160, borderRadius: 16, backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="business-outline" size={40} color={colors.green} /></View>}

      <View style={st.between}>
        <View style={[{ gap: 4 }, st.grow]}>
          <Text style={[st.caption, { color: colors.green, fontWeight: '700' }]}>{p.type} / {p.purpose}</Text>
          <Text style={[st.heading, { fontSize: 20, lineHeight: 26 }]}>{p.title}</Text>
          <View style={st.row}><Ionicons name="location-outline" size={15} color={colors.muted} /><Text style={st.muted}>{p.village}, {p.city}</Text></View>
        </View>
        <Text style={{ color: colors.green, fontSize: 20, fontWeight: '800', textAlign: 'right' }}>
          {money(Number(p.price) || 0)}{p.purpose === 'Rent' ? <Text style={st.caption}> / month</Text> : null}
        </Text>
      </View>

      <View style={st.wrap}>
        {[[`${p.area} ${p.unit}`, 'Listed area'], [p.bhk ? `${p.bhk} BHK` : p.facing || 'Not supplied', p.bhk ? 'Bedrooms' : 'Facing'], [p.status, 'Availability'], [visibilityOf(p), 'Listing visibility']]
          .map(([value, label]) => <View key={label} style={{ width: '48%', backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.line, padding: 12, gap: 2 }}>
            <Text style={st.subheading}>{value}</Text><Text style={st.caption}>{label}</Text>
          </View>)}
      </View>

      {!!p.description && <Text style={st.body}>{p.description}</Text>}

      <View style={st.wrap}>
        {writable && <Button label="Edit listing" icon="create-outline" onPress={() => onEdit(p)} />}
        {admin && <Button label={p.published ? 'Withdraw listing' : 'Publish listing'} icon="globe-outline" variant="ghost" onPress={() => setPublishing(value => !value)} />}
        <Button label="Share details" icon="share-outline" variant="ghost" onPress={share} />
        {writable && <Button label="Add enquiry" icon="chatbubble-outline" variant="ghost" onPress={() => onAddEnquiry(p)} />}
        {admin && <Button label="Delete" icon="trash-outline" variant="danger" onPress={confirmDelete} />}
      </View>

      {publishing && admin && <Section title={p.published ? 'Withdraw this listing?' : 'Ready to publish?'}>
        <Text style={st.muted}>{p.published
          ? 'The property will remain in your private inventory.'
          : 'Publishing marks this listing as available for buyer discovery through a connected marketplace. This seller-only app does not include a public buyer catalogue.'}</Text>
        {!p.published && p.status !== 'Available'
          ? <Text style={st.error} accessibilityRole="alert">{`This listing can't be published yet because its availability is "${p.status}". Set the availability to "Available" in Edit listing, then publish.`}</Text>
          : <>
            {!p.published && <View style={st.row}>
              <Switch value={authorized} onValueChange={setAuthorized} accessibilityLabel="I am authorized to advertise this property" />
              <Text style={[st.body, st.grow]}>I am authorized to advertise this property and have reviewed the listing facts.</Text>
            </View>}
            <Button label={p.published ? 'Withdraw listing' : 'Confirm publication'} disabled={busy || (!p.published && !authorized)} onPress={togglePublish} />
          </>}
      </Section>}

      <Section title="Property identity">
        <Fact label="District" value={p.district} /><Fact label="Mandal" value={p.mandal} /><Fact label="Plot code" value={p.plotCode} />
        <Fact label="Survey" value={p.survey} /><Fact label="Approval reference" value={p.approval} />
        <Fact label="Road width" value={p.road ? `${p.road} m` : ''} /><Fact label="Assigned agent" value={personName(members, p.assignedTo)} />
      </Section>

      <Section title="Detailed insights">
        {insights.length
          ? insights.map(([key, label]) => <Fact key={key} label={label} value={String(p.insights[key])} />)
          : <Text style={st.muted}>Add optional plot, flat or project facts when editing the property.</Text>}
      </Section>

      {hasLocation && <Section title="Property location">
        <SellerMap pins={[{ id: p.id, lat: Number(p.lat), lon: Number(p.lon), title: p.title, published: !!p.published }]} selectedId={p.id} />
        <Button label="Open directions" icon="navigate-outline" variant="ghost" onPress={() => void Linking.openURL(`${GOOGLE_MAPS_SEARCH_URL}${p.lat},${p.lon}`).catch(() => notify('No application could open this map link.'))} />
        <Text style={st.caption}>{p.lat}, {p.lon} · {p.geoSource || 'Seller-entered'} · {p.geoConfirmed ? 'Seller-confirmed pin' : 'Pin not confirmed'}</Text>
      </Section>}

      <Section title="Private document review">
        {checks.map(check => <View key={check} style={[st.between, { alignItems: 'flex-start' }]}>
          <Text style={[st.body, st.grow]}>{check}</Text>
          <Badge label={p.checkStatus?.[check] || 'Not started'} live={p.checkStatus?.[check] === 'Reviewed'} />
        </View>)}
        {!!p.privateNotes && <Text style={st.muted}>{p.privateNotes}</Text>}
      </Section>

      <Section title="Original document access">
        <Text style={st.muted}>{documentCount
          ? `${documentCount} original documents on file. Buyers must ask first; you choose how long they can view. Viewing is in the iSmart Realty app only, with screenshots and screen recording blocked and a watermark with the buyer name.`
          : 'Upload documents first. Buyers can then ask to view the originals.'}</Text>
        {!requests.length && !!documentCount && <Text style={st.muted}>No buyer has asked to view the originals yet.</Text>}
        {requests.map(request => {
          const status = liveStatus(request);
          return <View key={request.id} style={{ gap: 8, paddingTop: 8, borderTopWidth: 1, borderColor: colors.line }}>
            <View style={st.between}>
              <View style={st.grow}>
                <Text style={st.subheading}>{request.buyerName || 'Buyer'}</Text>
                <Text style={st.caption}>Asked {new Date(request.requestedAt).toLocaleDateString('en-IN')}{status === 'Approved' ? ` · access until ${new Date(request.expiresAt).toLocaleString('en-IN')}` : ''}</Text>
              </View>
              <Badge label={status} live={status === 'Approved'} />
            </View>
            {writable && <View style={st.wrap}>
              {['Pending', 'Declined', 'Expired', 'Revoked'].includes(status) && accessWindows.map(([hours, label]) => <Button key={hours} label={label} variant="ghost" disabled={busy}
                onPress={() => void write('docaccess', { id: request.id, version: request.version, decision: 'approve', hours }, 'Access granted')} />)}
              {status === 'Pending' && <Button label="Decline" variant="danger" disabled={busy} onPress={() => void write('docaccess', { id: request.id, version: request.version, decision: 'decline' }, 'Request declined')} />}
              {status === 'Approved' && <Button label="Revoke access" variant="danger" disabled={busy} onPress={() => void write('docaccess', { id: request.id, version: request.version, decision: 'revoke' }, 'Access revoked')} />}
            </View>}
          </View>;
        })}
        {!!views.length && <View style={{ gap: 6, paddingTop: 8 }}>
          <Text style={st.label}>Recent views</Text>
          {views.map(view => <Text key={view.id} style={st.body}><Text style={st.subheading}>{view.buyerName || 'Buyer'}</Text> viewed {view.label} · {new Date(view.at).toLocaleString('en-IN')}</Text>)}
        </View>}
      </Section>
    </ScrollView>
  </Sheet>;
}
