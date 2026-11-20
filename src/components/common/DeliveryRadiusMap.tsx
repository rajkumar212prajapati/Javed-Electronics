import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Map,
  AdvancedMarker,
  useMap,
  MapMouseEvent,
} from '@vis.gl/react-google-maps';
import {
  MapPin,
  Store,
  Check,
  Navigation,
  Sliders,
  Layers,
  Save,
  Crosshair,
  Building2,
  CheckCircle2,
  Plus,
  Minus,
  Upload,
  Download,
  Edit3,
  Trash2,
  Undo2,
  X,
  Lock,
  ShieldCheck,
  Eye,
  EyeOff,
  FileCode2,
  Shapes,
  Sparkles,
  AlertCircle,
  Target,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { DeliveryPolygonZone, Outlet } from '../../types';
import {
  DEFAULT_STORE_COORDINATES,
  Coordinates,
  calculatePolygonAreaSqKm,
  getPolygonCentroid,
  createCirclePolygonVertices,
  parseUploadedPolygonFile,
  exportPolygonsToGeoJson,
} from '../../utils/geoUtils';

const getGoogleMaps = (): any => (typeof window !== 'undefined' ? (window as any).google?.maps : null);

const POLYGON_COLORS = [
  { label: 'Royal Blue', hex: '#2563eb' },
  { label: 'Emerald', hex: '#059669' },
  { label: 'Violet', hex: '#7c3aed' },
  { label: 'Amber', hex: '#d97706' },
  { label: 'Rose', hex: '#e11d48' },
  { label: 'Teal', hex: '#0d9488' },
];

interface DeliveryRadiusMapProps {
  selectedOutlet?: Outlet | null;
  height?: string;
}

/**
 * Renders an interactive Google Maps Circle using useMap() hook
 */
const GoogleMapCircle: React.FC<{
  center: Coordinates;
  radiusMeters: number;
  editable?: boolean;
  onRadiusChange?: (newRadiusMeters: number) => void;
  onCenterChange?: (newCenter: Coordinates) => void;
}> = ({ center, radiusMeters, editable = false, onRadiusChange, onCenterChange }) => {
  const map = useMap();
  const circleRef = useRef<any>(null);

  useEffect(() => {
    const gMaps = getGoogleMaps();
    if (!map || !gMaps) return;

    const circle = new gMaps.Circle({
      map,
      center,
      radius: radiusMeters,
      editable,
      draggable: false,
      fillColor: '#2563eb',
      fillOpacity: 0.14,
      strokeColor: '#1d4ed8',
      strokeOpacity: 0.85,
      strokeWeight: 2,
      clickable: false,
    });

    circleRef.current = circle;

    const radiusListener = circle.addListener('radius_changed', () => {
      if (onRadiusChange) {
        const nextRadius = circle.getRadius();
        if (Math.abs(nextRadius - radiusMeters) > 50) {
          onRadiusChange(nextRadius);
        }
      }
    });

    const centerListener = circle.addListener('center_changed', () => {
      if (onCenterChange) {
        const c = circle.getCenter();
        if (c) {
          onCenterChange({ lat: c.lat(), lng: c.lng() });
        }
      }
    });

    return () => {
      radiusListener.remove();
      centerListener.remove();
      circle.setMap(null);
      circleRef.current = null;
    };
  }, [map, editable]);

  useEffect(() => {
    if (!circleRef.current) return;
    const currentCenter = circleRef.current.getCenter();
    if (
      !currentCenter ||
      Math.abs(currentCenter.lat() - center.lat) > 0.0001 ||
      Math.abs(currentCenter.lng() - center.lng) > 0.0001
    ) {
      circleRef.current.setCenter(center);
    }
    if (Math.abs(circleRef.current.getRadius() - radiusMeters) > 25) {
      circleRef.current.setRadius(radiusMeters);
    }
  }, [center.lat, center.lng, radiusMeters]);

  return null;
};

/**
 * Renders a Google Maps Polygon using useMap() hook (Zero deprecated Drawing Library)
 * Supports native interactive vertex dragging & midpoint insertion when editable=true.
 */
const GoogleMapPolygon: React.FC<{
  paths: Coordinates[];
  color?: string;
  fillOpacity?: number;
  strokeWeight?: number;
  editable?: boolean;
  clickable?: boolean;
  zIndex?: number;
  onPathChange?: (nextCoords: Coordinates[]) => void;
  onClick?: (e: any) => void;
}> = ({
  paths,
  color = '#2563eb',
  fillOpacity = 0.2,
  strokeWeight = 2.5,
  editable = false,
  clickable = true,
  zIndex = 10,
  onPathChange,
  onClick,
}) => {
  const map = useMap();
  const polygonRef = useRef<any>(null);
  const onPathChangeRef = useRef(onPathChange);
  const onClickRef = useRef(onClick);
  const internalUpdateRef = useRef(false);

  onPathChangeRef.current = onPathChange;
  onClickRef.current = onClick;

  useEffect(() => {
    const gMaps = getGoogleMaps();
    if (!map || !gMaps) return;

    const polygon = new gMaps.Polygon({
      map,
      paths,
      editable,
      draggable: false,
      clickable,
      strokeColor: color,
      strokeOpacity: 0.95,
      strokeWeight,
      fillColor: color,
      fillOpacity,
      zIndex,
    });

    polygonRef.current = polygon;

    const listeners: Array<{ remove: () => void }> = [];

    const emitPath = () => {
      if (!onPathChangeRef.current) return;
      const path = polygon.getPath();
      const next: Coordinates[] = [];
      for (let i = 0; i < path.getLength(); i++) {
        const pt = path.getAt(i);
        next.push({
          lat: Number(pt.lat().toFixed(6)),
          lng: Number(pt.lng().toFixed(6)),
        });
      }
      internalUpdateRef.current = true;
      onPathChangeRef.current(next);
    };

    const bindPathListeners = () => {
      const path = polygon.getPath();
      listeners.push(path.addListener('set_at', emitPath));
      listeners.push(path.addListener('insert_at', emitPath));
      listeners.push(path.addListener('remove_at', emitPath));
    };

    if (editable) {
      bindPathListeners();
    }

    if (clickable) {
      listeners.push(
        polygon.addListener('click', (e: any) => {
          if (onClickRef.current) onClickRef.current(e);
        })
      );
    }

    return () => {
      listeners.forEach((l) => l.remove());
      polygon.setMap(null);
      polygonRef.current = null;
    };
  }, [map, editable, clickable]);

  // Update visual styling without tearing down polygon instance
  useEffect(() => {
    if (!polygonRef.current) return;
    polygonRef.current.setOptions({
      strokeColor: color,
      fillColor: color,
      fillOpacity,
      strokeWeight,
      zIndex,
    });
  }, [color, fillOpacity, strokeWeight, zIndex]);

  // Sync external path updates (e.g. clicking map to add vertex or Undo)
  useEffect(() => {
    if (!polygonRef.current) return;
    if (internalUpdateRef.current) {
      internalUpdateRef.current = false;
      return;
    }

    const currentPath = polygonRef.current.getPath();
    let changed = currentPath.getLength() !== paths.length;
    if (!changed) {
      for (let i = 0; i < paths.length; i++) {
        const pt = currentPath.getAt(i);
        if (
          Math.abs(pt.lat() - paths[i].lat) > 1e-6 ||
          Math.abs(pt.lng() - paths[i].lng) > 1e-6
        ) {
          changed = true;
          break;
        }
      }
    }

    if (changed) {
      polygonRef.current.setPath(paths);
      // Re-attach listeners if editable since setPath creates a new MVCArray
      if (editable && onPathChangeRef.current) {
        const newPath = polygonRef.current.getPath();
        const emitPath = () => {
          if (!onPathChangeRef.current || !polygonRef.current) return;
          const p = polygonRef.current.getPath();
          const next: Coordinates[] = [];
          for (let i = 0; i < p.getLength(); i++) {
            const pt = p.getAt(i);
            next.push({
              lat: Number(pt.lat().toFixed(6)),
              lng: Number(pt.lng().toFixed(6)),
            });
          }
          internalUpdateRef.current = true;
          onPathChangeRef.current(next);
        };
        const l1 = newPath.addListener('set_at', emitPath);
        const l2 = newPath.addListener('insert_at', emitPath);
        const l3 = newPath.addListener('remove_at', emitPath);
        return () => {
          l1.remove();
          l2.remove();
          l3.remove();
        };
      }
    }
  }, [paths, editable]);

  return null;
};

/**
 * Renders live drawing polyline when fewer than 3 vertices are placed
 */
const GoogleMapDraftPolyline: React.FC<{
  path: Coordinates[];
  color?: string;
}> = ({ path, color = '#2563eb' }) => {
  const map = useMap();

  useEffect(() => {
    const gMaps = getGoogleMaps();
    if (!map || !gMaps || path.length < 2) return;
    const line = new gMaps.Polyline({
      map,
      path,
      strokeColor: color,
      strokeOpacity: 0.9,
      strokeWeight: 3,
      clickable: false,
      zIndex: 25,
    });
    return () => {
      line.setMap(null);
    };
  }, [map, path, color]);

  return null;
};

/**
 * Smooth viewport pan & fitBounds controller
 */
const MapViewportController: React.FC<{
  center: Coordinates;
  fitPoints?: Coordinates[] | null;
  fitTrigger: number;
  zoom?: number;
}> = ({ center, fitPoints, fitTrigger, zoom }) => {
  const map = useMap();

  useEffect(() => {
    const gMaps = getGoogleMaps();
    if (!map || !gMaps) return;
    if (fitPoints && fitPoints.length >= 2) {
      const bounds = new gMaps.LatLngBounds();
      fitPoints.forEach((pt) => bounds.extend(pt));
      map.fitBounds(bounds, 48);
    } else if (center) {
      map.panTo(center);
      if (zoom) map.setZoom(zoom);
    }
  }, [map, fitTrigger]);

  return null;
};

export const DeliveryRadiusMap: React.FC<DeliveryRadiusMapProps> = ({
  selectedOutlet,
  height = '440px',
}) => {
  const { outlets, updateOutlet, activeOutletId, currentRole } = useStore();
  const isSuperAdmin = currentRole === 'super_admin';

  // Target outlet selection (Super Admin can configure any store)
  const [targetOutletId, setTargetOutletId] = useState<string>(
    selectedOutlet?.id || activeOutletId || outlets[0]?.id || 'out_hazratganj'
  );

  const currentOutlet = useMemo(
    () => outlets.find((o) => o.id === targetOutletId) || selectedOutlet || outlets[0],
    [outlets, targetOutletId, selectedOutlet]
  );

  const initialCoords: Coordinates = currentOutlet?.coordinates || DEFAULT_STORE_COORDINATES;
  const initialRadius =
    currentOutlet?.deliveryRadiusKm && currentOutlet.deliveryRadiusKm >= 1
      ? currentOutlet.deliveryRadiusKm
      : 15;

  const [storeCoords, setStoreCoords] = useState<Coordinates>(initialCoords);
  const [radiusKm, setRadiusKm] = useState<number>(initialRadius);
  const [boundaryMode, setBoundaryMode] = useState<'polygon' | 'radius'>(() => {
    const activePolys = (currentOutlet?.deliveryPolygons || []).filter((p) => p.isActive !== false);
    if (currentOutlet?.deliveryBoundaryMode) return currentOutlet.deliveryBoundaryMode;
    return activePolys.length > 0 ? 'polygon' : 'radius';
  });
  const [polygons, setPolygons] = useState<DeliveryPolygonZone[]>(
    () => currentOutlet?.deliveryPolygons || []
  );

  // Interactive Drawing & Editing State
  const [interactionMode, setInteractionMode] = useState<'view' | 'draw' | 'edit'>('view');
  const [editingPolygonId, setEditingPolygonId] = useState<string | null>(null);
  const [draftPoints, setDraftPoints] = useState<Coordinates[]>([]);
  const [draftName, setDraftName] = useState<string>('');
  const [draftColor, setDraftColor] = useState<string>(POLYGON_COLORS[0].hex);

  // Upload & Paste GeoJSON/KML State
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [showPastePanel, setShowPastePanel] = useState<boolean>(false);
  const [pasteInput, setPasteInput] = useState<string>('');
  const [showVertexList, setShowVertexList] = useState<boolean>(false);

  // Viewport & Feedback
  const [fitPoints, setFitPoints] = useState<Coordinates[] | null>(null);
  const [fitTrigger, setFitTrigger] = useState<number>(0);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  // Sync state when Super Admin switches stores
  useEffect(() => {
    if (!currentOutlet) return;
    const coords = currentOutlet.coordinates || DEFAULT_STORE_COORDINATES;
    const rad =
      currentOutlet.deliveryRadiusKm && currentOutlet.deliveryRadiusKm >= 1
        ? currentOutlet.deliveryRadiusKm
        : 15;
    const outletPolygons = currentOutlet.deliveryPolygons || [];
    const activeCount = outletPolygons.filter((p) => p.isActive !== false).length;

    setStoreCoords(coords);
    setRadiusKm(rad);
    setPolygons(outletPolygons);
    setBoundaryMode(
      currentOutlet.deliveryBoundaryMode || (activeCount > 0 ? 'polygon' : 'radius')
    );
    setInteractionMode('view');
    setEditingPolygonId(null);
    setDraftPoints([]);
    setShowVertexList(false);

    if (outletPolygons.length > 0) {
      const allPts = outletPolygons.flatMap((p) => p.coordinates);
      setFitPoints(allPts.length >= 2 ? allPts : null);
    } else {
      setFitPoints(null);
    }
    setFitTrigger((n) => n + 1);
  }, [currentOutlet?.id]);

  // Strict Admin-Only Guard: Store managers, vendors, and all other users have zero access
  if (!isSuperAdmin) {
    return (
      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 text-center space-y-2">
        <div className="w-11 h-11 rounded-xl bg-slate-200/80 text-slate-600 flex items-center justify-center mx-auto">
          <Lock className="w-5 h-5" />
        </div>
        <h3 className="text-sm font-bold text-slate-900">
          Super Admin Restricted — Delivery Boundary Map
        </h3>
        <p className="text-xs text-slate-500 max-w-md mx-auto">
          Creating, editing, or uploading delivery polygon boundaries and delivery radius zones is restricted exclusively to Super Admin. Store accounts and other users cannot modify delivery boundaries.
        </p>
      </div>
    );
  }

  const showToast = (type: 'success' | 'error' | 'info', text: string) => {
    setStatusMessage({ type, text });
    if (type !== 'error') {
      window.setTimeout(() => {
        setStatusMessage((prev) => (prev?.text === text ? null : prev));
      }, 4500);
    }
  };

  const persistOutletBoundaries = (
    nextPolygons: DeliveryPolygonZone[],
    nextMode: 'polygon' | 'radius',
    nextRadius = radiusKm,
    nextCoords = storeCoords,
    toastText?: string
  ) => {
    if (!currentOutlet) return;
    const clampedRadius = Math.max(1, Math.min(50, Math.round(nextRadius)));
    updateOutlet({
      ...currentOutlet,
      coordinates: nextCoords,
      deliveryRadiusKm: clampedRadius,
      deliveryBoundaryMode: nextMode,
      deliveryPolygons: nextPolygons,
    });
    if (toastText) {
      showToast('success', toastText);
    }
  };

  const handleBoundaryModeSwitch = (mode: 'polygon' | 'radius') => {
    setBoundaryMode(mode);
    setInteractionMode('view');
    setEditingPolygonId(null);
    setDraftPoints([]);
    persistOutletBoundaries(
      polygons,
      mode,
      radiusKm,
      storeCoords,
      mode === 'polygon'
        ? `Switched ${currentOutlet?.name} to Polygon Boundary Mode.`
        : `Switched ${currentOutlet?.name} to Circle Radius Mode (${radiusKm} km).`
    );
  };

  const handleStartCreatePolygon = () => {
    setBoundaryMode('polygon');
    setInteractionMode('draw');
    setEditingPolygonId(null);
    setDraftPoints([]);
    setDraftName(`Delivery Zone ${polygons.length + 1}`);
    setDraftColor(POLYGON_COLORS[polygons.length % POLYGON_COLORS.length].hex);
    showToast(
      'info',
      'Draw Mode Active: Tap/click points around the service area on the map (minimum 3 points), then click Save Polygon.'
    );
  };

  const handleConvertRadiusToPolygon = () => {
    const generated = createCirclePolygonVertices(storeCoords, radiusKm, 12);
    const newZone: DeliveryPolygonZone = {
      id: `poly_${Date.now()}`,
      name: `${currentOutlet?.code || 'Store'} ${radiusKm}km Boundary`,
      coordinates: generated,
      color: POLYGON_COLORS[polygons.length % POLYGON_COLORS.length].hex,
      isActive: true,
      source: 'radius_converted',
      createdAt: new Date().toISOString(),
    };
    const nextPolygons = [...polygons, newZone];
    setPolygons(nextPolygons);
    setBoundaryMode('polygon');
    setEditingPolygonId(newZone.id);
    setDraftPoints(generated);
    setDraftName(newZone.name);
    setDraftColor(newZone.color || POLYGON_COLORS[0].hex);
    setInteractionMode('edit');
    setFitPoints(generated);
    setFitTrigger((n) => n + 1);
    persistOutletBoundaries(
      nextPolygons,
      'polygon',
      radiusKm,
      storeCoords,
      `Converted ${radiusKm} km radius into an editable 12-point polygon boundary. Drag any corner to customize!`
    );
  };

  const handleStartEditPolygon = (poly: DeliveryPolygonZone) => {
    setBoundaryMode('polygon');
    setInteractionMode('edit');
    setEditingPolygonId(poly.id);
    setDraftPoints(poly.coordinates);
    setDraftName(poly.name);
    setDraftColor(poly.color || POLYGON_COLORS[0].hex);
    setFitPoints(poly.coordinates);
    setFitTrigger((n) => n + 1);
    showToast(
      'info',
      `Editing "${poly.name}": Drag corners or midpoints on the map, or tap the map to append vertices.`
    );
  };

  const handleSavePolygonDraft = () => {
    if (draftPoints.length < 3) {
      showToast('error', 'A polygon boundary requires at least 3 corner points on the map.');
      return;
    }

    const cleanName = draftName.trim() || `Delivery Zone ${polygons.length + 1}`;
    let nextPolygons: DeliveryPolygonZone[];

    if (interactionMode === 'edit' && editingPolygonId) {
      nextPolygons = polygons.map((p) =>
        p.id === editingPolygonId
          ? {
              ...p,
              name: cleanName,
              color: draftColor,
              coordinates: draftPoints,
              updatedAt: new Date().toISOString(),
            }
          : p
      );
    } else {
      const created: DeliveryPolygonZone = {
        id: `poly_${Date.now()}`,
        name: cleanName,
        coordinates: draftPoints,
        color: draftColor,
        isActive: true,
        source: 'drawn',
        createdAt: new Date().toISOString(),
      };
      nextPolygons = [...polygons, created];
    }

    setPolygons(nextPolygons);
    setBoundaryMode('polygon');
    setInteractionMode('view');
    setEditingPolygonId(null);
    setDraftPoints([]);
    setShowVertexList(false);

    persistOutletBoundaries(
      nextPolygons,
      'polygon',
      radiusKm,
      storeCoords,
      `Saved polygon boundary "${cleanName}" (${draftPoints.length} vertices, ~${calculatePolygonAreaSqKm(draftPoints)} km²) — Live on Checkout!`
    );
  };

  const handleCancelDraft = () => {
    setInteractionMode('view');
    setEditingPolygonId(null);
    setDraftPoints([]);
    setShowVertexList(false);
  };

  const handleTogglePolygonActive = (id: string) => {
    const nextPolygons = polygons.map((p) =>
      p.id === id ? { ...p, isActive: !p.isActive, updatedAt: new Date().toISOString() } : p
    );
    setPolygons(nextPolygons);
    persistOutletBoundaries(
      nextPolygons,
      boundaryMode,
      radiusKm,
      storeCoords,
      'Updated boundary active status.'
    );
  };

  const handleDeletePolygon = (id: string) => {
    const target = polygons.find((p) => p.id === id);
    const nextPolygons = polygons.filter((p) => p.id !== id);
    const nextMode: 'polygon' | 'radius' =
      nextPolygons.length === 0 ? 'radius' : boundaryMode;
    setPolygons(nextPolygons);
    setBoundaryMode(nextMode);
    if (editingPolygonId === id) {
      handleCancelDraft();
    }
    persistOutletBoundaries(
      nextPolygons,
      nextMode,
      radiusKm,
      storeCoords,
      `Deleted boundary "${target?.name || 'Polygon'}".${
        nextPolygons.length === 0 ? ' Reverted store to Circle Radius mode.' : ''
      }`
    );
  };

  const handleFocusPolygon = (poly: DeliveryPolygonZone) => {
    setFitPoints(poly.coordinates);
    setFitTrigger((n) => n + 1);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '');
      const parsed = parseUploadedPolygonFile(content, file.name);
      if (!parsed.success || parsed.polygons.length === 0) {
        showToast('error', parsed.error || 'Could not parse polygon boundaries from file.');
        return;
      }

      const importedZones: DeliveryPolygonZone[] = parsed.polygons.map((item, idx) => ({
        id: `poly_imp_${Date.now()}_${idx}`,
        name: item.name,
        coordinates: item.coordinates,
        color: POLYGON_COLORS[(polygons.length + idx) % POLYGON_COLORS.length].hex,
        isActive: true,
        source: item.source,
        createdAt: new Date().toISOString(),
      }));

      const nextPolygons = [...polygons, ...importedZones];
      setPolygons(nextPolygons);
      setBoundaryMode('polygon');
      setInteractionMode('view');
      setEditingPolygonId(null);
      setDraftPoints([]);

      const allImportedCoords = importedZones.flatMap((z) => z.coordinates);
      setFitPoints(allImportedCoords);
      setFitTrigger((n) => n + 1);

      persistOutletBoundaries(
        nextPolygons,
        'polygon',
        radiusKm,
        storeCoords,
        `Uploaded ${importedZones.length} polygon ${
          importedZones.length === 1 ? 'boundary' : 'boundaries'
        } from "${file.name}" — Now active on Checkout!`
      );
    };
    reader.onerror = () => {
      showToast('error', 'Failed to read uploaded file.');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleImportPastedData = () => {
    const parsed = parseUploadedPolygonFile(pasteInput, 'pasted.geojson');
    if (!parsed.success || parsed.polygons.length === 0) {
      showToast('error', parsed.error || 'Invalid GeoJSON, KML, or coordinate array.');
      return;
    }

    const importedZones: DeliveryPolygonZone[] = parsed.polygons.map((item, idx) => ({
      id: `poly_paste_${Date.now()}_${idx}`,
      name: item.name,
      coordinates: item.coordinates,
      color: POLYGON_COLORS[(polygons.length + idx) % POLYGON_COLORS.length].hex,
      isActive: true,
      source: item.source,
      createdAt: new Date().toISOString(),
    }));

    const nextPolygons = [...polygons, ...importedZones];
    setPolygons(nextPolygons);
    setBoundaryMode('polygon');
    setShowPastePanel(false);
    setPasteInput('');

    const allImportedCoords = importedZones.flatMap((z) => z.coordinates);
    setFitPoints(allImportedCoords);
    setFitTrigger((n) => n + 1);

    persistOutletBoundaries(
      nextPolygons,
      'polygon',
      radiusKm,
      storeCoords,
      `Imported ${importedZones.length} polygon ${
        importedZones.length === 1 ? 'boundary' : 'boundaries'
      } — Live on Checkout!`
    );
  };

  const handleExportGeoJson = () => {
    if (polygons.length === 0) {
      showToast('error', 'No saved polygon boundaries to export for this store.');
      return;
    }
    const geoJson = exportPolygonsToGeoJson(currentOutlet?.name || 'Store', polygons);
    const blob = new Blob([geoJson], { type: 'application/geo+json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${(currentOutlet?.code || 'store').toLowerCase()}-delivery-boundaries.geojson`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('success', `Exported ${polygons.length} polygon boundary zone(s) as GeoJSON.`);
  };

  const handleSaveRadius = (applyToAll = false) => {
    const clampedRadius = Math.max(1, Math.min(50, Math.round(radiusKm)));
    if (applyToAll) {
      outlets.forEach((o) => {
        updateOutlet({
          ...o,
          deliveryRadiusKm: clampedRadius,
          deliveryBoundaryMode: boundaryMode,
          deliveryPolygons: boundaryMode === 'polygon' ? polygons : o.deliveryPolygons,
        });
      });
      showToast(
        'success',
        boundaryMode === 'polygon'
          ? `Applied ${polygons.length} polygon boundary zone(s) to all ${outlets.length} stores.`
          : `Applied ${clampedRadius} km delivery radius to all ${outlets.length} stores.`
      );
    } else {
      persistOutletBoundaries(
        polygons,
        boundaryMode,
        clampedRadius,
        storeCoords,
        boundaryMode === 'polygon'
          ? `Saved ${polygons.length} polygon boundary zone(s) for ${currentOutlet?.name}.`
          : `Saved ${clampedRadius} km delivery radius for ${currentOutlet?.name}.`
      );
    }
  };

  const handleMapClick = (e: MapMouseEvent) => {
    const latLng = e.detail.latLng;
    if (!latLng) return;
    const clicked: Coordinates = {
      lat: Number(latLng.lat.toFixed(6)),
      lng: Number(latLng.lng.toFixed(6)),
    };

    if (interactionMode === 'draw' || interactionMode === 'edit') {
      setDraftPoints((prev) => [...prev, clicked]);
      return;
    }

    if (boundaryMode === 'radius') {
      setStoreCoords(clicked);
    }
  };

  const activePolygonCount = polygons.filter((p) => p.isActive !== false).length;
  const totalPolygonAreaSqKm = polygons
    .filter((p) => p.isActive !== false)
    .reduce((sum, p) => sum + calculatePolygonAreaSqKm(p.coordinates), 0);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
      {/* Hidden File Input for GeoJSON / KML Upload */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".geojson,.json,.kml,application/geo+json,application/json,application/vnd.google-earth.kml+xml"
        onChange={handleFileUpload}
        className="hidden"
      />

      {/* Top Header */}
      <div className="p-4 sm:p-5 border-b border-slate-200 bg-slate-50/70 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="p-2.5 bg-blue-600 text-white rounded-xl shadow-xs shrink-0">
              <Shapes className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm sm:text-base font-bold text-slate-900">
                  Admin Polygon Delivery Boundaries & Geofence Map
                </h3>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-800 border border-indigo-200">
                  <ShieldCheck className="w-3 h-3" />
                  Super Admin Only
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Create, edit, or upload polygon map boundaries (GeoJSON / KML). Customers can place delivery orders strictly inside these boundaries.
              </p>
            </div>
          </div>

          {/* Store Selector */}
          <div className="flex flex-wrap items-center gap-2">
            {outlets.length > 0 && (
              <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 shadow-2xs">
                <Building2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <select
                  value={currentOutlet?.id || ''}
                  onChange={(e) => setTargetOutletId(e.target.value)}
                  className="text-xs font-semibold text-slate-800 bg-transparent focus:outline-none cursor-pointer pr-1"
                >
                  {outlets.map((o) => {
                    const pCount = (o.deliveryPolygons || []).filter((p) => p.isActive !== false).length;
                    return (
                      <option key={o.id} value={o.id}>
                        {o.name} ({pCount > 0 && o.deliveryBoundaryMode !== 'radius' ? `${pCount} Polygon${pCount > 1 ? 's' : ''}` : `${o.deliveryRadiusKm} km`})
                      </option>
                    );
                  })}
                </select>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                setFitPoints(null);
                setFitTrigger((n) => n + 1);
              }}
              className="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Navigation className="w-3.5 h-3.5 text-blue-600" />
              <span>Center Store</span>
            </button>
          </div>
        </div>

        {/* Boundary Mode Selector & Primary Actions */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-3 border-t border-slate-200/80">
          {/* Mode Tabs */}
          <div className="inline-flex items-center p-1 bg-slate-200/70 rounded-xl w-fit">
            <button
              type="button"
              onClick={() => handleBoundaryModeSwitch('polygon')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                boundaryMode === 'polygon'
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Shapes className="w-3.5 h-3.5" />
              <span>Polygon Boundaries ({activePolygonCount})</span>
            </button>
            <button
              type="button"
              onClick={() => handleBoundaryModeSwitch('radius')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                boundaryMode === 'radius'
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Target className="w-3.5 h-3.5" />
              <span>Circle Radius ({radiusKm} km)</span>
            </button>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleStartCreatePolygon}
              className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Polygon</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload Map (GeoJSON / KML)</span>
            </button>

            <button
              type="button"
              onClick={() => setShowPastePanel((v) => !v)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer border transition ${
                showPastePanel
                  ? 'bg-indigo-50 border-indigo-300 text-indigo-800'
                  : 'bg-white hover:bg-slate-100 border-slate-200 text-slate-700'
              }`}
            >
              <FileCode2 className="w-3.5 h-3.5 text-indigo-600" />
              <span>Paste GeoJSON</span>
            </button>

            {polygons.length > 0 && (
              <button
                type="button"
                onClick={handleExportGeoJson}
                className="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-slate-600" />
                <span>Export GeoJSON</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => handleSaveRadius(true)}
              className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              title="Apply current boundary configuration to all stores"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              <span>Apply to All Stores</span>
            </button>
          </div>
        </div>
      </div>

      {/* Status Toast */}
      {statusMessage && (
        <div
          className={`px-4 py-2.5 text-xs font-semibold flex items-center justify-between gap-2 border-b ${
            statusMessage.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : statusMessage.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-blue-50 border-blue-200 text-blue-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {statusMessage.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : statusMessage.type === 'error' ? (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            ) : (
              <Sparkles className="w-4 h-4 text-blue-600 shrink-0" />
            )}
            <span>{statusMessage.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="text-slate-500 hover:text-slate-800 p-0.5 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Paste GeoJSON / KML Panel */}
      {showPastePanel && (
        <div className="p-4 bg-indigo-50/60 border-b border-indigo-200 space-y-2.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-indigo-950">
              Paste GeoJSON, KML XML, or Coordinate Array ({'[{"lat": 19.42, "lng": 72.82}, ...]'})
            </label>
            <button
              type="button"
              onClick={() => setShowPastePanel(false)}
              className="text-indigo-700 hover:text-indigo-950 p-1 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <textarea
            value={pasteInput}
            onChange={(e) => setPasteInput(e.target.value)}
            rows={4}
            placeholder='{"type":"Feature","properties":{"name":"Nalasopara Core"},"geometry":{"type":"Polygon","coordinates":[[[72.80,19.40],[72.85,19.40],[72.85,19.44],[72.80,19.44],[72.80,19.40]]]}}'
            className="w-full px-3 py-2 text-xs font-mono bg-white border border-indigo-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-indigo-800">
              Supports RFC 7946 GeoJSON (Polygon, MultiPolygon, FeatureCollection) and Google Earth KML.
            </span>
            <button
              type="button"
              onClick={handleImportPastedData}
              disabled={!pasteInput.trim()}
              className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
            >
              Import Polygon Boundary
            </button>
          </div>
        </div>
      )}

      {/* Active Draw / Edit Toolbar */}
      {interactionMode !== 'view' && (
        <div className="p-3.5 bg-blue-50/90 border-b border-blue-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="px-2.5 py-1 rounded-lg bg-blue-600 text-white text-[11px] font-bold uppercase tracking-wide">
              {interactionMode === 'draw' ? 'Drawing New Polygon' : 'Editing Polygon'}
            </span>

            <input
              type="text"
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              placeholder="Boundary zone name..."
              className="px-2.5 py-1.5 text-xs font-semibold bg-white border border-blue-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 w-48"
            />

            {/* Color Swatches */}
            <div className="flex items-center gap-1.5 bg-white px-2 py-1 rounded-lg border border-blue-200">
              {POLYGON_COLORS.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  onClick={() => setDraftColor(c.hex)}
                  title={c.label}
                  className={`w-4 h-4 rounded-full cursor-pointer transition-transform ${
                    draftColor === c.hex ? 'ring-2 ring-offset-1 ring-slate-900 scale-110' : 'opacity-75 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: c.hex }}
                />
              ))}
            </div>

            <span className="text-xs font-semibold text-blue-900">
              {draftPoints.length} point{draftPoints.length === 1 ? '' : 's'}
              {draftPoints.length >= 3 && (
                <span className="text-blue-700 font-mono ml-1.5">
                  (~{calculatePolygonAreaSqKm(draftPoints)} km²)
                </span>
              )}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowVertexList((v) => !v)}
              className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-blue-100 text-blue-800 border border-blue-200 text-xs font-semibold cursor-pointer"
            >
              {showVertexList ? 'Hide Points' : `Points (${draftPoints.length})`}
            </button>

            <button
              type="button"
              disabled={draftPoints.length === 0}
              onClick={() => setDraftPoints((prev) => prev.slice(0, -1))}
              className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 disabled:opacity-40 text-slate-700 border border-slate-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>Undo Point</span>
            </button>

            <button
              type="button"
              disabled={draftPoints.length < 3}
              onClick={handleSavePolygonDraft}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save Polygon</span>
            </button>

            <button
              type="button"
              onClick={handleCancelDraft}
              className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Optional Vertex Coordinate Inspector during Draw/Edit */}
      {interactionMode !== 'view' && showVertexList && (
        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 max-h-44 overflow-y-auto">
          {draftPoints.length === 0 ? (
            <p className="text-xs text-slate-500">
              Click anywhere on the map below to place your first boundary corner point.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {draftPoints.map((pt, idx) => (
                <div
                  key={`${idx}-${pt.lat}-${pt.lng}`}
                  className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-[11px]"
                >
                  <span className="font-mono text-slate-700">
                    <strong className="text-blue-700 mr-1.5">#{idx + 1}</strong>
                    {pt.lat.toFixed(5)}, {pt.lng.toFixed(5)}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setDraftPoints((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="text-rose-500 hover:text-rose-700 p-0.5 cursor-pointer"
                    title="Remove vertex"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Interactive Google Map Canvas */}
      <div
        className={`relative w-full ${interactionMode !== 'view' ? 'cursor-crosshair' : ''}`}
        style={{ height }}
      >
        <Map
          defaultCenter={storeCoords}
          defaultZoom={radiusKm <= 5 ? 13 : radiusKm <= 15 ? 12 : 11}
          mapId="DEMO_MAP_ID"
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio', 'gmp_git_agentskills_v1']}
          gestureHandling="greedy"
          disableDefaultUI={false}
          mapTypeControl={true}
          fullscreenControl={true}
          onClick={handleMapClick}
          className="w-full h-full"
        >
          <MapViewportController
            center={storeCoords}
            fitPoints={fitPoints}
            fitTrigger={fitTrigger}
          />

          {/* Render Circle Radius when in Radius Mode */}
          {boundaryMode === 'radius' && (
            <GoogleMapCircle
              center={storeCoords}
              radiusMeters={radiusKm * 1000}
              editable={true}
              onRadiusChange={(newMeters) => {
                const km = Math.max(1, Math.min(50, Math.round(newMeters / 1000)));
                setRadiusKm(km);
              }}
              onCenterChange={(newCoords) => {
                setStoreCoords(newCoords);
              }}
            />
          )}

          {/* Render Saved Polygons */}
          {polygons.map((poly) => {
            if (interactionMode === 'edit' && poly.id === editingPolygonId) {
              return null; // Rendered as editable draft below
            }
            const isDimmed = boundaryMode === 'radius' || !poly.isActive;
            return (
              <GoogleMapPolygon
                key={poly.id}
                paths={poly.coordinates}
                color={poly.color || '#2563eb'}
                fillOpacity={isDimmed ? 0.06 : 0.22}
                strokeWeight={isDimmed ? 1.5 : 2.5}
                editable={false}
                clickable={interactionMode === 'view'}
                zIndex={poly.isActive ? 12 : 5}
                onClick={() => {
                  if (interactionMode === 'view') {
                    handleStartEditPolygon(poly);
                  }
                }}
              />
            );
          })}

          {/* Render Polygon Centroid Labels in View Mode */}
          {interactionMode === 'view' &&
            boundaryMode === 'polygon' &&
            polygons
              .filter((p) => p.isActive !== false && p.coordinates.length >= 3)
              .map((poly) => {
                const centroid = getPolygonCentroid(poly.coordinates);
                return (
                  <AdvancedMarker
                    key={`label-${poly.id}`}
                    position={centroid}
                    onClick={() => handleStartEditPolygon(poly)}
                  >
                    <div
                      className="px-2 py-0.5 rounded-full text-[10px] font-bold text-white shadow-md border border-white/80 whitespace-nowrap cursor-pointer"
                      style={{ backgroundColor: poly.color || '#2563eb' }}
                    >
                      {poly.name}
                    </div>
                  </AdvancedMarker>
                );
              })}

          {/* Render Active Draft / Edited Polygon */}
          {interactionMode !== 'view' && draftPoints.length >= 3 && (
            <GoogleMapPolygon
              paths={draftPoints}
              color={draftColor}
              fillOpacity={0.28}
              strokeWeight={3}
              editable={true}
              clickable={false}
              zIndex={30}
              onPathChange={(nextCoords) => setDraftPoints(nextCoords)}
            />
          )}

          {/* Render Draft Polyline when 2 points placed */}
          {interactionMode !== 'view' && draftPoints.length === 2 && (
            <GoogleMapDraftPolyline path={draftPoints} color={draftColor} />
          )}

          {/* Render Numbered Draggable Vertex Pins while Drawing */}
          {interactionMode === 'draw' &&
            draftPoints.map((pt, idx) => (
              <AdvancedMarker
                key={`draft-pt-${idx}`}
                position={pt}
                draggable={true}
                onDragEnd={(ev) => {
                  if (!ev.latLng) return;
                  const updated: Coordinates = {
                    lat: Number(ev.latLng.lat().toFixed(6)),
                    lng: Number(ev.latLng.lng().toFixed(6)),
                  };
                  setDraftPoints((prev) =>
                    prev.map((item, i) => (i === idx ? updated : item))
                  );
                }}
              >
                <div
                  className="w-6 h-6 rounded-full text-white text-[10px] font-extrabold flex items-center justify-center shadow-md border-2 border-white cursor-grab"
                  style={{ backgroundColor: draftColor }}
                  title={`Vertex #${idx + 1} (Drag to adjust)`}
                >
                  {idx + 1}
                </div>
              </AdvancedMarker>
            ))}

          {/* Store Location Pin */}
          <AdvancedMarker
            position={storeCoords}
            draggable={boundaryMode === 'radius' && interactionMode === 'view'}
            onDragEnd={(e) => {
              if (e.latLng) {
                setStoreCoords({
                  lat: Number(e.latLng.lat().toFixed(6)),
                  lng: Number(e.latLng.lng().toFixed(6)),
                });
              }
            }}
            title={currentOutlet?.name || 'Store Hub'}
          >
            <div className="flex flex-col items-center">
              <div className="bg-slate-900 text-white px-2.5 py-1 rounded-full shadow-lg border-2 border-white flex items-center gap-1.5 text-[11px] font-bold whitespace-nowrap">
                <Store className="w-3.5 h-3.5 text-emerald-400" />
                <span>{currentOutlet?.name || 'Flagship Store'}</span>
              </div>
              <div className="w-3 h-3 bg-slate-900 rotate-45 -mt-1.5 border-r-2 border-b-2 border-white shadow-md" />
            </div>
          </AdvancedMarker>
        </Map>

        {/* Map Floating Summary Overlay */}
        <div className="absolute bottom-3 left-3 z-10 bg-white/95 backdrop-blur-sm border border-slate-200 rounded-xl p-2.5 shadow-md text-[11px] max-w-[290px]">
          <div className="flex items-center gap-1.5 font-bold text-slate-900">
            <span
              className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                boundaryMode === 'polygon' && activePolygonCount > 0
                  ? 'bg-emerald-600'
                  : 'bg-blue-600'
              }`}
            />
            <span>
              {boundaryMode === 'polygon'
                ? activePolygonCount > 0
                  ? `Polygon Enforcement: ${activePolygonCount} Active (~${totalPolygonAreaSqKm.toFixed(1)} km²)`
                  : 'No Active Polygons Yet (Click Create or Upload)'
                : `Radius Coverage: ~${Math.round(Math.PI * radiusKm * radiusKm)} km² (${radiusKm} km)`}
            </span>
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5 font-mono">
            {interactionMode === 'draw'
              ? 'Tap map to add polygon corners • Drag numbers to adjust'
              : interactionMode === 'edit'
              ? 'Drag white handles on polygon edges or tap map to add point'
              : `Store GPS: ${storeCoords.lat.toFixed(4)}, ${storeCoords.lng.toFixed(4)}`}
          </div>
        </div>
      </div>

      {/* Bottom Controls Section */}
      {boundaryMode === 'polygon' ? (
        <div className="p-4 sm:p-5 bg-slate-50/70 border-t border-slate-200 space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-blue-600" />
                <span>Saved Polygon Boundaries for {currentOutlet?.name} ({polygons.length})</span>
              </h4>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Customers can only place delivery orders inside an active polygon boundary. Click any polygon on the map or use the actions below to edit.
              </p>
            </div>
            <button
              type="button"
              onClick={handleConvertRadiusToPolygon}
              className="px-3 py-1.5 rounded-xl bg-white hover:bg-blue-50 text-blue-700 border border-blue-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0 self-start sm:self-auto"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Generate from {radiusKm} km Radius</span>
            </button>
          </div>

          {polygons.length === 0 ? (
            <div className="bg-white border border-dashed border-slate-300 rounded-xl p-5 text-center space-y-2.5">
              <p className="text-xs font-semibold text-slate-700">
                No polygon delivery boundaries configured for {currentOutlet?.name} yet.
              </p>
              <p className="text-[11px] text-slate-500 max-w-lg mx-auto">
                Click <strong>Create Polygon</strong> to draw boundaries directly on the map, <strong>Upload Map (GeoJSON / KML)</strong> to import an existing boundary file, or convert the store&apos;s {radiusKm} km radius into an editable polygon.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleStartCreatePolygon}
                  className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Draw Polygon on Map</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload GeoJSON / KML</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {polygons.map((poly) => {
                const areaSqKm = calculatePolygonAreaSqKm(poly.coordinates);
                const isBeingEdited = interactionMode === 'edit' && editingPolygonId === poly.id;
                return (
                  <div
                    key={poly.id}
                    className={`p-3.5 rounded-xl border bg-white flex flex-col justify-between gap-2.5 transition ${
                      isBeingEdited
                        ? 'border-blue-500 ring-2 ring-blue-500/20'
                        : poly.isActive
                        ? 'border-slate-200 hover:border-blue-300'
                        : 'border-slate-200 opacity-65'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span
                          className="w-3.5 h-3.5 rounded-md mt-0.5 shrink-0 border border-black/10"
                          style={{ backgroundColor: poly.color || '#2563eb' }}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-bold text-slate-900 truncate">
                              {poly.name}
                            </span>
                            <span
                              className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                                poly.isActive
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {poly.isActive ? 'Enforced' : 'Paused'}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5 font-mono">
                            {poly.coordinates.length} vertices • ~{areaSqKm} km²
                            {poly.source === 'uploaded_geojson' && ' • GeoJSON'}
                            {poly.source === 'uploaded_kml' && ' • KML'}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleTogglePolygonActive(poly.id)}
                        className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer shrink-0"
                        title={poly.isActive ? 'Pause boundary' : 'Activate boundary'}
                      >
                        {poly.isActive ? (
                          <Eye className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <EyeOff className="w-3.5 h-3.5 text-slate-400" />
                        )}
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => handleFocusPolygon(poly)}
                        className="text-[11px] font-semibold text-blue-700 hover:text-blue-900 flex items-center gap-1 cursor-pointer"
                      >
                        <Crosshair className="w-3 h-3" />
                        <span>Focus Map</span>
                      </button>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleStartEditPolygon(poly)}
                          className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePolygon(poly.id)}
                          className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* Circle Radius Controls (1 km – 50 km) */
        <div className="p-4 sm:p-5 bg-slate-50/70 border-t border-slate-200 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
              <Sliders className="w-4 h-4 text-blue-600" />
              <span>Set Store Delivery Radius (1 km – 50 km):</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setRadiusKm((r) => Math.max(1, r - 1))}
                className="w-8 h-8 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 flex items-center justify-center text-slate-700 cursor-pointer"
                title="Decrease radius by 1 km"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <div className="flex items-center gap-1.5 bg-white border border-blue-200 rounded-lg px-3 py-1.5 shadow-2xs">
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={radiusKm}
                  onChange={(e) => {
                    const val = parseInt(e.target.value, 10);
                    if (!Number.isNaN(val)) {
                      setRadiusKm(Math.max(1, Math.min(50, val)));
                    }
                  }}
                  className="w-12 text-center font-mono font-bold text-sm text-blue-700 focus:outline-none"
                />
                <span className="text-xs font-semibold text-blue-700">km</span>
              </div>
              <button
                type="button"
                onClick={() => setRadiusKm((r) => Math.min(50, r + 1))}
                className="w-8 h-8 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 flex items-center justify-center text-slate-700 cursor-pointer"
                title="Increase radius by 1 km"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => handleSaveRadius(false)}
                className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Store Radius ({radiusKm} km)</span>
              </button>

              <button
                type="button"
                onClick={handleConvertRadiusToPolygon}
                className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Shapes className="w-3.5 h-3.5" />
                <span>Convert to Polygon</span>
              </button>
            </div>
          </div>

          <input
            type="range"
            min={1}
            max={50}
            step={1}
            value={radiusKm}
            onChange={(e) => setRadiusKm(Number(e.target.value))}
            className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
          />

          <div className="flex justify-between text-[10px] font-medium text-slate-500">
            <span>1 km (Hyperlocal)</span>
            <span>15 km (City Core)</span>
            <span>30 km (Extended District)</span>
            <span>50 km (Regional)</span>
          </div>
        </div>
      )}
    </div>
  );
};
