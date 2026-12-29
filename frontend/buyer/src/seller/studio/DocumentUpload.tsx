// Upload a private document (PDF, JPEG or PNG, below 500 KiB) to a property. The file is sent to the server as base64, as the web does.
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { AppText as Text } from '../../AppText';
import Dropdown from '../../Dropdown';
import type { Perform, SellerWorkspace } from '../workspace';
import { Button, Sheet } from './common';
import { attempt, documentLabels, recordsOf, type Notify } from './model';
import { st } from './styles';

const MAX_BYTES = 512000;

export function DocumentUpload({ workspace, perform, notify, onClose }: { workspace: SellerWorkspace; perform: Perform; notify: Notify; onClose: () => void }) {
  const properties = recordsOf(workspace.records, 'property');
  const [propertyId, setPropertyId] = useState(''), [label, setLabel] = useState(documentLabels[0]);
  const [file, setFile] = useState<{ uri: string; name: string; mime: string; size?: number } | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');

  async function pick() {
    const picked = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/jpeg', 'image/png'], copyToCacheDirectory: true }).catch(() => null);
    const asset = picked && !picked.canceled ? picked.assets[0] : null;
    if (!asset) return;
    if ((asset.size ?? 0) > MAX_BYTES) { setError('Choose a file below 500 KiB.'); setFile(null); return; }
    setError('');
    setFile({ uri: asset.uri, name: asset.name, mime: asset.mimeType || 'application/octet-stream', size: asset.size });
  }

  async function upload() {
    if (!file || !propertyId) { setError('Choose a property and a file.'); return; }
    setBusy(true); setError('');
    try {
      const data = await new File(file.uri).base64();
      // The base64 text is about a third larger than the file, so this also stops files that came in without a size.
      if (data.length * 0.75 > MAX_BYTES) throw Error('Choose a file below 500 KiB.');
      const saved = await attempt(() => perform('document', { propertyId, label, filename: file.name, mime: file.mime, data }), notify, 'Private document uploaded');
      if (saved) onClose();
    } catch (cause) {
      setError((cause as Error).message || 'Could not read that file. Try another one.');
    } finally {
      setBusy(false);
    }
  }

  return <Sheet title="Upload a private document" onClose={onClose}>
    <ScrollView contentContainerStyle={st.scroll} keyboardShouldPersistTaps="handled">
      <Text style={st.muted}>PDF, JPEG or PNG, below 500 KiB.</Text>
      <View style={{ gap: 6 }}><Text style={st.label}>Property</Text>
        <Dropdown title="Property" value={propertyId} onChange={setPropertyId}
          options={[{ label: 'Select a property', value: '' }, ...properties.map(p => ({ label: p.title, value: p.id }))]} />
      </View>
      <View style={{ gap: 6 }}><Text style={st.label}>Document type</Text>
        <Dropdown title="Document type" value={label} onChange={setLabel} options={documentLabels.map(value => ({ label: value, value }))} />
      </View>
      <Button label={file ? 'Choose a different file' : 'Choose a file'} variant="ghost" icon="document-attach-outline" onPress={() => void pick()} />
      {file && <Text style={st.caption}>{file.name}{file.size ? ` · ${Math.round(file.size / 1024)} KiB` : ''}</Text>}
      {!!error && <Text style={st.error} accessibilityRole="alert">{error}</Text>}
      <Button label={busy ? 'Uploading…' : 'Upload encrypted file'} icon="cloud-upload-outline" disabled={busy || !file || !propertyId} onPress={() => void upload()} />
    </ScrollView>
  </Sheet>;
}
