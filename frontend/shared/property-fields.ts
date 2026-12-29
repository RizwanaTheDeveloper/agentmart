// Shared public, seller-supplied facts used by listing forms and Buyer details.
// Private notes, contact details, documents and checklist statuses are excluded.
export const propertyDetailLabels: Record<string, string> = {
  projectName: 'Project name', builder: 'Builder / developer', constructionStatus: 'Construction / possession stage', possessionDate: 'Seller-stated possession date',
  areaBasis: 'Area basis', carpetArea: 'Carpet area (sq ft)', builtUpArea: 'Built-up area (sq ft)', superArea: 'Super built-up area (sq ft)',
  baths: 'Bathrooms', balconies: 'Balconies', floor: 'Floor number', totalFloors: 'Total floors', age: 'Building age (years)', parking: 'Parking spaces', lifts: 'Lifts', maintenance: 'Monthly maintenance (INR)', uds: 'Undivided land share (sq yd)',
  rera: 'RERA reference', oc: 'Occupancy certificate availability', cc: 'Completion certificate availability',
  lengthM: 'Plot length (m)', widthM: 'Plot width (m)', roadStatus: 'Road condition', water: 'Water supply', power: 'Power / backup', drainage: 'Drainage', landUse: 'Seller-stated land use', boundary: 'Boundary / survey status', expectedRent: 'Seller-quoted monthly rent (INR)',
  landmark: 'Nearby landmark', builderGrade: 'Builder grade (A or B)', listingKind: 'New booking or resale', microMarket: 'Micro market / zone', localityRating: 'Locality rating (1-4 stars)', localityCategory: 'Locality category (Affordable, Mid segment, Premium)', categories: 'Tags (Luxury, Trending, New Launch, Fast Selling)',
  furnishing: 'Furnishing', ownership: 'Ownership type', soil: 'Soil type', irrigation: 'Irrigation', cultivation: 'Cultivation status', commercialType: 'Commercial use', ceilingHeight: 'Ceiling height', frontage: 'Frontage', mortgage: 'Mortgage / charges', disputes: 'Disputes',
  garden: 'Garden', boundaryWall: 'Boundary wall', landType: 'Land type', approvalStatus: 'Approval status', plotArea: 'Plot area (sq ft)', washrooms: 'Washrooms', businessSuitability: 'Suitable for', landClassification: 'Land classification', roadAccess: 'Road access',
  bankLoan: 'Bank loan available', loanBanks: 'Banks offering a loan',
  advanceMonths: 'Advance / deposit (months of rent)', advanceCustomMonths: 'Custom advance (months, if Custom is chosen)',
  commissionType: 'Agent commission', commissionCustom: 'Custom commission (INR, if Custom amount is chosen)', commissionPaidBy: 'Commission paid by',
  rentIncreasePct: 'Yearly rent increase (%)',
  maintenanceIncluded: 'Maintenance included in rent', preferredTenants: 'Preferred tenants',
};

export const numericPropertyDetails = new Set(['localityRating', 'carpetArea', 'builtUpArea', 'superArea', 'baths', 'balconies', 'floor', 'totalFloors', 'age', 'parking', 'lifts', 'maintenance', 'uds', 'lengthM', 'widthM', 'expectedRent', 'ceilingHeight', 'frontage', 'plotArea', 'washrooms', 'advanceCustomMonths', 'commissionCustom', 'rentIncreasePct']);

