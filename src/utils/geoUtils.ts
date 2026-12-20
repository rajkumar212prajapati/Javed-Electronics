export interface Coordinates {
  lat: number;
  lng: number;
}

// Store Coordinates for Javed Electronics Flagship (Shop 09 Sai Dham Apt Vijaynagar Nalasopara East 401209)
export const DEFAULT_STORE_COORDINATES: Coordinates = {
  lat: 19.4180,
  lng: 72.8290, // Shop 09 Sai Dham Apt, Vijaynagar, Nalasopara East 401209, Palghar Mumbai Maharashtra
};

// All 45 Serviceable Delivery Areas across Nalasopara, Vasai, Virar, Palghar & Mumbai MMR
export const POPULAR_DELIVERY_LANDMARKS = [
  { id: 0, name: 'Shop 09 Sai Dham Apt, Vijaynagar', area: 'Nalasopara East', pincode: '401209', lat: 19.4180, lng: 72.8290, isStore: true },
  { id: 1, name: 'Nalasopara East', area: 'Nalasopara East', pincode: '401209', lat: 19.4180, lng: 72.8290 },
  { id: 2, name: 'Nalasopara West', area: 'Nalasopara West', pincode: '401203', lat: 19.4165, lng: 72.8050 },
  { id: 3, name: 'Tulinj', area: 'Tulinj, Nalasopara East', pincode: '401209', lat: 19.4210, lng: 72.8235 },
  { id: 4, name: 'Achole Road', area: 'Achole Road, Nalasopara East', pincode: '401209', lat: 19.4250, lng: 72.8260 },
  { id: 5, name: 'Moregaon', area: 'Moregaon, Nalasopara East', pincode: '401209', lat: 19.4120, lng: 72.8310 },
  { id: 6, name: 'Alkapuri', area: 'Alkapuri, Nalasopara East', pincode: '401209', lat: 19.4150, lng: 72.8270 },
  { id: 7, name: 'Nilemore', area: 'Nilemore, Nalasopara West', pincode: '401203', lat: 19.4230, lng: 72.8020 },
  { id: 8, name: 'Agarwal Nagar', area: 'Agarwal Nagar, Nalasopara East', pincode: '401209', lat: 19.4190, lng: 72.8340 },
  { id: 9, name: 'Pragati Nagar', area: 'Pragati Nagar, Nalasopara East', pincode: '401209', lat: 19.4225, lng: 72.8295 },
  { id: 10, name: 'Sopara Gaon', area: 'Sopara Gaon', pincode: '401304', lat: 19.4080, lng: 72.7980 },
  { id: 11, name: 'Pelhar', area: 'Pelhar, Vasai East', pincode: '401208', lat: 19.4150, lng: 72.8650 },
  { id: 12, name: 'Vasai West', area: 'Vasai West', pincode: '401201', lat: 19.3680, lng: 72.8120 },
  { id: 13, name: 'Vasai Road', area: 'Vasai Road', pincode: '401202', lat: 19.3820, lng: 72.8320 },
  { id: 14, name: 'Vasai East', area: 'Vasai East', pincode: '401208', lat: 19.3850, lng: 72.8550 },
  { id: 15, name: 'Naigaon', area: 'Naigaon', pincode: '401207', lat: 19.3510, lng: 72.8460 },
  { id: 16, name: 'Papdi', area: 'Papdi, Vasai', pincode: '401207', lat: 19.3620, lng: 72.8040 },
  { id: 17, name: 'Manickpur', area: 'Manickpur, Vasai', pincode: '401202', lat: 19.3780, lng: 72.8220 },
  { id: 18, name: 'Ambadi Road', area: 'Ambadi Road, Vasai', pincode: '401202', lat: 19.3795, lng: 72.8275 },
  { id: 19, name: 'Bhabola Naka', area: 'Bhabola Naka, Vasai', pincode: '401202', lat: 19.3720, lng: 72.8190 },
  { id: 20, name: 'Gokhivare', area: 'Gokhivare, Vasai East', pincode: '401208', lat: 19.3980, lng: 72.8620 },
  { id: 21, name: 'Valiv', area: 'Valiv, Vasai East', pincode: '401208', lat: 19.3920, lng: 72.8680 },
  { id: 22, name: 'Sativali', area: 'Sativali, Vasai East', pincode: '401208', lat: 19.4050, lng: 72.8720 },
  { id: 23, name: 'Kaman', area: 'Kaman, Vasai East', pincode: '401208', lat: 19.3620, lng: 72.9050 },
  { id: 24, name: 'Juchandra', area: 'Juchandra, Naigaon East', pincode: '401208', lat: 19.3540, lng: 72.8640 },
  { id: 25, name: 'Bhuigaon', area: 'Bhuigaon, Vasai West', pincode: '401201', lat: 19.3580, lng: 72.7840 },
  { id: 26, name: 'Giriz', area: 'Giriz, Vasai West', pincode: '401201', lat: 19.3650, lng: 72.7950 },
  { id: 27, name: 'Nirmal', area: 'Nirmal, Nalasopara West', pincode: '401304', lat: 19.4350, lng: 72.7820 },
  { id: 28, name: 'Rajodi', area: 'Rajodi Beach Road', pincode: '401304', lat: 19.4480, lng: 72.7720 },
  { id: 29, name: 'Virar West', area: 'Virar West', pincode: '401303', lat: 19.4680, lng: 72.8010 },
  { id: 30, name: 'Virar East', area: 'Virar East', pincode: '401305', lat: 19.4620, lng: 72.8250 },
  { id: 31, name: 'Bolinj', area: 'Bolinj, Virar West', pincode: '401303', lat: 19.4750, lng: 72.8090 },
  { id: 32, name: 'Chandansar', area: 'Chandansar, Virar East', pincode: '401303', lat: 19.4820, lng: 72.8280 },
  { id: 33, name: 'Vartak Ward', area: 'Vartak Ward, Virar West', pincode: '401303', lat: 19.4650, lng: 72.8120 },
  { id: 34, name: 'Global City', area: 'Global City, Virar West', pincode: '401303', lat: 19.4720, lng: 72.8050 },
  { id: 36, name: 'Agashi', area: 'Agashi, Virar', pincode: '401301', lat: 19.4850, lng: 72.7860 },
  { id: 37, name: 'Arnala', area: 'Arnala, Virar West', pincode: '401302', lat: 19.4520, lng: 72.7620 },
  { id: 38, name: 'Chikhal Dongre', area: 'Chikhal Dongre, Agashi', pincode: '401301', lat: 19.4920, lng: 72.7780 },
  { id: 39, name: 'Kophrad', area: 'Kophrad, Virar West', pincode: '401301', lat: 19.4780, lng: 72.7880 },
  { id: 40, name: 'Vatar', area: 'Vatar, Agashi Road', pincode: '401301', lat: 19.4880, lng: 72.7710 },
  { id: 41, name: 'Mandvi', area: 'Mandvi, Virar East', pincode: '401303', lat: 19.4580, lng: 72.9150 },
  { id: 42, name: 'Parol', area: 'Parol, Virar East', pincode: '401303', lat: 19.4420, lng: 72.9450 },
  { id: 43, name: 'Bhatane', area: 'Bhatane, Virar', pincode: '401303', lat: 19.4650, lng: 72.9750 },
  { id: 44, name: 'Kalamb', area: 'Kalamb Beach Road', pincode: '401304', lat: 19.4210, lng: 72.7740 },
  { id: 45, name: 'Virar East extended areas', area: 'Virar East Extended', pincode: '401309', lat: 19.4710, lng: 72.8420 },
];

