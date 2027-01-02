// Reports, as on the web: three figures, the enquiry pipeline with its CSV link, and recent workspace activity.
// Exports go through the phone's share sheet.
import { Pressable, Share, View } from 'react-native';
import { AppText as Text } from '../../AppText';
import { colors, isDarkTheme } from '../../theme';
import { money } from '../../components';
import type { SellerWorkspace } from '../workspace';
import { Bar, Button, Section } from './common';
import { formatWhen, recordsOf, stages, toCsv, type Notify } from './model';
import { st } from './styles';

export function Reports({ workspace, notify }: { workspace: SellerWorkspace; notify: Notify }) {
  const { records } = workspace;
  const properties = recordsOf(records, 'property'), enquiries = recordsOf(records, 'enquiry');
  const sum = (purpose: string) => properties.filter(p => p.purpose === purpose).reduce((total, p) => total + (Number(p.price) || 0), 0);
  const audit = recordsOf(records, 'audit').slice(0, 12);
  const dark = isDarkTheme();

  function exportCsv(kind: 'property' | 'enquiry') {
    void Share.share({ title: `seller-${kind}.csv`, message: toCsv(kind, records) }).catch(() => notify('Could not open the share menu on this device.'));
  }

  const figures: [string, string][] = [
    [money(sum('Sale')), 'Sale asking value'],
    [money(sum('Rent')), 'Monthly rental asking value'],
    [String(enquiries.filter(e => e.stage === 'Completed').length), 'Completed enquiries'],
  ];

  return <View style={{ gap: 12 }}>
    <View style={st.between}>
      <Text style={[st.heading, { color: colors.green, fontSize: 28, fontWeight: '800' }]}>Reports</Text>
      <Button label="Export properties" variant="ghost" icon="download-outline" onPress={() => exportCsv('property')} />
    </View>
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {figures.map(([value, label]) => <View key={label} style={{ flex: 1, backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.outline, padding: 10, gap: 4 }}>
        <Text style={{ color: colors.green, fontSize: 17, fontWeight: '800' }} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
        <Text style={st.caption}>{label}</Text>
      </View>)}
    </View>
    <Section title="Enquiry pipeline" action={<Pressable accessibilityRole="button" onPress={() => exportCsv('enquiry')} hitSlop={6}>
      <Text style={{ color: colors.green, fontSize: 14, fontWeight: '700' }}>Export CSV</Text>
    </Pressable>}>
      {stages.map(stage => <Bar key={stage} label={stage} value={enquiries.filter(e => e.stage === stage).length} total={enquiries.length} />)}
    </Section>
    <Section title="Recent workspace activity">
      {audit.map(entry => <View key={entry.id} style={[st.row, { alignItems: 'flex-start' }]}>
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.green, marginTop: 6 }} />
        <View style={[st.grow, { gap: 2 }]}>
          <Text style={st.body}>{String(entry.action || '').replaceAll('.', ' ')}</Text>
          <Text style={st.caption}>{entry.actor} · {formatWhen(entry.created)}</Text>
        </View>
      </View>)}
      {!audit.length && <Text style={st.muted}>Your saved changes and access events will appear here.</Text>}
    </Section>
    <Text style={st.caption}>Figures are seller-entered asking values, not valuations.</Text>
  </View>;
}
