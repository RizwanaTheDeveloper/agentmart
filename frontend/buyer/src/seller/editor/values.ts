// The property editor's form values: the shape of the form, its option lists, and how an existing listing fills the form.
import type { SellerRecord, SellerWorkspace } from '../workspace';
import {
  numericPropertyDetails, propertyDetailLabels, propertyDetailSectionsFor, requiredDetailsFor,
} from '../../../../shared/property-fields';

export type Tab = 'basic' | 'location' | 'details' | 'media';
export const TAB_ORDER: Tab[] = ['basic', 'location', 'details', 'media'];
export const TAB_TITLES: Record<Tab, string> = {
  basic: 'Basic Information', location: 'Location', details: 'Property Details', media: 'Media',
};
export const TAB_OPTIONS: { value: Tab; label: string }[] = TAB_ORDER.map(value => ({ value, label: TAB_TITLES[value] }));

export type GeoValues = { lat: string; lon: string; source: string; accuracy: number | null };

export type FormValues = {
  title: string; type: string; purpose: string; price: string; status: string; area: string; unit: string; facing: string; bhk: string;
  state: string; district: string; mandal: string; mandalOther: boolean; village: string; city: string;
  plotCode: string; survey: string; approval: string; road: string;
  geo: GeoValues; geoConfirmed: boolean;
  details: Record<string, string>; amenities: string;
  seller: string; phone: string; description: string; privateNotes: string;
  checks: Record<string, string>; photos: string[];
};

// Option lists. The checklist labels are the keys the server stores in checkStatus, so they must match the web's list.
export const PROPERTY_TYPES = ['Plot', 'Apartment', 'House', 'Commercial', 'Farm land'];
export const TYPE_LABELS: Record<string, string> = {
  Apartment: 'Apartment / Flat', House: 'Independent House / Villa', Plot: 'Residential Plot / Land', Commercial: 'Commercial Property', 'Farm land': 'Agricultural Land',
};
export const PURPOSE_OPTIONS = ['Sale', 'Rent'];
export const STATUS_OPTIONS = ['Draft', 'Available', 'On hold', 'Sold', 'Rented'];
export const UNIT_OPTIONS = ['sq yd', 'sq ft', 'sq m', 'acre'];
export const FACING_OPTIONS = ['East', 'West', 'North', 'South', 'North East', 'North West', 'South East', 'South West', 'None'];
export const CHECKS = [
  'Plot identity & boundaries', 'Seller authority and title documents', 'Encumbrance records', 'Revenue / mutation records',
  'Land use and approvals', 'Taxes, dues and disputes', 'Independent professional review',
];
export const CHECK_OPTIONS = ['Not started', 'Requested', 'Reviewed'];

// The mandal drop-down's "not listed" choice: the seller types the mandal instead.
export const MANDAL_OTHER = '__other';

export const MIN_PHOTOS = 1;
export const MAX_PHOTOS = 8;
// A photo travels inside the save request as a data URL; this keeps 8 photos within the request size limit.
export const PHOTO_CHARS = 75000;

const text = (value: unknown) => (value === undefined || value === null ? '' : String(value));

// The starting values: a listing being edited, or the defaults for a new property.
export function initialValues(p: SellerRecord | undefined, workspace: SellerWorkspace): FormValues {
  const insights = (p?.insights ?? {}) as Record<string, unknown>;
  return {
    title: text(p?.title), type: text(p?.type) || 'Plot', purpose: text(p?.purpose) || 'Sale', price: text(p?.price),
    status: text(p?.status) || 'Draft', area: text(p?.area), unit: text(p?.unit) || 'sq yd',
    facing: !p?.facing || p.facing === 'Not supplied' ? 'None' : text(p.facing), bhk: text(p?.bhk),
    state: text(p?.state) || 'Andhra Pradesh', district: text(p?.district), mandal: text(p?.mandal), mandalOther: false,
    village: text(p?.village), city: text(p?.city),
    plotCode: text(p?.plotCode), survey: text(p?.survey), approval: text(p?.approval), road: text(p?.road),
    geo: {
      lat: text(p?.lat), lon: text(p?.lon), source: text(p?.geoSource) || 'Manual',
      accuracy: typeof p?.geoAccuracy === 'number' ? p.geoAccuracy : null,
    },
    geoConfirmed: !!p?.geoConfirmed,
    details: Object.fromEntries(Object.keys(propertyDetailLabels).map(key => [key, text(insights[key])])),
    amenities: text(p?.amenities) || (Array.isArray(insights.amenities) ? insights.amenities.join(', ') : ''),
    seller: text(p?.seller) || workspace.workspace.name, phone: text(p?.phone),
    description: text(p?.description), privateNotes: text(p?.privateNotes),
    checks: Object.fromEntries(CHECKS.map(label => [label, text(p?.checkStatus?.[label]) || 'Not started'])),
    photos: Array.isArray(p?.photos) && p.photos.length ? p.photos.map(String) : p?.photo ? [String(p.photo)] : [],
  };
}

// The custom-amount boxes only apply once "Custom" is chosen in the matching drop-down.
export function isDetailShown(key: string, details: Record<string, string>) {
  if (key === 'advanceCustomMonths') return details.advanceMonths === 'Custom';
  if (key === 'commissionCustom') return details.commissionType === 'Custom amount';
  return true;
}

// The detail fields the form shows for this property type and purpose, in order.
export function visibleDetailKeys(v: Pick<FormValues, 'type' | 'purpose' | 'details'>): string[] {
  const keys = propertyDetailSectionsFor(v.type, v.purpose).flatMap(group => group.keys);
  return [...new Set(keys)].filter(key => isDetailShown(key, v.details));
}

export function isRequiredDetail(key: string, v: Pick<FormValues, 'type' | 'purpose' | 'details'>) {
  const custom = key === 'advanceCustomMonths' || key === 'commissionCustom';
  return requiredDetailsFor(v.type, v.purpose).includes(key) || (custom && isDetailShown(key, v.details));
}

export const isNumericDetail = (key: string) => numericPropertyDetails.has(key);