export const propertyDetailGroups = [
  { title: 'Project and building', keys: ['projectName', 'builder', 'builderGrade', 'listingKind', 'landmark', 'microMarket', 'localityRating', 'localityCategory', 'categories', 'constructionStatus', 'possessionDate', 'areaBasis', 'carpetArea', 'builtUpArea', 'superArea', 'floor', 'totalFloors', 'baths', 'balconies', 'age', 'parking', 'lifts', 'maintenance', 'uds', 'furnishing', 'plotArea', 'garden', 'washrooms', 'businessSuitability'] },
  { title: 'Plot and utilities', keys: ['lengthM', 'widthM', 'landUse', 'roadStatus', 'water', 'power', 'drainage', 'boundary', 'soil', 'irrigation', 'cultivation', 'commercialType', 'ceilingHeight', 'frontage', 'landType', 'landClassification', 'roadAccess', 'boundaryWall'] },
  { title: 'Rental terms', keys: ['advanceMonths', 'advanceCustomMonths', 'commissionType', 'commissionCustom', 'commissionPaidBy', 'rentIncreasePct', 'maintenanceIncluded', 'preferredTenants'] },
  { title: 'Seller-stated references', keys: ['rera', 'oc', 'cc', 'ownership', 'mortgage', 'disputes', 'expectedRent', 'approvalStatus', 'bankLoan', 'loanBanks'] },
];

// Which detail fields make sense for each property type (the form only shows these).
const utilities = ['water', 'power', 'drainage'];
const legal = ['ownership', 'mortgage', 'disputes'];
const building = ['projectName', 'builder', 'builderGrade', 'listingKind', 'landmark', 'microMarket', 'localityRating', 'localityCategory', 'categories', 'constructionStatus', 'possessionDate', 'areaBasis', 'carpetArea', 'builtUpArea', 'superArea', 'floor', 'totalFloors', 'baths', 'age', 'parking', 'furnishing'];
export const propertyDetailKeysByType: Record<string, string[]> = {
  'Plot': ['landmark', 'microMarket', 'localityRating', 'localityCategory', 'listingKind', 'lengthM', 'widthM', 'landType', 'landUse', 'roadStatus', 'frontage', 'boundary', 'boundaryWall', 'approvalStatus', ...utilities, 'rera', ...legal],
  'Farm land': ['landmark', 'landUse', 'landClassification', 'roadAccess', 'roadStatus', 'frontage', 'boundary', 'boundaryWall', 'soil', 'irrigation', 'cultivation', 'water', 'power', ...legal],
  'Apartment': [...building, 'balconies', 'lifts', 'maintenance', 'uds', 'water', 'power', 'rera', 'oc', 'cc', ...legal],
  'House': ['projectName', 'builder', 'builderGrade', 'listingKind', 'landmark', 'microMarket', 'localityRating', 'localityCategory', 'categories', 'constructionStatus', 'possessionDate', 'carpetArea', 'builtUpArea', 'plotArea', 'totalFloors', 'baths', 'balconies', 'age', 'parking', 'furnishing', 'garden', 'boundaryWall', 'lengthM', 'widthM', 'roadStatus', 'frontage', 'boundary', ...utilities, 'oc', 'cc', ...legal],
  'Commercial': [...building, 'washrooms', 'businessSuitability', 'lifts', 'maintenance', 'commercialType', 'ceilingHeight', 'frontage', 'roadStatus', ...utilities, 'rera', 'oc', 'cc', ...legal],
};
export const typesWithBedrooms = new Set(['Apartment', 'House']);

// Rental terms are asked only for rent listings. Advance, commission and who pays it are required: every rental must say them up front.
export const rentalTermKeys = ['advanceMonths', 'advanceCustomMonths', 'commissionType', 'commissionCustom', 'commissionPaidBy', 'rentIncreasePct', 'maintenanceIncluded', 'preferredTenants'];
export const requiredRentalKeys = ['advanceMonths', 'commissionType', 'commissionPaidBy', 'maintenanceIncluded', 'preferredTenants'];
// Shown in the same section; the two custom boxes only appear once Custom is chosen.
export const rentalFormKeys = ['advanceMonths', 'advanceCustomMonths', 'commissionType', 'commissionCustom', 'commissionPaidBy', 'maintenanceIncluded', 'preferredTenants'];

export const notForRentKeys = ['frontage', 'drainage', 'power', 'expectedRent', 'listingKind', 'builder', 'builderGrade', 'categories', 'constructionStatus', 'possessionDate', 'uds', 'rera', 'oc', 'cc', 'approvalStatus', 'mortgage', 'bankLoan', 'loanBanks'];

