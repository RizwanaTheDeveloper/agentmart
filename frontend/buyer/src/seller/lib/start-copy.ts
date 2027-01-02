// What the instant Seller Overview is drawn from while Seller Studio loads (see start-view.ts). No imports of the
// phone's own modules here, so the tests can load it.
import type { WorkspaceData } from '../../../../shared/seller-lib/model';

const words = (source: any, names: string[]) => Object.fromEntries(names.filter(name => source?.[name] !== undefined).map(name => [name, source[name]]));
// Photos kept inside the record itself are too large to store; the drawn placeholder shows until the page is ready.
const isLink = (value: unknown): value is string => typeof value === 'string' && value !== '' && !value.startsWith('data:');

// Only what Overview shows: no phone numbers, emails of buyers, messages, notes or documents.
export function startCopy(data: WorkspaceData): WorkspaceData {
  const records = (data.records || []).flatMap((record: any) => {
    if (record.kind === 'property') return [{ ...words(record, ['kind', 'id', 'title', 'type', 'purpose', 'price', 'area', 'unit', 'bhk', 'facing', 'city', 'village', 'status', 'published', 'sample', 'views', 'saves']),
      photos: (Array.isArray(record.photos) ? record.photos : [record.photo]).filter(isLink), ...(isLink(record.video) ? { video: record.video } : {}) }];
    if (record.kind === 'enquiry') return [words(record, ['kind', 'id', 'name', 'propertyId', 'status', 'stage', 'nextAt'])];
    return [];
  });
  return { workspace: words(data.workspace, ['id', 'name']), user: words(data.user, ['userId', 'name', 'email', 'role', 'active']), members: [], records } as unknown as WorkspaceData;
}

// The workspace in a server reply, when it is this account's.
export function readReply(text: string, account: string): WorkspaceData | null {
  try {
    const data = JSON.parse(text) as WorkspaceData;
    return account && data?.user?.userId === 'app_' + account && Array.isArray(data.records) ? data : null;
  } catch { return null; }
}

// Tapping a property or an enquiry names it by its place in the list, so the tap only counts while the list is the same.
export const listed = (data: WorkspaceData | null) => (data?.records || []).filter(r => r.kind === 'property' || r.kind === 'enquiry').map(r => r.id).join(',');
export const tapsRecord = (selector: string) => /\.(card-title|followup-row)$/.test(selector);
