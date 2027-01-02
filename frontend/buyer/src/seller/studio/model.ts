// Seller Studio: the navigation, the shared rules (who may do what, what counts as due or unread) and the pure helpers the screens use.
// Nothing here touches the screen or the network, so it can be read on its own. The rules follow the web studio (seller/app/studio.tsx).
import type { ComponentProps } from 'react';
import type Ionicons from '@expo/vector-icons/Ionicons';
import type { SellerMember, SellerRecord } from '../workspace';
import { buildContext, matchesFilters, type PropertyFilters } from '../../../../shared/property-filters';

export type Item = SellerRecord;
export type IconName = ComponentProps<typeof Ionicons>['name'];
export type Notify = (message: string) => void;

export const propertyTypes = ['Plot', 'Apartment', 'House', 'Commercial', 'Farm land'];
export const stages = ['New interest', 'Contacted', 'Documents requested', 'Visit planning', 'Negotiation', 'Completed', 'Not proceeding'];
export const documentLabels = ['Title document', 'Encumbrance record', 'Approval', 'RERA reference', 'Occupancy certificate', 'Layout', 'Other'];
export const enquirySources = ['Direct enquiry', 'Walk-in', 'Phone', 'Referral', 'Website', 'Other'];
export const checks = [
  'Plot identity & boundaries', 'Seller authority and title documents', 'Encumbrance records', 'Revenue / mutation records',
  'Land use and approvals', 'Taxes, dues and disputes', 'Independent professional review',
];

// The left navigation of the web studio, as a row of sections. "Chats" is the web's Enquiries page.
export type StudioPage = 'Overview' | 'Properties' | 'Map' | 'Chats' | 'Documents' | 'Research' | 'Calculator' | 'Reports' | 'Wallet' | 'Notifications' | 'Profile' | 'Settings';
export const pages: { id: StudioPage; label: string; icon: IconName }[] = [
  { id: 'Overview', label: 'Overview', icon: 'grid-outline' },
  { id: 'Properties', label: 'Properties', icon: 'business-outline' },
  { id: 'Map', label: 'Map', icon: 'location-outline' },
  { id: 'Chats', label: 'Chats', icon: 'chatbubbles-outline' },
  { id: 'Documents', label: 'Documents', icon: 'documents-outline' },
  { id: 'Research', label: 'Research', icon: 'search-outline' },
  { id: 'Calculator', label: 'Calculator', icon: 'calculator-outline' },
  { id: 'Reports', label: 'Reports', icon: 'stats-chart-outline' },
  { id: 'Wallet', label: 'Wallet', icon: 'wallet-outline' },
  { id: 'Notifications', label: 'Notifications', icon: 'notifications-outline' },
  { id: 'Profile', label: 'Profile', icon: 'person-circle-outline' },
  { id: 'Settings', label: 'Settings', icon: 'settings-outline' },
];

// Permissions, as on the web: owner and manager run the workspace; agents add and edit their own work; viewers only read.
export const isAdmin = (role: string) => role === 'owner' || role === 'manager';
export const canWrite = (role: string) => isAdmin(role) || role === 'agent';

export const recordsOf = (records: Item[], kind: string) => records.filter(record => record.kind === kind);
export const propertyById = (records: Item[], id: string) => records.find(record => record.kind === 'property' && record.id === id);
export const propertyTitle = (records: Item[], id: string) => propertyById(records, id)?.title || 'Property unavailable';
export const personName = (members: SellerMember[], id: string) => members.find(member => member.userId === id)?.name || 'Unassigned';
export const enquiriesFor = (records: Item[], propertyId: string) => records.filter(record => record.kind === 'enquiry' && record.propertyId === propertyId);

// A message is the buyer's when it came from the buyer (the web checks both the sender field and the buyer id).
export const fromBuyer = (enquiry: Item, message: { sender?: string }) => message.sender === enquiry.buyerId || message.sender === 'buyer';

// Buyer messages the seller has not seen yet, and whether the newest message is one of them.
export function unseenCount(enquiry: Item) {
  const seen = enquiry.sellerSeenAt ? Date.parse(enquiry.sellerSeenAt) : 0;
  return ((enquiry.messages as { sender?: string; at: string }[]) || []).filter(message => fromBuyer(enquiry, message) && Date.parse(message.at) > seen).length;
}
export function hasUnseen(enquiry: Item) {
  const last = ((enquiry.messages as { sender?: string; at: string }[]) || []).at(-1);
  return !!last && fromBuyer(enquiry, last) && (!enquiry.sellerSeenAt || Date.parse(last.at) > Date.parse(enquiry.sellerSeenAt));
}

