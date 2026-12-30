import { useLocalSearchParams } from 'expo-router';
import SurveyPage from '../../../SurveyPage';

export default function Survey() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <SurveyPage key={String(id)} id={String(id || '')} />;
}