export function propertyDetailGroupsFor(type: string, purpose: string) {
  const allowed = new Set(propertyDetailKeysByType[type] || propertyDetailKeysByType['Plot']);
  // A rental asks for its own terms. Facts that only matter to a buyer, or to plots (frontage, drainage, power, new booking or resale, builder grade, possession, certificates, loans) are left out,
  // and so is 'expectedRent', which would only repeat the monthly rent already entered as the price.
  if (purpose === 'Rent') { notForRentKeys.forEach(k => allowed.delete(k)); rentalTermKeys.forEach(k => allowed.add(k)); }
  // A home loan only applies to a purchase, so every property type listed for sale can say whether banks will finance it.
  else { allowed.add('bankLoan'); allowed.add('loanBanks'); }
  const rename = (title: string) => title === 'Project and building' ? (type === 'Commercial' ? 'Project and space' : type === 'House' ? 'House and construction' : title) : title === 'Plot and utilities' ? (type === 'Farm land' ? 'Land and utilities' : type === 'Plot' ? title : 'Site and utilities') : title;
  // A rental has no 'Project and building' section (named 'House and construction' for houses): it is about the building as a buyer sees it.
  return propertyDetailGroups.filter(g => !(purpose === 'Rent' && g.title === 'Project and building')).map(g => ({ title: rename(g.title), keys: g.keys.filter(k => allowed.has(k)) })).filter(g => g.keys.length);
}

// Details a seller must supply for each property type before the listing can be saved. Kept to the few facts that define the
// listing: everything else is optional, and anything left empty is simply not stored or shown.
export const requiredDetailKeysByType: Record<string, string[]> = {
  'Plot': ['landType', 'approvalStatus', 'roadStatus', 'lengthM', 'widthM', 'boundary'],
  'Farm land': ['landClassification', 'roadAccess', 'water', 'soil', 'irrigation', 'cultivation'],
  'Apartment': ['builtUpArea', 'floor', 'totalFloors', 'furnishing', 'baths', 'parking', 'age'],
  'House': ['builtUpArea', 'plotArea', 'totalFloors', 'furnishing', 'baths', 'parking', 'age'],
  'Commercial': ['commercialType', 'builtUpArea', 'floor', 'washrooms', 'parking', 'furnishing'],
};
export const requiredDetailsFor = (type: string, purpose?: string) => [...(requiredDetailKeysByType[type] || []), ...(purpose === 'Rent' ? requiredRentalKeys : [])];

export function propertyDetailSectionsFor(type: string, purpose: string) {
  // The form asks only for what the chosen property type needs, plus the rental terms (advance, commission, lease) for a rental,
  // or whether a bank loan is available (optional) for a sale.
  return [
    { title: `Required for ${type.toLowerCase()}`, keys: requiredDetailsFor(type) },
    ...(purpose === 'Rent' ? [{ title: 'Rental terms', keys: rentalFormKeys }] : [{ title: 'Bank loan (optional)', keys: ['bankLoan', 'loanBanks'] }]),
  ].filter(g => g.keys.length);
}


