// Reports: asking values, the enquiry pipeline, recent workspace activity, and CSV exports (sent through the phone's share sheet).
import { Share, View } from 'react-native';
import { AppText as Text } from '../../AppText';
import { colors } from '../../theme';
import { money } from '../../components';
import type { SellerWorkspace } from '../workspace';
import { Bar, Button, Metric, Section } from './common';
import { formatWhen, recordsOf, stages, toCsv, type Notify } from './model';
import { st } from './styles';

export function Reports({ workspace, notify }: { workspace: SellerWorkspace; notify: Notify }) {
  const { records } = workspace;
  const properties = recordsOf(records, 'property'), enquiries = recordsOf(records, 'enquiry');
  const sum = (purpose: string) => properties.filter(p => p.purpose === purpose).reduce((total, p) => total + (Number(p.price) || 0), 0);
  const audit = recordsOf(records, 'audit').slice(0, 12);

  function exportCsv(kind: 'property' | 'enquiry') {
    void Share.share({ title: `seller-${kind}.csv`, message: toCsv(kind, records) }).catch(() => notify('Could not open the share menu on this device.'));
  }

  return <View style={{ gap: 12 }}>
    <View style={st.between}>
      <Text style={st.heading}>Reports</Text>
      <Button label="Export properties" variant="ghost" icon="download-outline" onPress={() => exportCsv('property')} />
    </View>
    <Text style={st.muted}>See the bigger picture.</Text>
    <View style={st.wrap}>
      <Metric value={money(sum('Sale'))} label="Sale asking value" icon="cash-outline" />
      <Metric value={money(sum('Rent'))} label="Monthly rental asking value" icon="home-outline" />
      <Metric value={enquiries.filter(e => e.stage === 'Completed').length} label="Completed enquiries" icon="checkmark-done-outline" />
    </View>
    <Section title="Enquiry pipeline" action={<Button label="Export CSV" variant="ghost" onPress={() => exportCsv('enquiry')} />}>
      {stages.map(stage => <Bar key={stage} label={stage} value={enquiries.filter(e => e.stage === stage).length} total={enquiries.length} />)}
    </Section>
    <Section title="Recent workspace activity">
      {audit.map(entry => <View key={entry.id} style={{ gap: 2 }}>
        <Text style={st.body}>{String(entry.action || '').replaceAll('.', ' ')}</Text>
        <Text style={st.caption}>{entry.actor} · {formatWhen(entry.created)}</Text>
      </View>)}
      {!audit.length && <Text style={st.muted}>Your saved changes and access events will appear here.</Text>}
    </Section>
    <Text style={[st.caption, { color: colors.muted }]}>Figures are seller-entered asking values, not valuations.</Text>
  </View>;
}
