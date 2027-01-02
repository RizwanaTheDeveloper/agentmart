// The frame around a Seller page that runs without any web page: the top bar, bottom menu and side menu,
// moving between pages with Expo Router. Pages that are not converted yet open in the current Seller screen.
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import type { WorkspaceData } from '../../../../shared/seller-lib/model';
import { colors } from '../../palette';
import ChromeBars from './ChromeBars';
import type { Chrome } from '../lib/slot';
import { useSellerNotices } from '../hooks/sellerNotices';

type Props = { data: WorkspaceData; origin: string; theme: 'light' | 'dark'; page: string; full?: boolean; top?: number; children: ReactNode };

const menu: [string, string][] = [['Overview', 'layout-dashboard'], ['Properties', 'building2'], ['Map', 'map-pin'], ['Chats', 'messages-square'], ['Documents', 'files'], ['Research', 'map'], ['Calculator', 'calculator'], ['Reports', 'chart-no-axes-combined'], ['Wallet', 'wallet'], ['Notifications', 'bell'], ['Profile', 'circle-user-round'], ['Settings', 'settings']];
const tabs = ['Overview', 'Properties', 'Map', 'Chats', 'Settings'];
// The pages that have their own route here. The others are still in the current Seller screen.
export const routes: Partial<Record<string, Href>> = { Overview: '/studio/overview' as Href, Properties: '/studio/properties' as Href, Chats: '/studio/chats' as Href, Reports: '/studio/reports' as Href, Documents: '/studio/documents' as Href, Map: '/studio/map' as Href, Calculator: '/studio/calculator' as Href, Wallet: '/studio/wallet' as Href, Profile: '/studio/profile' as Href, Settings: '/studio/settings' as Href, Research: '/studio/research' as Href };

const HEADER = 58, NAV = 69;

export default function StudioShell({ data, origin, theme, page, full, children }: Props) {
  const insets = useSafeAreaInsets();
  const [drawer, setDrawer] = useState(false);
  const [height, setHeight] = useState(0);
  const [width, setWidth] = useState(0);
  const enquiries = (data.records || []).filter(r => r.kind === 'enquiry') as any[];
  const pending = enquiries.filter(e => e.status === 'Pending').length;
  const [now] = useState(() => Date.now());
  const due = enquiries.filter(e => e.nextAt && Date.parse(e.nextAt) < now && !['Completed', 'Not proceeding'].includes(e.stage)).length;
  const notices = useSellerNotices(String(data.user.userId || ''));
  const unread = (data.activity || []).filter(a => (a.kind === 'save' ? notices.prefs.saves : notices.prefs.views) && a.at > notices.seen).length;
  const noticeCount = (notices.prefs.followUps ? due : 0) + unread;
  const counts = (name: string) => name === 'Chats' && notices.prefs.newEnquiries && pending ? [String(pending)] : name === 'Notifications' && noticeCount ? [String(Math.min(noticeCount, 99))] : [];

  function open(name: string) {
    setDrawer(false);
    // Notifications are a page of Settings.
    if (name === 'Notifications') router.replace({ pathname: '/studio/settings', params: { notices: String(Date.now()), from: page === 'Settings' ? '' : page } } as unknown as Href);
    else if (name !== page) router.replace(routes[name] ?? '/seller');
  }
  function press(selector: string, index = 0) {
    if (selector === '.menu-btn') setDrawer(true);
    else if (selector === '.scrim' || selector === '.drawer-close') setDrawer(false);
    else if (selector === '.sidebar nav button') open(menu[index][0]);
    else if (selector === '.mobile-nav button') open(tabs[index]);
    else if (selector === '.sidebar .brand') open('Overview');
    else if (selector === '.topbar .notification') open('Notifications');
    else if (selector === '.topbar .profile-btn') open('Profile');
    else if (selector === '.sa-fab') open('Airaa');
  }

  const icon = (name: string) => menu.find(item => item[0] === name)![1];
  const chrome: Chrome = {
    theme,
    top: { height: HEADER, label: 'Workspace', bell: 'Open notifications', dot: noticeCount > 0 },
    nav: height ? { top: height - NAV, height: NAV, items: tabs.map(name => ({ label: name, icon: icon(name), active: name === page })) } : null,
    drawer: drawer ? { logo: `${origin}/brand-logo.png`, name: data.user.name || 'Seller account', email: data.user.email || '', items: menu.map(([label, iconName]) => ({ label, icon: iconName, active: label === page, counts: counts(label) })) } : null,
    assistant: height ? { x: width - 92, y: height - NAV - 73, width: 72, height: 72 } : null,
  };

  return <View style={[s.screen, { paddingTop: insets.top, backgroundColor: colors.fill }]}>
    <StatusBar style="light" />
    <View style={s.screen} onLayout={e => { setHeight(e.nativeEvent.layout.height); setWidth(e.nativeEvent.layout.width); }}>
      <View style={[s.page, full && { top: 0 }, { backgroundColor: theme === 'dark' ? '#19131F' : '#FDEBF2' }]}>{children}</View>
      {!full && <ChromeBars chrome={chrome} press={press} />}
    </View>
  </View>;
}

const s = StyleSheet.create({
  screen: { flex: 1 },
  page: { position: 'absolute', left: 0, right: 0, top: HEADER, bottom: 0 },
});
