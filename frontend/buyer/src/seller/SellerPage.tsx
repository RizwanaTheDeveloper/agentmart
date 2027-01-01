// One Seller Studio page, for its route under app/seller/. The page's screen is chosen here, and the shared state comes from SellerStudioContext.
import { ScrollView, View } from 'react-native';
import Coins from '../app/coins';
import { Documents } from './studio/Documents';
import Enquiries from './studio/Enquiries';
import MapPage from './studio/MapPage';
import { Notifications } from './studio/Notifications';
import { Overview } from './studio/Overview';
import { Profile } from './studio/Profile';
import Properties from './studio/Properties';
import { Reports } from './studio/Reports';
import type { StudioPage } from './studio/model';
import { st } from './studio/styles';
import SellerCalculators from './SellerCalculators';
import SellerResearch from './SellerResearch';
import SellerSettings from './SellerSettings';
import { useSellerStudio } from './SellerStudioContext';

// Pages that size themselves (their own lists or forms); the others sit in a scroll view.
const selfScrolling: StudioPage[] = ['Wallet', 'Calculator', 'Research', 'Settings'];

export function SellerPage({ page }: { page: StudioPage }) {
  const s = useSellerStudio();
  const { data, token, perform, notify, go, setDetailId, setEditor, setForm, setUploading, openChat, switchToBuyer, signOut } = s;
  if (!data) return null;

  let content;
  if (page === 'Calculator') content = <SellerCalculators />;
  else if (page === 'Research') content = <SellerResearch />;
  else if (page === 'Wallet') content = <Coins seller />;
  else if (page === 'Overview') content = <Overview workspace={data} onNavigate={go} onOpenProperty={p => setDetailId(p.id)} onOpenChat={openChat} onAdd={() => setEditor({})} />;
  else if (page === 'Properties') content = <Properties workspace={data} onOpen={p => setDetailId(p.id)} onAdd={() => setEditor({})} />;
  else if (page === 'Map') content = <MapPage workspace={data} onOpen={p => setDetailId(p.id)} onEdit={p => setEditor({ property: p })} />;
  else if (page === 'Chats') content = <Enquiries workspace={data} onOpen={openChat} onAdd={() => setForm({})} />;
  else if (page === 'Documents') content = <Documents workspace={data} perform={perform} notify={notify} onUpload={() => setUploading(true)} />;
  else if (page === 'Reports') content = <Reports workspace={data} notify={notify} />;
  else if (page === 'Notifications') content = <Notifications workspace={data} onOpenChat={openChat} onOpenProperty={id => setDetailId(id)} />;
  else if (page === 'Profile') content = <Profile workspace={data} onSwitchBuyer={switchToBuyer} onSignOut={signOut} />;
  else content = <SellerSettings token={token} workspace={data} perform={perform} onSignOut={signOut} />;

  return selfScrolling.includes(page)
    ? <View style={st.grow}>{content}</View>
    : <ScrollView style={st.grow} contentContainerStyle={st.scroll} keyboardShouldPersistTaps="handled">{content}</ScrollView>;
}
