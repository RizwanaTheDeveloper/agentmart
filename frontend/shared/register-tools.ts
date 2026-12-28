// Every India Property Register tool the apps offer (backend/src/lib/register-tools.ts runs them, through /api/buyer/register/tool).
// The server holds the key, checks each value, keeps every paid answer and removes people's names before anything is shown or kept.
// Left out on purpose: search by owner or party name, owner pages and deed search by party name (personal data), and wallet top-ups.
// Labels, help and examples are translation keys.

// How a value is asked for. Places are asked by name: the server finds their codes, and asks to choose when a name has several matches.
export type ToolParamKind =
  | 'state' | 'district' | 'tehsil' | 'village' | 'city'   // places, by name
  | 'text' | 'number' | 'year' | 'page' | 'pincode' | 'lat' | 'lon' | 'id' | 'select' | 'toggle';
export type ToolParam = {
  name: string;              // the API's parameter, or the {name} in the path
  label: string;
  kind: ToolParamKind;
  required?: boolean;
  example?: string;
  options?: string[];        // for select
  value?: string;            // sent as is when the toggle is on (geometry=geojson)
};
export type ToolGroup = 'Places' | 'Plots and villages' | 'Land rates and planning' | 'Cities and towns' | 'RERA' | 'Building plans' | 'Deeds' | 'Court cases' | 'Auctions' | 'Allotments' | 'About the register' | 'Wallet';
export type RegisterTool = {
  id: string;
  group: ToolGroup;
  label: string;
  help: string;
  path: string;              // API path; {name} parts come from params
  params: ToolParam[];
  days?: number;             // how long an answer is kept; 0 = never kept
  seller?: boolean;          // Seller Studio owners and managers only
  post?: boolean;            // sent as POST with a JSON body
  free?: boolean;            // costs nothing, so it is not counted against the daily limits
};

const pState = (required = true): ToolParam => ({ name: 'state', label: 'State', kind: 'state', required });
const pDistrict = (required = false): ToolParam => ({ name: 'district', label: 'District', kind: 'district', required, example: 'Guntur' });
const pVillage: ToolParam = { name: 'lgd', label: 'Revenue village', kind: 'village', required: true, example: 'Rayapudi' };
const pCity: ToolParam = { name: 'code', label: 'City or town', kind: 'city', required: true, example: 'Vijayawada' };
const pPage: ToolParam = { name: 'page', label: 'Page', kind: 'page' };
const pGeometry: ToolParam = { name: 'geometry', label: 'Show outlines on a map', kind: 'toggle', value: 'geojson' };
const pId = (label: string, example: string, name = 'id'): ToolParam => ({ name, label, kind: 'id', required: true, example });

