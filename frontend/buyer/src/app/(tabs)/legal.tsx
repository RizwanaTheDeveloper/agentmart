import { Intro, Screen } from '../../components';
import CourtCaseCard from '../../CourtCaseCard';
import { t } from '../../i18n';
import RecordServices from '../../RecordServices';

// The Legal tab: free property record services as tiles, and the court case search.
export default function Legal() {
  return <Screen>
    <Intro noEyebrow title={t('Legal')} subtitle={t('Check land records, taxes, court cases and approvals before you pay.')} />
    <RecordServices />
    <CourtCaseCard />
  </Screen>;
}
