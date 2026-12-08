import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useStore } from '../../context/StoreContext';
import {
  Coordinates,
  DEFAULT_STORE_COORDINATES,
  POPULAR_DELIVERY_LANDMARKS,
  calculateHaversineDistanceKm,
  estimateDeliveryMinutes,
  findNearestDeliveryLandmark,
  sanitizeStoreCoordinates,
  isPointInsideDeliveryBoundary,
  getPolygonCentroid,
} from '../../utils/geoUtils';
import {
  MapPin,
  Search,
  Navigation,
  AlertTriangle,
  Home,
  Briefcase,
  Crosshair,
  ShieldCheck,
} from 'lucide-react';
import {
  MapplsMapCanvas,
  MapplsMarkerItem,
  MapplsPolygonItem,
  MapplsPolylineItem,
  MapplsCircleItem,
} from '../common/MapplsMapCanvas';

interface CustomerLocationPickerMapProps {
  initialCoordinates?: Coordinates;
  onLocationChange: (
    coords: Coordinates,
    meta?: {
      area?: string;
      addressLine?: string;
      pincode?: string;
      landmark?: string;
      distanceKm: number;
      estimatedMinutes: number;
      isWithinBoundary?: boolean;
      boundaryMode?: 'polygon' | 'radius';
      matchedZoneName?: string;
      boundaryMessage?: string;
    }
  ) => void;
  onSaveAddressRequest?: (tag: 'Home' | 'Work' | 'Other', coords: Coordinates) => void;
}

