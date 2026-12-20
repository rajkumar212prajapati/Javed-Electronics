import {
  Coordinates,
  POPULAR_DELIVERY_LANDMARKS,
  calculateHaversineDistanceKm,
} from './geoUtils';

export type IndiaMapLayerId = 'streets' | 'clean' | 'satellite';

export interface IndiaTileLayerConfig {
  id: IndiaMapLayerId;
  label: string;
  shortLabel: string;
  url: string;
  overlayUrl?: string;
  subdomains?: string[];
  maxZoom: number;
  attribution: string;
}

/**
 * 100% Free, Zero-API-Key Map Tile Layers tested for reliable coverage across India.
 */
export const FREE_INDIA_TILE_LAYERS: Record<IndiaMapLayerId, IndiaTileLayerConfig> = {
  streets: {
    id: 'streets',
    label: 'India Streets (OSM)',
    shortLabel: 'Streets',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    maxZoom: 19,
    attribution: 'OpenStreetMap India',
  },
  clean: {
    id: 'clean',
    label: 'Clean Streets (Esri)',
    shortLabel: 'Clean',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
    maxZoom: 19,
    attribution: 'Esri · OpenStreetMap',
  },
  satellite: {
    id: 'satellite',
    label: 'Satellite + Labels',
    shortLabel: 'Satellite',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    overlayUrl:
      'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
    maxZoom: 18,
    attribution: 'Esri World Imagery',
  },
};

export const INDIA_CENTER: Coordinates = {
  lat: 20.5937,
  lng: 78.9629,
};

/**
 * Geographic bounds framing all of India (including J&K/Ladakh, NE States, Andaman & Lakshadweep)
 * with comfortable panning buffer.
 */
export const INDIA_MAX_BOUNDS: [[number, number], [number, number]] = [
  [5.0, 66.0],
  [38.5, 99.0],
];

export interface IndiaGeoPlace {
  id: string;
  name: string;
  city: string;
  state: string;
  pincode?: string;
  lat: number;
  lng: number;
  zoom: number;
  source: 'offline_india' | 'osm_nominatim' | 'coordinates';
}

