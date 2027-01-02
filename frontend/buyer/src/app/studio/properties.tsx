// Properties with no web page underneath. Adding and editing a listing still open the current Seller screen.
import { useEffect, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import type { WorkspaceData } from '../../../../shared/seller-lib/model';
import { loadTranslations, translateText } from '../../../../shared/seller-lib/seller-i18n';
import PropertiesScreen from '../../seller/screens/PropertiesScreen';
import PropertySheet from '../../seller/components/PropertySheet';
import StudioPage, { type Page } from '../../seller/components/StudioPage';
import { useProperties } from '../../seller/hooks/useProperties';

function Content({ data, origin, theme, language, currency, rates, perform }: Page & { data: WorkspaceData }) {
  const [, setLoaded] = useState('');
  useEffect(() => { void loadTranslations(language).then(() => setLoaded(language)); }, [language]);
  const t = (text: string) => translateText(text, language) ?? text;
  // Settings and notifications can ask for one of the status tabs, or for one property.
  const asked = useLocalSearchParams<{ status?: string; open?: string }>();
  const [openId, setOpenId] = useState(asked.open || '');
  const { list, actions } = useProperties(data, t, () => router.replace('/seller'), setOpenId);
  useEffect(() => { if (asked.status) { actions.status(Number(asked.status)); actions.pickType(0); } }, [asked.status]); // eslint-disable-line react-hooks/exhaustive-deps
  const open = data.records.find(r => r.id === openId);
  return <>
    <PropertiesScreen data={data} list={list} origin={origin} theme={theme} language={language} currency={currency} rates={rates} actions={actions} />
    {open && <PropertySheet key={open.id} property={open} data={data} origin={origin} theme={theme} currency={currency} perform={perform} onClose={() => setOpenId('')} />}
  </>;
}

export default function Properties() {
  return <StudioPage page="Properties">{props => <Content {...props} />}</StudioPage>;
}
