import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Order } from '../../types';
import {
  Coordinates,
  DEFAULT_STORE_COORDINATES,
  calculateHaversineDistanceKm,
  generateArterialRouteWaypoints,
  interpolateCoordinates,
  sanitizeStoreCoordinates,
} from '../../utils/geoUtils';
import {
  Bike,
  Clock,
  Phone,
  MessageCircle,
  Play,
} from 'lucide-react';
import {
  MapplsMapCanvas,
  MapplsMarkerItem,
  MapplsPolylineItem,
} from '../common/MapplsMapCanvas';

interface LiveOrderTrackingMapProps {
  order: Order;
  onCallRider?: () => void;
  onWhatsAppHelp?: () => void;
}

export const LiveOrderTrackingMap: React.FC<LiveOrderTrackingMapProps> = ({
  order,
  onWhatsAppHelp,
}) => {
  const storeCoords: Coordinates = useMemo(
    () => sanitizeStoreCoordinates(order.outletCoordinates, DEFAULT_STORE_COORDINATES),
    [order.outletCoordinates]
  );

  const destCoords: Coordinates = useMemo(
    () =>
      sanitizeStoreCoordinates(order.deliveryCoordinates || order.customer.coordinates, {
        lat: 19.421,
        lng: 72.8235,
      }),
    [order.deliveryCoordinates, order.customer.coordinates]
  );

  const [computedRoadPath, setComputedRoadPath] = useState<Coordinates[] | null>(null);

  const fallbackRoadPath = useMemo(
    () => generateArterialRouteWaypoints(storeCoords, destCoords),
    [storeCoords, destCoords]
  );

  const activeRoutePath =
    computedRoadPath && computedRoadPath.length >= 2 ? computedRoadPath : fallbackRoadPath;

  // Query MapmyIndia (Mappls) Route proxy when coordinates change
  useEffect(() => {
    let isCancelled = false;
    fetch(
      `/api/mappls/route?originLat=${storeCoords.lat}&originLng=${storeCoords.lng}&destLat=${destCoords.lat}&destLng=${destCoords.lng}`
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!isCancelled && data?.ok && Array.isArray(data.path) && data.path.length >= 2) {
          setComputedRoadPath(data.path);
        }
      })
      .catch(() => {
        // Fallback arterial road path is already active
      });

    return () => {
      isCancelled = true;
    };
  }, [storeCoords.lat, storeCoords.lng, destCoords.lat, destCoords.lng]);

  const [riderProgress, setRiderProgress] = useState<number>(() => {
    if (order.orderStatus === 'delivered') return 1;
    if (order.orderStatus === 'out_for_delivery') return 0.45;
    if (order.orderStatus === 'assigned_to_delivery') return 0.15;
    return 0.05;
  });

  const [isLiveAnimating, setIsLiveAnimating] = useState(false);
  const animRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const totalDist = Math.max(0.4, calculateHaversineDistanceKm(storeCoords, destCoords));
  const remainingDist = Math.max(
    0.1,
    Math.round(totalDist * (1 - riderProgress) * 10) / 10
  );
  const remainingMins = Math.max(2, Math.round((remainingDist / 25) * 60));

  const currentRiderPos = interpolateCoordinates(
    storeCoords,
    destCoords,
    riderProgress,
    activeRoutePath
  );

  useEffect(() => {
    if (order.orderStatus === 'out_for_delivery' && riderProgress < 0.95) {
      animRef.current = setInterval(() => {
        setRiderProgress((prev) => {
          if (prev >= 0.95) {
            if (animRef.current) clearInterval(animRef.current);
            return 0.95;
          }
          return prev + 0.02;
        });
      }, 1500);
    }
    return () => {
      if (animRef.current) clearInterval(animRef.current);
    };
  }, [order.orderStatus]);

  const toggleSimulation = () => {
    if (isLiveAnimating) {
      if (animRef.current) clearInterval(animRef.current);
      setIsLiveAnimating(false);
    } else {
      setIsLiveAnimating(true);
      let p = riderProgress >= 0.98 ? 0 : riderProgress;
      animRef.current = setInterval(() => {
        p += 0.04;
        if (p >= 1) {
          p = 1;
          setRiderProgress(1);
          setIsLiveAnimating(false);
          if (animRef.current) clearInterval(animRef.current);
          return;
        }
        setRiderProgress(p);
      }, 1000);
    }
  };

  const midPoint: Coordinates = {
    lat: (storeCoords.lat + destCoords.lat) / 2,
    lng: (storeCoords.lng + destCoords.lng) / 2,
  };

  const polylines: MapplsPolylineItem[] = useMemo(
    () => [
      {
        id: 'tracking-route-line',
        path: activeRoutePath,
        color: '#2563eb',
        opacity: 0.85,
        weight: 5,
      },
    ],
    [activeRoutePath]
  );

  const markers: MapplsMarkerItem[] = useMemo(
    () => [
      {
        id: 'tracking-store',
        position: storeCoords,
        anchor: 'bottom',
        zIndexOffset: 100,
        title: 'Store Outlet (Origin)',
        html: `<div style="display:flex;flex-direction:column;align-items:center;">
          <div style="padding:2px 8px;background:#1d4ed8;color:#fff;border-radius:6px;font-size:10px;font-weight:700;border:1.5px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.3);white-space:nowrap;">Store Outlet</div>
          <div style="width:8px;height:8px;background:#1d4ed8;transform:rotate(45deg);margin-top:-4px;border-right:1.5px solid #fff;border-bottom:1.5px solid #fff;"></div>
        </div>`,
      },
      {
        id: 'tracking-dest',
        position: destCoords,
        anchor: 'bottom',
        zIndexOffset: 120,
        title: 'Your Delivery Address',
        html: `<div style="display:flex;flex-direction:column;align-items:center;">
          <div style="padding:2px 8px;background:#dc2626;color:#fff;border-radius:6px;font-size:10px;font-weight:700;border:1.5px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.3);white-space:nowrap;">Delivery Pin</div>
          <div style="width:8px;height:8px;background:#dc2626;transform:rotate(45deg);margin-top:-4px;border-right:1.5px solid #fff;border-bottom:1.5px solid #fff;"></div>
        </div>`,
      },
      {
        id: 'tracking-rider',
        position: currentRiderPos,
        anchor: 'center',
        zIndexOffset: 300,
        title: 'Delivery Rider Location',
        html: `<div style="display:flex;flex-direction:column;align-items:center;">
          <div style="width:32px;height:32px;border-radius:9999px;background:#059669;color:#fff;border:2px solid #fff;box-shadow:0 4px 12px rgba(5,150,105,0.45);display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:800;">R</div>
          <div style="padding:1px 6px;background:#064e3b;color:#d1fae5;font-size:9px;border-radius:9999px;font-weight:700;margin-top:-3px;white-space:nowrap;">${
            riderProgress >= 0.98 ? 'Arrived!' : 'Live Rider'
          }</div>
        </div>`,
      },
    ],
    [storeCoords, destCoords, currentRiderPos, riderProgress]
  );

  return (
    <div className="rounded-xl border border-blue-200 bg-white overflow-hidden shadow-sm flex flex-col">
      {/* Live ETA Header bar */}
      <div className="p-4 bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="relative">
            <div className="w-10 h-10 rounded-full bg-blue-600 flex items-center justify-center text-white shadow-md">
              <Bike className="w-5 h-5" />
            </div>
            <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-emerald-500 border-2 border-slate-900 animate-pulse"></span>
          </div>

          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-base text-white">Live Delivery Tracking</h3>
              <span className="px-2 py-0.5 rounded-full text-xs font-mono font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                {order.orderStatus.replace(/_/g, ' ').toUpperCase()}
              </span>
            </div>
            <p className="text-xs text-blue-200">
              {riderProgress >= 0.98
                ? 'Rider has reached your delivery doorstep!'
                : `Rider is on the way • Estimated Arrival in ~${remainingMins} mins`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleSimulation}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white/10 hover:bg-white/20 text-white border border-white/20 transition-colors shadow-2xs cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 text-emerald-400" />
            {isLiveAnimating ? 'Pause Simulation' : 'Live Movement Demo'}
          </button>
        </div>
      </div>

      {/* MapmyIndia (Mappls) Canvas */}
      <div className="relative w-full h-64 sm:h-80 bg-slate-100">
        <MapplsMapCanvas
          center={midPoint}
          zoom={14}
          fitPoints={[storeCoords, destCoords]}
          fitTrigger={1}
          polylines={polylines}
          markers={markers}
          className="w-full h-full"
        />

        {/* Live Distance Floating Badge */}
        <div className="absolute top-3 right-3 z-[400] bg-white/95 backdrop-blur-md px-3 py-2 rounded-xl border border-slate-200/90 shadow-md text-xs space-y-0.5">
          <div className="flex items-center gap-1.5 font-bold text-slate-900">
            <Clock className="w-3.5 h-3.5 text-blue-600" />
            <span>ETA: ~{remainingMins} mins</span>
          </div>
          <div className="text-[11px] text-slate-500 font-mono">
            {remainingDist} km from doorstep
          </div>
        </div>
      </div>

      {/* Live Status Progress Steps */}
      <div className="p-4 bg-slate-50 border-t border-slate-200 space-y-3">
        <div className="grid grid-cols-4 gap-2 text-center">
          {[
            { label: 'Confirmed', done: true },
            { label: 'Packed', done: riderProgress >= 0.1 },
            { label: 'On Route', done: riderProgress >= 0.25 },
            { label: 'Delivered', done: riderProgress >= 0.98 },
          ].map((st, i) => (
            <div key={i} className="flex flex-col items-center">
              <div
                className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                  st.done
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'bg-slate-200 text-slate-500'
                }`}
              >
                {st.done ? '✓' : i + 1}
              </div>
              <span
                className={`text-[11px] mt-1 font-medium ${
                  st.done ? 'text-slate-900' : 'text-slate-400'
                }`}
              >
                {st.label}
              </span>
            </div>
          ))}
        </div>

        {/* Rider & Support contact card */}
        <div className="p-3 bg-white rounded-lg border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700 font-bold">
              {order.deliveryStaffName ? order.deliveryStaffName[0] : 'R'}
            </div>
            <div>
              <div className="font-semibold text-slate-900">
                Rider: {order.deliveryStaffName || 'Ramesh Kumar (In-House Express)'}
              </div>
              <div className="text-[11px] text-slate-500">
                Hero Splendor (MH 48 BK 4421) • Contact Verified
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <a
              href="tel:+919415099881"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 font-semibold border border-emerald-200 transition-colors shadow-2xs"
            >
              <Phone className="w-3.5 h-3.5 text-emerald-600" />
              <span>Call Rider</span>
            </a>

            <button
              type="button"
              onClick={onWhatsAppHelp}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 font-semibold border border-blue-200 transition-colors shadow-2xs cursor-pointer"
            >
              <MessageCircle className="w-3.5 h-3.5 text-blue-600" />
              <span>Store Chat</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