// Backward-compatible alias
export const LUCKNOW_POPULAR_LANDMARKS = POPULAR_DELIVERY_LANDMARKS;

/**
 * Checks if coordinates are missing, invalid, or pointing to legacy Lucknow seed coordinates
 */
export function isLegacyOrInvalidCoord(coords?: Coordinates | null): boolean {
  if (!coords || typeof coords.lat !== 'number' || typeof coords.lng !== 'number') return true;
  if (Number.isNaN(coords.lat) || Number.isNaN(coords.lng)) return true;
  // Legacy Lucknow coordinates are around lat 26.8, lng 80.9
  if (coords.lat > 23 && coords.lat < 28 && coords.lng > 78 && coords.lng < 83) return true;
  return false;
}

/**
 * Ensures coordinates are valid and within the active store region (falls back to Nalasopara East)
 */
export function sanitizeStoreCoordinates(
  coords?: Coordinates | null,
  fallback: Coordinates = DEFAULT_STORE_COORDINATES
): Coordinates {
  if (isLegacyOrInvalidCoord(coords)) {
    return { ...fallback };
  }
  return { lat: coords!.lat, lng: coords!.lng };
}

/**
 * Calculates Great-Circle distance between two coordinates using the Haversine formula (km)
 */
export function calculateHaversineDistanceKm(
  coord1: Coordinates,
  coord2: Coordinates
): number {
  const R = 6371; // Earth's mean radius in km
  const dLat = ((coord2.lat - coord1.lat) * Math.PI) / 180;
  const dLng = ((coord2.lng - coord1.lng) * Math.PI) / 180;

  const lat1Rad = (coord1.lat * Math.PI) / 180;
  const lat2Rad = (coord2.lat * Math.PI) / 180;

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1Rad) * Math.cos(lat2Rad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const distance = R * c;

  return Math.round(distance * 10) / 10; // 1 decimal place e.g. 3.4 km
}

