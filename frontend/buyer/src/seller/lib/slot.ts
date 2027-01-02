// What Seller Studio (DOM) tells the app when a page has a React Native screen: where to draw it and with what.
import type { WorkspaceData } from '../../../../shared/seller-lib/model';
import type { Rates } from '../../../../shared/currency-math';

export const MODULE_PREFIX = 'agentmart:module:';
export type Box = { x: number; y: number; width: number; height: number };
// What the web Properties page is currently showing: its filters, and the property ids it lists.
// The open "More filters" panel. 'index' is the control's place among its kind in the web panel.
export type Filters = {
  title: string; summary: string; close: string; clear: string; apply: string;
  groups: { title: string; pair: boolean; chips: { label: string; on: boolean; index: number }[];
    fields: ({ kind: 'input'; label: string; value: string; numeric: boolean; index: number } | { kind: 'select'; label: string; value: string; index: number })[] }[];
};
export type PropertyList = { panel: Filters | null; ids: string[]; newViews: string[]; status: number; search: string; type: string; sort: string; layout: 'grid' | 'list'; filters: number };
// The web Chats page as it stands: its texts, and the rows it lists.
export type ChatList = {
  title: string; placeholder: string; search: string; filter: number; filters: { label: string; count: string }[]; refreshing: boolean;
  rows: { initial: string; name: string; time: string; unreadCount: string; property: string; preview: string; unread: boolean }[];
  empty: { title: string; text: string } | null;
};
export type ChatItem = { kind: 'day' | 'empty' | 'message'; body: string; mine?: boolean; first?: boolean; pending?: boolean; time?: string; tick?: '' | 'sent' | 'read' };
export type Chat = { initial: string; name: string; property: string; notes: string[]; actions: { label: string; disabled: boolean }[]; items: ChatItem[]; draft: string; placeholder: string; canWrite: boolean };
// The web Map page's choices: 0 all, 1 published, 2 private drafts; street or satellite.
export type MapState = { title: string; filter: number; satellite: boolean; canEdit: boolean };
// What the web wallet shows, as its own words.
export type Wallet = {
  balance: string; loading: boolean; error: string; tip: string; note: string; notice: string; purchaseError: string; empty: string;
  packs: { coins: string; label: string; disabled: boolean }[];
  history: { title: string; when: string; amount: string; added: boolean }[];
};
// What the web Settings list shows. 'row' and 'toggle.index' say which web control a row stands for.
export type SettingsItem = {
  note?: string; error?: boolean; row?: number; label?: string; caption?: string; value?: string; count?: string; icon?: string;
  danger?: boolean; soon?: boolean; clickable?: boolean; toggle?: { index: number; on: boolean; disabled: boolean } | null;
};
export type Settings = {
  title: string; signOut: string; profile: { photo: string; initial: string; name: string; role: string; lines: string[]; edit: string; error: string };
  sections: { title: string; items: SettingsItem[] }[];
};
// What the web Airaa panel shows, in its own words.
export type Airaa = {
  title: string; subtitle: string; clear: { label: string; text: string; disabled: boolean } | null; language: { label: string; text: string; disabled: boolean };
  rows: { from: 'user' | 'bot'; text: string; note: string; speaker: { label: string; on: boolean } | null; cards: { link: string; photo: string; title: string; details: string[]; other: string; price: string }[] }[];
  busy: boolean; starters: { title: string; items: string[] } | null; chips: string[]; notes: string[];
  draft: string; placeholder: string; inputLabel: string; listening: boolean; mic: { label: string } | null; sendLabel: string;
};
// The bars and menu around every page. 'icon' is the web page's Lucide icon name.
export type Chrome = {
  theme: 'light' | 'dark';
  top: { height: number; label: string; bell: string; dot: boolean } | null;
  nav: { top: number; height: number; items: { label: string; icon: string; active: boolean }[] } | null;
  drawer: { logo: string; name: string; email: string; items: { label: string; icon: string; active: boolean; counts: string[] }[] } | null;
  assistant: Box | null;
};
// `loading` is true until the page has its records or its sign-in form (`signIn`, with any error) to show. The language and currency are the seller's own choices.
export type View = { screen: ModuleSlot | null; chrome: Chrome | null; loading: boolean; signIn: boolean; language: string; currency: string };
// The seller's records are not in here: the app has them from the server replies it passes to the page.
export type ModuleSlot = {
  page: 'reports' | 'profile' | 'documents' | 'research' | 'calculator' | 'overview' | 'properties' | 'chats' | 'chat' | 'map' | 'wallet' | 'settings' | 'airaa';
  airaa: Airaa | null;
  settings: Settings | null;
  wallet: Wallet | null;
  map: MapState | null;
  chats: ChatList | null;
  chat: Chat | null;
  list: PropertyList | null;
  newViews: string[];
  tab: number;
  toast: string;
  photo: string;
  photoError: string;
  area: Box;
  assistant: Box | null;
  theme: 'light' | 'dark';
  language: string;
  currency: string;
  rates: Rates | null;
};
