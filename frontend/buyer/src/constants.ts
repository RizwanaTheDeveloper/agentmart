// Shared constants for the buyer app: external map, GIS and service addresses. Change a URL here, not in each file.

// Leaflet map library (loaded in the master-plan page). The integrity hashes pin the exact files.
export const LEAFLET_VERSION = '1.9.4';
export const UNPKG_ORIGIN = 'https://unpkg.com';
export const LEAFLET_CSS_URL = `${UNPKG_ORIGIN}/leaflet@${LEAFLET_VERSION}/dist/leaflet.css`;
export const LEAFLET_CSS_SRI = 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=';
export const LEAFLET_JS_URL = `${UNPKG_ORIGIN}/leaflet@${LEAFLET_VERSION}/dist/leaflet.js`;
export const LEAFLET_JS_SRI = 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=';

// OpenStreetMap raster tiles.
export const OSM_TILE_ORIGIN = 'https://tile.openstreetmap.org';
export const OSM_TILE_TEMPLATE = `${OSM_TILE_ORIGIN}/{z}/{x}/{y}.png`;

// Esri World Street Map tiles (fallback basemap).
export const ARCGIS_STREET_TILE_TEMPLATE = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}';

// APCRDA public GIS services.
export const APCRDA_GIS_ORIGIN = 'https://gis.apcrda.org';
export const APCRDA_GIS_SERVICES = `${APCRDA_GIS_ORIGIN}/server/rest/services/`;
// APCRDA retired LSP19Aug2026; the open plot layer is APCRDAGIS/LPS_Plot.
export const CRDA_PLOT_QUERY_URL = `${APCRDA_GIS_SERVICES}APCRDAGIS/LPS_Plot/MapServer/0/query`;
export const DEVELOPMENT_QUERY_URL = `${APCRDA_GIS_SERVICES}LPS_Portal/MapServer/13/query`;

// Nearby places (Overpass API).
export const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';