/**
 * Finds the nearest serviceable landmark/locality to a given coordinate
 */
export function findNearestDeliveryLandmark(coords: Coordinates): {
  landmark: (typeof POPULAR_DELIVERY_LANDMARKS)[0];
  distanceKm: number;
  area: string;
  pincode: string;
  suggestedAddress: string;
} {
  let best = POPULAR_DELIVERY_LANDMARKS[1] || POPULAR_DELIVERY_LANDMARKS[0];
  let minDistance = Infinity;

  for (const item of POPULAR_DELIVERY_LANDMARKS) {
    const d = calculateHaversineDistanceKm(coords, { lat: item.lat, lng: item.lng });
    if (d < minDistance) {
      minDistance = d;
      best = item;
    }
  }

  const distRounded = Math.round(minDistance * 10) / 10;
  const suggestedAddress =
    distRounded <= 0.6
      ? `Near ${best.name}, ${best.area}`
      : `${best.area} (${distRounded} km from ${best.name})`;

  return {
    landmark: best,
    distanceKm: distRounded,
    area: best.area,
    pincode: best.pincode,
    suggestedAddress,
  };
}

/**
 * Estimates delivery time based on distance, packing/prep time, and average city speed (25 km/h)
 */
export function estimateDeliveryMinutes(
  distanceKm: number,
  basePrepMinutes = 15,
  avgSpeedKmh = 25
): { min: number; max: number; label: string } {
  const travelMinutes = (distanceKm / avgSpeedKmh) * 60;
  const totalMin = Math.round(basePrepMinutes + travelMinutes);
  const totalMax = Math.round(totalMin + 12);

  const roundedMin = Math.max(15, Math.ceil(totalMin / 5) * 5);
  const roundedMax = Math.max(roundedMin + 10, Math.ceil(totalMax / 5) * 5);

  return {
    min: roundedMin,
    max: roundedMax,
    label: `${roundedMin} - ${roundedMax} mins`,
  };
}

/**
 * Interpolates a coordinate between origin and destination by progress ratio (0.0 to 1.0)
 * If a multi-point route path is provided, interpolates smoothly along the polyline vertices!
 */
export function interpolateCoordinates(
  start: Coordinates,
  end: Coordinates,
  progress: number,
  routePath?: Coordinates[]
): Coordinates {
  const clampedProgress = Math.max(0, Math.min(1, progress));

  if (routePath && routePath.length >= 2) {
    if (clampedProgress <= 0) return routePath[0];
    if (clampedProgress >= 1) return routePath[routePath.length - 1];
    const exactIdx = clampedProgress * (routePath.length - 1);
    const lowerIdx = Math.floor(exactIdx);
    const upperIdx = Math.min(routePath.length - 1, lowerIdx + 1);
    const segmentFraction = exactIdx - lowerIdx;
    const p1 = routePath[lowerIdx];
    const p2 = routePath[upperIdx];
    return {
      lat: p1.lat + (p2.lat - p1.lat) * segmentFraction,
      lng: p1.lng + (p2.lng - p1.lng) * segmentFraction,
    };
  }

  return {
    lat: start.lat + (end.lat - start.lat) * clampedProgress,
    lng: start.lng + (end.lng - start.lng) * clampedProgress,
  };
}