const MAJOR_INDIA_CITIES: IndiaGeoPlace[] = [
  // Maharashtra & MMR
  { id: 'in-mumbai', name: 'Mumbai (CST / Fort)', city: 'Mumbai', state: 'Maharashtra', pincode: '400001', lat: 18.9388, lng: 72.8354, zoom: 12, source: 'offline_india' },
  { id: 'in-andheri', name: 'Andheri West & East', city: 'Mumbai', state: 'Maharashtra', pincode: '400053', lat: 19.1197, lng: 72.8464, zoom: 13, source: 'offline_india' },
  { id: 'in-borivali', name: 'Borivali & Kandivali', city: 'Mumbai', state: 'Maharashtra', pincode: '400092', lat: 19.2307, lng: 72.8567, zoom: 13, source: 'offline_india' },
  { id: 'in-mira-bhayandar', name: 'Mira Road & Bhayandar', city: 'Thane', state: 'Maharashtra', pincode: '401107', lat: 19.2856, lng: 72.8691, zoom: 13, source: 'offline_india' },
  { id: 'in-thane', name: 'Thane West', city: 'Thane', state: 'Maharashtra', pincode: '400601', lat: 19.2183, lng: 72.9781, zoom: 13, source: 'offline_india' },
  { id: 'in-navi-mumbai', name: 'Navi Mumbai (Vashi)', city: 'Navi Mumbai', state: 'Maharashtra', pincode: '400703', lat: 19.0771, lng: 72.9986, zoom: 13, source: 'offline_india' },
  { id: 'in-palghar', name: 'Palghar Town', city: 'Palghar', state: 'Maharashtra', pincode: '401404', lat: 19.6967, lng: 72.7699, zoom: 13, source: 'offline_india' },
  { id: 'in-boisar', name: 'Boisar MIDC', city: 'Palghar', state: 'Maharashtra', pincode: '401501', lat: 19.8036, lng: 72.7560, zoom: 13, source: 'offline_india' },
  { id: 'in-pune', name: 'Pune (Shivajinagar / Koregaon)', city: 'Pune', state: 'Maharashtra', pincode: '411001', lat: 18.5204, lng: 73.8567, zoom: 12, source: 'offline_india' },
  { id: 'in-nashik', name: 'Nashik', city: 'Nashik', state: 'Maharashtra', pincode: '422001', lat: 19.9975, lng: 73.7898, zoom: 12, source: 'offline_india' },
  { id: 'in-nagpur', name: 'Nagpur (Zero Mile)', city: 'Nagpur', state: 'Maharashtra', pincode: '440001', lat: 21.1458, lng: 79.0882, zoom: 12, source: 'offline_india' },

  // Delhi NCR & North India
  { id: 'in-delhi', name: 'New Delhi (Connaught Place)', city: 'New Delhi', state: 'Delhi', pincode: '110001', lat: 28.6139, lng: 77.2090, zoom: 12, source: 'offline_india' },
  { id: 'in-noida', name: 'Noida (Sector 18 / 62)', city: 'Noida', state: 'Uttar Pradesh', pincode: '201301', lat: 28.5355, lng: 77.3910, zoom: 12, source: 'offline_india' },
  { id: 'in-gurugram', name: 'Gurugram (Cyber City)', city: 'Gurugram', state: 'Haryana', pincode: '122001', lat: 28.4595, lng: 77.0266, zoom: 12, source: 'offline_india' },
  { id: 'in-faridabad', name: 'Faridabad', city: 'Faridabad', state: 'Haryana', pincode: '121001', lat: 28.4089, lng: 77.3178, zoom: 12, source: 'offline_india' },
  { id: 'in-ghaziabad', name: 'Ghaziabad', city: 'Ghaziabad', state: 'Uttar Pradesh', pincode: '201001', lat: 28.6692, lng: 77.4538, zoom: 12, source: 'offline_india' },
  { id: 'in-lucknow', name: 'Lucknow (Hazratganj / Gomti Nagar)', city: 'Lucknow', state: 'Uttar Pradesh', pincode: '226001', lat: 26.8467, lng: 80.9462, zoom: 12, source: 'offline_india' },
  { id: 'in-kanpur', name: 'Kanpur', city: 'Kanpur', state: 'Uttar Pradesh', pincode: '208001', lat: 26.4499, lng: 80.3319, zoom: 12, source: 'offline_india' },
  { id: 'in-varanasi', name: 'Varanasi', city: 'Varanasi', state: 'Uttar Pradesh', pincode: '221001', lat: 25.3176, lng: 82.9739, zoom: 12, source: 'offline_india' },
  { id: 'in-jaipur', name: 'Jaipur', city: 'Jaipur', state: 'Rajasthan', pincode: '302001', lat: 26.9124, lng: 75.7873, zoom: 12, source: 'offline_india' },
  { id: 'in-chandigarh', name: 'Chandigarh (Sector 17)', city: 'Chandigarh', state: 'Chandigarh', pincode: '160017', lat: 30.7333, lng: 76.7794, zoom: 12, source: 'offline_india' },
  { id: 'in-ludhiana', name: 'Ludhiana', city: 'Ludhiana', state: 'Punjab', pincode: '141001', lat: 30.9010, lng: 75.8573, zoom: 12, source: 'offline_india' },
  { id: 'in-amritsar', name: 'Amritsar', city: 'Amritsar', state: 'Punjab', pincode: '143001', lat: 31.6340, lng: 74.8723, zoom: 12, source: 'offline_india' },
  { id: 'in-dehradun', name: 'Dehradun', city: 'Dehradun', state: 'Uttarakhand', pincode: '248001', lat: 30.3165, lng: 78.0322, zoom: 12, source: 'offline_india' },

  // West & Central India
  { id: 'in-ahmedabad', name: 'Ahmedabad (SG Highway / Navrangpura)', city: 'Ahmedabad', state: 'Gujarat', pincode: '380001', lat: 23.0225, lng: 72.5714, zoom: 12, source: 'offline_india' },
  { id: 'in-surat', name: 'Surat', city: 'Surat', state: 'Gujarat', pincode: '395001', lat: 21.1702, lng: 72.8311, zoom: 12, source: 'offline_india' },
  { id: 'in-vadodara', name: 'Vadodara', city: 'Vadodara', state: 'Gujarat', pincode: '390001', lat: 22.3072, lng: 73.1812, zoom: 12, source: 'offline_india' },
  { id: 'in-indore', name: 'Indore (Vijay Nagar)', city: 'Indore', state: 'Madhya Pradesh', pincode: '452001', lat: 22.7196, lng: 75.8577, zoom: 12, source: 'offline_india' },
  { id: 'in-bhopal', name: 'Bhopal', city: 'Bhopal', state: 'Madhya Pradesh', pincode: '462001', lat: 23.2599, lng: 77.4126, zoom: 12, source: 'offline_india' },
  { id: 'in-goa', name: 'Panaji, Goa', city: 'Panaji', state: 'Goa', pincode: '403001', lat: 15.4909, lng: 73.8278, zoom: 12, source: 'offline_india' },

  // South India
  { id: 'in-bengaluru', name: 'Bengaluru (MG Road / Koramangala)', city: 'Bengaluru', state: 'Karnataka', pincode: '560001', lat: 12.9716, lng: 77.5946, zoom: 12, source: 'offline_india' },
  { id: 'in-mysuru', name: 'Mysuru', city: 'Mysuru', state: 'Karnataka', pincode: '570001', lat: 12.2958, lng: 76.6394, zoom: 12, source: 'offline_india' },
  { id: 'in-hyderabad', name: 'Hyderabad (HITEC City / Banjara Hills)', city: 'Hyderabad', state: 'Telangana', pincode: '500001', lat: 17.3850, lng: 78.4867, zoom: 12, source: 'offline_india' },
  { id: 'in-chennai', name: 'Chennai (T. Nagar / Anna Salai)', city: 'Chennai', state: 'Tamil Nadu', pincode: '600001', lat: 13.0827, lng: 80.2707, zoom: 12, source: 'offline_india' },
  { id: 'in-coimbatore', name: 'Coimbatore', city: 'Coimbatore', state: 'Tamil Nadu', pincode: '641001', lat: 11.0168, lng: 76.9558, zoom: 12, source: 'offline_india' },
  { id: 'in-kochi', name: 'Kochi (Ernakulam)', city: 'Kochi', state: 'Kerala', pincode: '682001', lat: 9.9312, lng: 76.2673, zoom: 12, source: 'offline_india' },
  { id: 'in-trivandrum', name: 'Thiruvananthapuram', city: 'Thiruvananthapuram', state: 'Kerala', pincode: '695001', lat: 8.5241, lng: 76.9366, zoom: 12, source: 'offline_india' },
  { id: 'in-visakhapatnam', name: 'Visakhapatnam', city: 'Visakhapatnam', state: 'Andhra Pradesh', pincode: '530001', lat: 17.6868, lng: 83.2185, zoom: 12, source: 'offline_india' },

  // East & North-East India
  { id: 'in-kolkata', name: 'Kolkata (Park Street / Salt Lake)', city: 'Kolkata', state: 'West Bengal', pincode: '700001', lat: 22.5726, lng: 88.3639, zoom: 12, source: 'offline_india' },
  { id: 'in-patna', name: 'Patna', city: 'Patna', state: 'Bihar', pincode: '800001', lat: 25.5941, lng: 85.1376, zoom: 12, source: 'offline_india' },
  { id: 'in-ranchi', name: 'Ranchi', city: 'Ranchi', state: 'Jharkhand', pincode: '834001', lat: 23.3441, lng: 85.3096, zoom: 12, source: 'offline_india' },
  { id: 'in-bhubaneswar', name: 'Bhubaneswar', city: 'Bhubaneswar', state: 'Odisha', pincode: '751001', lat: 20.2961, lng: 85.8245, zoom: 12, source: 'offline_india' },
  { id: 'in-guwahati', name: 'Guwahati', city: 'Guwahati', state: 'Assam', pincode: '781001', lat: 26.1445, lng: 91.7362, zoom: 12, source: 'offline_india' },
];

