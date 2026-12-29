// Finds the first thing that stops a save, and the tab it is on, so the editor can open that tab and say what is missing.
import { numericPropertyDetails, propertyDetailLabels, typesWithBedrooms } from '../../../../shared/property-fields';
import {
  MIN_PHOTOS, TAB_TITLES, isRequiredDetail, visibleDetailKeys, type FormValues, type Tab,
} from './values';

export type Problem = { tab: Tab; message: string };

const missing = (tab: Tab, label: string): Problem => ({ tab, message: `Please check “${label}” on the ${TAB_TITLES[tab]} tab.` });
const isNumberAtLeast = (value: string, min: number) => value.trim() !== '' && Number.isFinite(Number(value)) && Number(value) >= min;
const isNumberInRange = (value: string, min: number, max: number) => isNumberAtLeast(value, min) && Number(value) <= max;

export function firstProblem(v: FormValues): Problem | null {
  return basicProblem(v) ?? locationProblem(v) ?? detailProblem(v) ?? mediaProblem(v);
}

function basicProblem(v: FormValues): Problem | null {
  if (!v.title.trim()) return missing('basic', 'Listing title');
  if (!isNumberAtLeast(v.price, 1)) return missing('basic', 'Asking price (INR)');
  if (!isNumberAtLeast(v.area, 0.01)) return missing('basic', 'Area');
  if (typesWithBedrooms.has(v.type) && !(isNumberInRange(v.bhk, 0, 30) && Number.isInteger(Number(v.bhk)))) return missing('basic', 'Bedrooms');
  return null;
}

function locationProblem(v: FormValues): Problem | null {
  if (!v.village.trim()) return missing('location', 'Locality / revenue village');
  if (!v.city.trim()) return missing('location', 'City');
  if (v.geo.lat !== '' && !isNumberInRange(v.geo.lat, -85, 85)) return missing('location', 'Latitude');
  if (v.geo.lon !== '' && !isNumberInRange(v.geo.lon, -180, 180)) return missing('location', 'Longitude');
  if (v.geo.lat !== '' && v.geo.lon !== '' && !v.geoConfirmed) {
    return missing('location', 'I confirm this pin marks the property and may be shown in the listing.');
  }
  return null;
}

function detailProblem(v: FormValues): Problem | null {
  for (const key of visibleDetailKeys(v)) {
    const raw = (v.details[key] ?? '').trim();
    const label = propertyDetailLabels[key];
    if (!raw) {
      if (isRequiredDetail(key, v)) return missing('details', label);
      continue;
    }
    if (numericPropertyDetails.has(key) && !isNumberAtLeast(raw, 0)) return missing('details', label);
    if (key === 'possessionDate' && !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return missing('details', label);
  }
  return null;
}

function mediaProblem(v: FormValues): Problem | null {
  if (!/^[6-9]\d{9}$/.test(v.phone.trim())) return missing('media', 'Contact mobile (10 digits)');
  if (v.photos.length < MIN_PHOTOS) return { tab: 'media', message: 'Add at least 1 photo (up to 8).' };
  return null;
}