/**
 * Generates realistic intermediate arterial road waypoints between store and customer
 * when live Directions/Routes API polylines are still loading or unavailable.
 */
export function generateArterialRouteWaypoints(
  origin: Coordinates,
  destination: Coordinates
): Coordinates[] {
  const dLat = destination.lat - origin.lat;
  const dLng = destination.lng - origin.lng;
  const dist = calculateHaversineDistanceKm(origin, destination);

  if (dist < 0.3) {
    return [origin, destination];
  }

  // Create realistic road-grid dogleg waypoints simulating local arterial turns
  const wp1: Coordinates = {
    lat: origin.lat + dLat * 0.25 + dLng * 0.06,
    lng: origin.lng + dLng * 0.18 - dLat * 0.04,
  };
  const wp2: Coordinates = {
    lat: origin.lat + dLat * 0.55 - dLng * 0.04,
    lng: origin.lng + dLng * 0.52 + dLat * 0.05,
  };
  const wp3: Coordinates = {
    lat: origin.lat + dLat * 0.82 + dLng * 0.03,
    lng: origin.lng + dLng * 0.85 - dLat * 0.02,
  };

  return [origin, wp1, wp2, wp3, destination];
}

/**
 * Formats turn-by-turn navigation URL for rider to open directly in MapmyIndia (Mappls) Maps
 */
export function getMapplsNavigationUrl(
  origin: Coordinates,
  destination: Coordinates,
  _label = 'Customer Delivery'
): string {
  return `https://www.google.com/maps/dir/?api=1&origin=${origin.lat},${origin.lng}&destination=${destination.lat},${destination.lng}&travelmode=driving&hl=en`;
}

/**
 * Formats turn-by-turn navigation URL that redirects straight to the Google Maps app/web in English (hl=en)
 */
export function getGoogleMapsNavigationUrl(
  origin: Coordinates,
  destination: Coordinates,
  _label = 'Customer Delivery'
): string {
  return `https://www.google.com/maps/dir/?api=1&origin=${origin.lat},${origin.lng}&destination=${destination.lat},${destination.lng}&travelmode=driving&hl=en`;
}

/**
 * Formats destination-only Google Maps navigation URL in English (uses rider's live GPS in Google Maps app)
 */
