// Documents: the private originals on file for each property. Only owners and managers upload or delete them.
// Downloading originals is not in the app yet: the server returns a binary file, and the app's seller client reads JSON (see the report).
import Ionicons from '@expo/vector-icons/Ionicons';
import { Alert, View } from 'react-native';
import { AppText as Text } from '../../AppText';
import { colors } from '../../theme';
import type { Perform, SellerWorkspace } from '../workspace';
import { Button, Empty } from './common';
import { attempt, isAdmin, propertyTitle, recordsOf, type Item, type Notify } from './model';
import { st } from './styles';

export function Documents({ workspace, perform, notify, onUpload }: { workspace: SellerWorkspace; perform: Perform; notify: Notify; onUpload: () => void }) {
  const { records, user } = workspace;
  const documents = recordsOf(records, 'document');
  const admin = isAdmin(user.role);

  function confirmDelete(document: Item) {
    Alert.alert('Delete this record?', `This permanently removes "${document.label}" for ${document.filename}.`, [
      { text: 'Keep record', style: 'cancel' },
      { text: 'Delete record', style: 'destructive', onPress: () => void attempt(() => perform('delete', { id: document.id, version: document.version }), notify, 'Record deleted') },
    ]);
  }

  return <View style={{ gap: 12 }}>
    <View style={st.between}>
      <Text style={st.heading}>Documents</Text>
      {admin && <Button label="Upload document" icon="cloud-upload-outline" onPress={onUpload} />}
    </View>
    <Text style={st.muted}>The details that build confidence. Keep title deeds, approvals, layouts and other source files with their properties.</Text>
    {documents.map(document => <View key={document.id} style={[st.panel, { flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
      <Ionicons name="document-text-outline" size={24} color={colors.green} />
      <View style={st.grow}>
        <Text style={st.subheading}>{document.label}</Text>
        <Text style={st.caption} numberOfLines={1}>{document.filename} · {propertyTitle(records, document.propertyId)}</Text>
      </View>
      {admin && <Button label="Delete" variant="danger" icon="trash-outline" onPress={() => confirmDelete(document)} />}
    </View>)}
    {!documents.length && <Empty title="An organized place for your documents" text="Keep title deeds, approvals, layouts and other source files with their properties."
      action={admin ? <Button label="Upload document" icon="cloud-upload-outline" onPress={onUpload} /> : undefined} />}
  </View>;
}