export const CustomerLocationPickerMap: React.FC<CustomerLocationPickerMapProps> = ({
  initialCoordinates,
  onLocationChange,
  onSaveAddressRequest,
}) => {
  const { activeOutlet, outlets, currentUser } = useStore();

  const storeOutlet = activeOutlet || outlets[0];
  const outletCoords: Coordinates = sanitizeStoreCoordinates(
    storeOutlet?.coordinates,
    DEFAULT_STORE_COORDINATES
  );
  const storeRadiusKm =
    storeOutlet?.deliveryRadiusKm && storeOutlet.deliveryRadiusKm >= 1
      ? storeOutlet.deliveryRadiusKm
      : 15;
  const activePolygons = (storeOutlet?.deliveryPolygons || []).filter(
    (p) => p.isActive !== false && Array.isArray(p.coordinates) && p.coordinates.length >= 3
  );
  const isPolygonBoundaryActive =
    activePolygons.length > 0 && storeOutlet?.deliveryBoundaryMode !== 'radius';

  const [selectedPin, setSelectedPin] = useState<Coordinates>(() =>
    sanitizeStoreCoordinates(initialCoordinates, {
      lat: 19.421,
      lng: 72.8235,
    })
  );

  const [cameraTarget, setCameraTarget] = useState<{
    coords: Coordinates;
    zoom?: number;
    seq: number;
  } | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<typeof POPULAR_DELIVERY_LANDMARKS>([]);
  const [showSearchResults, setShowSearchResults] = useState(false);
  const [isLocatingUser, setIsLocatingUser] = useState(false);
  const [selectedTag, setSelectedTag] = useState<'Home' | 'Work' | 'Other'>('Home');

  const distanceKm = calculateHaversineDistanceKm(outletCoords, selectedPin);
  const boundaryCheck = isPointInsideDeliveryBoundary(selectedPin, storeOutlet);
  const isWithinBoundary = boundaryCheck.allowed;
  const eta = estimateDeliveryMinutes(distanceKm);

  const panCameraTo = useCallback((coords: Coordinates, zoom?: number) => {
    setCameraTarget((prev) => ({
      coords,
      zoom,
      seq: (prev?.seq || 0) + 1,
    }));
  }, []);

  // Reverse-resolve coordinates using nearest landmark + MapmyIndia (Mappls) server reverse-geocode proxy
  const resolveAndNotify = useCallback(
    (
      coords: Coordinates,
      explicitMeta?: { area?: string; addressLine?: string; pincode?: string; landmark?: string },
      shouldAutoFillAddress = true
    ) => {
      const dist = calculateHaversineDistanceKm(outletCoords, coords);
      const estEta = estimateDeliveryMinutes(dist);
      const nearest = findNearestDeliveryLandmark(coords);
      const check = isPointInsideDeliveryBoundary(coords, storeOutlet);

      const fallbackMeta = {
        area: explicitMeta?.area || nearest.area,
        pincode: explicitMeta?.pincode || nearest.pincode,
        landmark: explicitMeta?.landmark || nearest.landmark.name,
        addressLine:
          explicitMeta?.addressLine ||
          (shouldAutoFillAddress ? nearest.suggestedAddress : undefined),
      };

      onLocationChange(coords, {
        ...fallbackMeta,
        distanceKm: dist,
        estimatedMinutes: estEta.min,
        isWithinBoundary: check.allowed,
        boundaryMode: check.mode,
        matchedZoneName: check.matchedZoneName,
        boundaryMessage: check.message,
      });

      // Attempt MapmyIndia (Mappls) reverse geocoding via server proxy when auto-filling
      if (shouldAutoFillAddress && !explicitMeta?.addressLine && dist <= 40) {
        fetch(`/api/mappls/rev-geocode?lat=${coords.lat}&lng=${coords.lng}`)
          .then((res) => (res.ok ? res.json() : null))
          .then((data) => {
            if (data?.ok && data.source === 'mappls' && data.formattedAddress) {
              onLocationChange(coords, {
                area: data.area || fallbackMeta.area,
                addressLine: data.formattedAddress,
                pincode: data.pincode || fallbackMeta.pincode,
                landmark: fallbackMeta.landmark,
                distanceKm: dist,
                estimatedMinutes: estEta.min,
                isWithinBoundary: check.allowed,
                boundaryMode: check.mode,
                matchedZoneName: check.matchedZoneName,
                boundaryMessage: check.message,
              });
            }
          })
          .catch(() => {
            // Landmark fallback already applied
          });
      }
    },
    [outletCoords, storeOutlet, onLocationChange]
  );

  // Initial notify
  useEffect(() => {
    resolveAndNotify(selectedPin, undefined, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Filter landmarks on search input
  useEffect(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      setSearchResults(POPULAR_DELIVERY_LANDMARKS.slice(0, 6));
      return;
    }
    const filtered = POPULAR_DELIVERY_LANDMARKS.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.area.toLowerCase().includes(q) ||
        item.pincode.includes(q)
    );
    setSearchResults(filtered);
  }, [searchQuery]);

  const handleSelectCoordinates = useCallback(
    (newCoords: Coordinates) => {
      setSelectedPin(newCoords);
      resolveAndNotify(newCoords, undefined, true);
    },
    [resolveAndNotify]
  );

  const handleSelectLandmark = (item: (typeof POPULAR_DELIVERY_LANDMARKS)[0]) => {
    const coords: Coordinates = { lat: item.lat, lng: item.lng };
    setSelectedPin(coords);
    panCameraTo(coords, 15);
    setSearchQuery(item.name);
    setShowSearchResults(false);
    resolveAndNotify(
      coords,
      {
        area: item.area,
        addressLine: `Near ${item.name}, ${item.area}`,
        pincode: item.pincode,
        landmark: item.name,
      },
      true
    );
  };

  const handleSnapToLocalZone = () => {
    const targetCoords: Coordinates = isPolygonBoundaryActive
      ? getPolygonCentroid(activePolygons[0].coordinates)
      : {
          lat: Number((outletCoords.lat + 0.0025).toFixed(6)),
          lng: Number((outletCoords.lng - 0.0022).toFixed(6)),
        };
    setSelectedPin(targetCoords);
    panCameraTo(targetCoords, 15);
    const nearest = findNearestDeliveryLandmark(targetCoords);
    resolveAndNotify(
      targetCoords,
      {
        area: nearest.area,
        addressLine: nearest.suggestedAddress,
        pincode: nearest.pincode,
        landmark: nearest.landmark.name,
      },
      true
    );
  };

  const handleGetLocation = () => {
    setIsLocatingUser(true);

    const applyCapturedGps = (lat: number, lng: number, isFallback = false) => {
      const rawCoords: Coordinates = {
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
      };
      const distFromStore = calculateHaversineDistanceKm(outletCoords, rawCoords);

      if (isFallback || distFromStore > 60) {
        const localCoords: Coordinates = isPolygonBoundaryActive
          ? getPolygonCentroid(activePolygons[0].coordinates)
          : {
              lat: Number((outletCoords.lat + 0.0022).toFixed(6)),
              lng: Number((outletCoords.lng - 0.0018).toFixed(6)),
            };
        setSelectedPin(localCoords);
        panCameraTo(localCoords, 15);
        setIsLocatingUser(false);
        const nearest = findNearestDeliveryLandmark(localCoords);
        resolveAndNotify(
          localCoords,
          {
            area: nearest.area,
            addressLine: nearest.suggestedAddress,
            pincode: nearest.pincode,
            landmark: nearest.landmark.name,
          },
          true
        );
        return;
      }

      setSelectedPin(rawCoords);
      panCameraTo(rawCoords, 16);
      setIsLocatingUser(false);
      const nearest = findNearestDeliveryLandmark(rawCoords);
      resolveAndNotify(
        rawCoords,
        {
          area: nearest.area,
          pincode: nearest.pincode,
          landmark: nearest.landmark.name,
        },
        true
      );
    };

    if (!navigator.geolocation) {
      applyCapturedGps(outletCoords.lat, outletCoords.lng, true);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => applyCapturedGps(pos.coords.latitude, pos.coords.longitude, false),
      () => {
        navigator.geolocation.getCurrentPosition(
          (pos2) => applyCapturedGps(pos2.coords.latitude, pos2.coords.longitude, false),
          () => applyCapturedGps(outletCoords.lat, outletCoords.lng, true),
          { timeout: 4000, enableHighAccuracy: false, maximumAge: 60000 }
        );
      },
      { timeout: 5000, enableHighAccuracy: true, maximumAge: 30000 }
    );
  };

  const handleSelectSavedAddress = (addr: (typeof currentUser.savedAddresses)[0]) => {
    const coords = sanitizeStoreCoordinates(addr.coordinates, {
      lat: 19.418,
      lng: 72.829,
    });
    setSelectedPin(coords);
    panCameraTo(coords, 15);
    resolveAndNotify(
      coords,
      {
        area: addr.area,
        addressLine: addr.addressLine,
        pincode: addr.pincode,
        landmark: addr.landmark,
      },
      true
    );
  };

  // Build MapplsMapCanvas overlays
  const mapPolygons: MapplsPolygonItem[] = useMemo(
    () =>
      isPolygonBoundaryActive
        ? activePolygons.map((poly) => ({
            id: poly.id,
            paths: poly.coordinates,
            color: poly.color || '#059669',
            fillOpacity: boundaryCheck.matchedZoneName === poly.name ? 0.22 : 0.12,
            strokeWeight: boundaryCheck.matchedZoneName === poly.name ? 2.8 : 2,
            clickable: true,
            onClick: (coords) => handleSelectCoordinates(coords),
          }))
        : [],
    [isPolygonBoundaryActive, activePolygons, boundaryCheck.matchedZoneName, handleSelectCoordinates]
  );

  const mapCircles: MapplsCircleItem[] = useMemo(
    () =>
      !isPolygonBoundaryActive
        ? [
            {
              id: 'checkout-store-radius',
              center: outletCoords,
              radiusMeters: storeRadiusKm * 1000,
              color: '#2563eb',
              fillOpacity: 0.08,
              strokeWeight: 1.8,
            },
          ]
        : [],
    [isPolygonBoundaryActive, outletCoords, storeRadiusKm]
  );

  const mapPolylines: MapplsPolylineItem[] = useMemo(
    () => [
      {
        id: 'store-to-pin',
        path: [outletCoords, selectedPin],
        color: isWithinBoundary ? '#059669' : '#e11d48',
        opacity: 0.75,
        weight: 3,
        dashed: true,
      },
    ],
    [outletCoords, selectedPin, isWithinBoundary]
  );

  const mapMarkers: MapplsMarkerItem[] = useMemo(
    () => [
      {
        id: 'checkout-store-marker',
        position: outletCoords,
        anchor: 'center',
        zIndexOffset: 100,
        title: storeOutlet?.name || 'Store',
        html: `<div style="width:28px;height:28px;border-radius:9999px;background:#1d4ed8;color:#fff;border:2px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:800;">S</div>`,
      },
      {
        id: 'checkout-customer-pin',
        position: selectedPin,
        anchor: 'center',
        draggable: true,
        zIndexOffset: 300,
        title: 'Drag to adjust delivery doorstep pin',
        onDragEnd: (coords) => handleSelectCoordinates(coords),
        html: `<div style="width:28px;height:28px;border-radius:9999px;background:${
          isWithinBoundary ? '#059669' : '#e11d48'
        };color:#fff;border:2.5px solid #fff;box-shadow:0 4px 12px rgba(0,0,0,0.35);display:flex;align-items:center;justify-content:center;cursor:grab;">
          <span style="width:8px;height:8px;border-radius:9999px;background:#fff;display:inline-block;"></span>
        </div>`,
      },
    ],
    [outletCoords, selectedPin, isWithinBoundary, storeOutlet?.name, handleSelectCoordinates]
  );

  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden space-y-2.5 p-3">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold text-slate-900 text-xs flex items-center gap-1.5">
          <MapPin className="w-4 h-4 text-blue-600" />
          <span>Delivery Location (MapmyIndia)</span>
        </span>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleGetLocation}
            disabled={isLocatingUser}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 transition-colors cursor-pointer"
          >
            <Navigation className={`w-3.5 h-3.5 ${isLocatingUser ? 'animate-spin' : ''}`} />
            {isLocatingUser ? 'Locating...' : 'Use GPS'}
          </button>

          {!isWithinBoundary && (
            <button
              type="button"
              onClick={handleSnapToLocalZone}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 transition-colors cursor-pointer"
            >
              <Crosshair className="w-3.5 h-3.5" />
              <span>Snap Inside Boundary</span>
            </button>
          )}
        </div>
      </div>

      {/* Search bar */}
      <div className="relative">
        <div className="relative flex items-center">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setShowSearchResults(true);
            }}
            onFocus={() => setShowSearchResults(true)}
            onBlur={() => setTimeout(() => setShowSearchResults(false), 200)}
            placeholder="Search area or pincode..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500 focus:bg-white transition-all"
          />
        </div>

        {showSearchResults && searchResults.length > 0 && (
          <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-lg z-[500] max-h-48 overflow-y-auto divide-y divide-slate-100">
            {searchResults.map((item, idx) => (
              <button
                key={`${item.name}-${idx}`}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  handleSelectLandmark(item);
                }}
                className="w-full px-3 py-2 text-left hover:bg-slate-50 transition-colors flex items-start gap-2 text-xs cursor-pointer"
              >
                <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-slate-800">{item.name}</div>
                  <div className="text-[11px] text-slate-500">
                    {item.area} - {item.pincode}
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Saved addresses */}
      {currentUser?.savedAddresses && currentUser.savedAddresses.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
          {currentUser.savedAddresses.map((addr, idx) => (
            <button
              key={addr.id || idx}
              type="button"
              onClick={() => handleSelectSavedAddress(addr)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-medium transition-colors shrink-0 cursor-pointer"
            >
              {addr.tag === 'Work' ? (
                <Briefcase className="w-3 h-3 text-slate-500" />
              ) : (
                <Home className="w-3 h-3 text-slate-500" />
              )}
              <span>{addr.tag || (idx === 0 ? 'Home' : 'Work')}</span>
            </button>
          ))}
        </div>
      )}

      {/* MapmyIndia (Mappls) Map Canvas */}
      <div className="relative w-full h-52 sm:h-60 rounded-lg overflow-hidden border border-slate-200 bg-slate-100">
        <MapplsMapCanvas
          center={selectedPin}
          zoom={14}
          panTarget={cameraTarget}
          polygons={mapPolygons}
          circles={mapCircles}
          polylines={mapPolylines}
          markers={mapMarkers}
          onMapClick={handleSelectCoordinates}
          className="w-full h-full"
        />

        <button
          type="button"
          onClick={() => panCameraTo(selectedPin, 15)}
          className="absolute bottom-2.5 left-2.5 z-[400] bg-white hover:bg-slate-50 text-slate-700 px-2.5 py-1 rounded-md text-[11px] font-medium border border-slate-200 shadow-xs flex items-center gap-1 cursor-pointer"
        >
          <Crosshair className="w-3 h-3 text-blue-600" />
          <span>Center</span>
        </button>
      </div>

      {/* Live Delivery Boundary Verification Bar */}
      <div
        className={`rounded-lg px-3 py-2 text-[11px] font-semibold flex items-start justify-between gap-2 border ${
          isWithinBoundary
            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
            : 'bg-rose-50 border-rose-300 text-rose-800'
        }`}
      >
        <div className="flex items-start gap-2">
          {isWithinBoundary ? (
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          )}
          <div>
            <div className="font-bold">
              {isWithinBoundary
                ? boundaryCheck.mode === 'polygon'
                  ? `Inside Delivery Boundary — ${boundaryCheck.matchedZoneName}`
                  : `Inside ${boundaryCheck.radiusKm} km Delivery Boundary`
                : 'Outside Delivery Boundary — Delivery Unavailable Here'}
            </div>
            <div className="font-normal opacity-90 mt-0.5">{boundaryCheck.message}</div>
          </div>
        </div>
        {!isWithinBoundary && (
          <button
            type="button"
            onClick={handleSnapToLocalZone}
            className="px-2.5 py-1 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold shrink-0 cursor-pointer"
          >
            Move Inside
          </button>
        )}
      </div>

      {/* Minimal Distance & Save Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 pt-0.5">
        <span>
          Distance: <strong className="text-slate-900">{distanceKm} km</strong> · ETA:{' '}
          <strong className="text-slate-900">{eta.label}</strong>
        </span>

        <div className="flex items-center gap-1.5">
          {(['Home', 'Work', 'Other'] as const).map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => {
                setSelectedTag(tag);
                if (onSaveAddressRequest) {
                  onSaveAddressRequest(tag, selectedPin);
                }
              }}
              className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors border cursor-pointer ${
                selectedTag === tag
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {tag}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
