// Map with no web page underneath. Property details open here; the property editor is not converted yet,
// so "Add location" opens the current Seller screen.
import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { canWrite } from '../../../../shared/seller-lib/access';
import { loadTranslations, translateText } from '../../../../shared/seller-lib/seller-i18n';
import MapScreen from '../../seller/screens/MapScreen';
import PropertySheet from '../../seller/components/PropertySheet';
import StudioPage from '../../seller/components/StudioPage';

export default function Map() {
  const [filter, setFilter] = useState(0);
  const [satellite, setSatellite] = useState(false);
  const [openId, setOpenId] = useState('');
  const [, setLoaded] = useState('');
  return <StudioPage page="Map">{({ data, origin, theme, language, currency, perform }) => {
    const open = (data.records.filter(r => r.kind === 'property') as any[]).find(p => p.id === openId);
    return <>
      <Translations language={language} onLoad={setLoaded} />
      <MapScreen data={data} theme={theme} map={{ title: translateText('Map', language) ?? 'Map', filter, satellite, canEdit: canWrite(data.user.role || '') }}
        actions={{ filter: setFilter, layer: index => setSatellite(index === 1), view: id => setOpenId(id), add: () => router.replace('/seller') }} />
      {open && <PropertySheet key={open.id} property={open} data={data} origin={origin} theme={theme} currency={currency} perform={perform} onClose={() => setOpenId('')} />}
    </>;
  }}</StudioPage>;
}

// Draws the page again once the words for the chosen language have loaded.
function Translations({ language, onLoad }: { language: string; onLoad: (language: string) => void }) {
  useEffect(() => { void loadTranslations(language).then(() => onLoad(language)); }, [language, onLoad]);
  return null;
}