const LOCAL_MMR_PLACES: IndiaGeoPlace[] = POPULAR_DELIVERY_LANDMARKS.map((lm) => ({
  id: `lm-${lm.id}`,
  name: lm.name,
  city: lm.area,
  state: 'Maharashtra',
  pincode: lm.pincode,
  lat: lm.lat,
  lng: lm.lng,
  zoom: 14,
  source: 'offline_india',
}));

export const INDIA_GEO_DIRECTORY: IndiaGeoPlace[] = [
  ...LOCAL_MMR_PLACES,
  ...MAJOR_INDIA_CITIES,
];

export const INDIA_QUICK_JUMP_CITIES: Array<{
  label: string;
  lat: number;
  lng: number;
  zoom: number;
}> = [
  { label: 'Nalasopara', lat: 19.4180, lng: 72.8290, zoom: 13 },
  { label: 'Vasai-Virar', lat: 19.4200, lng: 72.8200, zoom: 12 },
  { label: 'Mumbai', lat: 19.0760, lng: 72.8777, zoom: 11 },
  { label: 'Pune', lat: 18.5204, lng: 73.8567, zoom: 12 },
  { label: 'Delhi NCR', lat: 28.6139, lng: 77.2090, zoom: 11 },
  { label: 'Bengaluru', lat: 12.9716, lng: 77.5946, zoom: 12 },
  { label: 'Hyderabad', lat: 17.3850, lng: 78.4867, zoom: 12 },
  { label: 'Chennai', lat: 13.0827, lng: 80.2707, zoom: 12 },
  { label: 'Kolkata', lat: 22.5726, lng: 88.3639, zoom: 12 },
  { label: 'Ahmedabad', lat: 23.0225, lng: 72.5714, zoom: 12 },
  { label: 'Lucknow', lat: 26.8467, lng: 80.9462, zoom: 12 },
];

