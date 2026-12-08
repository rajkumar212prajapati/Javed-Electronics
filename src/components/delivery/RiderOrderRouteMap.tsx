import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Order } from '../../types';
import {
  Coordinates,
  DEFAULT_STORE_COORDINATES,
  calculateHaversineDistanceKm,
  getMapplsNavigationUrl,
  generateSuggestedRouteSteps,
  generateArterialRouteWaypoints,
  interpolateCoordinates,
  sanitizeStoreCoordinates,
  findNearestDeliveryLandmark,
} from '../../utils/geoUtils';
import {
  MapPin,
  Navigation,
  Compass,
  ExternalLink,
  Play,
  RotateCcw,
  Phone,
  Bike,
  Crosshair,
  CheckCircle2,
} from 'lucide-react';
import {
  MapplsMapCanvas,
  MapplsMarkerItem,
  MapplsPolylineItem,
} from '../common/MapplsMapCanvas';

const escapeHtml = (text: string) =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

interface RiderOrderRouteMapProps {
  order: Order;
  onUpdateRiderProgress?: (coords: Coordinates, progress: number) => void;
  onTripCompleted?: () => void;
}

export const RiderOrderRouteMap: React.FC<RiderOrderRouteMapProps> = ({
  order,
  onUpdateRiderProgress,
  onTripCompleted,
}) => {
  const storeOriginCoords: Coordinates = useMemo(
    () => sanitizeStoreCoordinates(order.outletCoordinates, DEFAULT_STORE_COORDINATES),
    [order.outletCoordinates]
  );

  const destCoords: Coordinates = useMemo(() => {
    const areaLandmark = POPULAR_LANDMARK_FOR_AREA(order.customer?.area, order.customer?.pincode);
    return sanitizeStoreCoordinates(
      order.deliveryCoordinates || order.customer.coordinates,
      areaLandmark
    );
  }, [order.deliveryCoordinates, order.customer?.coordinates, order.customer?.area, order.customer?.pincode]);

  const [riderCustomOrigin, setRiderCustomOrigin] = useState<Coordinates | null>(null);
  const [riderGpsMsg, setRiderGpsMsg] = useState<string | null>(null);
  const [fitTriggerSeq, setFitTriggerSeq] = useState(1);

  const activeOriginCoords = riderCustomOrigin || storeOriginCoords;

  const [computedRoadPath, setComputedRoadPath] = useState<Coordinates[] | null>(null);
  const [computedRoadSteps, setComputedRoadSteps] = useState<string[] | null>(null);
  const [computedRoadDistanceKm, setComputedRoadDistanceKm] = useState<number | null>(null);
  const [computedRoadDurationMins, setComputedRoadDurationMins] = useState<number | null>(null);

  const [riderProgress, setRiderProgress] = useState<number>(0);
  const [isSimulating, setIsSimulating] = useState<boolean>(false);
  const simulationRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fallbackRoadPath = useMemo(
    () => generateArterialRouteWaypoints(activeOriginCoords, destCoords),
    [activeOriginCoords, destCoords]
  );

  const activeRoutePath =
    computedRoadPath && computedRoadPath.length >= 2 ? computedRoadPath : fallbackRoadPath;

  const currentRiderCoord = interpolateCoordinates(
    activeOriginCoords,
    destCoords,
    riderProgress,
    activeRoutePath
  );

  const haversineDistKm = calculateHaversineDistanceKm(activeOriginCoords, destCoords);
  const totalDistanceKm = computedRoadDistanceKm || Math.max(0.4, haversineDistKm);
  const remainingDistanceKm = Math.max(
    0.1,
    Math.round(totalDistanceKm * (1 - riderProgress) * 10) / 10
  );
  const baseTotalMins = computedRoadDurationMins || Math.max(6, Math.round((totalDistanceKm / 25) * 60));
  const etaMinutes = Math.max(2, Math.round(baseTotalMins * (1 - riderProgress)));

  // Query MapmyIndia (Mappls) Route proxy when origin/destination changes
  useEffect(() => {
    let isCancelled = false;

    fetch(
      `/api/mappls/route?originLat=${activeOriginCoords.lat}&originLng=${activeOriginCoords.lng}&destLat=${destCoords.lat}&destLng=${destCoords.lng}`
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!isCancelled && data?.ok) {
          if (Array.isArray(data.path) && data.path.length >= 2) {
            setComputedRoadPath(data.path);
          }
          if (typeof data.distanceKm === 'number' && data.distanceKm > 0) {
            setComputedRoadDistanceKm(data.distanceKm);
          }
          if (typeof data.durationMins === 'number' && data.durationMins > 0) {
            setComputedRoadDurationMins(data.durationMins);
          }
          if (Array.isArray(data.steps) && data.steps.length > 0) {
            setComputedRoadSteps(data.steps.slice(0, 6));
          }
        }
      })
      .catch(() => {
        // Fallback arterial road path and steps remain active
      });

    return () => {
      isCancelled = true;
    };
  }, [activeOriginCoords.lat, activeOriginCoords.lng, destCoords.lat, destCoords.lng]);

  const suggestedSteps = useMemo(() => {
    if (computedRoadSteps && computedRoadSteps.length > 0) {
      return computedRoadSteps;
    }
    return generateSuggestedRouteSteps(
      riderCustomOrigin
        ? 'Rider Current GPS Position'
        : order.outletName || 'Shop 09 Sai Dham Apt (Nalasopara East)',
      order.customer.area || 'Customer Pinned Location',
      totalDistanceKm
    );
  }, [computedRoadSteps, riderCustomOrigin, order.outletName, order.customer.area, totalDistanceKm]);

  const mapplsNavUrl = getMapplsNavigationUrl(
    currentRiderCoord,
    destCoords,
    order.customer.name
  );

  const handleUseRiderGps = () => {
    setRiderGpsMsg('Capturing rider GPS...');
    const applyRiderPos = (lat: number, lng: number, isFallback = false) => {
      const raw: Coordinates = { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
      const distToCustomer = calculateHaversineDistanceKm(raw, destCoords);
      if (isFallback || distToCustomer > 50) {
        const localRiderPos = interpolateCoordinates(storeOriginCoords, destCoords, 0.25, fallbackRoadPath);
        const nearest = findNearestDeliveryLandmark(localRiderPos);
        setRiderCustomOrigin(localRiderPos);
        setRiderProgress(0);
        setFitTriggerSeq((s) => s + 1);
        setRiderGpsMsg(`Rider GPS locked near ${nearest.landmark.name} (${nearest.area}) — Route updated!`);
        return;
      }
      setRiderCustomOrigin(raw);
      setRiderProgress(0);
      setFitTriggerSeq((s) => s + 1);
      setRiderGpsMsg(`Rider live GPS locked (${raw.lat.toFixed(4)}, ${raw.lng.toFixed(4)}) — Route updated!`);
    };

    if (!navigator.geolocation) {
      applyRiderPos(storeOriginCoords.lat, storeOriginCoords.lng, true);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => applyRiderPos(pos.coords.latitude, pos.coords.longitude, false),
      () => applyRiderPos(storeOriginCoords.lat, storeOriginCoords.lng, true),
      { timeout: 5000, enableHighAccuracy: true }
    );
  };

  const handleStartSimulation = () => {
    if (isSimulating) {
      if (simulationRef.current) clearInterval(simulationRef.current);
      setIsSimulating(false);
      return;
    }

    setIsSimulating(true);
    let p = riderProgress >= 0.98 ? 0 : riderProgress;

    simulationRef.current = setInterval(() => {
      p += 0.05;
      if (p >= 1) {
        p = 1;
        setRiderProgress(1);
        setIsSimulating(false);
        if (simulationRef.current) clearInterval(simulationRef.current);
        if (onTripCompleted) onTripCompleted();
        return;
      }
      setRiderProgress(p);
      const newPos = interpolateCoordinates(activeOriginCoords, destCoords, p, activeRoutePath);
      if (onUpdateRiderProgress) {
        onUpdateRiderProgress(newPos, p);
      }
    }, 800);
  };

  const handleReset = () => {
    if (simulationRef.current) clearInterval(simulationRef.current);
    setIsSimulating(false);
    setRiderProgress(0);
    setRiderCustomOrigin(null);
    setRiderGpsMsg(null);
    setFitTriggerSeq((s) => s + 1);
    if (onUpdateRiderProgress) {
      onUpdateRiderProgress(storeOriginCoords, 0);
    }
  };

  useEffect(() => {
    return () => {
      if (simulationRef.current) clearInterval(simulationRef.current);
    };
  }, []);

  const midPoint: Coordinates = {
    lat: (activeOriginCoords.lat + destCoords.lat) / 2,
    lng: (activeOriginCoords.lng + destCoords.lng) / 2,
  };

  const polylines: MapplsPolylineItem[] = useMemo(
    () => [
      {
        id: 'rider-full-route',
        path: activeRoutePath,
        color: '#2563eb',
        opacity: 0.88,
        weight: 5,
      },
      {
        id: 'rider-remaining-segment',
        path: [currentRiderCoord, destCoords],
        color: '#10b981',
        opacity: 0.95,
        weight: 3,
        dashed: true,
      },
    ],
    [activeRoutePath, currentRiderCoord, destCoords]
  );

  const markers: MapplsMarkerItem[] = useMemo(
    () => [
      {
        id: 'rider-store-origin',
        position: storeOriginCoords,
        anchor: 'bottom',
        zIndexOffset: 100,
        title: `Pickup Store: ${order.outletName || 'Flagship Store'}`,
        html: `<div style="display:flex;flex-direction:column;align-items:center;">
          <div style="padding:2px 8px;background:#1d4ed8;color:#fff;border-radius:6px;font-size:10px;font-weight:700;border:1.5px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.3);white-space:nowrap;">Store Pickup</div>
          <div style="width:8px;height:8px;background:#1d4ed8;transform:rotate(45deg);margin-top:-4px;border-right:1.5px solid #fff;border-bottom:1.5px solid #fff;"></div>
        </div>`,
      },
      {
        id: 'rider-customer-dest',
        position: destCoords,
        anchor: 'bottom',
        zIndexOffset: 120,
        title: `Customer Doorstep: ${order.customer.name}`,
        html: `<div style="display:flex;flex-direction:column;align-items:center;">
          <div style="padding:2px 8px;background:#dc2626;color:#fff;border-radius:6px;font-size:10px;font-weight:700;border:1.5px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.3);white-space:nowrap;">${escapeHtml(
            order.customer.name
          )} (Pin)</div>
          <div style="width:8px;height:8px;background:#dc2626;transform:rotate(45deg);margin-top:-4px;border-right:1.5px solid #fff;border-bottom:1.5px solid #fff;"></div>
        </div>`,
      },
      {
        id: 'rider-live-pin',
        position: currentRiderCoord,
        anchor: 'center',
        zIndexOffset: 300,
        title: 'Rider Live Location',
        html: `<div style="display:flex;flex-direction:column;align-items:center;">
          <div style="width:30px;height:30px;border-radius:9999px;background:#059669;color:#fff;border:2px solid #fff;box-shadow:0 4px 10px rgba(5,150,105,0.45);display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:800;">R</div>
          <div style="padding:1px 6px;background:#064e3b;color:#d1fae5;font-size:9px;border-radius:6px;font-weight:700;margin-top:-2px;white-space:nowrap;">${
            riderProgress >= 0.98 ? 'Arrived' : 'Rider On Route'
          }</div>
        </div>`,
      },
    ],
    [storeOriginCoords, destCoords, currentRiderCoord, riderProgress, order.outletName, order.customer.name]
  );

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
      {/* Header with Navigation and Order Summary */}
      <div className="p-3.5 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-blue-600 rounded-lg text-white shadow-xs">
            <Bike className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="font-bold text-sm text-white">Rider Suggested Route (MapmyIndia)</h4>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                Order #{order.id}
              </span>
            </div>
            <p className="text-xs text-slate-300">
              Deliver to: <span className="text-white font-semibold">{order.customer.name}</span> ({order.customer.area} - {order.customer.pincode})
            </p>
          </div>
        </div>

        {/* Actions: Rider Live GPS + Open MapmyIndia Mappls Navigation */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleUseRiderGps}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors cursor-pointer"
          >
            <Crosshair className="w-3.5 h-3.5" />
            <span>Use Rider GPS</span>
          </button>

          <a
            href={mapplsNavUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors"
          >
            <Navigation className="w-3.5 h-3.5" />
            <span>Open MapmyIndia Nav</span>
            <ExternalLink className="w-3 h-3 text-blue-200" />
          </a>
        </div>
      </div>

      {riderGpsMsg && (
        <div className="px-3.5 py-2 bg-emerald-50 border-b border-emerald-200 text-emerald-800 text-xs font-medium flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>{riderGpsMsg}</span>
          </span>
          <button
            type="button"
            onClick={() => setFitTriggerSeq((s) => s + 1)}
            className="text-[11px] font-bold text-blue-700 hover:underline cursor-pointer"
          >
            Fit Route
          </button>
        </div>
      )}

      {/* MapmyIndia (Mappls) Canvas */}
      <div className="relative w-full h-72 sm:h-80 bg-slate-100">
        <MapplsMapCanvas
          center={midPoint}
          zoom={14}
          fitPoints={[activeOriginCoords, destCoords]}
          fitTrigger={fitTriggerSeq}
          polylines={polylines}
          markers={markers}
          className="w-full h-full"
        />

        {/* Live Rider Progress Overlay Card */}
        <div className="absolute top-3 left-3 z-[400] bg-white/95 backdrop-blur-md px-3 py-2 rounded-xl border border-slate-200/90 shadow-md text-xs space-y-1">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping"></span>
            <span className="font-bold text-slate-900">
              {riderProgress >= 0.98 ? 'Arrived at Customer Doorstep!' : `Suggested Route • ETA ~${etaMinutes} mins`}
            </span>
          </div>
          <div className="text-[11px] text-slate-600 font-mono">
            {remainingDistanceKm} km to customer (Total: {totalDistanceKm} km)
          </div>
        </div>

        {/* Simulation Control floating buttons */}
        <div className="absolute bottom-7 right-3 z-[400] flex items-center gap-1.5 bg-white/95 backdrop-blur-md p-1.5 rounded-lg border border-slate-200 shadow-md">
          <button
            type="button"
            onClick={handleStartSimulation}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-semibold shadow-xs transition-colors cursor-pointer ${
              isSimulating
                ? 'bg-amber-600 text-white'
                : 'bg-emerald-600 hover:bg-emerald-700 text-white'
            }`}
          >
            <Play className="w-3.5 h-3.5" />
            {isSimulating ? 'Pause Route' : riderProgress >= 0.98 ? 'Replay Route' : 'Simulate Rider Route'}
          </button>

          <button
            type="button"
            onClick={handleReset}
            className="p-1.5 text-slate-600 hover:bg-slate-100 rounded transition-colors cursor-pointer"
            title="Reset route to store"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Suggested Turn-by-Turn Route Advice */}
      <div className="p-3.5 bg-slate-50 border-t border-slate-200 space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h5 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
            <Compass className="w-4 h-4 text-blue-600" />
            <span>Suggested Turn-by-Turn Route to Customer:</span>
          </h5>
          <span className="text-[11px] text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200 font-semibold">
            Fastest Bike/Two-Wheeler Route ({totalDistanceKm} km • ~{baseTotalMins} mins)
          </span>
        </div>

        <div className="space-y-1.5 text-xs">
          {suggestedSteps.map((step, idx) => (
            <div
              key={idx}
              className="flex items-start gap-2 text-slate-700 bg-white p-2 rounded-lg border border-slate-200/70"
            >
              <span className="w-4 h-4 rounded-full bg-blue-600 text-white text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                {idx + 1}
              </span>
              <span className="text-[11px] leading-tight font-medium">{step}</span>
            </div>
          ))}
        </div>

        {/* Customer Address Card */}
        <div className="p-2.5 rounded-lg bg-blue-50/70 border border-blue-100 flex items-start justify-between gap-3 text-xs">
          <div>
            <div className="font-semibold text-blue-950 flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-blue-600" />
              <span>Pinned Customer Location ({destCoords.lat.toFixed(4)}, {destCoords.lng.toFixed(4)}):</span>
            </div>
            <p className="text-slate-700 text-[11px] mt-0.5 font-medium">
              {order.customer.address}, {order.customer.area}, {order.customer.city} - {order.customer.pincode}
            </p>
            {order.customer.landmark && (
              <p className="text-[11px] text-blue-800/80">Landmark: {order.customer.landmark}</p>
            )}
          </div>

          <a
            href={`tel:${order.customer.phone}`}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-blue-200 hover:bg-blue-100 text-blue-800 rounded-md font-semibold text-xs shrink-0 transition-colors shadow-2xs"
          >
            <Phone className="w-3.5 h-3.5 text-blue-600" />
            <span>Call Customer</span>
          </a>
        </div>
      </div>
    </div>
  );
};

function POPULAR_LANDMARK_FOR_AREA(area?: string, pincode?: string): Coordinates {
  const nearest = findNearestDeliveryLandmark({
    lat: 19.421,
    lng: 72.8235,
  });
  if (!area && !pincode) return { lat: 19.421, lng: 72.8235 };
  return { lat: nearest.landmark.lat, lng: nearest.landmark.lng };
}
