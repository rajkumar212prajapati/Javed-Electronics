import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { useStore } from '../../context/StoreContext';
import {
  GoogleLocationPickerMap,
  GooglePlacesSearchInput,
} from './GoogleLocationPickerMap';
import {
  Coordinates,
  DEFAULT_STORE_COORDINATES,
  findNearestDeliveryLandmark,
  sanitizeStoreCoordinates,
} from '../../utils/geoUtils';
import { reverseGeocodeLocationEnglish } from '../../utils/indiaGeoDirectory';
import {
  CustomerSelectedLocation,
  SavedFavoriteLocation,
  evaluateOutletsForLocation,
} from '../../utils/locationServiceability';
import { doesOrderBelongToCustomer } from '../../utils/orderSecurity';
import {
  X,
  MapPin,
  Crosshair,
  CheckCircle2,
  AlertCircle,
  Loader2,
  RotateCcw,
  Heart,
  Home,
  Briefcase,
  Trash2,
  Clock,
  Bookmark,
} from 'lucide-react';

const GOOGLE_MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';

const isSameLocation = (
  a: { lat: number; lng: number; placeId?: string },
  b: { lat: number; lng: number; placeId?: string }
) => {
  if (a.placeId && b.placeId && a.placeId === b.placeId) return true;
  return Math.abs(a.lat - b.lat) < 0.0003 && Math.abs(a.lng - b.lng) < 0.0003;
};

interface PastOrderLocationItem {
  id: string;
  orderId: string;
  label: string;
  subtitle: string;
  lat: number;
  lng: number;
  area?: string;
  city?: string;
  pincode?: string;
  fullAddress?: string;
}