/**
 * Instant zero-API local search over India localities, cities, states, 6-digit PIN codes,
 * or raw "lat, lng" coordinate pairs.
 */
export function searchIndiaDirectoryOffline(query: string, limit = 8): IndiaGeoPlace[] {
  const trimmed = query.trim();
  if (!trimmed) return [];

  // Check if user pasted raw lat,lng coordinates (e.g. "19.4180, 72.8290")
  const coordMatch = trimmed.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  if (coordMatch) {
    const lat = Number(coordMatch[1]);
    const lng = Number(coordMatch[2]);
    if (Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
      return [
        {
          id: `coord-${lat}-${lng}`,
          name: `GPS Coordinates (${lat.toFixed(5)}, ${lng.toFixed(5)})`,
          city: 'Custom Pin',
          state: 'India',
          lat: Number(lat.toFixed(6)),
          lng: Number(lng.toFixed(6)),
          zoom: 15,
          source: 'coordinates',
        },
      ];
    }
  }

  const q = trimmed.toLowerCase();
  const scored: Array<{ place: IndiaGeoPlace; score: number }> = [];

  for (const place of INDIA_GEO_DIRECTORY) {
    const nameL = place.name.toLowerCase();
    const cityL = place.city.toLowerCase();
    const stateL = place.state.toLowerCase();
    const pin = place.pincode || '';

    let score = 0;
    if (pin && pin === q) score = 120;
    else if (pin && pin.startsWith(q)) score = 95;
    else if (nameL === q || cityL === q) score = 110;
    else if (nameL.startsWith(q) || cityL.startsWith(q)) score = 90;
    else if (nameL.includes(q) || cityL.includes(q)) score = 70;
    else if (stateL.includes(q)) score = 45;

    if (score > 0) {
      scored.push({ place, score });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.place);
}

/**
 * Keyless live India geocoder using public OpenStreetMap Nominatim (countrycodes=in).
 * Requires ZERO API keys and gracefully returns an empty array if offline or rate-limited.
 */
export async function searchIndiaOsmZeroApi(query: string): Promise<IndiaGeoPlace[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 4500);

  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&accept-language=en&countrycodes=in&limit=6&q=${encodeURIComponent(
      trimmed
    )}`;
    const res = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'Accept-Language': 'en',
      },
    });
    if (!res.ok) return [];

    const data = await res.json();
    if (!Array.isArray(data)) return [];

    return data
      .map((item: any, idx: number): IndiaGeoPlace | null => {
        const lat = Number(item?.lat);
        const lng = Number(item?.lon);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

        const addr = item?.address || {};
        const primaryName =
          item?.name ||
          addr.suburb ||
          addr.neighbourhood ||
          addr.village ||
          addr.town ||
          addr.city ||
          String(item?.display_name || '').split(',')[0] ||
          trimmed;
        const city = addr.city || addr.town || addr.county || addr.state_district || '';
        const state = addr.state || 'India';
        const pincode = typeof addr.postcode === 'string' ? addr.postcode : undefined;

        return {
          id: `osm-${item?.place_id || idx}`,
          name: String(primaryName),
          city: String(city || state),
          state: String(state),
          pincode,
          lat: Number(lat.toFixed(6)),
          lng: Number(lng.toFixed(6)),
          zoom: pincode ? 14 : 13,
          source: 'osm_nominatim',
        };
      })
      .filter((x): x is IndiaGeoPlace => x !== null);
  } catch {
    return [];
  } finally {
    window.clearTimeout(timeout);
  }
}

/**
 * Free, zero-API reverse geocoding via OpenStreetMap Nominatim (always English labels).
 */
export async function reverseGeocodeLocationEnglish(coords: Coordinates): Promise<{
  label: string;
  fullAddress: string;
  area: string;
  city: string;
  state: string;
  pincode?: string;
} | null> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 4500);
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=json&addressdetails=1&accept-language=en&lat=${encodeURIComponent(
      coords.lat
    )}&lon=${encodeURIComponent(coords.lng)}`;
    const res = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'Accept-Language': 'en',
      },
    });
    if (!res.ok) return null;
    const data = await res.json();
    const addr = data?.address || {};
    const area =
      addr.neighbourhood ||
      addr.suburb ||
      addr.quarter ||
      addr.village ||
      addr.town ||
      addr.road ||
      '';
    const city = addr.city || addr.town || addr.county || addr.state_district || '';
    const state = addr.state || '';
    const pincode = typeof addr.postcode === 'string' ? addr.postcode.replace(/\D/g, '').slice(0, 6) : undefined;
    const label = String(area || city || state || 'Pinned Location').trim();
    const fullAddress = String(data?.display_name || [area, city, state, pincode].filter(Boolean).join(', '));
    return {
      label,
      fullAddress,
      area: String(area || city || 'Pinned Area'),
      city: String(city || state || ''),
      state: String(state || 'India'),
      pincode: pincode && pincode.length === 6 ? pincode : undefined,
    };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeout);
  }
}

