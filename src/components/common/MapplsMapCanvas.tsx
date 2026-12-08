import React, { useEffect, useRef, useId, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Coordinates } from '../../utils/geoUtils';
import {
  FREE_INDIA_TILE_LAYERS,
  INDIA_MAX_BOUNDS,
  IndiaMapLayerId,
} from '../../utils/indiaGeoDirectory';

export interface MapplsMarkerItem {
  id: string;
  position: Coordinates;
  html: string;
  title?: string;
  draggable?: boolean;
  zIndexOffset?: number;
  anchor?: 'center' | 'bottom';
  onDragEnd?: (coords: Coordinates) => void;
  onClick?: () => void;
  onRightClick?: () => void;
}

export interface MapplsPolygonItem {
  id: string;
  paths: Coordinates[];
  color?: string;
  fillOpacity?: number;
  strokeWeight?: number;
  clickable?: boolean;
  onClick?: (coords: Coordinates) => void;
}

export interface MapplsPolylineItem {
  id: string;
  path: Coordinates[];
  color?: string;
  opacity?: number;
  weight?: number;
  dashed?: boolean;
}

export interface MapplsCircleItem {
  id: string;
  center: Coordinates;
  radiusMeters: number;
  color?: string;
  fillOpacity?: number;
  strokeWeight?: number;
}

export interface MapplsMapCanvasProps {
  center: Coordinates;
  zoom?: number;
  fitPoints?: Coordinates[] | null;
  fitTrigger?: number;
  panTarget?: { coords: Coordinates; zoom?: number; seq: number } | null;
  markers?: MapplsMarkerItem[];
  polygons?: MapplsPolygonItem[];
  polylines?: MapplsPolylineItem[];
  circles?: MapplsCircleItem[];
  onMapClick?: (coords: Coordinates) => void;
  className?: string;
  style?: React.CSSProperties;
  cursorCrosshair?: boolean;
  defaultLayer?: IndiaMapLayerId;
  showLayerSwitcher?: boolean;
  showCursorCoords?: boolean;
}

/**
 * Zero-API Open India Interactive Map Canvas (powered by Leaflet).
 * Works across all of India with ZERO external API keys required.
 * Includes built-in free tile layer switcher (India Streets, Clean Voyager, Satellite + Labels),
 * India geographic bounds, smooth polygon/vertex interaction, and responsive resize handling.
 */
