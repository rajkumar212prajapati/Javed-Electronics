import { Product } from '../types';
import { Outlet } from '../types/multiOutlet';
import {
  Coordinates,
  DEFAULT_STORE_COORDINATES,
  calculateHaversineDistanceKm,
  isPointInsideDeliveryBoundary,
  sanitizeStoreCoordinates,
} from './geoUtils';

export interface CustomerSelectedLocation {
  lat: number;
  lng: number;
  label: string; // Short area/locality displayed in header
  fullAddress?: string;
  area?: string;
  city?: string;
  state?: string;
  pincode?: string;
  placeId?: string;
  source: 'gps' | 'pin' | 'search' | 'saved' | 'order';
  updatedAt: string;
}

export interface SavedFavoriteLocation {
  id: string;
  label: string;
  tag: 'Home' | 'Work' | 'Other';
  lat: number;
  lng: number;
  fullAddress?: string;
  area?: string;
  city?: string;
  state?: string;
  pincode?: string;
  placeId?: string;
  fromOrderId?: string;
  createdAt: string;
}

export interface MatchedServiceableOutlet {
  outlet: Outlet;
  distanceKm: number;
  matchReason: 'boundary' | 'radius' | 'pincode';
}

export interface LocationServiceabilityResult {
  isServiceable: boolean;
  serviceableOutlets: MatchedServiceableOutlet[];
  serviceableOutletIds: string[];
  nearestOutlet: Outlet | null;
  nearestDistanceKm: number | null;
}

/**
 * Checks all active outlets against a customer's pinned/GPS/searched location.
 * Returns every matching store (single or multiple) sorted nearest-first.
 */
export function evaluateOutletsForLocation(
  location: CustomerSelectedLocation | null | undefined,
  outlets: Outlet[]
): LocationServiceabilityResult {
  const activeOutlets = outlets.filter((o) => o.status === 'active');
  if (!location || activeOutlets.length === 0) {
    return {
      isServiceable: activeOutlets.length > 0,
      serviceableOutlets: activeOutlets.map((outlet) => ({
        outlet,
        distanceKm: 0,
        matchReason: 'radius' as const,
      })),
      serviceableOutletIds: activeOutlets.map((o) => o.id),
      nearestOutlet: activeOutlets[0] || null,
      nearestDistanceKm: null,
    };
  }

  const coords: Coordinates = { lat: location.lat, lng: location.lng };
  const cleanPin = (location.pincode || '').replace(/\D/g, '').slice(0, 6);
  const matched: MatchedServiceableOutlet[] = [];

  let nearestOutlet: Outlet | null = null;
  let nearestDistanceKm = Infinity;

  for (const outlet of activeOutlets) {
    const outletCoords = sanitizeStoreCoordinates(outlet.coordinates, DEFAULT_STORE_COORDINATES);
    const dist = calculateHaversineDistanceKm(coords, outletCoords);
    if (dist < nearestDistanceKm) {
      nearestDistanceKm = dist;
      nearestOutlet = outlet;
    }

    const boundary = isPointInsideDeliveryBoundary(coords, outlet);
    if (boundary.allowed) {
      matched.push({
        outlet,
        distanceKm: dist,
        matchReason: boundary.mode === 'polygon' ? 'boundary' : 'radius',
      });
      continue;
    }

    // Strict polygon enforcement: when a store has an active polygon boundary map,
    // customers OUTSIDE that polygon must NOT bypass it via pincode matching.
    if (boundary.mode === 'polygon') {
      continue;
    }

    if (cleanPin.length === 6) {
      const outletPins = new Set<string>([
        ...(outlet.serviceablePincodes || []),
        outlet.pincode,
      ].map((p) => String(p || '').replace(/\D/g, '').slice(0, 6)));
      if (outletPins.has(cleanPin)) {
        matched.push({
          outlet,
          distanceKm: dist,
          matchReason: 'pincode',
        });
      }
    }
  }

  matched.sort((a, b) => a.distanceKm - b.distanceKm);

  return {
    isServiceable: matched.length > 0,
    serviceableOutlets: matched,
    serviceableOutletIds: matched.map((m) => m.outlet.id),
    nearestOutlet: matched[0]?.outlet || nearestOutlet,
    nearestDistanceKm: Number.isFinite(nearestDistanceKm) ? nearestDistanceKm : null,
  };
}

/**
 * Checks whether a product is available from any of the customer's serviceable stores.
 * If no customer location filter is active, returns true.
 */
export function isProductAvailableInOutlets(
  product: Product,
  serviceableOutletIds: string[] | null,
  hasActiveLocationFilter: boolean
): boolean {
  if (!hasActiveLocationFilter) return true;
  if (!serviceableOutletIds || serviceableOutletIds.length === 0) return false;

  const allowedSet = new Set(serviceableOutletIds);

  if (Array.isArray(product.sellerListings) && product.sellerListings.length > 0) {
    return product.sellerListings.some((sl) => {
      if (!sl.outletId) return true;
      return allowedSet.has(sl.outletId) && sl.isAvailable !== false;
    });
  }

  if (product.targetOutletId) {
    return allowedSet.has(product.targetOutletId);
  }

  // Flagship / un-scoped catalog items are sold through any serviceable active store
  return true;
}

export function formatShortLocationLabel(loc: CustomerSelectedLocation | null | undefined): string {
  if (!loc) return 'Set Location';
  const raw = (loc.label || loc.area || loc.city || loc.pincode || 'Selected Location').trim();
  return raw.length > 18 ? `${raw.slice(0, 17).trim()}…` : raw;
}
