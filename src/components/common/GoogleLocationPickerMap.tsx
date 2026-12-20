import React, { useEffect, useRef, useState } from 'react';
import {
  Map as GoogleMap,
  AdvancedMarker,
  useMap,
  useMapsLibrary,
  MapMouseEvent,
} from '@vis.gl/react-google-maps';
import { Search, MapPin, Loader2, X } from 'lucide-react';
import { Coordinates } from '../../utils/geoUtils';
import { CustomerSelectedLocation } from '../../utils/locationServiceability';

function isGmpQuotaError(err: unknown): boolean {
  const msg = String((err as any)?.message || (err as any)?.status || err || '');
  return (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('OverQuota') ||
    msg.includes('429')
  );
}

function triggerQuotaBanner() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
}

interface GooglePlacesSearchInputProps {
  value: string;
  onChange: (next: string) => void;
  onPlaceSelect: (loc: CustomerSelectedLocation) => void;
  locationBias?: Coordinates;
}

interface AddressComponentLike {
  longText?: string;
  types?: string[];
}

interface PlacePredictionLike {
  placeId?: string;
  text?: { text?: string };
  mainText?: { text?: string };
  secondaryText?: { text?: string };
  toPlace: () => {
    location?: { lat: (() => number) | number; lng: (() => number) | number };
    displayName?: string;
    formattedAddress?: string;
    addressComponents?: AddressComponentLike[];
    fetchFields: (opts: { fields: string[] }) => Promise<void>;
  };
}

interface AutocompleteSuggestionLike {
  placePrediction?: PlacePredictionLike;
}

