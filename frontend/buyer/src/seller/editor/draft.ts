// Turns the form into the property record the server saves. Empty details are not stored at all, as on the web.
import type { SellerRecord, SellerWorkspace } from '../workspace';
import {
  numericPropertyDetails, propertyDetailLabels, propertyDetailSectionsFor, typesWithBedrooms,
} from '../../../../shared/property-fields';
import { CHECKS, type FormValues, isDetailShown } from './values';

export function buildDraft(v: FormValues, p: SellerRecord | undefined, workspace: SellerWorkspace): Record<string, unknown> {
  const shown = new Set(propertyDetailSectionsFor(v.type, v.purpose).flatMap(group => group.keys));
  // Stored facts for details this form does not show (for example another property type's) are kept as they were.
  const kept = Object.fromEntries(Object.entries(p?.insights || {}).filter(([key]) => !shown.has(key) && key !== 'amenities'));
  const draft: Record<string, unknown> = {
    ...p,
    title: v.title, type: v.type, purpose: v.purpose, status: v.status, unit: v.unit,
    price: Number(v.price), area: Number(v.area),
    facing: v.facing === 'None' ? '' : v.facing,
    bhk: typesWithBedrooms.has(v.type) ? v.bhk : '',
    state: v.state, district: v.district, mandal: v.mandal, village: v.village, city: v.city,
    plotCode: v.plotCode, survey: v.survey, approval: v.approval, road: v.road,
    lat: v.geo.lat === '' ? null : Number(v.geo.lat),
    lon: v.geo.lon === '' ? null : Number(v.geo.lon),
    geoSource: v.geo.source, geoAccuracy: v.geo.accuracy, geoConfirmed: v.geoConfirmed,
    amenities: v.amenities, seller: v.seller, phone: v.phone, description: v.description, privateNotes: v.privateNotes,
    photo: v.photos[0] || '', photos: v.photos,
    insights: { ...kept, ...detailInsights(v, shown) },
    checkStatus: Object.fromEntries(CHECKS.map(label => [label, v.checks[label] || 'Not started'])),
    assignedTo: workspace.user.role === 'agent' ? (p?.assignedTo || workspace.user.userId) : p?.assignedTo,
    branchId: p?.branchId,
    published: false,
  };
  for (const key of Object.keys(draft)) {
    if (draft[key] === '' || draft[key] === undefined) delete draft[key];
  }
  return draft;
}

// Only the shown detail fields that have a value; numbers are stored as numbers.
function detailInsights(v: FormValues, shown: Set<string>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(propertyDetailLabels)) {
    if (!shown.has(key) || !isDetailShown(key, v.details)) continue;
    const raw = v.details[key] ?? '';
    if (raw === '') continue;
    const value: string | number = numericPropertyDetails.has(key) ? Number(raw) : raw;
    if (typeof value === 'number' && Number.isNaN(value)) continue;
    out[key] = value;
  }
  return out;
}
