// Documents: the private originals on file for each property, in one panel as on the web. Only owners and managers upload or delete them.
// Downloading originals is not in the app yet: the server returns a binary file, and the app's seller client reads JSON (see the report).
import Ionicons from '@expo/vector-icons/Ionicons';
import { Alert, Pressable, View } from 'react-native';
import { AppText as Text } from '../../AppText';
import { colors, isDarkTheme } from '../../theme';
import type { Perform, SellerWorkspace } from '../workspace';
import { Button, Empty } from './common';
import { attempt, isAdmin, propertyTitle, recordsOf, type Item, type Notify } from './model';
import { st } from './styles';

export function Documents({ workspace, perform, notify, onUpload }: { workspace: SellerWorkspace; perform: Perform; notify: Notify; onUpload: () => void }) {
  const { records, user } = workspace;
  const documents = recordsOf(records, 'document');
  const admin = isAdmin(user.role);
  const dark = isDarkTheme();

  function confirmDelete(document: Item) {
    Alert.alert('Delete this record?', `This permanently removes "${document.label}" for ${document.filename}.`, [
      { text: 'Keep record', style: 'cancel' },
      { text: 'Delete record', style: 'destructive', onPress: () => void attempt(() => perform('delete', { id: document.id, version: document.version }), notify, 'Record deleted') },
    ]);
  }

  return <View style={{ gap: 12 }}>
    <View style={st.between}>
      <Text style={[st.heading, { color: colors.green, fontSize: 28, fontWeight: '800' }]}>Documents</Text>
      {admin && <Button label="Upload document" icon="cloud-upload-outline" onPress={onUpload} />}
    </View>
    {documents.length
      ? <View style={{ backgroundColor: colors.surface, borderRadius: 22, borderWidth: 1, borderColor: colors.outline, overflow: 'hidden' }}>
        {documents.map((document, index) => <View key={document.id} style={[st.row, { padding: 14, gap: 12, borderTopWidth: index ? 1 : 0, borderColor: colors.line }]}>
          <Ionicons name="document-text-outline" size={23} color={colors.green} />
          <View style={[st.grow, { gap: 2 }]}>
            <Text style={st.subheading} numberOfLines={1}>{document.label}</Text>
            <Text style={st.caption} numberOfLines={1}>{document.filename} · {propertyTitle(records, document.propertyId)}</Text>
          </View>
          {admin && <View style={st.row}>
            <Pressable accessibilityRole="button" accessibilityLabel={`Download ${document.filename}`} hitSlop={6}
              onPress={() => notify('Downloading originals is not in the app yet.')}
              style={[st.iconButton, { backgroundColor: colors.soft }]}>
              <Ionicons name="download-outline" size={18} color={colors.green} />
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={`Delete ${document.filename}`} hitSlop={6} onPress={() => confirmDelete(document)}
              style={[st.iconButton, { backgroundColor: colors.dangerSoft }]}>
              <Ionicons name="trash-outline" size={17} color={colors.danger} />
            </Pressable>
          </View>}
        </View>)}
      </View>
      : <Empty title="An organized place for your documents" text="Keep title deeds, approvals, layouts and other source files with their properties."
        action={admin ? <Button label="Upload document" icon="cloud-upload-outline" onPress={onUpload} /> : undefined} />}
  </View>;
}