export const GooglePlacesSearchInput: React.FC<GooglePlacesSearchInputProps> = ({
  value,
  onChange,
  onPlaceSelect,
  locationBias,
}) => {
  const placesLib = useMapsLibrary('places') as any;
  const [suggestions, setSuggestions] = useState<AutocompleteSuggestionLike[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isFetchingDetails, setIsFetchingDetails] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const sessionTokenRef = useRef<any>(null);
  const lastFetchedKeyRef = useRef<string>('');
  const debounceTimerRef = useRef<number | null>(null);
  const onPlaceSelectRef = useRef(onPlaceSelect);
  onPlaceSelectRef.current = onPlaceSelect;

  const biasLat = locationBias ? locationBias.lat.toFixed(2) : '';
  const biasLng = locationBias ? locationBias.lng.toFixed(2) : '';

  useEffect(() => {
    const trimmed = value.trim();
    if (!placesLib || trimmed.length < 2) {
      setSuggestions([]);
      setIsSearching(false);
      setSearchError(null);
      return;
    }

    const requestKey = `${trimmed.toLowerCase()}|${biasLat}|${biasLng}`;
    if (requestKey === lastFetchedKeyRef.current) {
      return;
    }

    if (debounceTimerRef.current) {
      window.clearTimeout(debounceTimerRef.current);
    }

    let cancelled = false;
    setIsSearching(true);
    setSearchError(null);

    debounceTimerRef.current = window.setTimeout(async () => {
      try {
        if (!sessionTokenRef.current) {
          sessionTokenRef.current = new placesLib.AutocompleteSessionToken();
        }
        const request: Record<string, any> = {
          input: trimmed,
          sessionToken: sessionTokenRef.current,
          language: 'en',
          region: 'IN',
          includedRegionCodes: ['in'],
        };
        if (biasLat && biasLng) {
          request.locationBias = {
            center: { lat: Number(biasLat), lng: Number(biasLng) },
            radius: 50000,
          };
        }
        const { suggestions: fetched } =
          await placesLib.AutocompleteSuggestion.fetchAutocompleteSuggestions(request);

        if (cancelled) return;
        lastFetchedKeyRef.current = requestKey;
        setSuggestions(Array.isArray(fetched) ? fetched : []);
        setShowDropdown(true);
        setIsSearching(false);
      } catch (err) {
        if (cancelled) return;
        lastFetchedKeyRef.current = requestKey;
        setIsSearching(false);
        setSuggestions([]);
        if (isGmpQuotaError(err)) {
          triggerQuotaBanner();
          setSearchError('Search quota reached. You can still tap on the map or use GPS.');
        } else {
          setSearchError('Unable to fetch search suggestions right now.');
        }
      }
    }, 350);

    return () => {
      cancelled = true;
      if (debounceTimerRef.current) {
        window.clearTimeout(debounceTimerRef.current);
      }
    };
  }, [placesLib, value, biasLat, biasLng]);

  const handleSelectSuggestion = async (suggestion: AutocompleteSuggestionLike) => {
    const prediction = suggestion.placePrediction;
    if (!prediction) return;
    setShowDropdown(false);
    setIsFetchingDetails(true);
    setSearchError(null);

    try {
      const place = prediction.toPlace();
      await place.fetchFields({
        fields: ['location', 'displayName', 'formattedAddress', 'addressComponents'],
      });
      // Reset session token after a completed place details request
      sessionTokenRef.current = null;

      const loc = place.location;
      if (!loc) {
        setIsFetchingDetails(false);
        return;
      }
      const lat = typeof loc.lat === 'function' ? loc.lat() : Number(loc.lat);
      const lng = typeof loc.lng === 'function' ? loc.lng() : Number(loc.lng);

      const comps: AddressComponentLike[] = Array.isArray(place.addressComponents)
        ? place.addressComponents
        : [];
      const pickComp = (type: string) =>
        comps.find((c: AddressComponentLike) => Array.isArray(c.types) && c.types.includes(type))?.longText || '';

      const area =
        pickComp('sublocality_level_1') ||
        pickComp('sublocality') ||
        pickComp('neighborhood') ||
        place.displayName ||
        prediction.mainText?.text ||
        '';
      const city = pickComp('locality') || pickComp('administrative_area_level_2') || '';
      const state = pickComp('administrative_area_level_1') || '';
      const rawPin = pickComp('postal_code').replace(/\D/g, '').slice(0, 6);
      const label = String(area || city || prediction.mainText?.text || 'Selected Location').trim();

      onChange(label);
      setSuggestions([]);
      setIsFetchingDetails(false);

      onPlaceSelectRef.current({
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
        label,
        fullAddress: place.formattedAddress || prediction.text?.text || label,
        area: area || city || label,
        city,
        state,
        pincode: rawPin.length === 6 ? rawPin : undefined,
        placeId: prediction.placeId || undefined,
        source: 'search',
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      setIsFetchingDetails(false);
      if (isGmpQuotaError(err)) {
        triggerQuotaBanner();
      }
      setSearchError('Could not load details for that place. Try tapping the map.');
    }
  };

  return (
    <div className="relative flex-1">
      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
      <input
        type="text"
        value={value}
        onFocus={() => {
          if (suggestions.length > 0) setShowDropdown(true);
        }}
        onChange={(e) => {
          onChange(e.target.value);
          setShowDropdown(true);
        }}
        placeholder="Search area, street, landmark, city or pincode..."
        className="w-full h-10 pl-9 pr-9 text-xs sm:text-sm bg-slate-50 focus:bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
      />
      {(isSearching || isFetchingDetails || value) && (
        <button
          type="button"
          onClick={() => {
            onChange('');
            setSuggestions([]);
            setShowDropdown(false);
            setSearchError(null);
          }}
          aria-label="Clear location search"
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
        >
          {isSearching || isFetchingDetails ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <X className="w-4 h-4" />
          )}
        </button>
      )}

      {showDropdown && suggestions.length > 0 && (
        <div className="absolute left-0 right-0 top-11 z-[500] bg-white rounded-xl border border-slate-200 shadow-xl max-h-56 overflow-y-auto divide-y divide-slate-100">
          {suggestions.map((item, idx) => {
            const pred = item.placePrediction;
            if (!pred) return null;
            return (
              <button
                key={pred.placeId || `sug-${idx}`}
                type="button"
                onClick={() => void handleSelectSuggestion(item)}
                className="w-full px-3 py-2.5 text-left hover:bg-blue-50 flex items-start gap-2 transition-colors cursor-pointer"
              >
                <MapPin className="w-3.5 h-3.5 text-rose-500 mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 truncate">
                    {pred.mainText?.text || pred.text?.text}
                  </div>
                  {pred.secondaryText?.text && (
                    <div className="text-[11px] text-slate-500 truncate">
                      {pred.secondaryText.text}
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {searchError && (
        <p className="text-[11px] text-amber-700 mt-1">{searchError}</p>
      )}
    </div>
  );
};

interface MapCameraControllerProps {
  panTarget: { coords: Coordinates; zoom?: number; seq: number } | null;
}

const MapCameraController: React.FC<MapCameraControllerProps> = ({ panTarget }) => {
  const map = useMap();
  const lastSeqRef = useRef<number>(0);

  useEffect(() => {
    if (!map || !panTarget || panTarget.seq === lastSeqRef.current) return;
    lastSeqRef.current = panTarget.seq;
    map.panTo(panTarget.coords);
    if (typeof panTarget.zoom === 'number') {
      map.setZoom(panTarget.zoom);
    }
  }, [map, panTarget]);

  return null;
};

interface GoogleLocationPickerMapProps {
  center: Coordinates;
  zoom?: number;
  panTarget: { coords: Coordinates; zoom?: number; seq: number } | null;
  pinPosition: Coordinates | null;
  isServiceable: boolean;
  onMapClick: (coords: Coordinates) => void;
  onPinDragEnd: (coords: Coordinates) => void;
}

export const GoogleLocationPickerMap: React.FC<GoogleLocationPickerMapProps> = ({
  center,
  zoom = 13,
  panTarget,
  pinPosition,
  isServiceable,
  onMapClick,
  onPinDragEnd,
}) => {
  const handleClick = (ev: MapMouseEvent) => {
    const latLng = ev.detail?.latLng;
    if (!latLng) return;
    onMapClick({
      lat: Number(latLng.lat.toFixed(6)),
      lng: Number(latLng.lng.toFixed(6)),
    });
  };

  const pinColor = isServiceable ? '#059669' : '#e11d48';

  return (
    <div className="relative h-64 sm:h-72 w-full rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
      <GoogleMap
        mapId="DEMO_MAP_ID"
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        defaultCenter={center}
        defaultZoom={zoom}
        gestureHandling="greedy"
        streetViewControl={false}
        fullscreenControl={false}
        mapTypeControl
        clickableIcons={false}
        onClick={handleClick}
        style={{ width: '100%', height: '100%' }}
      >
        <MapCameraController panTarget={panTarget} />

        {pinPosition && (
          <AdvancedMarker
            position={pinPosition}
            gmpDraggable
            title="Drag to adjust your exact location"
            onDragEnd={(ev) => {
              const ll = ev.latLng;
              if (!ll) return;
              const lat = typeof ll.lat === 'function' ? ll.lat() : Number(ll.lat);
              const lng = typeof ll.lng === 'function' ? ll.lng() : Number(ll.lng);
              onPinDragEnd({
                lat: Number(lat.toFixed(6)),
                lng: Number(lng.toFixed(6)),
              });
            }}
          >
            <div className="flex flex-col items-center pointer-events-none select-none -translate-y-1">
              <div
                className="px-2 py-0.5 rounded-full text-[10px] font-extrabold text-white border-2 border-white shadow-md whitespace-nowrap"
                style={{ backgroundColor: pinColor }}
              >
                Your Pin
              </div>
              <div
                className="w-3.5 h-3.5 rounded-full bg-white border-[3px] shadow-sm mt-0.5"
                style={{ borderColor: pinColor }}
              />
            </div>
          </AdvancedMarker>
        )}
      </GoogleMap>
    </div>
  );
};
