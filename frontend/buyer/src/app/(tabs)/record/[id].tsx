import { useLocalSearchParams } from 'expo-router';
import { RecordTool } from '../../../RecordServices';

// One property record service from the Legal page, opened as its own page.
export default function RecordPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <RecordTool id={String(id || '')} />;
}