export const registerTools: RegisterTool[] = [
  // Places
  { id: 'search', group: 'Places', label: 'Find a place', help: 'Villages, mandals, districts and states by name, or the villages of a pincode.', path: '/search', days: 30,
    params: [{ name: 'q', label: 'Place name or pincode', kind: 'text', required: true, example: 'Rayapudi' }] },
  { id: 'states', group: 'Places', label: 'All states', help: 'Every state and union territory with its code and record counts.', path: '/states', days: 30, params: [] },
  { id: 'districts', group: 'Places', label: 'Districts of a state', help: 'Every district of a state.', path: '/state/{state}/districts', days: 30, params: [pState()] },
  { id: 'tehsils', group: 'Places', label: 'Mandals of a district', help: 'The mandals, tehsils or talukas of a district.', path: '/district/{district}/tehsils', days: 30, params: [pState(), pDistrict(true)] },
  { id: 'tehsil-villages', group: 'Places', label: 'Villages of a mandal', help: 'Every revenue village of a mandal.', path: '/tehsil/{tehsil}/villages', days: 30,
    params: [pState(), { name: 'tehsil', label: 'Mandal or tehsil', kind: 'tehsil', required: true, example: 'Thullur' }] },
  { id: 'village', group: 'Places', label: 'Village details', help: 'Codes, pincode, area, neighbours, land-record sources and plots of a village.', path: '/village/{lgd}', days: 30, params: [pState(), pVillage, pGeometry] },
  { id: 'pincode', group: 'Places', label: 'Pincode', help: 'A pincode area and the villages inside it.', path: '/pincode/{pin}', days: 30,
    params: [{ name: 'pin', label: 'Pincode', kind: 'pincode', required: true, example: '522237' }] },
  { id: 'locate', group: 'Places', label: 'What is at a map point', help: 'The pVillage, town and plot at a latitude and longitude, or the nearest plots within 200 m.', path: '/locate', days: 30,
    params: [{ name: 'lat', label: 'Latitude', kind: 'lat', required: true, example: '16.5062' }, { name: 'lon', label: 'Longitude', kind: 'lon', required: true, example: '80.6480' }] },

  // Plots and villages
  { id: 'village-plots', group: 'Plots and villages', label: 'Find a plot in a village', help: 'A plot by its survey number, or every plot of the village.', path: '/village/{lgd}/plots', days: 7,
    params: [pState(), pVillage, { name: 'plot', label: 'Survey or plot number', kind: 'text', example: '123/2A' }, { name: 'old_survey', label: 'Old survey number', kind: 'text' }, { name: 'thandaper', label: 'Thandaper number (Kerala)', kind: 'text' }, pGeometry] },
  { id: 'plot', group: 'Plots and villages', label: 'Plot record', help: 'Everything held on one plot: land record, mutations, deeds, charges, court cases, restricted land, planning, permissions and government rate.', path: '/plot/{ipr_id}', days: 1,
    params: [pId('Plot ID from another search (starts with P)', 'P0123456789ABCDEF', 'ipr_id'), { name: 'subdivision', label: 'Subdivision', kind: 'text' }, pGeometry] },
  // One paid call: the village and survey number go straight to the plot record.
  { id: 'plot-lookup', group: 'Plots and villages', label: 'Property history', help: 'Deeds, loans, court cases and record changes of a survey number, from India Property Register. This is not an official Encumbrance Certificate (EC).', path: '/plot/lookup', days: 1,
    params: [pState(), { name: 'village', label: 'Revenue village', kind: 'text', required: true, example: 'Rayapudi' }, { name: 'district', label: 'District', kind: 'text', example: 'Guntur' }, { name: 'plot', label: 'Survey or plot number', kind: 'text', required: true, example: '123/2A' }] },
  { id: 'ulpin', group: 'Plots and villages', label: 'Plot by ULPIN (Bhu-Aadhaar)', help: 'A plot by its 14-character unique land parcel number.', path: '/plots/ulpin/{ulpin}', days: 7,
    params: [pId('ULPIN', '28AB1234CD5678', 'ulpin')] },
  { id: 'khata', group: 'Plots and villages', label: 'Khata or patta', help: 'One khata, patta or account of a village: its plots and land revenue due.', path: '/village/{lgd}/khata', days: 7,
    params: [pState(), pVillage, { name: 'no', label: 'Khata or patta number', kind: 'text', required: true, example: '1024' }] },
  { id: 'village-houses', group: 'Plots and villages', label: 'Village house-tax register', help: 'The gram panchayat property register of a village: property ids, door numbers, types and tax.', path: '/village/{lgd}/houses', days: 7, params: [pState(), pVillage, pPage] },
  { id: 'village-house', group: 'Plots and villages', label: 'One village house', help: 'One village house by its id from the house-tax register.', path: '/village-house', days: 7, params: [pId('House id', '12345')] },
  { id: 'village-mutations', group: 'Plots and villages', label: 'Village mutation register', help: 'Changes of land records in a pVillage, newest first, where the state publishes them.', path: '/village/{lgd}/mutations', days: 1, params: [pState(), pVillage, pPage] },
  { id: 'village-cases', group: 'Plots and villages', label: 'Village revenue-court cases', help: 'Revenue-court cases listed for a pVillage, pending first.', path: '/village/{lgd}/revenue-cases', days: 1, params: [pState(), pVillage, pPage] },
  { id: 'village-houses-where', group: 'Plots and villages', label: 'Where house registers are held', help: 'States, districts and villages with gram panchayat house registers or property cards.', path: '/village-houses', days: 30, params: [pState(false), pDistrict()] },

  // Land rates and planning
  { id: 'village-rates', group: 'Land rates and planning', label: 'Village land rates', help: 'Government land rates of a village (guideline value, circle rate).', path: '/village/{lgd}/rates', days: 30, params: [pState(), pVillage] },
  { id: 'district-rates', group: 'Land rates and planning', label: 'District land rates', help: 'Government land rates of a district summed up by land use.', path: '/district/{district}/rates', days: 30, params: [pState(), pDistrict(true)] },
  { id: 'city-rates', group: 'Land rates and planning', label: 'City land rates', help: 'Government land rates of a city or town, optionally for one area.', path: '/city/{code}/rates', days: 30,
    params: [pState(), pCity, { name: 'area', label: 'Area', kind: 'text' }, pPage] },
  { id: 'village-layers', group: 'Land rates and planning', label: 'Restricted land and master plan of a village', help: 'Restricted and notified land, master plan land use, land acquisition and permissions for a village.', path: '/village/{lgd}/layers', days: 7, params: [pState(), pVillage] },
  { id: 'layers', group: 'Land rates and planning', label: 'Restricted land of a state', help: 'Kinds of restricted and notified land with counts, or the entries of one kind.', path: '/layers', days: 7,
    params: [pState(), { name: 'kind', label: 'Kind (from the first answer)', kind: 'text' }, pPage] },
  { id: 'acquisitions', group: 'Land rates and planning', label: 'Land acquisition notices', help: 'Government land-acquisition notices, newest first, with the villages and survey numbers named.', path: '/acquisitions', days: 1, params: [pState(), pDistrict(), pPage] },
  { id: 'plan-documents', group: 'Land rates and planning', label: 'Master plans and zoning', help: 'Master, development and zoning plans and town-planning schemes, with PDF copies.', path: '/plan-documents', days: 30, params: [pState()] },
  { id: 'heritage', group: 'Land rates and planning', label: 'Heritage bye-laws', help: 'National Monuments Authority bye-laws and the monuments they cover.', path: '/heritage-byelaws', days: 30,
    params: [{ name: 'matched', label: 'Only bye-laws not matched to a monument', kind: 'toggle', value: '0' }] },
  { id: 'maps', group: 'Land rates and planning', label: 'Maps held', help: 'Towns with property maps or building footprints, and villages with plot maps.', path: '/maps', days: 30, params: [pState(false)] },

  // Cities and towns
  { id: 'cities', group: 'Cities and towns', label: 'Cities with records', help: 'Cities and towns of a state with property-tax or planning records.', path: '/cities', days: 30, params: [pState(), pDistrict()] },
  { id: 'city', group: 'Cities and towns', label: 'City overview', help: 'Wards, areas, building plans, plan documents, layouts and master plan land use of a city.', path: '/city/{code}', days: 30, params: [pState(), pCity] },
  { id: 'city-properties', group: 'Cities and towns', label: 'Properties of a city area', help: 'Properties the city taxes in one area, with its building plans.', path: '/city/{code}/properties', days: 7,
    params: [pState(), pCity, { name: 'area', label: 'Area (from City overview)', kind: 'text', required: true }, pPage] },
  { id: 'city-property', group: 'Cities and towns', label: 'One city property', help: 'A city property: tax assessments, court cases, the land under it and building permissions.', path: '/city/{code}/property/{slug}', days: 7,
    params: [pState(), pCity, pId('Property id (from Properties of a city area)', 'abc-123', 'slug')] },
  { id: 'city-building-plans', group: 'Cities and towns', label: 'City building-plan decisions', help: 'Every building-plan decision a city publishes, latest first.', path: '/city/{code}/building-plans', days: 7, params: [pState(), pCity, pPage] },
  { id: 'city-plots', group: 'Cities and towns', label: 'City property map', help: 'Property and plot outlines from the town property map.', path: '/city/{code}/plots', days: 30,
    params: [pState(), pCity, { name: 'bbox', label: 'Map area (west,south,east,north)', kind: 'text', example: '80.62,16.50,80.64,16.52' }, pPage, pGeometry] },
  { id: 'city-plot', group: 'Cities and towns', label: 'One city map outline', help: 'One outline of a city property map and the tax records tied to it.', path: '/city/{code}/plot/{id}', days: 30, params: [pState(), pCity, pId('Outline id', '1024'), pGeometry] },
  { id: 'city-footprints', group: 'Cities and towns', label: 'Building footprints', help: 'Satellite building footprints of a city (Google Open Buildings; not an official map).', path: '/city/{code}/footprints', days: 30,
    params: [pState(), pCity, { name: 'bbox', label: 'Map area (west,south,east,north)', kind: 'text', example: '80.62,16.50,80.64,16.52' }, pPage, pGeometry] },
  { id: 'city-footprint', group: 'Cities and towns', label: 'One building footprint', help: 'One satellite building footprint and the city tax records tied to it.', path: '/city/{code}/footprint/{id}', days: 30, params: [pState(), pCity, pId('Footprint id', '1024'), pGeometry] },
  { id: 'societies', group: 'Cities and towns', label: 'Housing societies', help: 'Housing societies of a pCity, largest first.', path: '/city/{code}/societies', days: 30, params: [pState(), pCity, { name: 'area', label: 'Area', kind: 'text' }] },
  { id: 'society', group: 'Cities and towns', label: 'One housing society', help: 'The flats of one housing society with their property ids.', path: '/city/{code}/society/{slug}', days: 30, params: [pState(), pCity, pId('Society id (from Housing societies)', 'green-meadows', 'slug'), pPage] },
  { id: 'tax', group: 'Cities and towns', label: 'Property tax record', help: 'A property-tax record by its number, or a gram panchayat house in a village.', path: '/tax/lookup', days: 7,
    params: [{ name: 'id', label: 'Property tax number (PTIN or assessment number)', kind: 'text', required: true, example: '1073101792' }, pState(), { name: 'city', label: 'City or town', kind: 'city', example: 'Vijayawada' }, { name: 'village', label: 'Village code (LGD)', kind: 'number' }] },

  // RERA
  { id: 'rera-projects', group: 'RERA', label: 'RERA projects near a place', help: 'Registered projects in a state, district, town, village or pincode, newest first.', path: '/rera/projects', days: 7,
    params: [pState(), pDistrict(), { name: 'city', label: 'Town or city', kind: 'text' }, { name: 'village', label: 'Village', kind: 'text' }, { name: 'pincode', label: 'Pincode', kind: 'pincode' }, pPage] },
  { id: 'rera-project', group: 'RERA', label: 'One RERA project', help: 'A project by its registration number, with its unit inventory and cases against the builder.', path: '/rera/project', days: 7,
    params: [pState(), { name: 'reg_no', label: 'RERA registration number', kind: 'text', required: true, example: 'P06210177400' }] },
  { id: 'rera-agents', group: 'RERA', label: 'RERA agents', help: 'Registered agents of a state, A to Z, or one agent by registration number.', path: '/rera/agents', days: 7,
    params: [pState(), pDistrict(), { name: 'reg_no', label: 'Agent registration number', kind: 'text', example: 'A06102600327' }, pPage] },
  { id: 'rera-order', group: 'RERA', label: 'RERA complaint or order', help: 'One RERA complaint, appeal or order by its id.', path: '/rera/order', days: 7, params: [pId('Order id', '1024')] },

  // Building plans
  { id: 'building-lookup', group: 'Building plans', label: 'Building plan by number', help: 'Building plans by request, permit or file number.', path: '/building-plans/lookup', days: 7,
    params: [{ name: 'no', label: 'Permit or file number', kind: 'text', required: true, example: 'VIJA/SOUTH/B/110926/3267984' }, pState(false)] },
  { id: 'building-plans', group: 'Building plans', label: 'Building plans of a district', help: 'Building-plan counts by district, or every plan of one district.', path: '/building-plans', days: 7, params: [pState(), pDistrict(), pPage] },
  { id: 'building-plan', group: 'Building plans', label: 'One building plan', help: 'One building plan or permission with its documents.', path: '/building-plan', days: 7, params: [pId('Building plan id', '1024')] },

  // Deeds
  { id: 'deed-offices', group: 'Deeds', label: 'Sub-registrar offices', help: 'Registration offices of a state with deed counts and their localities.', path: '/deeds/offices', days: 30, params: [pState()] },
  { id: 'deeds', group: 'Deeds', label: 'Deeds of an office', help: 'Registered deeds of a sub-registrar office or locality, newest first.', path: '/deeds', days: 1,
    params: [pState(), { name: 'office', label: 'Office code or name', kind: 'text', required: true }, { name: 'locality', label: 'Locality', kind: 'text' }, { name: 'type', label: 'Deed type', kind: 'text' }, pPage] },
  { id: 'deed-lookup', group: 'Deeds', label: 'Deed by document number', help: 'One deed by office, document number and year, or by its printed reference.', path: '/deeds/lookup', days: 7,
    params: [pState(), { name: 'office', label: 'Office code or name', kind: 'text', example: 'NARASARAOPET (R.O)' }, { name: 'no', label: 'Document number', kind: 'text', example: '23616' }, { name: 'year', label: 'Year', kind: 'year', example: '2026' }, { name: 'ref', label: 'Printed reference', kind: 'text', example: 'SVN-1-01673-2016-17' }] },
  { id: 'deed', group: 'Deeds', label: 'One deed', help: 'One registered deed: dates, amounts, property schedule and linked plots.', path: '/deed/{state}/{id}', days: 7, params: [pState(), pId('Deed id (from Deeds of an office)', '1024')] },
  { id: 'refresh', group: 'Deeds', label: 'Ask for a fresh read', help: 'Ask the government source again for one plot (Karnataka, Tamil Nadu) or one deed (Telangana, Andhra Pradesh, Kerala).', path: '/refresh', days: 0, post: true,
    params: [{ name: 'ipr_id', label: 'Plot ID (for a plot)', kind: 'id' }, pState(false), { name: 'office', label: 'Office (for a deed)', kind: 'text' }, { name: 'no', label: 'Document number (for a deed)', kind: 'text' }, { name: 'year', label: 'Year (for a deed)', kind: 'year' }] },
  { id: 'refresh-status', group: 'Deeds', label: 'Fresh read status', help: 'Whether a fresh read has finished.', path: '/refresh/{id}', days: 0, free: true, params: [pId('Request id (from Ask for a fresh read)', 'r_1024')] },

  // Court cases
  { id: 'revenue-case', group: 'Court cases', label: 'One revenue-court case', help: 'One revenue-court case: court, status, proceedings and the plots it names.', path: '/revenue-case', days: 1, params: [pId('Case id', '1024')] },
  { id: 'revenue-cases', group: 'Court cases', label: 'Revenue-court cases of a district', help: 'Revenue-court cases that name no village: counts by district, or the cases of one district.', path: '/revenue-cases', days: 1, params: [pState(), pDistrict(), pPage] },
  { id: 'revenue-case-number', group: 'Court cases', label: 'Revenue case by number', help: 'Revenue-court cases by case number.', path: '/revenue-cases/lookup', days: 1,
    params: [pState(), { name: 'case_no', label: 'Case number', kind: 'text', required: true }, pDistrict(), { name: 'village', label: 'Village', kind: 'text' }] },

  // Auctions
  { id: 'auctions', group: 'Auctions', label: 'Property auctions', help: 'Bank, DRT, liquidation and government property auctions and e-tenders.', path: '/auctions', days: 0.5,
    params: [pState(), pDistrict(), { name: 'pincode', label: 'Pincode', kind: 'pincode' }, { name: 'upcoming', label: 'Upcoming only', kind: 'toggle', value: '1' },
      { name: 'kind', label: 'Kind', kind: 'text' }, { name: 'min_price', label: 'Lowest reserve price (₹)', kind: 'number' }, { name: 'max_price', label: 'Highest reserve price (₹)', kind: 'number' },
      { name: 'issuer', label: 'Bank or issuer', kind: 'text' }, { name: 'sort', label: 'Sort by', kind: 'select', options: ['auction_date', 'reserve_price'] }, pPage] },
  { id: 'auction', group: 'Auctions', label: 'One auction', help: 'One auction notice with the sale notice document.', path: '/auction/{id}', days: 0.5, params: [pId('Auction id (from Property auctions)', '1024')] },

  // Allotments
  { id: 'allotments', group: 'Allotments', label: 'Authority estates', help: 'Urban estates of a state with authority plot allotments.', path: '/allotments', days: 30, params: [pState()] },
  { id: 'allotment-estate', group: 'Allotments', label: 'Sectors and plots of an estate', help: 'The sectors of an estate, or the plots of one sector.', path: '/allotments/{state}/{estate}', days: 30,
    params: [pState(), pId('Estate (from Authority estates)', 'sector-estate', 'estate'), { name: 'sector', label: 'Sector', kind: 'text' }, pPage] },
  { id: 'allotment', group: 'Allotments', label: 'One allotment', help: 'One authority allotment: plot, estate, size, use, status and the land under it.', path: '/allotment', days: 30, params: [pId('Allotment id', '1024')] },

  // About the register
  { id: 'ask', group: 'About the register', label: 'Ask a question', help: 'A question in plain English or Hindi, answered only from matching records.', path: '/ask', days: 7,
    params: [{ name: 'q', label: 'Your question', kind: 'text', required: true, example: 'Guideline value in Rayapudi' }] },
  { id: 'catalog', group: 'About the register', label: 'Kinds of record', help: 'The kinds of record that can be searched, with their filters.', path: '/catalog', days: 30, params: [] },
  { id: 'catalog-kind', group: 'About the register', label: 'Search a kind of record', help: 'Search or list every record of one kind.', path: '/catalog/{kind}', days: 7,
    params: [{ name: 'kind', label: 'Kind', kind: 'select', required: true, options: ['permits', 'documents', 'town-plans', 'allotments', 'auctions', 'land-acquisition', 'rera', 'rera-agents', 'rera-orders', 'restricted-land', 'deeds', 'revenue-cases', 'village-houses', 'rates', 'source-papers'] },
      { name: 'q', label: 'Words', kind: 'text' }, { name: 'no', label: 'Number', kind: 'text' }, pState(false), pDistrict(), { name: 'town', label: 'Town', kind: 'text' }, { name: 'year', label: 'Year', kind: 'year' },
      { name: 'status', label: 'Status', kind: 'text' }, { name: 'type', label: 'Type', kind: 'text' }, { name: 'after', label: 'Next page key', kind: 'text' }] },
  { id: 'sources', group: 'About the register', label: 'Official sources', help: 'Government sources for land records, and how a state keeps them.', path: '/sources', days: 30, params: [pState(false)] },
  { id: 'coverage', group: 'About the register', label: 'Coverage', help: 'What the register holds, by state and kind of record.', path: '/coverage', days: 7, params: [pState(false)] },
  { id: 'counts', group: 'About the register', label: 'Record totals', help: 'Totals of flats, societies, court cases, deeds and more, by state.', path: '/counts', days: 7, params: [pState(false)] },
  { id: 'stats', group: 'About the register', label: 'Register size', help: 'How many records the register holds.', path: '/stats', days: 7, params: [] },
  { id: 'dropped', group: 'About the register', label: 'Records no longer listed', help: 'Records their source stopped listing, as last read.', path: '/dropped', days: 7,
    params: [{ name: 'table', label: 'Kind', kind: 'text' }, { name: 'id', label: 'Record id', kind: 'text' }, pPage] },
  { id: 'history', group: 'About the register', label: 'Earlier values of a record', help: 'What a record said before a newer read changed it.', path: '/history', days: 7,
    params: [{ name: 'table', label: 'Kind', kind: 'select', required: true, options: ['rera_project', 'rera_agent', 'rera_order', 'building_permit', 'authority_allotment', 'revenue_case', 'town_plan_doc', 'mutation'] }, pId('Record id', '1024')] },
  { id: 'census', group: 'About the register', label: 'Census places not matched', help: 'Census 2011 villages and towns that match no current village or town.', path: '/census/unmatched', days: 30, params: [pState(false), pDistrict()] },
  { id: 'source-paper', group: 'About the register', label: 'Scanned source paper', help: 'One scanned government paper read by OCR, and the records loaded from it.', path: '/source-paper', days: 30, params: [pId('Paper id', '1024')] },

  // Wallet (free; Seller Studio owners and managers)
  { id: 'account', group: 'Wallet', label: 'Wallet balance', help: 'Balance, price per call and calls remaining.', path: '/account', days: 0, seller: true, free: true, params: [] },
  { id: 'usage', group: 'Wallet', label: 'Recent calls', help: 'The most recent calls and what each cost.', path: '/account/usage', days: 0, seller: true, free: true,
    params: [{ name: 'limit', label: 'How many', kind: 'number', example: '50' }] },
];

export const registerToolGroups = [...new Set(registerTools.map(x => x.group))];
export const registerTool = (toolId: string) => registerTools.find(x => x.id === toolId);
