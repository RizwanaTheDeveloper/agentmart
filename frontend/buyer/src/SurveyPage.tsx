import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable } from 'react-native';
import { AppText as Text } from './AppText';
import { Screen } from './components';
import { t } from './i18n';
import PlotReport, { type PlotRecord } from './PlotReport';
import { registerToolRun } from './register';
import { useBuyerAuth } from './state';
import { colors } from './theme';

// One plot's full report on its own page. It is a land record: charged once, then free.
export default function SurveyPage({ id }: { id: string }) {
  const auth = useBuyerAuth();
  const [data, setData] = useState<PlotRecord | null>(null), [error, setError] = useState('');
  useEffect(() => {
    if (!auth.signedIn) return;
    void (async () => {
      try {
        const answer = await registerToolRun('plot', { ipr_id: id, view: 'land-record' }, await auth.getToken());
        if (answer.data) setData(answer.data as PlotRecord); else setError(t('No record was found.'));
      } catch (e) { setError(e instanceof Error ? e.message : t('Could not load this record. Try again later.')); }
    })();
  }, [id, auth.signedIn]); // eslint-disable-line react-hooks/exhaustive-deps
  return <Screen>
    <Pressable accessibilityRole="button" accessibilityLabel={t('Back')} hitSlop={10} onPress={() => (router.canGoBack() ? router.back() : router.replace('/legal'))}><Ionicons name="arrow-back" size={24} color={colors.green} /></Pressable>
    {data ? <PlotReport data={data} /> : error ? <Text accessibilityRole="alert" style={{ color: colors.danger }}>{error}</Text> : <ActivityIndicator color={colors.green} />}
  </Screen>;
}
