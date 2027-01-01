import { Intro, Screen } from '../../components';
import { t } from '../../i18n';
import RecordServices from '../../RecordServices';

// The Legal tab: free property record services as tiles. Court cases are searched from their own tile.
export default function Legal() {
  return <Screen>
    <Intro noEyebrow title={t('Legal')} subtitle={t('Check land records, taxes, court cases and approvals before you pay.')} />
    <RecordServices />
  </Screen>;
}