// A follow-up is due when its time has passed and the enquiry is still open.
export const isDue = (enquiry: Item, now = Date.now()) => !!enquiry.nextAt && Date.parse(enquiry.nextAt) < now && !['Completed', 'Not proceeding'].includes(enquiry.stage);

// A property has a pin when its coordinates are real numbers on the map.
export function located(property: Item) {
  const lat = Number(property.lat), lon = Number(property.lon);
  return property.lat !== null && property.lat !== '' && property.lat !== undefined && property.lon !== null && property.lon !== '' && property.lon !== undefined
    && Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
}

export const priceOf = (property: Item) => Number(property.price) || 0;
export const latestPropertyFirst = (a: Item, b: Item) => String(b.updated || '').localeCompare(String(a.updated || ''));

// Status filters on the Properties and Map pages.
export type StatusFilter = 'All properties' | 'Published' | 'Private drafts' | 'Available' | 'Unavailable';
export function matchesStatus(property: Item, filter: StatusFilter) {
  if (filter === 'Published') return !!property.published;
  if (filter === 'Private drafts') return !property.published;
  if (filter === 'Available') return property.status === 'Available';
  if (filter === 'Unavailable') return property.status !== 'Available';
  return true;
}

export type SortOrder = 'recent' | 'low' | 'high';
export function sortProperties(list: Item[], sort: SortOrder) {
  return [...list].sort((a, b) => sort === 'low' ? priceOf(a) - priceOf(b) : sort === 'high' ? priceOf(b) - priceOf(a) : latestPropertyFirst(a, b));
}

// The same search the web runs on the Properties page: text fields, the plot code and the assigned agent's name.
export function filterProperties(records: Item[], members: SellerMember[], query: {
  status: StatusFilter; type: string; search: string; advanced: PropertyFilters; sort: SortOrder;
}) {
  const properties = recordsOf(records, 'property');
  const context = buildContext(properties);
  const needle = query.search.trim().toLowerCase();
  const list = properties.filter(property => (query.type === 'All types' || property.type === query.type)
    && matchesStatus(property, query.status)
    && matchesFilters(property, query.advanced, context)
    && (!needle || [property.title, property.city, property.village, property.district, property.mandal, property.plotCode, property.survey, property.type,
      property.purpose, property.status, property.description, property.facing, property.price, personName(members, property.assignedTo)]
      .join(' ').toLowerCase().includes(needle)));
  return sortProperties(list, query.sort);
}
// Turns a list of records into CSV text. Cells that start with = + - @ are prefixed so spreadsheets do not run them as formulas.
export function toCsv(kind: string, records: Item[]) {
  const rows = recordsOf(records, kind);
  const fields = kind === 'property'
    ? ['title', 'type', 'purpose', 'price', 'area', 'unit', 'city', 'village', 'status', 'published']
    : ['name', 'propertyId', 'status', 'stage', 'nextAt', 'source'];
  const cell = (value: unknown) => '"' + String(value ?? '').replace(/^[=+@-]/, "'").replace(/"/g, '""') + '"';
  return ['\ufeff' + fields.join(','), ...rows.map(row => fields.map(key => cell(row[key])).join(','))].join('\r\n');
}

export function formatWhen(iso?: string) {
  if (!iso) return 'Not scheduled';
  const date = new Date(iso);
  return isNaN(date.getTime()) ? 'Not scheduled' : date.toLocaleString('en-IN', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}
export function shortWhen(iso?: string) {
  if (!iso) return '';
  const date = new Date(iso);
  if (isNaN(date.getTime())) return '';
  return date.toDateString() === new Date().toDateString()
    ? date.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })
    : date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}
// Day label between groups of messages: Today, Yesterday, or the date.
export function chatDay(iso: string) {
  const date = new Date(iso), today = new Date(), yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return 'Today';
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: date.getFullYear() === today.getFullYear() ? undefined : 'numeric' });
}

// Runs one write and reports the outcome. Returns the server's reply, or null after showing the error.
export async function attempt<T>(task: () => Promise<T>, notify: Notify, success = ''): Promise<T | null> {
  try {
    const result = await task();
    if (success) notify(success);
    return result;
  } catch (cause) {
    notify((cause as Error).message || 'Something went wrong. Try again.');
    return null;
  }
}