export const MapplsMapCanvas: React.FC<MapplsMapCanvasProps> = ({
  center,
  zoom = 13,
  fitPoints,
  fitTrigger = 0,
  panTarget,
  markers = [],
  polygons = [],
  polylines = [],
  circles = [],
  onMapClick,
  className = 'w-full h-full',
  style,
  cursorCrosshair = false,
  defaultLayer = 'streets',
  showLayerSwitcher = true,
  showCursorCoords = false,
}) => {
  const rawId = useId();
  const containerId = `india-open-map-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [activeLayer, setActiveLayer] = useState<IndiaMapLayerId>(defaultLayer);
  const [hoverCoords, setHoverCoords] = useState<Coordinates | null>(null);

  // Latest callback refs so Leaflet listeners never go stale
  const onMapClickRef = useRef(onMapClick);
  onMapClickRef.current = onMapClick;
  const showCursorCoordsRef = useRef(showCursorCoords);
  showCursorCoordsRef.current = showCursorCoords;

  // Leaflet engine refs
  const leafletMapRef = useRef<L.Map | null>(null);
  const leafletTileGroupRef = useRef<L.LayerGroup | null>(null);
  const leafletOverlayGroupRef = useRef<L.LayerGroup | null>(null);

  // Helper to mount selected zero-API tile layer cleanly
  const mountTileLayer = (layerId: IndiaMapLayerId) => {
    const tileGroup = leafletTileGroupRef.current;
    if (!tileGroup) return;

    tileGroup.clearLayers();
    const cfg = FREE_INDIA_TILE_LAYERS[layerId] || FREE_INDIA_TILE_LAYERS.streets;

    const baseLayer = L.tileLayer(cfg.url, {
      maxZoom: cfg.maxZoom,
      ...(cfg.subdomains ? { subdomains: cfg.subdomains } : {}),
    });
    baseLayer.addTo(tileGroup);

    // For Satellite mode, add free Esri place/road reference labels on top
    if (cfg.overlayUrl) {
      L.tileLayer(cfg.overlayUrl, {
        maxZoom: cfg.maxZoom,
        opacity: 0.9,
      }).addTo(tileGroup);
    }
  };

  // 1. Initialize Leaflet Map Engine immediately (0ms API wait, zero API keys)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const map = L.map(el, {
      center: [center.lat, center.lng],
      zoom,
      minZoom: 4,
      maxZoom: 19,
      maxBounds: INDIA_MAX_BOUNDS,
      maxBoundsViscosity: 0.7,
      zoomControl: true,
      attributionControl: false,
    });

    const tileGroup = L.layerGroup().addTo(map);
    const overlayGroup = L.layerGroup().addTo(map);

    leafletMapRef.current = map;
    leafletTileGroupRef.current = tileGroup;
    leafletOverlayGroupRef.current = overlayGroup;

    mountTileLayer(activeLayer);

    map.on('click', (ev: L.LeafletMouseEvent) => {
      if (onMapClickRef.current) {
        onMapClickRef.current({
          lat: Number(ev.latlng.lat.toFixed(6)),
          lng: Number(ev.latlng.lng.toFixed(6)),
        });
      }
    });

    map.on('mousemove', (ev: L.LeafletMouseEvent) => {
      if (showCursorCoordsRef.current) {
        setHoverCoords({
          lat: Number(ev.latlng.lat.toFixed(5)),
          lng: Number(ev.latlng.lng.toFixed(5)),
        });
      }
    });

    map.on('mouseout', () => {
      setHoverCoords(null);
    });

    // ResizeObserver keeps tiles sharp inside modals, tabs, and split panes
    const resizeTimer = window.setTimeout(() => {
      try {
        map.invalidateSize();
      } catch {}
    }, 140);

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        try {
          map.invalidateSize();
        } catch {}
      });
      resizeObserver.observe(el);
    }

    return () => {
      window.clearTimeout(resizeTimer);
      resizeObserver?.disconnect();
      map.remove();
      leafletMapRef.current = null;
      leafletTileGroupRef.current = null;
      leafletOverlayGroupRef.current = null;
    };
  }, [containerId]);

  // 2. Switch free India tile layers live without resetting zoom/overlays
  useEffect(() => {
    mountTileLayer(activeLayer);
  }, [activeLayer]);

  // 3. Sync Overlays (circles, polygons, polylines, markers)
  useEffect(() => {
    const map = leafletMapRef.current;
    const group = leafletOverlayGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    // Circles
    circles.forEach((c) => {
      L.circle([c.center.lat, c.center.lng], {
        radius: c.radiusMeters,
        color: c.color || '#1d4ed8',
        weight: c.strokeWeight ?? 2,
        opacity: 0.85,
        fillColor: c.color || '#2563eb',
        fillOpacity: c.fillOpacity ?? 0.14,
        interactive: false,
      }).addTo(group);
    });

    // Polygons
    polygons.forEach((poly) => {
      if (!poly.paths || poly.paths.length < 3) return;
      const layer = L.polygon(
        poly.paths.map((p) => [p.lat, p.lng] as [number, number]),
        {
          color: poly.color || '#2563eb',
          weight: poly.strokeWeight ?? 2.5,
          opacity: 0.92,
          fillColor: poly.color || '#2563eb',
          fillOpacity: poly.fillOpacity ?? 0.22,
          interactive: poly.clickable !== false,
        }
      ).addTo(group);

      if (poly.clickable !== false && poly.onClick) {
        layer.on('click', (ev: L.LeafletMouseEvent) => {
          L.DomEvent.stopPropagation(ev);
          poly.onClick?.({
            lat: Number(ev.latlng.lat.toFixed(6)),
            lng: Number(ev.latlng.lng.toFixed(6)),
          });
        });
      }
    });

    // Polylines
    polylines.forEach((line) => {
      if (!line.path || line.path.length < 2) return;
      L.polyline(
        line.path.map((p) => [p.lat, p.lng] as [number, number]),
        {
          color: line.color || '#2563eb',
          weight: line.weight ?? 4,
          opacity: line.opacity ?? 0.88,
          dashArray: line.dashed ? '6 6' : undefined,
          interactive: false,
        }
      ).addTo(group);
    });

    // Markers (custom HTML pins using L.divIcon)
    markers.forEach((m) => {
      const icon = L.divIcon({
        className: 'india-map-custom-div-icon',
        html: `<div style="transform: ${
          m.anchor === 'bottom' ? 'translate(-50%, -100%)' : 'translate(-50%, -50%)'
        }; display: inline-flex; pointer-events: auto;">${m.html}</div>`,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });

      const marker = L.marker([m.position.lat, m.position.lng], {
        icon,
        draggable: Boolean(m.draggable),
        title: m.title || '',
        zIndexOffset: m.zIndexOffset ?? 0,
      }).addTo(group);

      if (m.draggable && m.onDragEnd) {
        marker.on('dragend', () => {
          const ll = marker.getLatLng();
          m.onDragEnd?.({
            lat: Number(ll.lat.toFixed(6)),
            lng: Number(ll.lng.toFixed(6)),
          });
        });
      }

      if (m.onClick) {
        marker.on('click', (ev: L.LeafletMouseEvent) => {
          L.DomEvent.stopPropagation(ev);
          m.onClick?.();
        });
      }

      if (m.onRightClick) {
        marker.on('contextmenu', (ev: L.LeafletMouseEvent) => {
          L.DomEvent.stopPropagation(ev);
          ev.originalEvent?.preventDefault?.();
          m.onRightClick?.();
        });
      }
    });
  }, [markers, polygons, polylines, circles]);

  // 4. Fit bounds or center camera on trigger
  useEffect(() => {
    if (fitTrigger === 0) return;

    const map = leafletMapRef.current;
    if (!map) return;

    try {
      if (fitPoints && fitPoints.length >= 2) {
        const bounds = L.latLngBounds(fitPoints.map((p) => [p.lat, p.lng] as [number, number]));
        map.fitBounds(bounds, { padding: [44, 44], maxZoom: 16 });
      } else {
        map.setView([center.lat, center.lng], zoom, { animate: true });
      }
    } catch {}
  }, [fitTrigger]);

  // 5. Pan to explicit camera target
  useEffect(() => {
    if (!panTarget) return;

    const map = leafletMapRef.current;
    if (!map) return;
    try {
      map.setView(
        [panTarget.coords.lat, panTarget.coords.lng],
        panTarget.zoom ?? map.getZoom(),
        { animate: true }
      );
    } catch {}
  }, [panTarget?.seq]);

  const layerOptions: IndiaMapLayerId[] = ['streets', 'clean', 'satellite'];
  const activeLayerMeta = FREE_INDIA_TILE_LAYERS[activeLayer];

  return (
    <div
      className={`relative overflow-hidden ${className} ${
        cursorCrosshair ? '[&_.leaflet-container]:cursor-crosshair cursor-crosshair' : ''
      }`}
      style={style}
    >
      <div id={containerId} ref={containerRef} className="w-full h-full z-0" />

      {/* Zero-API India Tile Layer Switcher (Streets / Clean / Satellite) */}
      {showLayerSwitcher && (
        <div
          className="absolute top-2.5 right-2.5 z-[400] flex items-center bg-white/95 backdrop-blur-xs border border-slate-200/90 rounded-lg p-0.5 shadow-sm"
          onClick={(e) => e.stopPropagation()}
        >
          {layerOptions.map((layerId) => {
            const cfg = FREE_INDIA_TILE_LAYERS[layerId];
            const isSelected = activeLayer === layerId;
            return (
              <button
                key={layerId}
                type="button"
                onClick={() => setActiveLayer(layerId)}
                title={cfg.label}
                className={`px-2 py-1 rounded-md text-[10px] font-bold transition cursor-pointer ${
                  isSelected
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                {cfg.shortLabel}
              </button>
            );
          })}
        </div>
      )}

      {/* Optional Live Cursor GPS Readout */}
      {showCursorCoords && hoverCoords && (
        <div className="absolute top-2.5 left-12 z-[400] pointer-events-none bg-slate-900/85 text-white rounded-md px-2 py-0.5 text-[10px] font-mono shadow-xs">
          {hoverCoords.lat.toFixed(5)}, {hoverCoords.lng.toFixed(5)}
        </div>
      )}

      {/* Zero-API Open India Map Badge */}
      <div className="absolute bottom-1.5 right-1.5 z-[400] pointer-events-none bg-white/92 backdrop-blur-xs border border-slate-200/90 rounded-md px-2 py-0.5 text-[10px] font-bold text-slate-700 shadow-2xs flex items-center gap-1.5">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block" />
        <span>India Open Map · {activeLayerMeta.attribution} · Zero API</span>
      </div>
    </div>
  );
};
