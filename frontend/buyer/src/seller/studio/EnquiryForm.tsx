// Add or update a buyer enquiry. Saving records a task in the workspace; it does not message the buyer.
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { AppText as Text } from '../../AppText';
import Dropdown, { type Option } from '../../Dropdown';
import type { Perform, SellerWorkspace } from '../workspace';
import { Button, Field, Sheet } from './common';
import { attempt, canWrite, enquirySources, isAdmin, recordsOf, stages, type Item, type Notify } from './model';
import { st } from './styles';

const statuses = ['Pending', 'Accepted', 'Declined', 'Closed'];
// "2026-05-14 10:30" (the format the form shows) to an ISO time. Empty means no follow-up is set.
function parseWhen(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed) return '';
  const date = new Date(trimmed.replace(' ', 'T'));
  return isNaN(date.getTime()) ? null : date.toISOString();
}
function whenText(iso?: string) {
  if (!iso) return '';
  const date = new Date(iso);
  if (isNaN(date.getTime())) return '';
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function EnquiryForm({ enquiry, propertyId, workspace, perform, notify, onClose }: {
  enquiry?: Item; propertyId?: string; workspace: SellerWorkspace; perform: Perform; notify: Notify; onClose: () => void;
}) {
  const { records, user } = workspace;
  const properties = recordsOf(records, 'property');
  const admin = isAdmin(user.role);
  const [name, setName] = useState(enquiry?.name || '');
  const [phone, setPhone] = useState(enquiry?.phone || '');
  const [property, setProperty] = useState(enquiry?.propertyId || propertyId || '');
  const [source, setSource] = useState(enquiry?.source || 'Direct enquiry');
  const [stage, setStage] = useState(enquiry?.stage || 'New interest');
  const [status, setStatus] = useState(enquiry?.status || 'Pending');
  const [when, setWhen] = useState(whenText(enquiry?.nextAt));
  const [note, setNote] = useState(enquiry?.note || '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const propertyOptions: Option[] = [{ label: 'Choose a property', value: '' }, ...properties.map(p => ({ label: p.title, value: p.id }))];

  async function save() {
    setError('');
    if (!name.trim()) return setError('Enter the buyer name.');
    if (!/^[6-9][0-9]{9}$/.test(phone.trim())) return setError('Enter a 10-digit mobile number starting with 6, 7, 8 or 9.');
    if (!property) return setError('Choose a property.');
    const nextAt = parseWhen(when);
    if (nextAt === null) return setError('Enter the follow-up as YYYY-MM-DD HH:MM, or leave it empty.');
    setSaving(true);
    const saved = await attempt(() => perform('save', {
      kind: 'enquiry', id: enquiry?.id, version: enquiry?.version,
      data: { ...enquiry, name: name.trim().slice(0, 150), phone: phone.trim(), propertyId: property, source, stage, status: admin ? status : (enquiry?.status || 'Pending'), nextAt, note: note.slice(0, 2000), assignedTo: enquiry?.assignedTo || user.userId },
    }), notify, 'Saved to your workspace');
    setSaving(false);
    if (saved) onClose();
  }

  if (!canWrite(user.role)) return <Sheet title="Enquiry" onClose={onClose}><Text style={[st.muted, { padding: 16 }]}>Your role can view chats but not add or change enquiries.</Text></Sheet>;
  return <Sheet title={enquiry?.id ? 'Update enquiry' : 'Add a buyer enquiry'} onClose={onClose}>
    <ScrollView contentContainerStyle={st.scroll} keyboardShouldPersistTaps="handled">
      <Field label="Buyer name" value={name} onChangeText={setName} maxLength={150} />
      <Field label="Mobile number" value={phone} onChangeText={next => setPhone(next.replace(/\D/g, ''))} keyboardType="phone-pad" maxLength={10} />
      <View style={{ gap: 6 }}><Text style={st.label}>Property</Text><Dropdown title="Property" value={property} options={propertyOptions} onChange={setProperty} /></View>
      <View style={{ gap: 6 }}><Text style={st.label}>Source</Text><Dropdown title="Source" value={source} options={enquirySources.map(value => ({ label: value, value }))} onChange={setSource} /></View>
      <View style={{ gap: 6 }}><Text style={st.label}>Interest stage</Text><Dropdown title="Interest stage" value={stage} options={stages.map(value => ({ label: value, value }))} onChange={setStage} /></View>
      <Field label="Next follow-up (YYYY-MM-DD HH:MM)" value={when} onChangeText={setWhen} placeholder="2026-01-31 10:30" />
      {admin && <View style={{ gap: 6 }}><Text style={st.label}>Enquiry status</Text><Dropdown title="Enquiry status" value={status} options={statuses.map(value => ({ label: value, value }))} onChange={setStatus} /></View>}
      <Field label="Private firm note" value={note} onChangeText={setNote} multiline maxLength={2000} />
      <Text style={st.caption}>Saving records a task. It does not send a message or notification to the buyer.</Text>
      {!!error && <Text style={st.error} accessibilityRole="alert">{error}</Text>}
      <Button label="Save enquiry" disabled={saving} onPress={() => void save()} />
    </ScrollView>
  </Sheet>;
}
