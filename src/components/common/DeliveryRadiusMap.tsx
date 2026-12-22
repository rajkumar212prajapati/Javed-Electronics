import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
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
  Search,
  Globe,
  MapPin,
  Square,
  Hexagon,
  Loader2,
  Check,
  XCircle,
  Copy,
  Cloud,
  HardDrive,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import {
  copyStoreDeliveryBoundaryApi,
  deleteStoreDeliveryBoundaryApi,
  saveStoreDeliveryBoundaryApi,
} from '../../services/storeDeliveryBoundaryService';
import { tryUnlockAdminWithActiveSession } from '../../utils/adminServerAuth';
import { ServerAdminSessionUnlockCard } from '../admin/ServerAdminSessionUnlockCard';
import { DeliveryPolygonZone, Outlet } from '../../types';
import {
  DEFAULT_STORE_COORDINATES,
  Coordinates,
  calculatePolygonAreaSqKm,
  getPolygonCentroid,
  createCirclePolygonVertices,
  parseUploadedPolygonFile,
  exportPolygonsToGeoJson,
  isPointInsideDeliveryBoundary,
  findNearestDeliveryLandmark,
} from '../../utils/geoUtils';
import {
  INDIA_CENTER,
  INDIA_QUICK_JUMP_CITIES,
  IndiaGeoPlace,
  searchIndiaDirectoryOffline,
  searchIndiaOsmZeroApi,
  calculatePolygonPerimeterKm,
  createRectanglePolygonVertices,
  createHexagonPolygonVertices,
} from '../../utils/indiaGeoDirectory';
import {
  MapplsMapCanvas,
  MapplsMarkerItem,
  MapplsPolygonItem,
  MapplsPolylineItem,
  MapplsCircleItem,
} from './MapplsMapCanvas';

const POLYGON_COLORS = [
  { label: 'Royal Blue', hex: '#2563eb' },
  { label: 'Emerald', hex: '#059669' },
  { label: 'Violet', hex: '#7c3aed' },
  { label: 'Amber', hex: '#d97706' },
  { label: 'Rose', hex: '#e11d48' },
  { label: 'Teal', hex: '#0d9488' },
];

const escapeHtml = (text: string) =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

interface DeliveryRadiusMapProps {
  selectedOutlet?: Outlet | null;
  height?: string;
}