/**
 * Calculates total closed perimeter length of a polygon in kilometers.
 */
export function calculatePolygonPerimeterKm(polygon: Coordinates[]): number {
  if (!polygon || polygon.length < 2) return 0;
  let total = 0;
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i];
    const b = polygon[(i + 1) % polygon.length];
    total += calculateHaversineDistanceKm(a, b);
  }
  return Number(total.toFixed(2));
}

/**
 * Generates an editable 4-point rectangle polygon centered around a coordinate.
 */
export function createRectanglePolygonVertices(
  center: Coordinates,
  halfWidthKm = 3,
  halfHeightKm = 2.2
): Coordinates[] {
  const latDeg = halfHeightKm / 111.32;
  const lngDeg = halfWidthKm / (111.32 * Math.cos((center.lat * Math.PI) / 180));
  return [
    { lat: Number((center.lat + latDeg).toFixed(6)), lng: Number((center.lng - lngDeg).toFixed(6)) },
    { lat: Number((center.lat + latDeg).toFixed(6)), lng: Number((center.lng + lngDeg).toFixed(6)) },
    { lat: Number((center.lat - latDeg).toFixed(6)), lng: Number((center.lng + lngDeg).toFixed(6)) },
    { lat: Number((center.lat - latDeg).toFixed(6)), lng: Number((center.lng - lngDeg).toFixed(6)) },
  ];
}

/**
 * Generates an editable 6-point hexagon polygon centered around a coordinate.
 */
export function createHexagonPolygonVertices(
  center: Coordinates,
  radiusKm = 3.5
): Coordinates[] {
  const safeRadius = Math.max(0.5, Math.min(40, radiusKm));
  const latDegPerKm = 1 / 111.32;
  const lngDegPerKm = 1 / (111.32 * Math.cos((center.lat * Math.PI) / 180));
  const pts: Coordinates[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 3) * i + Math.PI / 6;
    pts.push({
      lat: Number((center.lat + safeRadius * latDegPerKm * Math.sin(angle)).toFixed(6)),
      lng: Number((center.lng + safeRadius * lngDegPerKm * Math.cos(angle)).toFixed(6)),
    });
  }
  return pts;
}
