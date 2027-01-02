// External service addresses used by Seller Studio. Change an address here, not in each file.

// Leaflet map library, loaded from unpkg at one pinned version.
export const LEAFLET_VERSION = '1.9.4';
export const leafletUrl = (file: string) => `https://unpkg.com/leaflet@${LEAFLET_VERSION}/dist/${file}`;

// Map tiles: OpenStreetMap (street) and Esri (satellite imagery).
export const OSM_TILE_TEMPLATE = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const tileUrl = (z: number, x: number, y: number, template = OSM_TILE_TEMPLATE) =>
  template.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y));
export const ESRI_IMAGERY_TILE_TEMPLATE = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';

// Place search (OpenStreetMap Nominatim and Photon) and Google Maps links.
export const NOMINATIM_SEARCH_URL = 'https://nominatim.openstreetmap.org/search';
export const PHOTON_SEARCH_URL = 'https://photon.komoot.io/api/';
export const GOOGLE_MAPS_SEARCH_URL = 'https://www.google.com/maps/search/?api=1&query=';

// Cloudinary uploads (the account name is added after this base).
export const CLOUDINARY_API_BASE = 'https://api.cloudinary.com/v1_1';

// Daily exchange rates in INR.
export const EXCHANGE_RATES_INR_URL = 'https://open.er-api.com/v6/latest/INR';

// The partner site opened from the seller advertisement.
export const ONE_ACRE_BUY_LAND_URL = 'https://1acre.in/buy-land';