export const PincodeCheckModal: React.FC = () => {
  const {
    activeModal,
    setActiveModal,
    outlets,
    activeOutlet,
    setActiveOutletId,
    customerLocation,
    setCustomerLocation,
    savedLocations,
    saveFavoriteLocation,
    removeFavoriteLocation,
    orders,
    currentUser,
    isAuthenticated,
  } = useStore();

  const defaultCenter = useMemo<Coordinates>(() => {
    if (customerLocation) return { lat: customerLocation.lat, lng: customerLocation.lng };
    const firstActive = outlets.find((o) => o.status === 'active') || activeOutlet || outlets[0];
    return sanitizeStoreCoordinates(firstActive?.coordinates, DEFAULT_STORE_COORDINATES);
  }, [customerLocation, outlets, activeOutlet]);

  const [draftLocation, setDraftLocation] = useState<CustomerSelectedLocation | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLocating, setIsLocating] = useState(false);
  const [isResolvingPin, setIsResolvingPin] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [panTarget, setPanTarget] = useState<{ coords: Coordinates; zoom?: number; seq: number } | null>(null);

  // Save Location inline drawer
  const [showSaveForm, setShowSaveForm] = useState(false);
  const [saveTag, setSaveTag] = useState<'Home' | 'Work' | 'Other'>('Home');
  const [saveCustomLabel, setSaveCustomLabel] = useState('');
  const [justSavedToast, setJustSavedToast] = useState<string | null>(null);

  const resolveSeqRef = useRef(0);

  // Sync draft state whenever modal opens
  useEffect(() => {
    if (activeModal !== 'pincode_check') return;
    setGpsError(null);
    setSearchQuery('');
    setShowSaveForm(false);
    setJustSavedToast(null);
    if (customerLocation) {
      setDraftLocation(customerLocation);
      setPanTarget({
        coords: { lat: customerLocation.lat, lng: customerLocation.lng },
        zoom: 15,
        seq: Date.now(),
      });
    } else {
      const storeCoords = sanitizeStoreCoordinates(
        (outlets.find((o) => o.status === 'active') || outlets[0])?.coordinates,
        DEFAULT_STORE_COORDINATES
      );
      setDraftLocation(null);
      setPanTarget({
        coords: storeCoords,
        zoom: 12,
        seq: Date.now(),
      });
    }
  }, [activeModal, customerLocation, outlets]);

  const panTo = useCallback((coords: Coordinates, zoom = 15) => {
    setPanTarget((prev) => ({ coords, zoom, seq: (prev?.seq || 0) + 1 }));
  }, []);

  // Reverse geocode via server proxy (Google Geocoding REST API), gracefully falling back to English OSM
  const resolveCoordinates = useCallback(async (coords: Coordinates, source: 'gps' | 'pin') => {
    const seq = ++resolveSeqRef.current;
    const nearest = findNearestDeliveryLandmark(coords);

    const quickLoc: CustomerSelectedLocation = {
      lat: Number(coords.lat.toFixed(6)),
      lng: Number(coords.lng.toFixed(6)),
      label: nearest.area || 'Pinned Location',
      area: nearest.area,
      pincode: nearest.pincode,
      source,
      updatedAt: new Date().toISOString(),
    };
    setDraftLocation(quickLoc);
    setShowSaveForm(false);
    setIsResolvingPin(true);

    try {
      const resp = await fetch(
        `/api/google/reverse-geocode?lat=${encodeURIComponent(coords.lat)}&lng=${encodeURIComponent(coords.lng)}`
      );
      if (resp.status === 429) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      } else if (resp.ok) {
        const data = await resp.json();
        if (seq !== resolveSeqRef.current) return;
        if (data?.ok && data.source === 'google' && data.label) {
          setIsResolvingPin(false);
          setDraftLocation({
            lat: Number(coords.lat.toFixed(6)),
            lng: Number(coords.lng.toFixed(6)),
            label: data.label,
            fullAddress: data.fullAddress,
            area: data.area,
            city: data.city,
            state: data.state,
            pincode: data.pincode,
            placeId: data.placeId,
            source,
            updatedAt: new Date().toISOString(),
          });
          return;
        }
      }
    } catch {
      // Fallback below
    }

    const fallback = await reverseGeocodeLocationEnglish(coords);
    if (seq !== resolveSeqRef.current) return;
    setIsResolvingPin(false);

    if (fallback) {
      setDraftLocation({
        lat: Number(coords.lat.toFixed(6)),
        lng: Number(coords.lng.toFixed(6)),
        label: fallback.label,
        fullAddress: fallback.fullAddress,
        area: fallback.area,
        city: fallback.city,
        state: fallback.state,
        pincode: fallback.pincode,
        source,
        updatedAt: new Date().toISOString(),
      });
    }
  }, []);

  const serviceability = useMemo(
    () => evaluateOutletsForLocation(draftLocation, outlets),
    [draftLocation, outlets]
  );

  // Extract unique past-order delivery locations for quick selection & favoriting
  const pastOrderLocations = useMemo<PastOrderLocationItem[]>(() => {
    const items: PastOrderLocationItem[] = [];
    const pushUnique = (item: PastOrderLocationItem) => {
      const dupInPast = items.some((x) => isSameLocation(x, item));
      const dupInSaved = savedLocations.some((x) => isSameLocation(x, item));
      if (!dupInPast && !dupInSaved) {
        items.push(item);
      }
    };

    const userOrders = isAuthenticated && currentUser?.id
      ? orders.filter((o) => doesOrderBelongToCustomer(o, currentUser))
      : [];

    for (const o of userOrders) {
      const rawCoords = o.deliveryCoordinates || o.customer?.coordinates;
      if (!rawCoords || typeof rawCoords.lat !== 'number' || typeof rawCoords.lng !== 'number') {
        continue;
      }
      const area = o.shippingAddress?.area || o.customer?.area || '';
      const city = o.shippingAddress?.city || '';
      const pincode = o.shippingAddress?.pincode || o.customer?.pincode || '';
      const addrLine = o.shippingAddress?.addressLine || o.customer?.address || '';
      const label = area || city || `Order ${o.id}`;
      pushUnique({
        id: `ordloc_${o.id}`,
        orderId: o.id,
        label,
        subtitle: [addrLine, pincode].filter(Boolean).join(' • ') || `From order #${o.id}`,
        lat: Number(rawCoords.lat.toFixed(6)),
        lng: Number(rawCoords.lng.toFixed(6)),
        area: area || label,
        city,
        pincode: pincode || undefined,
        fullAddress: [addrLine, area, city, pincode].filter(Boolean).join(', '),
      });
    }

    // Also include saved account addresses with coordinates
    for (const addr of currentUser?.savedAddresses || []) {
      const c = addr.coordinates;
      if (!c || typeof c.lat !== 'number' || typeof c.lng !== 'number') continue;
      pushUnique({
        id: `addrloc_${addr.id}`,
        orderId: '',
        label: addr.tag || addr.area || 'Saved Address',
        subtitle: [addr.addressLine, addr.area, addr.pincode].filter(Boolean).join(' • '),
        lat: Number(c.lat.toFixed(6)),
        lng: Number(c.lng.toFixed(6)),
        area: addr.area || addr.tag,
        city: addr.city,
        pincode: addr.pincode,
        fullAddress: [addr.addressLine, addr.area, addr.city, addr.pincode].filter(Boolean).join(', '),
      });
    }

    return items.slice(0, 6);
  }, [orders, currentUser, isAuthenticated, savedLocations]);

  const isDraftAlreadySaved = useMemo(() => {
    if (!draftLocation) return false;
    return savedLocations.some((s) => isSameLocation(s, draftLocation));
  }, [draftLocation, savedLocations]);

  const handleUseCurrentGps = () => {
    setGpsError(null);
    if (!navigator.geolocation) {
      setGpsError('GPS is not supported on this device. Please search or tap on the map.');
      return;
    }
    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocating(false);
        const coords: Coordinates = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        };
        panTo(coords, 16);
        void resolveCoordinates(coords, 'gps');
      },
      () => {
        setIsLocating(false);
        setGpsError('Unable to access GPS. Please enable location permission, search your area, or tap on the map.');
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 }
    );
  };

  const handlePlaceSelect = useCallback(
    (loc: CustomerSelectedLocation) => {
      setGpsError(null);
      setShowSaveForm(false);
      setDraftLocation(loc);
      panTo({ lat: loc.lat, lng: loc.lng }, 15);
    },
    [panTo]
  );

  const handleMapClick = useCallback(
    (coords: Coordinates) => {
      setGpsError(null);
      void resolveCoordinates(coords, 'pin');
    },
    [resolveCoordinates]
  );

  const handleOpenSaveForm = () => {
    if (!draftLocation) return;
    setSaveCustomLabel(draftLocation.label || '');
    setSaveTag('Home');
    setShowSaveForm((prev) => !prev);
  };

  const handleCommitSaveFavorite = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftLocation) return;
    const cleanLabel = saveCustomLabel.trim() || draftLocation.label || saveTag;
    saveFavoriteLocation({
      label: cleanLabel,
      tag: saveTag,
      lat: draftLocation.lat,
      lng: draftLocation.lng,
      fullAddress: draftLocation.fullAddress,
      area: draftLocation.area,
      city: draftLocation.city,
      state: draftLocation.state,
      pincode: draftLocation.pincode,
      placeId: draftLocation.placeId,
    });
    setShowSaveForm(false);
    setJustSavedToast(`Saved "${cleanLabel}" to favorites`);
    window.setTimeout(() => setJustSavedToast(null), 2200);
  };

  const handleSelectSaved = (fav: SavedFavoriteLocation) => {
    setGpsError(null);
    setShowSaveForm(false);
    const loc: CustomerSelectedLocation = {
      lat: fav.lat,
      lng: fav.lng,
      label: fav.label,
      fullAddress: fav.fullAddress,
      area: fav.area || fav.label,
      city: fav.city,
      state: fav.state,
      pincode: fav.pincode,
      placeId: fav.placeId,
      source: 'saved',
      updatedAt: new Date().toISOString(),
    };
    setDraftLocation(loc);
    panTo({ lat: fav.lat, lng: fav.lng }, 15);
  };

  const handleSelectPastOrder = (item: PastOrderLocationItem) => {
    setGpsError(null);
    setShowSaveForm(false);
    const loc: CustomerSelectedLocation = {
      lat: item.lat,
      lng: item.lng,
      label: item.label,
      fullAddress: item.fullAddress,
      area: item.area || item.label,
      city: item.city,
      pincode: item.pincode,
      source: 'order',
      updatedAt: new Date().toISOString(),
    };
    setDraftLocation(loc);
    panTo({ lat: item.lat, lng: item.lng }, 15);
  };

  const handleFavoritePastOrder = (e: React.MouseEvent, item: PastOrderLocationItem) => {
    e.stopPropagation();
    saveFavoriteLocation({
      label: item.label,
      tag: 'Home',
      lat: item.lat,
      lng: item.lng,
      fullAddress: item.fullAddress,
      area: item.area,
      city: item.city,
      pincode: item.pincode,
      fromOrderId: item.orderId || undefined,
    });
    setJustSavedToast(`Added "${item.label}" to favorites`);
    window.setTimeout(() => setJustSavedToast(null), 2200);
  };

  const handleConfirmLocation = () => {
    if (!draftLocation) return;
    setCustomerLocation(draftLocation);
    if (serviceability.isServiceable && serviceability.nearestOutlet?.id) {
      setActiveOutletId(serviceability.nearestOutlet.id);
      try {
        localStorage.setItem('je_retail_store_activeOutletId', serviceability.nearestOutlet.id);
      } catch {
        // ignore
      }
    }
    setActiveModal(null);
  };

  const handleClearLocation = () => {
    setCustomerLocation(null);
    setDraftLocation(null);
    setSearchQuery('');
    setGpsError(null);
    setShowSaveForm(false);
    setActiveModal(null);
  };

  const renderTagIcon = (tag: SavedFavoriteLocation['tag']) => {
    if (tag === 'Home') return <Home className="w-3.5 h-3.5 text-rose-600 shrink-0" />;
    if (tag === 'Work') return <Briefcase className="w-3.5 h-3.5 text-blue-600 shrink-0" />;
    return <Heart className="w-3.5 h-3.5 text-rose-500 fill-rose-500 shrink-0" />;
  };

  if (activeModal !== 'pincode_check') return null;

  return (
    <APIProvider apiKey={GOOGLE_MAPS_API_KEY} language="en" region="IN">
      <div className="fixed inset-0 z-[120] bg-slate-900/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
        <div className="bg-white rounded-t-2xl sm:rounded-2xl w-full max-w-xl max-h-[90dvh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden animate-in zoom-in-95 duration-150">
          {/* Header */}
          <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-rose-50 border border-rose-200 flex items-center justify-center shrink-0">
                <MapPin className="w-4 h-4 text-rose-600" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                  Select Your Delivery Location
                </h3>
                <p className="text-[11px] text-slate-500 truncate">
                  Search, use GPS, pin on Google Maps, or pick a saved location
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setActiveModal(null)}
              aria-label="Close location selector"
              className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Scrollable Body */}
          <div className="p-4 sm:p-5 space-y-3 overflow-y-auto flex-1">
            {/* Search + GPS Row */}
            <div className="flex flex-col sm:flex-row gap-2">
              <GooglePlacesSearchInput
                value={searchQuery}
                onChange={setSearchQuery}
                onPlaceSelect={handlePlaceSelect}
                locationBias={draftLocation ? { lat: draftLocation.lat, lng: draftLocation.lng } : defaultCenter}
              />

              <button
                type="button"
                onClick={handleUseCurrentGps}
                disabled={isLocating}
                className="h-10 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60"
              >
                {isLocating ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Crosshair className="w-3.5 h-3.5" />
                )}
                <span>{isLocating ? 'Locating...' : 'Use Current Location'}</span>
              </button>
            </div>

            {gpsError && (
              <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>{gpsError}</span>
              </div>
            )}

            {/* Google Map (No store names/locations/pins) */}
            <div className="space-y-1.5">
              {GOOGLE_MAPS_API_KEY ? (
                <GoogleLocationPickerMap
                  center={defaultCenter}
                  zoom={customerLocation ? 15 : 12}
                  panTarget={panTarget}
                  pinPosition={draftLocation ? { lat: draftLocation.lat, lng: draftLocation.lng } : null}
                  isServiceable={serviceability.isServiceable}
                  onMapClick={handleMapClick}
                  onPinDragEnd={handleMapClick}
                />
              ) : (
                <div className="h-56 rounded-xl border border-dashed border-slate-300 bg-slate-50 flex flex-col items-center justify-center p-4 text-center text-xs text-slate-600">
                  <MapPin className="w-6 h-6 text-slate-400 mb-1.5" />
                  <span>Google Maps key is not configured yet. Please enable Google Maps to view the interactive map.</span>
                </div>
              )}
              <p className="text-[11px] text-slate-500">
                Tap anywhere on the map or drag &ldquo;Your Pin&rdquo; to set your exact delivery location.
              </p>
            </div>

            {/* Availability Status (No store names or locations) */}
            {draftLocation && serviceability.isServiceable && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-emerald-900 truncate">
                    {draftLocation.label}
                    {draftLocation.pincode ? ` (${draftLocation.pincode})` : ''}
                    {isResolvingPin && (
                      <span className="ml-1.5 text-[10px] font-normal text-emerald-700">Updating...</span>
                    )}
                  </div>
                  <p className="text-[11px] text-emerald-800 mt-0.5">
                    Delivery is available in your area.
                  </p>
                </div>
              </div>
            )}

            {draftLocation && !serviceability.isServiceable && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div className="text-xs sm:text-sm font-bold text-rose-900">
                  We are unavailable in your area
                </div>
              </div>
            )}

            {/* Inline Save Favorite Form */}
            {showSaveForm && draftLocation && (
              <form
                onSubmit={handleCommitSaveFavorite}
                className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <Bookmark className="w-3.5 h-3.5 text-rose-600" />
                    <span>Save to Favorite Locations</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowSaveForm(false)}
                    className="text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex items-center gap-1.5">
                  {(['Home', 'Work', 'Other'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setSaveTag(t)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors ${
                        saveTag === t
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={saveCustomLabel}
                    onChange={(e) => setSaveCustomLabel(e.target.value)}
                    placeholder="Location name (e.g. Home, Office)"
                    maxLength={40}
                    className="flex-1 h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-slate-900"
                  />
                  <button
                    type="submit"
                    className="h-9 px-3.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer shrink-0"
                  >
                    Save
                  </button>
                </div>
              </form>
            )}

            {justSavedToast && (
              <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>{justSavedToast}</span>
              </div>
            )}

            {/* Favorite / Saved Locations */}
            {savedLocations.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <div className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                  <Heart className="w-3.5 h-3.5 text-rose-500 fill-rose-500" />
                  <span>Favorite Locations</span>
                </div>
                <div className="space-y-1.5 max-h-36 overflow-y-auto">
                  {savedLocations.map((fav) => {
                    const isSelected = Boolean(draftLocation) && isSameLocation(fav, draftLocation!);
                    return (
                      <div
                        key={fav.id}
                        onClick={() => handleSelectSaved(fav)}
                        className={`p-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-blue-50 border-blue-500'
                            : 'bg-slate-50 border-slate-200 hover:bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {renderTagIcon(fav.tag)}
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 truncate flex items-center gap-1.5">
                              <span>{fav.label}</span>
                              <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-600">
                                {fav.tag}
                              </span>
                            </div>
                            <div className="text-[10px] text-slate-500 truncate">
                              {fav.fullAddress || [fav.area, fav.city, fav.pincode].filter(Boolean).join(', ')}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeFavoriteLocation(fav.id);
                          }}
                          aria-label={`Remove ${fav.label}`}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Past Order Locations (Quick Select or Mark as Favorite) */}
            {pastOrderLocations.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <div className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-slate-500" />
                  <span>Previous Order Locations</span>
                </div>
                <div className="space-y-1.5 max-h-36 overflow-y-auto">
                  {pastOrderLocations.map((item) => {
                    const isSelected = Boolean(draftLocation) && isSameLocation(item, draftLocation!);
                    return (
                      <div
                        key={item.id}
                        onClick={() => handleSelectPastOrder(item)}
                        className={`p-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-blue-50 border-blue-500'
                            : 'bg-white border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <MapPin className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 truncate">{item.label}</div>
                            <div className="text-[10px] text-slate-500 truncate">{item.subtitle}</div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => handleFavoritePastOrder(e, item)}
                          title="Save as favorite location"
                          aria-label={`Save ${item.label} as favorite`}
                          className="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-600 text-[10px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <Heart className="w-3 h-3" />
                          <span>Favorite</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Footer Actions */}
          <div className="px-4 sm:px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2 shrink-0">
            {customerLocation ? (
              <button
                type="button"
                onClick={handleClearLocation}
                className="px-2.5 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 flex items-center gap-1 cursor-pointer shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="px-2.5 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 cursor-pointer shrink-0"
              >
                Cancel
              </button>
            )}

            <div className="flex items-center gap-2 shrink-0">
              {draftLocation && (
                <button
                  type="button"
                  onClick={handleOpenSaveForm}
                  disabled={isDraftAlreadySaved}
                  className={`px-3 py-2 rounded-lg text-xs font-bold border flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-75 disabled:cursor-default ${
                    isDraftAlreadySaved
                      ? 'bg-rose-50 border-rose-200 text-rose-600'
                      : 'bg-white hover:bg-rose-50 border-slate-300 hover:border-rose-300 text-slate-800 hover:text-rose-700'
                  }`}
                >
                  <Heart
                    className={`w-3.5 h-3.5 shrink-0 ${isDraftAlreadySaved ? 'fill-rose-500 text-rose-500' : ''}`}
                  />
                  <span>
                    {isDraftAlreadySaved ? 'Saved' : <><span className="sm:hidden">Save</span><span className="hidden sm:inline">Save Location</span></>}
                  </span>
                </button>
              )}

              <button
                type="button"
                disabled={!draftLocation}
                onClick={handleConfirmLocation}
                className={`px-3.5 sm:px-4 py-2 rounded-lg text-xs font-bold text-white transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed ${
                  draftLocation && !serviceability.isServiceable
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-blue-600 hover:bg-blue-700'
                }`}
              >
                <span className="sm:hidden">Confirm</span>
                <span className="hidden sm:inline">Confirm Location</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </APIProvider>
  );
};