// Dropdown choices for detail fields. A field listed here is shown as a dropdown; anything else is a number or free text.
const yesNo = ['Yes', 'No'];
export const propertyDetailOptions: Record<string, string[]> = {
  furnishing: ['Unfurnished', 'Semi-furnished', 'Fully furnished'],
  constructionStatus: ['Ready to move', 'Under construction', 'New launch'],
  ownership: ['Freehold', 'Leasehold', 'Co-operative society', 'Power of attorney'],
  roadStatus: ['Tar / concrete road', 'Gravel road', 'Mud road', 'No road yet'],
  water: ['Municipal', 'Borewell', 'Both', 'None yet'], power: ['Available', 'With backup', 'Not yet connected'], drainage: ['Underground', 'Open drain', 'Septic tank', 'None yet'],
  boundary: ['Surveyed', 'Fenced', 'Not surveyed'], boundaryWall: yesNo, garden: yesNo,
  landType: ['Residential', 'Residential layout plot', 'Semi-urban'], approvalStatus: ['CRDA approved', 'DTCP approved', 'Panchayat approved', 'Approval in progress'],
  soil: ['Red soil', 'Black soil', 'Alluvial', 'Sandy', 'Loamy'], irrigation: ['Canal', 'Borewell', 'Drip', 'Rain-fed'], cultivation: ['Cultivated', 'Fallow', 'Orchard', 'Open land'],
  landClassification: ['Agricultural (wet)', 'Agricultural (dry)', 'Converted (non-agricultural)'], roadAccess: ['Direct road access', 'Through a pathway', 'No road access'],
  commercialType: ['Shop / showroom', 'Office space', 'Warehouse / godown', 'Commercial building', 'Co-working', 'Other'],
  oc: ['Available', 'Applied for', 'Not available'], cc: ['Available', 'Applied for', 'Not available'],
  areaBasis: ['Carpet area', 'Built-up area', 'Super built-up area'], builderGrade: ['A', 'B'], listingKind: ['New booking', 'Resale'],
  localityCategory: ['Affordable', 'Mid segment', 'Premium'],
  bankLoan: yesNo,
  advanceMonths: ['1', '2', '3', '4', '5', '6', '10', 'Custom'],
  commissionType: ['15 days rent', '1 month rent', 'Custom amount', 'No commission'],
  commissionPaidBy: ['Tenant', 'Owner', 'Split equally'],
  maintenanceIncluded: yesNo, preferredTenants: ['Anyone', 'Family', 'Bachelors', 'Company'],
};

// What a tenant pays to move in: first month's rent, the advance, and their share of the agent's commission.
// Returns undefined when the seller has not said how much advance or commission applies.
export type MoveInCost = { rent: number; advanceMonths: number; advance: number; commission: number; commissionNote: string; total: number };
export function moveInCost(rent: number, d?: Record<string, unknown>): MoveInCost | undefined {
  if (!d || !Number.isFinite(rent) || rent <= 0) return undefined;
  const raw = String(d.advanceMonths ?? '').trim(), months = raw === 'Custom' ? Number(d.advanceCustomMonths) : Number(raw);
  const type = String(d.commissionType ?? '').trim();
  if (!raw || !type || !Number.isFinite(months) || months < 0) return undefined;
  const full = type === '15 days rent' ? rent / 2 : type === '1 month rent' ? rent : type === 'Custom amount' ? Number(d.commissionCustom) : 0;
  if (!Number.isFinite(full) || full < 0) return undefined;
  const payer = String(d.commissionPaidBy ?? 'Tenant');
  const commission = Math.round(payer === 'Owner' ? 0 : payer === 'Split equally' ? full / 2 : full);
  const note = type === 'No commission' ? 'no commission' : `${type === 'Custom amount' ? 'agent commission' : type} · ${payer === 'Owner' ? 'paid by owner' : payer === 'Split equally' ? 'split with owner' : 'paid by you'}`;
  const advance = Math.round(rent * months);
  return { rent, advanceMonths: months, advance, commission, commissionNote: note, total: Math.round(rent + advance + commission) };
}

/** True when the seller says banks will finance this property; only shown on listings for sale that are still available. */
export function bankLoanAvailable(p: { purpose?: string; status?: string; insights?: Record<string, unknown> }) {
  return p.purpose !== 'Rent' && p.status !== 'Sold' && p.status !== 'Rented' && p.insights?.bankLoan === 'Yes';
}

// A seller-entered value counts only when it says something. Empty text, null, and old placeholder words never count.
const PLACEHOLDERS = new Set(['', 'none', 'n/a', 'na', 'null', 'undefined', 'not supplied', 'not specified', 'not provided', 'not available', 'not applicable', 'unknown', '-', '—']);
export function hasValue(value: unknown): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value === 'boolean') return true;
  if (Array.isArray(value)) return value.some(hasValue);
  return typeof value === 'string' && !PLACEHOLDERS.has(value.trim().toLowerCase());
}
/** Only the entries of a details object that hold a real value. */
export function presentDetails<T extends Record<string, unknown>>(details: T | undefined | null): Partial<T> {
  return Object.fromEntries(Object.entries(details || {}).filter(([, v]) => hasValue(v))) as Partial<T>;
}