export const DeliveryRadiusMap: React.FC<DeliveryRadiusMapProps> = ({
  selectedOutlet,
  height = '470px',
}) => {
  const {
    outlets,
    updateOutlet,
    applyStoreDeliveryBoundary,
    boundaryPersistenceMode,
    setBoundaryPersistenceMode,
    activeOutletId,
    currentRole,
  } = useStore();
  const isSuperAdmin = currentRole === 'super_admin';

  // Target outlet selection (Super Admin configures a separate independent map for each store)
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

  // Panel visibility state: saved maps sit cleanly under View & Edit buttons until opened
  const [panelMode, setPanelMode] = useState<'summary' | 'view_readonly' | 'edit'>(() => {
    const hasSavedPolys =
      (currentOutlet?.deliveryPolygons || []).length > 0 &&
      currentOutlet?.deliveryBoundaryMode !== 'radius';
    return hasSavedPolys ? 'summary' : 'edit';
  });
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [confirmDeleteAll, setConfirmDeleteAll] = useState<boolean>(false);
  const [copySourceOutletId, setCopySourceOutletId] = useState<string>('');
  const [isCopying, setIsCopying] = useState<boolean>(false);
  const [adminUnlockRequired, setAdminUnlockRequired] = useState<boolean>(false);
  const triedSilentUnlockRef = useRef<boolean>(false);
  const pendingAdminActionRef = useRef<(() => Promise<void>) | null>(null);

  // Interactive Drawing, Editing & Point-in-Polygon Testing State
  const [interactionMode, setInteractionMode] = useState<'view' | 'draw' | 'edit' | 'test_pin'>('view');
  const [editingPolygonId, setEditingPolygonId] = useState<string | null>(null);
  const [draftPoints, setDraftPoints] = useState<Coordinates[]>([]);
  const [draftName, setDraftName] = useState<string>('');
  const [draftColor, setDraftColor] = useState<string>(POLYGON_COLORS[0].hex);

  // Test Pin Simulator State
  const [testPinCoords, setTestPinCoords] = useState<Coordinates | null>(null);
  const [testPinLabel, setTestPinLabel] = useState<string>('');

  // Zero-API India Location / Pincode Search State
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchResults, setSearchResults] = useState<IndiaGeoPlace[]>([]);
  const [isSearchingOsm, setIsSearchingOsm] = useState<boolean>(false);
  const [showSearchDropdown, setShowSearchDropdown] = useState<boolean>(false);
  const [panTarget, setPanTarget] = useState<{
    coords: Coordinates;
    zoom?: number;
    seq: number;
  } | null>(null);
  const [lastFocusedCenter, setLastFocusedCenter] = useState<Coordinates>(initialCoords);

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
    const nextMode =
      currentOutlet.deliveryBoundaryMode || (activeCount > 0 ? 'polygon' : 'radius');

    setStoreCoords(coords);
    setLastFocusedCenter(coords);
    setRadiusKm(rad);
    setPolygons(outletPolygons);
    setBoundaryMode(nextMode);
    setPanelMode(outletPolygons.length > 0 && nextMode === 'polygon' ? 'summary' : 'edit');
    setInteractionMode('view');
    setEditingPolygonId(null);
    setDraftPoints([]);
    setTestPinCoords(null);
    setShowVertexList(false);
    setConfirmDeleteAll(false);
    setCopySourceOutletId('');

    if (outletPolygons.length > 0) {
      const allPts = outletPolygons.flatMap((p) => p.coordinates);
      setFitPoints(allPts.length >= 2 ? allPts : null);
    } else {
      setFitPoints(null);
    }
    setFitTrigger((n) => n + 1);
  }, [currentOutlet?.id]);

  // Keep current store synced when durable boundaries finish loading from server after mount
  const outletPolygonsKey = JSON.stringify(currentOutlet?.deliveryPolygons || []);
  useEffect(() => {
    if (!currentOutlet) return;
    if (interactionMode === 'draw' || interactionMode === 'edit' || isSaving || isCopying) return;
    const outletPolygons = currentOutlet.deliveryPolygons || [];
    const activeCount = outletPolygons.filter((p) => p.isActive !== false).length;
    const nextMode =
      currentOutlet.deliveryBoundaryMode || (activeCount > 0 ? 'polygon' : 'radius');
    setPolygons(outletPolygons);
    setBoundaryMode(nextMode);
    if (currentOutlet.deliveryRadiusKm && currentOutlet.deliveryRadiusKm >= 1) {
      setRadiusKm(currentOutlet.deliveryRadiusKm);
    }
    if (currentOutlet.coordinates) {
      setStoreCoords(currentOutlet.coordinates);
    }
    if (outletPolygons.length > 0) {
      const allPts = outletPolygons.flatMap((p) => p.coordinates);
      setFitPoints(allPts.length >= 2 ? allPts : null);
      setFitTrigger((n) => n + 1);
    }
  }, [outletPolygonsKey, currentOutlet?.deliveryBoundaryMode]);

  // Instant offline search when typing an Indian city, locality, pincode, or lat,lng
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setSearchResults([]);
      return;
    }
    const localMatches = searchIndiaDirectoryOffline(trimmed, 8);
    setSearchResults(localMatches);
  }, [searchQuery]);

  // Evaluate test pin against current active polygons / radius
  const testPinEvaluation = useMemo(() => {
    if (!testPinCoords) return null;
    const result = isPointInsideDeliveryBoundary(testPinCoords, {
      name: currentOutlet?.name,
      coordinates: storeCoords,
      deliveryRadiusKm: radiusKm,
      deliveryBoundaryMode: boundaryMode,
      deliveryPolygons: polygons,
    });
    const nearest = findNearestDeliveryLandmark(testPinCoords);
    return { ...result, nearest };
  }, [testPinCoords, currentOutlet?.name, storeCoords, radiusKm, boundaryMode, polygons]);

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

  const panMapTo = (coords: Coordinates, zoom = 13) => {
    setLastFocusedCenter(coords);
    setPanTarget((prev) => ({
      coords,
      zoom,
      seq: (prev?.seq || 0) + 1,
    }));
  };

  const handleSelectSearchPlace = (place: IndiaGeoPlace) => {
    const coords = { lat: place.lat, lng: place.lng };
    panMapTo(coords, place.zoom);
    setSearchQuery(`${place.name}${place.pincode ? ` (${place.pincode})` : ''}`);
    setShowSearchDropdown(false);

    if (interactionMode === 'test_pin') {
      setTestPinCoords(coords);
      setTestPinLabel(
        `${place.name}${place.city && place.city !== place.name ? `, ${place.city}` : ''}`
      );
    } else {
      showToast(
        'info',
        `Jumped to ${place.name}, ${place.state}${place.pincode ? ` — PIN ${place.pincode}` : ''}.`
      );
    }
  };

  const handleSearchOsmLive = async () => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) return;
    setIsSearchingOsm(true);
    setShowSearchDropdown(true);
    const localMatches = searchIndiaDirectoryOffline(trimmed, 6);
    const osmMatches = await searchIndiaOsmZeroApi(trimmed);
    setIsSearchingOsm(false);

    if (osmMatches.length > 0) {
      // Merge unique results (local instant matches first, then OSM India hits)
      const combined: IndiaGeoPlace[] = [...localMatches];
      for (const item of osmMatches) {
        const duplicate = combined.some(
          (c) => Math.abs(c.lat - item.lat) < 0.004 && Math.abs(c.lng - item.lng) < 0.004
        );
        if (!duplicate) combined.push(item);
      }
      setSearchResults(combined.slice(0, 10));
    } else if (localMatches.length === 0) {
      showToast(
        'error',
        `No India location found for "${trimmed}". Try a city name, 6-digit PIN code, or "lat, lng" coordinates.`
      );
    }
  };

  const otherStoresWithMaps = useMemo(
    () =>
      outlets.filter(
        (o) =>
          o.id !== currentOutlet?.id &&
          Array.isArray(o.deliveryPolygons) &&
          o.deliveryPolygons.length > 0
      ),
    [outlets, currentOutlet?.id]
  );

  const ensureServerAdminUnlock = async (retryFn: () => Promise<void>): Promise<boolean> => {
    if (!triedSilentUnlockRef.current) {
      triedSilentUnlockRef.current = true;
      const unlocked = await tryUnlockAdminWithActiveSession();
      if (unlocked.ok) {
        setAdminUnlockRequired(false);
        pendingAdminActionRef.current = null;
        return true;
      }
    }
    pendingAdminActionRef.current = retryFn;
    setAdminUnlockRequired(true);
    return false;
  };

  const persistOutletBoundaries = async (
    nextPolygons: DeliveryPolygonZone[],
    nextMode: 'polygon' | 'radius',
    nextRadius = radiusKm,
    nextCoords = storeCoords,
    toastText?: string,
    collapseAfterSave = false,
    isRetry = false,
    onSaved?: () => void
  ): Promise<boolean> => {
    if (!currentOutlet) return false;
    const clampedRadius = Math.max(1, Math.min(50, Math.round(nextRadius)));
    setIsSaving(true);
    let serverSaved = false;
    let serverErrorMsg: string | null = null;

    try {
      const serverRes = await saveStoreDeliveryBoundaryApi(currentOutlet.id, {
        deliveryBoundaryMode: nextMode,
        deliveryRadiusKm: clampedRadius,
        coordinates: nextCoords,
        deliveryPolygons: nextPolygons,
      });
      serverSaved = true;
      setAdminUnlockRequired(false);
      pendingAdminActionRef.current = null;
      triedSilentUnlockRef.current = false;
      setBoundaryPersistenceMode(serverRes.persistenceMode);
      applyStoreDeliveryBoundary(serverRes.boundary);
    } catch (err: any) {
      const status = Number(err?.status || 0);
      serverErrorMsg = err?.message || 'Server save failed.';
      // Hard validation / auth rejection should surface clearly instead of lying
      if (status === 401 || status === 403) {
        if (!isRetry) {
          const recovered = await ensureServerAdminUnlock(async () => {
            await persistOutletBoundaries(
              nextPolygons,
              nextMode,
              nextRadius,
              nextCoords,
              toastText,
              collapseAfterSave,
              true,
              onSaved
            );
          });
          if (recovered) {
            return persistOutletBoundaries(
              nextPolygons,
              nextMode,
              nextRadius,
              nextCoords,
              toastText,
              collapseAfterSave,
              true,
              onSaved
            );
          }
        }
        setIsSaving(false);
        showToast(
          'error',
          'Server Admin verification required to save this map. Unlock using the form below — your drawn boundary is kept intact.'
        );
        return false;
      }
      if (status === 400) {
        setIsSaving(false);
        showToast('error', serverErrorMsg || 'Could not save map.');
        return false;
      }
    }

    // Also update local StoreContext outlet immediately for single-session responsiveness
    const localRes = updateOutlet({
      ...currentOutlet,
      coordinates: nextCoords,
      deliveryRadiusKm: clampedRadius,
      deliveryBoundaryMode: nextMode,
      deliveryPolygons: nextPolygons,
    });
    setIsSaving(false);

    if (!serverSaved && !localRes.success) {
      showToast('error', localRes.message || serverErrorMsg || 'Could not save polygon map.');
      return false;
    }

    if (collapseAfterSave && nextPolygons.length > 0 && nextMode === 'polygon') {
      setPanelMode('summary');
    }

    onSaved?.();

    if (toastText) {
      showToast(
        'success',
        serverSaved
          ? toastText
          : `${toastText} (Saved locally — server sync pending.)`
      );
    }
    return true;
  };

  const handleCopyFromAnotherStore = async (isRetry = false) => {
    if (!currentOutlet || !copySourceOutletId) return;
    const sourceStore = outlets.find((o) => o.id === copySourceOutletId);
    if (!sourceStore || !Array.isArray(sourceStore.deliveryPolygons) || sourceStore.deliveryPolygons.length === 0) {
      showToast('error', 'Selected store does not have any saved polygon map to copy.');
      return;
    }

    setIsCopying(true);
    try {
      const res = await copyStoreDeliveryBoundaryApi(currentOutlet.id, {
        sourceOutletId: sourceStore.id,
        sourcePolygonsFallback: sourceStore.deliveryPolygons,
        sourceRadiusFallback: sourceStore.deliveryRadiusKm,
      });
      setAdminUnlockRequired(false);
      pendingAdminActionRef.current = null;
      triedSilentUnlockRef.current = false;
      setBoundaryPersistenceMode(res.persistenceMode);
      applyStoreDeliveryBoundary(res.boundary);
      setPolygons(res.boundary.deliveryPolygons);
      setBoundaryMode('polygon');
      setRadiusKm(res.boundary.deliveryRadiusKm);
      setPanelMode('summary');
      setCopySourceOutletId('');
      setInteractionMode('view');
      const allPts = res.boundary.deliveryPolygons.flatMap((p) => p.coordinates);
      if (allPts.length >= 2) {
        setFitPoints(allPts);
        setFitTrigger((n) => n + 1);
      }
      showToast(
        'success',
        `Copied ${res.boundary.deliveryPolygons.length} polygon zone(s) from "${sourceStore.name}" into "${currentOutlet.name}".`
      );
    } catch (err: any) {
      const status = Number(err?.status || 0);
      if ((status === 401 || status === 403) && !isRetry) {
        const recovered = await ensureServerAdminUnlock(async () => {
          await handleCopyFromAnotherStore(true);
        });
        if (recovered) {
          await handleCopyFromAnotherStore(true);
          return;
        }
        showToast('error', 'Unlock Server Admin session below to copy this store map.');
      } else {
        showToast('error', err?.message || 'Could not copy map from the selected store.');
      }
    } finally {
      setIsCopying(false);
    }
  };

  const handleDeleteEntireStoreMap = async (isRetry = false) => {
    if (!currentOutlet) return;
    setIsSaving(true);
    try {
      const res = await deleteStoreDeliveryBoundaryApi(currentOutlet.id);
      setAdminUnlockRequired(false);
      pendingAdminActionRef.current = null;
      triedSilentUnlockRef.current = false;
      setBoundaryPersistenceMode(res.persistenceMode);
      applyStoreDeliveryBoundary(res.boundary);
      setPolygons([]);
      setBoundaryMode('radius');
      setPanelMode('edit');
      setInteractionMode('view');
      setEditingPolygonId(null);
      setDraftPoints([]);
      setConfirmDeleteAll(false);
      showToast(
        'success',
        `Deleted saved polygon map for "${currentOutlet.name}". Store reverted to ${radiusKm} km radius mode.`
      );
    } catch (err: any) {
      const status = Number(err?.status || 0);
      if ((status === 401 || status === 403) && !isRetry) {
        const recovered = await ensureServerAdminUnlock(async () => {
          await handleDeleteEntireStoreMap(true);
        });
        if (recovered) {
          await handleDeleteEntireStoreMap(true);
          return;
        }
        showToast('error', 'Unlock Server Admin session below to delete this store map.');
      } else {
        showToast('error', err?.message || 'Could not delete saved map.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleBoundaryModeSwitch = (mode: 'polygon' | 'radius') => {
    setBoundaryMode(mode);
    setPanelMode(mode === 'polygon' && polygons.length > 0 ? 'summary' : 'edit');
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
    setPanelMode('edit');
    setInteractionMode('draw');
    setEditingPolygonId(null);
    setDraftPoints([]);
    setDraftName(`India Delivery Zone ${polygons.length + 1}`);
    setDraftColor(POLYGON_COLORS[polygons.length % POLYGON_COLORS.length].hex);
    showToast(
      'info',
      'Draw Mode Active: Click/tap corners on the India map (min 3 points). Drag numbered corners or right-click a corner to remove it.'
    );
  };

  const handleApplyStarterShape = (shape: 'box' | 'hexagon') => {
    const anchor = lastFocusedCenter || storeCoords;
    const pts =
      shape === 'box'
        ? createRectanglePolygonVertices(anchor, Math.min(radiusKm * 0.45, 5), Math.min(radiusKm * 0.35, 4))
        : createHexagonPolygonVertices(anchor, Math.min(radiusKm * 0.5, 6));

    setBoundaryMode('polygon');
    setPanelMode('edit');
    if (interactionMode !== 'draw' && interactionMode !== 'edit') {
      setInteractionMode('draw');
      setEditingPolygonId(null);
      setDraftName(`${shape === 'box' ? 'Ward Box' : 'Hex Zone'} ${polygons.length + 1}`);
      setDraftColor(POLYGON_COLORS[polygons.length % POLYGON_COLORS.length].hex);
    }
    setDraftPoints(pts);
    setFitPoints(pts);
    setFitTrigger((n) => n + 1);
    showToast(
      'info',
      `Placed editable ${shape === 'box' ? '4-point Box' : '6-point Hexagon'} polygon. Drag corners or click Save Polygon.`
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
    setPanelMode('edit');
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
      `Converted ${radiusKm} km radius into an editable 12-point polygon boundary. Drag corners or click "+" midpoints to refine!`
    );
  };

  const handleStartEditPolygon = (poly: DeliveryPolygonZone) => {
    setBoundaryMode('polygon');
    setPanelMode('edit');
    setInteractionMode('edit');
    setEditingPolygonId(poly.id);
    setDraftPoints(poly.coordinates);
    setDraftName(poly.name);
    setDraftColor(poly.color || POLYGON_COLORS[0].hex);
    setFitPoints(poly.coordinates);
    setFitTrigger((n) => n + 1);
    showToast(
      'info',
      `Editing "${poly.name}": Drag numbered corners, click "+" midpoints to insert vertices, or right-click a corner to remove it.`
    );
  };

  const handleToggleTestPinMode = () => {
    if (interactionMode === 'test_pin') {
      setInteractionMode('view');
      setTestPinCoords(null);
      setTestPinLabel('');
      return;
    }
    setPanelMode('edit');
    setInteractionMode('test_pin');
    setEditingPolygonId(null);
    setDraftPoints([]);
    showToast(
      'info',
      'Test Pin Mode Active: Click anywhere on the India map (or search a city/PIN above) to test Inside vs Outside Polygon delivery.'
    );
  };

  const handleSavePolygonDraft = async () => {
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

    await persistOutletBoundaries(
      nextPolygons,
      'polygon',
      radiusKm,
      storeCoords,
      `Saved polygon map "${cleanName}" (${draftPoints.length} vertices, ~${calculatePolygonAreaSqKm(
        draftPoints
      )} km²) for ${currentOutlet?.name}.`,
      true,
      false,
      () => {
        setPolygons(nextPolygons);
        setBoundaryMode('polygon');
        setInteractionMode('view');
        setEditingPolygonId(null);
        setDraftPoints([]);
        setShowVertexList(false);
      }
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
    if (nextPolygons.length === 0) {
      setPanelMode('edit');
    }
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
        } from "${file.name}" for ${currentOutlet?.name}.`,
        true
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
      } for ${currentOutlet?.name}.`,
      true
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
    link.download = `${(currentOutlet?.code || 'store').toLowerCase()}-india-polygons.geojson`;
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

  const handleMapClick = (clicked: Coordinates) => {
    if (interactionMode === 'test_pin') {
      setTestPinCoords(clicked);
      setTestPinLabel('');
      return;
    }

    if (interactionMode === 'draw' || interactionMode === 'edit') {
      setDraftPoints((prev) => [...prev, clicked]);
      return;
    }

    if (boundaryMode === 'radius') {
      setStoreCoords(clicked);
    }
  };

  const isDrawingOrEditing = interactionMode === 'draw' || interactionMode === 'edit';

  // Build declarative overlays for Zero-API India Map Canvas
  const mapCircles: MapplsCircleItem[] =
    boundaryMode === 'radius'
      ? [
          {
            id: 'store-radius-circle',
            center: storeCoords,
            radiusMeters: radiusKm * 1000,
            color: '#2563eb',
            fillOpacity: 0.14,
            strokeWeight: 2,
          },
        ]
      : [];

  const mapPolygons: MapplsPolygonItem[] = [
    ...polygons
      .filter((poly) => !(interactionMode === 'edit' && poly.id === editingPolygonId))
      .map((poly) => {
        const isDimmed = boundaryMode === 'radius' || !poly.isActive;
        return {
          id: poly.id,
          paths: poly.coordinates,
          color: poly.color || '#2563eb',
          fillOpacity: isDimmed ? 0.06 : 0.24,
          strokeWeight: isDimmed ? 1.5 : 2.5,
          clickable: panelMode === 'edit' && (interactionMode === 'view' || interactionMode === 'test_pin'),
          onClick: (clickedCoord: Coordinates) => {
            if (panelMode !== 'edit') return;
            if (interactionMode === 'test_pin') {
              setTestPinCoords(clickedCoord);
              setTestPinLabel('');
            } else if (interactionMode === 'view') {
              handleStartEditPolygon(poly);
            }
          },
        };
      }),
    ...(isDrawingOrEditing && draftPoints.length >= 3
      ? [
          {
            id: 'active-draft-polygon',
            paths: draftPoints,
            color: draftColor,
            fillOpacity: 0.28,
            strokeWeight: 3,
            clickable: false,
          },
        ]
      : []),
  ];

  const mapPolylines: MapplsPolylineItem[] =
    isDrawingOrEditing && draftPoints.length === 2
      ? [
          {
            id: 'draft-line',
            path: draftPoints,
            color: draftColor,
            opacity: 0.9,
            weight: 3,
          },
        ]
      : [];

  const mapMarkers: MapplsMarkerItem[] = [];

  // Store center pin
  mapMarkers.push({
    id: 'store-center-pin',
    position: storeCoords,
    anchor: 'bottom',
    zIndexOffset: 200,
    draggable: boundaryMode === 'radius' && interactionMode === 'view',
    title: currentOutlet?.name || 'Store Hub',
    onDragEnd: (nextCoords) => setStoreCoords(nextCoords),
    html: `<div style="display:flex;flex-direction:column;align-items:center;">
      <div style="background:#0f172a;color:#fff;padding:4px 10px;border-radius:9999px;font-size:11px;font-weight:700;border:2px solid #fff;box-shadow:0 4px 12px rgba(0,0,0,0.25);white-space:nowrap;display:flex;align-items:center;gap:5px;">
        <span style="width:7px;height:7px;border-radius:9999px;background:#34d399;display:inline-block;"></span>
        <span>${escapeHtml(currentOutlet?.name || 'Flagship Store')}</span>
      </div>
      <div style="width:10px;height:10px;background:#0f172a;transform:rotate(45deg);margin-top:-5px;border-right:2px solid #fff;border-bottom:2px solid #fff;"></div>
    </div>`,
  });

  // Test Pin marker (draggable!)
  if (testPinCoords && testPinEvaluation) {
    const pinBg = testPinEvaluation.allowed ? '#059669' : '#e11d48';
    const pinText = testPinEvaluation.allowed ? 'DELIVERABLE' : 'OUTSIDE ZONE';
    mapMarkers.push({
      id: 'test-customer-pin',
      position: testPinCoords,
      anchor: 'bottom',
      draggable: true,
      zIndexOffset: 650,
      title: 'Drag to test another delivery location',
      onDragEnd: (moved) => {
        setTestPinCoords(moved);
        setTestPinLabel('');
      },
      html: `<div style="display:flex;flex-direction:column;align-items:center;">
        <div style="background:${pinBg};color:#fff;padding:4px 10px;border-radius:9999px;font-size:10px;font-weight:800;border:2px solid #fff;box-shadow:0 4px 14px rgba(0,0,0,0.3);white-space:nowrap;">
          ${pinText} · ${testPinEvaluation.distanceKm} km
        </div>
        <div style="width:10px;height:10px;background:${pinBg};transform:rotate(45deg);margin-top:-5px;border-right:2px solid #fff;border-bottom:2px solid #fff;"></div>
      </div>`,
    });
  }

  // Polygon zone centroid labels in view/test_pin mode
  if ((interactionMode === 'view' || interactionMode === 'test_pin') && boundaryMode === 'polygon') {
    polygons
      .filter((p) => p.isActive !== false && p.coordinates.length >= 3)
      .forEach((poly) => {
        const centroid = getPolygonCentroid(poly.coordinates);
        mapMarkers.push({
          id: `label-${poly.id}`,
          position: centroid,
          anchor: 'center',
          zIndexOffset: 100,
          onClick: () => {
            if (panelMode !== 'edit') return;
            if (interactionMode === 'view') {
              handleStartEditPolygon(poly);
            } else {
              setTestPinCoords(centroid);
              setTestPinLabel(poly.name);
            }
          },
          html: `<div style="background:${
            poly.color || '#2563eb'
          };color:#fff;padding:2px 8px;border-radius:9999px;font-size:10px;font-weight:700;border:1.5px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.25);white-space:nowrap;cursor:pointer;">${escapeHtml(
            poly.name
          )}</div>`,
        });
      });
  }

  // Interactive numbered corner vertex handles + edge midpoint "+" handles during draw & edit
  if (isDrawingOrEditing) {
    draftPoints.forEach((pt, idx) => {
      mapMarkers.push({
        id: `vertex-${idx}`,
        position: pt,
        anchor: 'center',
        draggable: true,
        zIndexOffset: 500 + idx,
        title: `Vertex #${idx + 1} (Drag to move · Right-click to remove)`,
        onDragEnd: (updated) => {
          setDraftPoints((prev) => prev.map((item, i) => (i === idx ? updated : item)));
        },
        onRightClick: () => {
          setDraftPoints((prev) => prev.filter((_, i) => i !== idx));
        },
        html: `<div style="width:24px;height:24px;border-radius:9999px;background:${draftColor};color:#fff;font-size:10px;font-weight:800;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.35);cursor:grab;">${
          idx + 1
        }</div>`,
      });
    });

    // Edge midpoint "+" handles to insert new vertices cleanly
    if (draftPoints.length >= 3) {
      draftPoints.forEach((pt, idx) => {
        const nextPt = draftPoints[(idx + 1) % draftPoints.length];
        const mid: Coordinates = {
          lat: Number(((pt.lat + nextPt.lat) / 2).toFixed(6)),
          lng: Number(((pt.lng + nextPt.lng) / 2).toFixed(6)),
        };
        mapMarkers.push({
          id: `midpoint-${idx}`,
          position: mid,
          anchor: 'center',
          zIndexOffset: 400 + idx,
          title: 'Click to insert a new corner here',
          onClick: () => {
            setDraftPoints((prev) => {
              const next = [...prev];
              next.splice(idx + 1, 0, mid);
              return next;
            });
          },
          html: `<div style="width:18px;height:18px;border-radius:9999px;background:#fff;color:${draftColor};font-size:12px;font-weight:800;display:flex;align-items:center;justify-content:center;border:1.5px solid ${draftColor};box-shadow:0 1px 4px rgba(0,0,0,0.25);cursor:pointer;opacity:0.92;">+</div>`,
        });
      });
    }
  }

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
            <div className="p-2.5 bg-emerald-600 text-white rounded-xl shadow-xs shrink-0">
              <Shapes className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm sm:text-base font-bold text-slate-900">
                  India Polygon Delivery Map
                </h3>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                  <Globe className="w-3 h-3" />
                  Zero API Key · All India
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-100 text-indigo-800 border border-indigo-200">
                  <ShieldCheck className="w-3 h-3" />
                  Super Admin Only
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Draw, edit, test, or import GeoJSON / KML polygon boundaries anywhere in India with Streets, Clean Light, and Satellite views — 100% free with no API key required.
              </p>
            </div>
          </div>

          {/* Store Selector & Camera Controls */}
          <div className="flex flex-wrap items-center gap-2">
            {outlets.length > 0 && (
              <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 shadow-2xs">
                <Building2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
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
              onClick={() => panMapTo(storeCoords, radiusKm <= 5 ? 13 : 12)}
              className="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Navigation className="w-3.5 h-3.5 text-blue-600" />
              <span>Center Store</span>
            </button>

            <button
              type="button"
              onClick={() => panMapTo(INDIA_CENTER, 5)}
              className="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              title="Zoom out to full India map"
            >
              <Globe className="w-3.5 h-3.5 text-emerald-600" />
              <span>All India</span>
            </button>
          </div>
        </div>

        {/* Zero-API India City / Pincode / Locality Search + Quick-Jump Bar */}
        <div className="pt-3 border-t border-slate-200/80 space-y-2.5">
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onFocus={() => setShowSearchDropdown(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setShowSearchDropdown(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (searchResults.length > 0) {
                      handleSelectSearchPlace(searchResults[0]);
                    } else {
                      handleSearchOsmLive();
                    }
                  }
                }}
                placeholder="Jump to any Indian city, locality, 6-digit PIN (e.g. 401209, Pune, 110001) or lat, lng..."
                className="w-full pl-9 pr-8 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-900 placeholder:text-slate-400"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSearchResults([]);
                    setShowSearchDropdown(false);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}

              {/* Search Suggestions Dropdown */}
              {showSearchDropdown && searchQuery.trim().length >= 2 && (
                <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-slate-200 rounded-xl shadow-lg z-[500] overflow-hidden max-h-60 overflow-y-auto">
                  {searchResults.length > 0 ? (
                    searchResults.map((place) => (
                      <button
                        key={place.id}
                        type="button"
                        onClick={() => handleSelectSearchPlace(place)}
                        className="w-full px-3 py-2 text-left hover:bg-emerald-50 flex items-center justify-between gap-2 border-b border-slate-100 last:border-b-0 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 truncate">
                            {place.name}
                          </div>
                          <div className="text-[10px] text-slate-500 truncate">
                            {place.city !== place.name ? `${place.city}, ` : ''}
                            {place.state}
                            {place.pincode ? ` · PIN ${place.pincode}` : ''}
                          </div>
                        </div>
                        <span className="text-[10px] font-mono text-slate-400 shrink-0">
                          {place.source === 'osm_nominatim'
                            ? 'OSM India'
                            : place.source === 'coordinates'
                            ? 'GPS'
                            : 'Instant'}
                        </span>
                      </button>
                    ))
                  ) : (
                    <div className="px-3 py-2.5 text-[11px] text-slate-500">
                      No instant local match — click <strong>Search All India</strong> to look up any town, village, or PIN via free OpenStreetMap.
                    </div>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={isSearchingOsm || searchQuery.trim().length < 2}
              onClick={handleSearchOsmLive}
              className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-45 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
            >
              {isSearchingOsm ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Search className="w-3.5 h-3.5 text-emerald-400" />
              )}
              <span>Search All India (Free)</span>
            </button>
          </div>

          {/* Quick-Jump India Cities */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 shrink-0 mr-1">
              Quick Jump:
            </span>
            {INDIA_QUICK_JUMP_CITIES.map((city) => (
              <button
                key={city.label}
                type="button"
                onClick={() => {
                  panMapTo({ lat: city.lat, lng: city.lng }, city.zoom);
                  setShowSearchDropdown(false);
                }}
                className="px-2 py-1 rounded-lg bg-white hover:bg-emerald-50 hover:text-emerald-800 hover:border-emerald-300 border border-slate-200 text-[11px] font-semibold text-slate-700 shrink-0 transition cursor-pointer"
              >
                {city.label}
              </button>
            ))}
          </div>
        </div>

        {/* Boundary Mode Selector & Primary Actions */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-3 border-t border-slate-200/80">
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

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleStartCreatePolygon}
              className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Draw Polygon</span>
            </button>

            <button
              type="button"
              onClick={handleToggleTestPinMode}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer border transition ${
                interactionMode === 'test_pin'
                  ? 'bg-amber-500 border-amber-600 text-white shadow-xs'
                  : 'bg-white hover:bg-amber-50 border-amber-300 text-amber-800'
              }`}
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>{interactionMode === 'test_pin' ? 'Exit Test Pin' : 'Test Inside/Outside'}</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload GeoJSON / KML</span>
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
                <span>Export</span>
              </button>
            )}

            {polygons.length > 0 && panelMode === 'edit' && (
              <button
                type="button"
                disabled={isSaving}
                onClick={() =>
                  void persistOutletBoundaries(
                    polygons,
                    boundaryMode,
                    radiusKm,
                    storeCoords,
                    `Saved ${polygons.length} polygon zone(s) for ${currentOutlet?.name}.`,
                    true
                  )
                }
                className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                {isSaving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                <span>Save &amp; Done</span>
              </button>
            )}
          </div>
        </div>

        {/* Copy Map from Another Store Row */}
        {otherStoresWithMaps.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-200/80">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <Copy className="w-3.5 h-3.5 text-indigo-600" />
              <span>Copy map from another store:</span>
            </div>
            <select
              value={copySourceOutletId}
              onChange={(e) => setCopySourceOutletId(e.target.value)}
              className="text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
            >
              <option value="">Select source store…</option>
              {otherStoresWithMaps.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name} ({(o.deliveryPolygons || []).length} zone{(o.deliveryPolygons || []).length === 1 ? '' : 's'})
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!copySourceOutletId || isCopying}
              onClick={() => void handleCopyFromAnotherStore()}
              className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-45 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              {isCopying ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>Copy to {currentOutlet?.code || 'This Store'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Inline Server Admin Unlock (shown only after a 401/403 save/copy/delete response, keeping draft intact) */}
      {adminUnlockRequired && (
        <div className="p-4 bg-slate-50 border-b border-slate-200">
          <ServerAdminSessionUnlockCard
            skipAutoUnlockOnMount
            title="Unlock Admin Session to Save Store Map"
            description="Your drawn polygon is still on the map. Verify your server admin passcode to save it permanently."
            onUnlocked={() => {
              setAdminUnlockRequired(false);
              triedSilentUnlockRef.current = false;
              const pending = pendingAdminActionRef.current;
              pendingAdminActionRef.current = null;
              if (pending) {
                void pending();
              } else {
                showToast('success', 'Admin session unlocked. You can save your store map now.');
              }
            }}
          />
        </div>
      )}

      {/* Persistence Mode Banner (only warn if ephemeral serverless without Supabase migration) */}
      {boundaryPersistenceMode === 'ephemeral' && (
        <div className="px-4 py-2.5 bg-amber-50 border-b border-amber-200 text-xs text-amber-900 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            Run the Supabase migration <code className="font-mono">20261222020000_store_delivery_boundaries.sql</code> so saved maps persist permanently across serverless refreshes.
          </span>
        </div>
      )}

      {/* Saved Map Summary Card: Shown cleanly after saving under View / Edit / Delete buttons */}
      {boundaryMode === 'polygon' && polygons.length > 0 && panelMode === 'summary' && (
        <div className="p-4 sm:p-5 bg-white space-y-4">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{currentOutlet?.name} — Polygon Map Saved</span>
                </span>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 border border-emerald-200">
                  {activePolygonCount} Active Zone{activePolygonCount === 1 ? '' : 's'} · ~{totalPolygonAreaSqKm.toFixed(1)} km²
                </span>
                {boundaryPersistenceMode && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-600">
                    {boundaryPersistenceMode === 'supabase' ? (
                      <Cloud className="w-3 h-3 text-emerald-600" />
                    ) : (
                      <HardDrive className="w-3 h-3 text-slate-500" />
                    )}
                    <span>
                      {boundaryPersistenceMode === 'supabase'
                        ? 'Synced to Supabase'
                        : boundaryPersistenceMode === 'disk'
                        ? 'Saved on Server'
                        : 'Local Cache'}
                    </span>
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600">
                All storefront products and home services are restricted to customers inside this saved map. Customers outside see &ldquo;We are not available in your area&rdquo;.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setPanelMode('view_readonly');
                  setInteractionMode('view');
                  const allPts = polygons.flatMap((p) => p.coordinates);
                  if (allPts.length >= 2) {
                    setFitPoints(allPts);
                    setFitTrigger((n) => n + 1);
                  }
                }}
                className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5 text-emerald-600" />
                <span>View Map</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPanelMode('edit');
                  setInteractionMode('view');
                }}
                className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Edit Map</span>
              </button>
              {!confirmDeleteAll ? (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteAll(true)}
                  className="px-3.5 py-2 rounded-xl bg-white hover:bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Map</span>
                </button>
              ) : (
                <div className="flex items-center gap-1.5 bg-rose-50 border border-rose-300 rounded-xl px-2.5 py-1.5">
                  <span className="text-[11px] font-semibold text-rose-900">Delete?</span>
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => void handleDeleteEntireStoreMap()}
                    className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer"
                  >
                    Yes
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteAll(false)}
                    className="px-2 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 text-[11px] font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Read-Only Preview Banner */}
      {panelMode === 'view_readonly' && (
        <div className="px-4 py-2.5 bg-slate-900 text-white text-xs flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-medium">
            <Eye className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              Viewing saved map for <strong>{currentOutlet?.name}</strong> (read-only preview)
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPanelMode('edit')}
              className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <Edit3 className="w-3 h-3" />
              <span>Edit Map</span>
            </button>
            <button
              type="button"
              onClick={() => setPanelMode('summary')}
              className="px-3 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold cursor-pointer"
            >
              Close Preview
            </button>
          </div>
        </div>
      )}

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

      {/* Test Pin Live Evaluation Banner */}
      {interactionMode === 'test_pin' && (
        <div
          className={`px-4 py-3 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${
            !testPinEvaluation
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : testPinEvaluation.allowed
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          {!testPinEvaluation ? (
            <div className="flex items-center gap-2 font-semibold">
              <MapPin className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                Click anywhere on the India map (or pick a locality from the search bar above) to test whether a customer address falls inside your active polygon boundaries.
              </span>
            </div>
          ) : (
            <div className="flex items-start gap-2.5">
              {testPinEvaluation.allowed ? (
                <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              )}
              <div>
                <div className="font-bold">
                  {testPinEvaluation.allowed ? 'DELIVERABLE' : 'NOT DELIVERABLE'} —{' '}
                  {testPinEvaluation.message}
                </div>
                <div className="text-[11px] opacity-80 font-mono mt-0.5">
                  Test Pin: {testPinCoords?.lat.toFixed(5)}, {testPinCoords?.lng.toFixed(5)}
                  {testPinLabel
                    ? ` (${testPinLabel})`
                    : ` · Nearest Hub: ${testPinEvaluation.nearest.landmark.name} (PIN ${testPinEvaluation.nearest.pincode})`}
                  {' · '}Drag the pin on the map to re-test live.
                </div>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={handleToggleTestPinMode}
            className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 font-semibold hover:bg-slate-100 cursor-pointer shrink-0 self-start sm:self-auto"
          >
            Done Testing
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
              Supports RFC 7946 GeoJSON (Polygon, MultiPolygon, FeatureCollection) and KML files.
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
      {isDrawingOrEditing && (
        <div className="p-3.5 bg-blue-50/90 border-b border-blue-200 flex flex-col gap-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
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
                      draftColor === c.hex
                        ? 'ring-2 ring-offset-1 ring-slate-900 scale-110'
                        : 'opacity-75 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: c.hex }}
                  />
                ))}
              </div>

              <span className="text-xs font-semibold text-blue-900">
                {draftPoints.length} point{draftPoints.length === 1 ? '' : 's'}
                {draftPoints.length >= 3 && (
                  <span className="text-blue-700 font-mono ml-1.5">
                    (~{calculatePolygonAreaSqKm(draftPoints)} km² · {calculatePolygonPerimeterKm(draftPoints)} km edge)
                  </span>
                )}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Starter shape templates */}
              <button
                type="button"
                onClick={() => handleApplyStarterShape('box')}
                className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-blue-100 text-slate-700 border border-blue-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                title="Generate a 4-point editable rectangle at current view"
              >
                <Square className="w-3.5 h-3.5 text-blue-600" />
                <span>Quick Box</span>
              </button>

              <button
                type="button"
                onClick={() => handleApplyStarterShape('hexagon')}
                className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-blue-100 text-slate-700 border border-blue-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                title="Generate a 6-point editable hexagon at current view"
              >
                <Hexagon className="w-3.5 h-3.5 text-blue-600" />
                <span>Quick Hex</span>
              </button>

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
                <span>Undo</span>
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
        </div>
      )}

      {/* Optional Vertex Coordinate Inspector during Draw/Edit */}
      {isDrawingOrEditing && showVertexList && (
        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 max-h-44 overflow-y-auto">
          {draftPoints.length === 0 ? (
            <p className="text-xs text-slate-500">
              Click anywhere on the India map below to place your first boundary corner point, or click Quick Box / Quick Hex above.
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

      {/* Zero-API Open India Map Canvas (Hidden cleanly while collapsed under View/Edit card) */}
      {panelMode !== 'summary' && (
      <div className="relative w-full" style={{ height }} onClick={() => setShowSearchDropdown(false)}>
        <MapplsMapCanvas
          center={storeCoords}
          zoom={radiusKm <= 5 ? 13 : radiusKm <= 15 ? 12 : 11}
          fitPoints={fitPoints}
          fitTrigger={fitTrigger}
          panTarget={panTarget}
          circles={mapCircles}
          polygons={mapPolygons}
          polylines={mapPolylines}
          markers={mapMarkers}
          onMapClick={handleMapClick}
          cursorCrosshair={interactionMode !== 'view'}
          showLayerSwitcher={true}
          showCursorCoords={true}
          className="w-full h-full"
        />

        {/* Map Floating Summary Overlay */}
        <div className="absolute bottom-3 left-3 z-[400] bg-white/95 backdrop-blur-sm border border-slate-200 rounded-xl p-2.5 shadow-md text-[11px] max-w-[310px]">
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
                  : 'No Active Polygons Yet (Click Draw or Upload)'
                : `Radius Coverage: ~${Math.round(Math.PI * radiusKm * radiusKm)} km² (${radiusKm} km)`}
            </span>
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5 font-mono">
            {interactionMode === 'draw'
              ? 'Click map to add corners · Drag numbers · Right-click corner to delete'
              : interactionMode === 'edit'
              ? 'Drag corners · Click "+" midpoints · Right-click corner to remove'
              : interactionMode === 'test_pin'
              ? 'Click map to drop a Test Pin & check Inside/Outside status'
              : `Store GPS: ${storeCoords.lat.toFixed(4)}, ${storeCoords.lng.toFixed(4)} · Tip: Switch to Satellite top-right`}
          </div>
        </div>
      </div>
      )}

      {/* Bottom Controls Section */}
      {panelMode !== 'summary' && (boundaryMode === 'polygon' ? (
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
            <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => handleApplyStarterShape('box')}
                className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-blue-50 text-slate-700 border border-slate-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Square className="w-3.5 h-3.5 text-blue-600" />
                <span>4-Pt Box</span>
              </button>
              <button
                type="button"
                onClick={() => handleApplyStarterShape('hexagon')}
                className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-blue-50 text-slate-700 border border-slate-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Hexagon className="w-3.5 h-3.5 text-blue-600" />
                <span>6-Pt Hex</span>
              </button>
              <button
                type="button"
                onClick={handleConvertRadiusToPolygon}
                className="px-3 py-1.5 rounded-xl bg-white hover:bg-blue-50 text-blue-700 border border-blue-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>12-Pt from {radiusKm} km Radius</span>
              </button>
            </div>
          </div>

          {polygons.length === 0 ? (
            <div className="bg-white border border-dashed border-slate-300 rounded-xl p-5 text-center space-y-2.5">
              <p className="text-xs font-semibold text-slate-700">
                No polygon delivery boundaries configured for {currentOutlet?.name} yet.
              </p>
              <p className="text-[11px] text-slate-500 max-w-lg mx-auto">
                Click <strong>Draw Polygon</strong> to click points directly on the Zero-API India map, start from a <strong>Quick Box / Hexagon</strong>, or <strong>Upload GeoJSON / KML</strong>.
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
                  onClick={() => handleApplyStarterShape('hexagon')}
                  className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Hexagon className="w-3.5 h-3.5" />
                  <span>Start with Hexagon</span>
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
                const perimeterKm = calculatePolygonPerimeterKm(poly.coordinates);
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
                              className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
                                poly.isActive
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {poly.isActive ? 'Enforced' : 'Paused'}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5 font-mono">
                            {poly.coordinates.length} pts · ~{areaSqKm} km² · {perimeterKm} km edge
                            {poly.source === 'uploaded_geojson' && ' · GeoJSON'}
                            {poly.source === 'uploaded_kml' && ' · KML'}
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
      ))}
    </div>
  );
};