export function getGoogleMapsDestinationUrl(
  destination?: Coordinates | null,
  fallbackAddress?: string
): string {
  if (destination && Number.isFinite(destination.lat) && Number.isFinite(destination.lng)) {
    return `https://www.google.com/maps/dir/?api=1&destination=${destination.lat},${destination.lng}&travelmode=driving&hl=en`;
  }
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
    fallbackAddress || ''
  )}&travelmode=driving&hl=en`;
}

/**
 * Generates turn-by-turn routing steps for rider navigation in Nalasopara, Vasai & Virar
 */
export function generateSuggestedRouteSteps(
  originName: string,
  destinationArea: string,
  distanceKm: number
): string[] {
  const cleanOrigin = originName.includes('Hazratganj')
    ? 'Shop 09 Sai Dham Apt, Vijaynagar (Nalasopara East)'
    : originName;
  const cleanDest = destinationArea.includes('Hazratganj') || destinationArea.includes('Gomti')
    ? 'Nalasopara East'
    : destinationArea;

  if (distanceKm <= 2) {
    return [
      `Depart from ${cleanOrigin} onto Vijaynagar Main Road (350m)`,
      `Continue via Tulinj / Achole arterial road towards ${cleanDest}`,
      `Turn into customer society lane and arrive at pinned doorstep`,
    ];
  } else if (distanceKm <= 6) {
    return [
      `Depart from ${cleanOrigin} via Vijaynagar - Achole Link Road (750m)`,
      `Take the flyover / Vasai-Virar Link Road heading towards ${cleanDest}`,
      `Proceed for ${(distanceKm * 0.55).toFixed(1)} km along main sector road`,
      `Turn at ${cleanDest} landmark junction into residential lane`,
      `Arrive at customer delivery pin (Verify 4-digit OTP & POD)`,
    ];
  } else {
    return [
      `Depart from ${cleanOrigin} towards Pelhar / NH-48 Western Express Highway link (1.4 km)`,
      `Merge onto Vasai-Virar arterial corridor for ${(distanceKm * 0.6).toFixed(1)} km`,
      `Take exit towards ${cleanDest} main road`,
      `Continue past local station/market chowk towards customer building`,
      `Arrive at customer pinned coordinates (${distanceKm} km total)`,
    ];
  }
}

/**
 * Checks if a geographic coordinate lies on a line segment within a small tolerance
 */
function isPointOnSegment(p: Coordinates, a: Coordinates, b: Coordinates, eps = 1e-6): boolean {
  const cross = (p.lat - a.lat) * (b.lng - a.lng) - (p.lng - a.lng) * (b.lat - a.lat);
  if (Math.abs(cross) > eps) return false;
  const dot = (p.lng - a.lng) * (b.lng - a.lng) + (p.lat - a.lat) * (b.lat - a.lat);
  if (dot < -eps) return false;
  const sqLen = (b.lng - a.lng) ** 2 + (b.lat - a.lat) ** 2;
  return dot <= sqLen + eps;
}

/**
 * Accurate Ray-Casting Point-in-Polygon algorithm (handles vertices and edges cleanly)
 */
export function isPointInPolygon(point: Coordinates, polygon: Coordinates[]): boolean {
  if (!polygon || polygon.length < 3) return false;

  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].lng;
    const yi = polygon[i].lat;
    const xj = polygon[j].lng;
    const yj = polygon[j].lat;

    if (isPointOnSegment(point, polygon[i], polygon[j])) {
      return true;
    }

    const intersect =
      yi > point.lat !== yj > point.lat &&
      point.lng < ((xj - xi) * (point.lat - yi)) / (yj - yi + 1e-15) + xi;
    if (intersect) inside = !inside;
  }

  return inside;
}

export interface DeliveryBoundaryCheckResult {
  allowed: boolean;
  mode: 'polygon' | 'radius';
  distanceKm: number;
  radiusKm: number;
  matchedZoneName?: string;
  activePolygonCount: number;
  message: string;
}

/**
 * Evaluates whether a customer's delivery coordinate falls inside an outlet's
 * Admin-configured delivery boundary (active polygon boundaries if configured,
 * or circle radius fallback).
 */
export function isPointInsideDeliveryBoundary(
  point: Coordinates,
  outlet?: {
    name?: string;
    coordinates?: Coordinates;
    deliveryRadiusKm?: number;
    deliveryBoundaryMode?: 'radius' | 'polygon';
    deliveryPolygons?: Array<{
      id?: string;
      name?: string;
      coordinates: Coordinates[];
      isActive?: boolean;
    }>;
  } | null
): DeliveryBoundaryCheckResult {
  const storeCoords = outlet?.coordinates || DEFAULT_STORE_COORDINATES;
  const radiusKm =
    typeof outlet?.deliveryRadiusKm === 'number' && outlet.deliveryRadiusKm >= 1
      ? outlet.deliveryRadiusKm
      : 15;
  const distanceKm = calculateHaversineDistanceKm(storeCoords, point);

  const activePolygons = (outlet?.deliveryPolygons || []).filter(
    (z) => z.isActive !== false && Array.isArray(z.coordinates) && z.coordinates.length >= 3
  );

  const usePolygonMode =
    activePolygons.length > 0 && outlet?.deliveryBoundaryMode !== 'radius';

  if (usePolygonMode) {
    for (const poly of activePolygons) {
      if (isPointInPolygon(point, poly.coordinates)) {
        const zoneLabel = poly.name || 'Admin Delivery Zone';
        return {
          allowed: true,
          mode: 'polygon',
          distanceKm,
          radiusKm,
          matchedZoneName: zoneLabel,
          activePolygonCount: activePolygons.length,
          message: `Inside delivery boundary "${zoneLabel}" (${distanceKm} km from store).`,
        };
      }
    }

    return {
      allowed: false,
      mode: 'polygon',
      distanceKm,
      radiusKm,
      activePolygonCount: activePolygons.length,
      message: `Selected delivery location is outside the Admin-defined delivery boundary${
        activePolygons.length === 1 && activePolygons[0].name
          ? ` ("${activePolygons[0].name}")`
          : ''
      }. Move your pin inside the highlighted boundary on the map or choose Store Pickup.`,
    };
  }

  const withinRadius = distanceKm <= radiusKm;
  return {
    allowed: withinRadius,
    mode: 'radius',
    distanceKm,
    radiusKm,
    activePolygonCount: activePolygons.length,
    message: withinRadius
      ? `Inside ${radiusKm} km delivery radius (${distanceKm} km from store).`
      : `Selected location is ${distanceKm} km away, outside the ${radiusKm} km delivery boundary. Move pin inside the delivery area or choose Store Pickup.`,
  };
}

/**
 * Calculates approximate polygon surface area in square kilometers
 */
export function calculatePolygonAreaSqKm(polygon: Coordinates[]): number {
  if (!polygon || polygon.length < 3) return 0;

  const avgLatRad =
    (polygon.reduce((sum, p) => sum + p.lat, 0) / polygon.length) * (Math.PI / 180);
  const kmPerDegLat = 111.32;
  const kmPerDegLng = 111.32 * Math.cos(avgLatRad);

  let area = 0;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const x1 = polygon[j].lng * kmPerDegLng;
    const y1 = polygon[j].lat * kmPerDegLat;
    const x2 = polygon[i].lng * kmPerDegLng;
    const y2 = polygon[i].lat * kmPerDegLat;
    area += x1 * y2 - x2 * y1;
  }

  return Number(Math.abs(area / 2).toFixed(2));
}

/**
 * Computes centroid of a polygon (guaranteed safe fallback to first point if degenerate)
 */
export function getPolygonCentroid(polygon: Coordinates[]): Coordinates {
  if (!polygon || polygon.length === 0) return DEFAULT_STORE_COORDINATES;
  const sum = polygon.reduce(
    (acc, p) => ({ lat: acc.lat + p.lat, lng: acc.lng + p.lng }),
    { lat: 0, lng: 0 }
  );
  const candidate = {
    lat: Number((sum.lat / polygon.length).toFixed(6)),
    lng: Number((sum.lng / polygon.length).toFixed(6)),
  };
  if (polygon.length >= 3 && isPointInPolygon(candidate, polygon)) {
    return candidate;
  }
  return polygon[0];
}

/**
 * Generates an editable N-sided polygon approximating a circle around a center point
 */
export function createCirclePolygonVertices(
  center: Coordinates,
  radiusKm: number,
  numPoints = 12
): Coordinates[] {
  const safeRadius = Math.max(0.5, Math.min(50, radiusKm));
  const latDegPerKm = 1 / 111.32;
  const lngDegPerKm = 1 / (111.32 * Math.cos((center.lat * Math.PI) / 180));
  const points: Coordinates[] = [];

  for (let i = 0; i < numPoints; i++) {
    const angle = (2 * Math.PI * i) / numPoints;
    points.push({
      lat: Number((center.lat + safeRadius * latDegPerKm * Math.sin(angle)).toFixed(6)),
      lng: Number((center.lng + safeRadius * lngDegPerKm * Math.cos(angle)).toFixed(6)),
    });
  }

  return points;
}

/**
 * Removes duplicate closing vertex if last point equals first point
 */
function normalizePolygonRing(coords: Coordinates[]): Coordinates[] {
  const valid = coords.filter(
    (c) =>
      typeof c.lat === 'number' &&
      typeof c.lng === 'number' &&
      Number.isFinite(c.lat) &&
      Number.isFinite(c.lng) &&
      c.lat >= -90 &&
      c.lat <= 90 &&
      c.lng >= -180 &&
      c.lng <= 180
  );
  if (valid.length >= 2) {
    const first = valid[0];
    const last = valid[valid.length - 1];
    if (Math.abs(first.lat - last.lat) < 1e-6 && Math.abs(first.lng - last.lng) < 1e-6) {
      valid.pop();
    }
  }
  return valid.map((c) => ({
    lat: Number(c.lat.toFixed(6)),
    lng: Number(c.lng.toFixed(6)),
  }));
}

export interface ParsedUploadedPolygon {
  name: string;
  coordinates: Coordinates[];
  source: 'uploaded_geojson' | 'uploaded_kml';
}

/**
 * Parses uploaded GeoJSON (.geojson / .json), KML (.kml), or coordinate list JSON into polygon boundaries
 */
export function parseUploadedPolygonFile(
  content: string,
  fileName = 'boundary.geojson'
): { success: boolean; polygons: ParsedUploadedPolygon[]; error?: string } {
  const trimmed = content.trim();
  if (!trimmed) {
    return { success: false, polygons: [], error: 'Uploaded file is empty.' };
  }

  const lowerName = fileName.toLowerCase();

  // 1. KML XML Parsing
  if (lowerName.endsWith('.kml') || trimmed.startsWith('<?xml') || /<kml[\s>]/i.test(trimmed)) {
    try {
      const polygons: ParsedUploadedPolygon[] = [];
      if (typeof DOMParser !== 'undefined') {
        const parser = new DOMParser();
        const doc = parser.parseFromString(trimmed, 'application/xml');
        const placemarks = Array.from(doc.getElementsByTagName('Placemark'));

        if (placemarks.length > 0) {
          placemarks.forEach((pm, idx) => {
            const nameEl = pm.getElementsByTagName('name')[0];
            const baseName = nameEl?.textContent?.trim() || `KML Boundary ${idx + 1}`;
            const polyEls = Array.from(pm.getElementsByTagName('Polygon'));
            polyEls.forEach((polyEl, pIdx) => {
              const coordEl =
                polyEl.getElementsByTagName('outerBoundaryIs')[0]?.getElementsByTagName('coordinates')[0] ||
                polyEl.getElementsByTagName('coordinates')[0];
              const rawText = coordEl?.textContent?.trim();
              if (!rawText) return;
              const pts: Coordinates[] = [];
              rawText.split(/\s+/).forEach((tuple) => {
                const parts = tuple.split(',').map(Number);
                if (parts.length >= 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
                  pts.push({ lat: parts[1], lng: parts[0] });
                }
              });
              const normalized = normalizePolygonRing(pts);
              if (normalized.length >= 3) {
                polygons.push({
                  name: polyEls.length > 1 ? `${baseName} #${pIdx + 1}` : baseName,
                  coordinates: normalized,
                  source: 'uploaded_kml',
                });
              }
            });
          });
        }

        // Fallback: grab any standalone <coordinates> tags inside <Polygon>
        if (polygons.length === 0) {
          const coordEls = Array.from(doc.getElementsByTagName('coordinates'));
          coordEls.forEach((coordEl, idx) => {
            const rawText = coordEl.textContent?.trim();
            if (!rawText) return;
            const pts: Coordinates[] = [];
            rawText.split(/\s+/).forEach((tuple) => {
              const parts = tuple.split(',').map(Number);
              if (parts.length >= 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
                pts.push({ lat: parts[1], lng: parts[0] });
              }
            });
            const normalized = normalizePolygonRing(pts);
            if (normalized.length >= 3) {
              polygons.push({
                name: `KML Boundary ${idx + 1}`,
                coordinates: normalized,
                source: 'uploaded_kml',
              });
            }
          });
        }
      }

      if (polygons.length === 0) {
        return {
          success: false,
          polygons: [],
          error: 'No valid KML <Polygon> with at least 3 coordinates was found in the file.',
        };
      }

      return { success: true, polygons };
    } catch {
      return { success: false, polygons: [], error: 'Failed to parse KML XML file.' };
    }
  }

  // 2. GeoJSON / JSON Parsing
  try {
    const parsed = JSON.parse(trimmed);
    const polygons: ParsedUploadedPolygon[] = [];

    const extractGeoJsonRing = (ring: unknown): Coordinates[] => {
      if (!Array.isArray(ring)) return [];
      const pts: Coordinates[] = [];
      for (const item of ring) {
        if (Array.isArray(item) && item.length >= 2) {
          const lng = Number(item[0]);
          const lat = Number(item[1]);
          if (Number.isFinite(lat) && Number.isFinite(lng)) {
            pts.push({ lat, lng });
          }
        } else if (item && typeof item === 'object' && 'lat' in item && 'lng' in item) {
          const lat = Number((item as { lat: unknown }).lat);
          const lng = Number((item as { lng: unknown }).lng);
          if (Number.isFinite(lat) && Number.isFinite(lng)) {
            pts.push({ lat, lng });
          }
        }
      }
      return normalizePolygonRing(pts);
    };

    const visitGeometry = (geom: any, label: string) => {
      if (!geom || typeof geom !== 'object') return;
      if (geom.type === 'Polygon' && Array.isArray(geom.coordinates?.[0])) {
        const ring = extractGeoJsonRing(geom.coordinates[0]);
        if (ring.length >= 3) {
          polygons.push({ name: label, coordinates: ring, source: 'uploaded_geojson' });
        }
      } else if (geom.type === 'MultiPolygon' && Array.isArray(geom.coordinates)) {
        geom.coordinates.forEach((polyCoords: any, idx: number) => {
          if (Array.isArray(polyCoords?.[0])) {
            const ring = extractGeoJsonRing(polyCoords[0]);
            if (ring.length >= 3) {
              polygons.push({
                name: geom.coordinates.length > 1 ? `${label} #${idx + 1}` : label,
                coordinates: ring,
                source: 'uploaded_geojson',
              });
            }
          }
        });
      } else if (geom.type === 'GeometryCollection' && Array.isArray(geom.geometries)) {
        geom.geometries.forEach((sub: any, idx: number) =>
          visitGeometry(sub, `${label} #${idx + 1}`)
        );
      }
    };

    if (parsed?.type === 'FeatureCollection' && Array.isArray(parsed.features)) {
      parsed.features.forEach((feat: any, idx: number) => {
        const label =
          feat?.properties?.name ||
          feat?.properties?.title ||
          feat?.properties?.zone ||
          `Uploaded Zone ${idx + 1}`;
        visitGeometry(feat?.geometry, String(label));
      });
    } else if (parsed?.type === 'Feature') {
      const label =
        parsed?.properties?.name ||
        parsed?.properties?.title ||
        parsed?.properties?.zone ||
        'Uploaded Boundary';
      visitGeometry(parsed?.geometry, String(label));
    } else if (parsed?.type === 'Polygon' || parsed?.type === 'MultiPolygon') {
      visitGeometry(parsed, 'Uploaded Boundary');
    } else if (Array.isArray(parsed)) {
      // Direct array of {lat, lng} or [lng, lat]
      const ring = extractGeoJsonRing(parsed);
      if (ring.length >= 3) {
        polygons.push({ name: 'Uploaded Boundary', coordinates: ring, source: 'uploaded_geojson' });
      }
    } else if (Array.isArray(parsed?.coordinates)) {
      const ring = extractGeoJsonRing(parsed.coordinates);
      if (ring.length >= 3) {
        polygons.push({
          name: parsed.name || 'Uploaded Boundary',
          coordinates: ring,
          source: 'uploaded_geojson',
        });
      }
    }

    if (polygons.length === 0) {
      return {
        success: false,
        polygons: [],
        error:
          'No valid polygon found. Upload a GeoJSON (.geojson/.json) FeatureCollection/Polygon, KML (.kml), or an array of at least 3 {lat, lng} points.',
      };
    }

    return { success: true, polygons };
  } catch {
    return {
      success: false,
      polygons: [],
      error: 'Invalid file format. Please upload a valid .geojson, .json, or .kml polygon map file.',
    };
  }
}

/**
 * Exports store polygon boundaries as standard RFC 7946 GeoJSON FeatureCollection
 */
export function exportPolygonsToGeoJson(
  storeName: string,
  polygons: Array<{
    id?: string;
    name: string;
    color?: string;
    isActive?: boolean;
    coordinates: Coordinates[];
  }>
): string {
  const features = polygons
    .filter((p) => p.coordinates.length >= 3)
    .map((poly) => {
      const ring = poly.coordinates.map((pt) => [pt.lng, pt.lat]);
      // RFC 7946 requires closed linear rings
      if (ring.length > 0) {
        ring.push([ring[0][0], ring[0][1]]);
      }
      return {
        type: 'Feature',
        properties: {
          id: poly.id,
          name: poly.name,
          storeName,
          color: poly.color || '#2563eb',
          isActive: poly.isActive !== false,
          areaSqKm: calculatePolygonAreaSqKm(poly.coordinates),
        },
        geometry: {
          type: 'Polygon',
          coordinates: [ring],
        },
      };
    });

  return JSON.stringify(
    {
      type: 'FeatureCollection',
      features,
    },
    null,
    2
  );
}

