// Overview with no web page underneath. Property details open here; the pages that are not converted yet
// (editor, Properties, Chats) open in the current Seller screen.
import { useState } from 'react';
import { router, type Href } from 'expo-router';
import OverviewScreen from '../../seller/screens/OverviewScreen';
import PropertySheet from '../../seller/components/PropertySheet';
import StudioPage from '../../seller/components/StudioPage';

export default function Overview() {
  const [openId, setOpenId] = useState('');
  return <StudioPage page="Overview">{({ data, origin, theme, language, currency, rates, perform }) => {
    const properties = (data.records || []).filter(r => r.kind === 'property') as any[];
    const open = properties.find(p => p.id === openId);
    function press(selector: string, index = 0) {
      if (selector.endsWith('.property-grid .card-title')) setOpenId(properties[index]?.id ?? '');
      else if (selector.endsWith('.drafts-review .followup-row')) setOpenId(properties.filter(p => !p.published)[index]?.id ?? '');
      else if (selector.endsWith('.metric') && index < 2 || selector.endsWith('.drafts-review .text-btn')) router.replace('/studio/properties' as Href);
      else if (selector.endsWith('.followups .followup-row')) router.replace({ pathname: '/studio/chats', params: { open: (data.records.filter(r => r.kind === 'enquiry')[index] as any)?.id } } as unknown as Href);
      else if (selector.endsWith('.metric') || selector.endsWith('.due-banner') || selector.endsWith('.followups .text-btn')) router.replace('/studio/chats' as Href);
      else router.replace('/seller');
    }
    return <>
      <OverviewScreen data={data} origin={origin} theme={theme} language={language} currency={currency} rates={rates} newViews={[]} press={press} />
      {open && <PropertySheet key={open.id} property={open} data={data} origin={origin} theme={theme} currency={currency} perform={perform} onClose={() => setOpenId('')} />}
    </>;
  }}</StudioPage>;
}
