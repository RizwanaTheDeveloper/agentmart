// Research with no web page underneath: plot references, legal search and investment scenarios.
// Starting a listing opens the current Seller screen, as the property editor is not converted yet.
import { useState } from 'react';
import { router } from 'expo-router';
import { useAuth } from '../../auth/AuthProvider';
import ResearchScreen from '../../seller/screens/ResearchScreen';
import PlotReferences from '../../seller/components/PlotReferences';
import StudioPage from '../../seller/components/StudioPage';

export default function Research() {
  const [tab, setTab] = useState<0 | 1 | 2>(0);
  const account = useAuth().session?.user.id || '';
  return <StudioPage page="Research">{({ data, origin, theme, language, currency, rates, perform }) =>
    <ResearchScreen tab={tab} origin={origin} userId={data.user.userId || ''} theme={theme} language={language} currency={currency} rates={rates} onTab={index => setTab(index as 0 | 1 | 2)}
      plots={<PlotReferences data={data} origin={origin} account={account} theme={theme} language={language} perform={perform} onStartListing={() => router.replace('/seller')} />} />
  }</StudioPage>;
}
