// Properties with no web page underneath. Adding and editing a listing still open the current Seller screen.
import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import type { WorkspaceData } from '../../../../seller/lib/model';
import { loadTranslations, translateText } from '../../../../seller/lib/seller-i18n';
import PropertiesScreen from '../../seller/modules/PropertiesScreen';
import PropertySheet from '../../seller/native/PropertySheet';
import StudioPage, { type Page } from '../../seller/native/StudioPage';
import { useProperties } from '../../seller/native/useProperties';

function Content({ data, origin, theme, language, currency, perform }: Page & { data: WorkspaceData }) {
  const [, setLoaded] = useState('');
  useEffect(() => { void loadTranslations(language).then(() => setLoaded(language)); }, [language]);
  const t = (text: string) => translateText(text, language) ?? text;
  const [openId, setOpenId] = useState('');
  const { list, actions } = useProperties(data, t, () => router.replace('/seller'), setOpenId);
  const open = data.records.find(r => r.id === openId);
  return <>
    <PropertiesScreen data={data} list={list} origin={origin} theme={theme} language={language} currency={currency} rates={null} actions={actions} />
    {open && <PropertySheet key={open.id} property={open} data={data} origin={origin} theme={theme} currency={currency} perform={perform} onClose={() => setOpenId('')} />}
  </>;
}

export default function Properties() {
  return <StudioPage page="Properties">{props => <Content {...props} />}</StudioPage>;
}
