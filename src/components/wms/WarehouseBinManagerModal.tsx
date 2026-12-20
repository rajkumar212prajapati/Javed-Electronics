import React, { useState, useMemo } from 'react';
import {
  Boxes,
  Building2,
  Layers,
  MapPin,
  Plus,
  Trash2,
  Edit,
  CheckCircle2,
  XCircle,
  Clock,
  ShieldCheck,
  AlertTriangle,
  X,
  Search,
  Filter,
  ArrowRight,
  Sparkles,
  FileSpreadsheet,
  Upload,
  Download,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { useActionConfirmation } from '../../context/ActionConfirmationContext';
import { BulkBinExcelModal } from './BulkBinExcelModal';
import {
  exportBinsToExcel,
  downloadBinCreateExcelTemplate,
} from '../../utils/binExcelUtils';
import {
  CocoWarehouse,
  WarehouseAisle,
  WarehouseBin,
  WarehouseHierarchyRequest,
  HierarchyEntityType,
  HierarchyActionType,
  ProductCategory,
  WarehouseZoneType,
  VelocityTier,
} from '../../types';

interface WarehouseBinManagerModalProps {
  onClose: () => void;
  initialTab?: 'warehouses' | 'aisles' | 'bins' | 'approvals';
}

export const WarehouseBinManagerModal: React.FC<WarehouseBinManagerModalProps> = ({
  onClose,
  initialTab = 'bins',
}) => {
  const {
    wmsWarehouses,
    wmsAisles,
    wmsBins,
    wmsHierarchyRequests,
    activeWmsWarehouseId,
    requestWarehouseHierarchyChange,
    reviewWarehouseHierarchyRequest,
  } = useStore();
  const { confirmAction } = useActionConfirmation();

  const [activeTab, setActiveTab] = useState<'warehouses' | 'aisles' | 'bins' | 'approvals'>(initialTab);
  const [operatorRole, setOperatorRole] = useState<'admin' | 'store'>('admin');
  const [searchQuery, setSearchQuery] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [showBulkBinExcelModal, setShowBulkBinExcelModal] = useState(false);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Add / Edit Modal Sub-state
  const [editingEntity, setEditingEntity] = useState<{
    type: HierarchyEntityType;
    action: HierarchyActionType;
    targetId?: string;
    data: any;
  } | null>(null);

  // Pending Approvals Count
  const pendingApprovalsCount = useMemo(() => {
    return wmsHierarchyRequests.filter((r) => r.status === 'pending_admin_approval').length;
  }, [wmsHierarchyRequests]);

  // Current Warehouse
  const currentWarehouse = useMemo(() => {
    return wmsWarehouses.find((w) => w.id === activeWmsWarehouseId) || wmsWarehouses[0];
  }, [wmsWarehouses, activeWmsWarehouseId]);

  const warehouseBins = useMemo(() => {
    if (!currentWarehouse) return wmsBins;
    return wmsBins.filter((b) => b.warehouseId === currentWarehouse.id);
  }, [wmsBins, currentWarehouse]);

  // Filtered Bins
  const filteredBins = useMemo(() => {
    return warehouseBins.filter((b) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          b.binCode.toLowerCase().includes(q) ||
          b.aisleCode.toLowerCase().includes(q) ||
          b.rackCode.toLowerCase().includes(q) ||
          b.zone.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [warehouseBins, searchQuery]);

  // Filtered Aisles
  const filteredAisles = useMemo(() => {
    return wmsAisles.filter((a) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return a.code.toLowerCase().includes(q) || a.name.toLowerCase().includes(q);
      }
      return true;
    });
  }, [wmsAisles, searchQuery]);

  // Handle Submit Form for Add / Edit
  const handleSaveEntity = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEntity) return;

    const { type, action, targetId, data } = editingEntity;
    let targetName = '';

    if (type === 'warehouse') {
      targetName = data.name || data.code || 'Warehouse';
    } else if (type === 'aisle_floor') {
      targetName = `${data.code} - ${data.name || 'Floor/Aisle'}`;
    } else if (type === 'bin') {
      targetName = data.binCode || `${data.aisleCode}-${data.rackCode}-B0${data.shelfLevel || 1}`;
    }

    void confirmAction({
      action: `${action === 'add' ? 'create' : action === 'delete' ? 'delete' : 'update'} ${type.replace('_', ' ')} "${targetName}"`,
      module: 'warehouse_wms',
      targetId: targetId || targetName,
      onConfirm: () => {
        const res = requestWarehouseHierarchyChange({
          entityType: type,
          action,
          targetId,
          targetName,
          requestedByRole: operatorRole,
          requestedByName: operatorRole === 'admin' ? 'Central Admin (Direct)' : 'Store Supervisor',
          warehouseId: currentWarehouse?.id,
          warehouseName: currentWarehouse?.name,
          details: {
            ...data,
            binCode: data.binCode || targetName,
          },
          reason: data.reason || (operatorRole === 'store' ? 'Store floor re-configuration' : 'Admin master update'),
        });

        showToast(res.message);
        setEditingEntity(null);
        return res;
      },
    });
  };

  // Handle Delete Action with centralized user confirmation
  const handleDeleteEntity = (type: HierarchyEntityType, targetId: string, targetName: string) => {
    void confirmAction({
      action: `delete ${type.replace('_', ' ')} "${targetName}"`,
      module: 'warehouse_wms',
      targetId,
      variant: 'danger',
      onConfirm: () => {
        const res = requestWarehouseHierarchyChange({
          entityType: type,
          action: 'delete',
          targetId,
          targetName,
          requestedByRole: operatorRole,
          requestedByName: operatorRole === 'admin' ? 'Central Admin (Direct)' : 'Store Supervisor',
          details: { targetId, targetName },
          reason: `Deletion executed via ${operatorRole} interface`,
        });

        showToast(res.message);
        return res;
      },
    });
  };

  return (
    <div className="fixed inset-0 z-60 bg-white w-screen h-screen flex flex-col overflow-hidden text-slate-800 animate-in fade-in duration-100">
      <div className="bg-white w-full h-full flex flex-col overflow-hidden text-slate-800">
        {/* ==================================================================== */}
        {/* MODAL HEADER & DEDICATED PROMINENT EXIT BUTTON */}
        {/* ==================================================================== */}
        <div className="bg-white px-4 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600 shrink-0">
              <Building2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 truncate">
                Warehouse &amp; Bin Master
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Operator Mode Toggle */}
            <div className="flex items-center bg-slate-100 border border-slate-200 rounded-lg p-1 text-xs">
              <button
                type="button"
                onClick={() => setOperatorRole('admin')}
                className={`px-2.5 py-1 rounded-md font-semibold transition cursor-pointer ${
                  operatorRole === 'admin'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Admin
              </button>
              <button
                type="button"
                onClick={() => setOperatorRole('store')}
                className={`px-2.5 py-1 rounded-md font-semibold transition cursor-pointer ${
                  operatorRole === 'store'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Store Manager
              </button>
            </div>

            {/* HIGH-VISIBILITY EXIT BUTTON ON HEADER */}
            <button
              type="button"
              onClick={onClose}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-bold transition cursor-pointer shrink-0 shadow-2xs"
              title="Exit Warehouse & Bin Master"
            >
              <X className="w-4 h-4" />
              <span>Exit</span>
            </button>
          </div>
        </div>

        {/* Store Approval Notice Banner */}
        {operatorRole === 'store' && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 flex items-center justify-between text-xs text-amber-900 shrink-0">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                <strong>Store Mode Active:</strong> Any Warehouse, Floor, or Bin you add, edit, or delete will be submitted as a request for <strong>Admin Approval</strong> before going live.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('approvals')}
              className="underline text-amber-800 hover:text-amber-950 font-bold cursor-pointer shrink-0 text-[11px]"
            >
              View Approvals ({pendingApprovalsCount})
            </button>
          </div>
        )}

        {/* Toast Feedback */}
        {toastMessage && (
          <div className="bg-emerald-50 border-b border-emerald-200 px-4 py-2 text-xs font-bold text-emerald-800 flex items-center gap-2 shrink-0 animate-in fade-in duration-100">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{toastMessage}</span>
          </div>
        )}

        {/* Tab Navigation & Search Bar */}
        <div className="bg-slate-50 border-b border-slate-200 px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
            <button
              type="button"
              onClick={() => setActiveTab('bins')}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer shrink-0 ${
                activeTab === 'bins'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
              }`}
            >
              <Boxes className="w-3.5 h-3.5" />
              <span>Bins ({warehouseBins.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('aisles')}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer shrink-0 ${
                activeTab === 'aisles'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Floors & Aisles ({wmsAisles.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('warehouses')}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer shrink-0 ${
                activeTab === 'warehouses'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Warehouses ({wmsWarehouses.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('approvals')}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer shrink-0 ${
                activeTab === 'approvals'
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'bg-white text-amber-800 hover:bg-slate-100 border border-amber-200'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Admin Approvals</span>
              {pendingApprovalsCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-amber-500 text-white">
                  {pendingApprovalsCount}
                </span>
              )}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="relative w-full sm:w-52">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search Bin, Aisle, Code..."
                className="w-full pl-8 pr-2.5 py-1.5 bg-white text-slate-900 placeholder-slate-400 text-xs rounded-xl border border-slate-200 focus:bg-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            {activeTab === 'bins' && (
              <>
                <button
                  type="button"
                  onClick={() => setShowBulkBinExcelModal(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Bulk Import / Create Excel</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    downloadBinCreateExcelTemplate(currentWarehouse);
                    showToast('Downloaded Sample Bin Create Excel Template (.xlsx)');
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-indigo-700 border border-indigo-200 text-xs font-bold transition cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Sample Excel</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    exportBinsToExcel(warehouseBins, currentWarehouse);
                    showToast(`Exported ${warehouseBins.length} bins to Excel (.xlsx)`);
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-emerald-700 border border-emerald-200 text-xs font-bold transition cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export Bins (.xlsx)</span>
                </button>
              </>
            )}

            {activeTab !== 'approvals' && (
              <button
                type="button"
                onClick={() => {
                  if (activeTab === 'bins') {
                    setEditingEntity({
                      type: 'bin',
                      action: 'add',
                      data: {
                        warehouseId: currentWarehouse.id,
                        warehouseName: currentWarehouse.name,
                        aisleCode: 'A01',
                        rackCode: 'R01',
                        shelfLevel: 1,
                        binCode: 'A01-R01-B05',
                        zone: 'fast_pick',
                        velocityTier: 'fast',
                        maxCapacityUnits: 50,
                        allowedCategories: ['smartphones', 'phone_accessories'],
                        status: 'active',
                      },
                    });
                  } else if (activeTab === 'aisles') {
                    setEditingEntity({
                      type: 'aisle_floor',
                      action: 'add',
                      data: {
                        code: `A0${wmsAisles.length + 1}`,
                        name: `Aisle 0${wmsAisles.length + 1} - New Section`,
                        categorySpecialty: 'general',
                        rackCount: 2,
                        zone: 'fast_pick',
                      },
                    });
                  } else if (activeTab === 'warehouses') {
                    setEditingEntity({
                      type: 'warehouse',
                      action: 'add',
                      data: {
                        code: `COCO-WH-NEW`,
                        name: 'New Regional Hub',
                        city: 'Lucknow',
                        address: 'Industrial Zone',
                        pincode: '226010',
                        totalAisles: 2,
                        totalBins: 16,
                      },
                    });
                  }
                }}
                className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow transition cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ Add {activeTab === 'bins' ? 'Bin' : activeTab === 'aisles' ? 'Floor/Aisle' : 'Warehouse'}</span>
              </button>
            )}
          </div>
        </div>

        {/* ==================================================================== */}
        {/* TAB CONTENTS */}
        {/* ==================================================================== */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50">
          {/* TAB 1: BINS */}
          {activeTab === 'bins' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {filteredBins.map((bin) => (
                  <div
                    key={bin.id}
                    className="p-3.5 rounded-xl bg-white border border-slate-200 shadow-2xs hover:border-slate-300 transition flex flex-col justify-between space-y-3"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-extrabold text-slate-900 text-sm">
                            {bin.binCode}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold border uppercase ${
                              (bin.status ?? 'active') !== 'inactive'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-rose-50 text-rose-700 border-rose-200'
                            }`}
                          >
                            {(bin.status ?? 'active') !== 'inactive' ? 'Active' : 'Inactive'}
                          </span>
                        </div>
                        <span className="text-[10px] font-mono text-slate-500">
                          {bin.currentOccupancyUnits}/{bin.maxCapacityUnits} units
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        Aisle {bin.aisleCode} • Rack {bin.rackCode} • Shelf {bin.shelfLevel}
                      </p>
                      <div className="flex flex-wrap gap-1 mt-2">
                        {bin.allowedCategories.map((c) => (
                          <span
                            key={c}
                            className="px-1.5 py-0.5 rounded text-[9px] font-mono bg-slate-100 border border-slate-200 text-slate-700"
                          >
                            {c}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                      <span className="text-[10px] font-bold text-emerald-600 uppercase">
                        {bin.velocityTier} velocity
                      </span>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingEntity({
                              type: 'bin',
                              action: 'edit',
                              targetId: bin.id,
                              data: {
                                binCode: bin.binCode,
                                aisleCode: bin.aisleCode,
                                rackCode: bin.rackCode,
                                shelfLevel: bin.shelfLevel,
                                zone: bin.zone,
                                velocityTier: bin.velocityTier,
                                maxCapacityUnits: bin.maxCapacityUnits,
                                allowedCategories: bin.allowedCategories,
                                status: bin.status || 'active',
                              },
                            });
                          }}
                          className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                          title="Edit Bin"
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteEntity('bin', bin.id, bin.binCode);
                          }}
                          className="p-2 rounded-lg bg-rose-50 hover:bg-rose-600 hover:text-white text-rose-700 border border-rose-200 transition cursor-pointer"
                          title="Delete Bin"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 2: AISLES & FLOORS */}
          {activeTab === 'aisles' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredAisles.map((aisle) => (
                <div
                  key={aisle.code}
                  className="p-4 rounded-xl bg-white border border-slate-200 shadow-2xs space-y-3 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-extrabold text-slate-900 text-base">
                          {aisle.code}
                        </span>
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                          {aisle.zone.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <span className="text-xs text-slate-500 font-mono">
                        {aisle.rackCount} Racks
                      </span>
                    </div>
                    <h4 className="font-bold text-slate-900 text-sm mt-1">{aisle.name}</h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Specialty: <strong className="text-slate-700">{aisle.categorySpecialty}</strong>
                    </p>
                  </div>

                  <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingEntity({
                          type: 'aisle_floor',
                          action: 'edit',
                          targetId: aisle.code,
                          data: {
                            code: aisle.code,
                            name: aisle.name,
                            categorySpecialty: aisle.categorySpecialty,
                            rackCount: aisle.rackCount,
                            zone: aisle.zone,
                          },
                        });
                      }}
                      className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                      title="Edit Floor/Aisle"
                    >
                      <Edit className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteEntity('aisle_floor', aisle.code, aisle.name);
                      }}
                      className="p-2 rounded-lg bg-rose-50 hover:bg-rose-600 hover:text-white text-rose-700 border border-rose-200 transition cursor-pointer"
                      title="Delete Floor/Aisle"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* TAB 3: WAREHOUSES */}
          {activeTab === 'warehouses' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {wmsWarehouses.map((wh) => (
                <div
                  key={wh.id}
                  className="p-4 rounded-xl bg-white border border-slate-200 shadow-2xs space-y-3 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-extrabold text-slate-900 text-base">
                        {wh.code}
                      </span>
                      <span className="text-xs font-mono text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                        {wh.totalBins} Bins
                      </span>
                    </div>
                    <h4 className="font-bold text-slate-900 text-sm mt-1">{wh.name}</h4>
                    <p className="text-xs text-slate-500 mt-1">{wh.address}, {wh.city} - {wh.pincode}</p>
                    <p className="text-[11px] text-slate-400 mt-1">
                      Aisles: {wh.totalAisles} • Active Pickers: {wh.activePickersCount}
                    </p>
                  </div>

                  <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingEntity({
                          type: 'warehouse',
                          action: 'edit',
                          targetId: wh.id,
                          data: {
                            code: wh.code,
                            name: wh.name,
                            city: wh.city,
                            address: wh.address,
                            pincode: wh.pincode,
                            totalAisles: wh.totalAisles,
                            totalBins: wh.totalBins,
                          },
                        });
                      }}
                      className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                      title="Edit Warehouse"
                    >
                      <Edit className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteEntity('warehouse', wh.id, wh.name);
                      }}
                      className="p-2 rounded-lg bg-rose-50 hover:bg-rose-600 hover:text-white text-rose-700 border border-rose-200 transition cursor-pointer"
                      title="Delete Warehouse"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* TAB 4: STORE REQUESTS & ADMIN APPROVALS */}
          {activeTab === 'approvals' && (
            <div className="space-y-3">
              <div className="p-3 bg-white rounded-xl border border-slate-200 flex items-center justify-between text-xs text-slate-700 shadow-2xs">
                <span>
                  Showing all requests submitted by Store Managers requiring Central Admin Approval.
                </span>
                <span className="font-mono text-amber-600 font-bold">
                  {wmsHierarchyRequests.length} Total Requests
                </span>
              </div>

              <div className="space-y-3">
                {wmsHierarchyRequests.length === 0 ? (
                  <div className="text-center py-12 bg-white rounded-xl border border-slate-200">
                    <ShieldCheck className="w-10 h-10 text-slate-400 mx-auto mb-2" />
                    <p className="text-sm font-semibold text-slate-700">No hierarchy requests found</p>
                    <p className="text-xs text-slate-500 mt-1">
                      When a Store Manager creates, edits, or deletes a Warehouse, Floor, or Bin, it appears here for Admin approval.
                    </p>
                  </div>
                ) : (
                  wmsHierarchyRequests.map((req) => (
                    <div
                      key={req.id}
                      className="p-4 rounded-xl bg-white border border-slate-200 shadow-2xs space-y-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold text-slate-500">{req.id}</span>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                                req.status === 'pending_admin_approval'
                                  ? 'bg-amber-50 text-amber-700 border border-amber-300'
                                  : req.status === 'approved'
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-300'
                                  : 'bg-rose-50 text-rose-700 border border-rose-300'
                              }`}
                            >
                              {req.status.replace(/_/g, ' ')}
                            </span>
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-100 text-slate-700 border border-slate-200">
                              {req.action} {req.entityType}
                            </span>
                          </div>
                          <h4 className="font-bold text-slate-900 text-sm mt-1">{req.targetName}</h4>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Requested by: <strong className="text-slate-800">{req.requestedByName}</strong> ({req.storeName})
                          </p>
                        </div>

                        {req.status === 'pending_admin_approval' && (
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                void confirmAction({
                                  action: `approve warehouse hierarchy change for "${req.targetName}"`,
                                  module: 'warehouse_wms',
                                  targetId: req.id,
                                  onConfirm: () => {
                                    const res = reviewWarehouseHierarchyRequest(req.id, 'approved', 'Central Admin (Direct)');
                                    showToast(res.message);
                                    return res;
                                  },
                                });
                              }}
                              className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Approve</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                void confirmAction({
                                  action: `reject warehouse hierarchy change for "${req.targetName}"`,
                                  module: 'warehouse_wms',
                                  targetId: req.id,
                                  variant: 'danger',
                                  onConfirm: () => {
                                    const res = reviewWarehouseHierarchyRequest(req.id, 'rejected', 'Central Admin', 'Declined by Central Admin');
                                    showToast(res.message);
                                    return res;
                                  },
                                });
                              }}
                              className="px-3.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold transition border border-rose-300 flex items-center gap-1.5 cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Reject</span>
                            </button>
                          </div>
                        )}
                      </div>

                      {req.reason && (
                        <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
                          <span className="text-slate-500 font-semibold block text-[10px] uppercase">
                            Reason for request:
                          </span>
                          {req.reason}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* ==================================================================== */}
        {/* ADD / EDIT SUB-VIEW (FULL SCREEN) */}
        {/* ==================================================================== */}
        {editingEntity && (
          <div className="fixed inset-0 z-70 bg-white w-screen h-screen flex flex-col overflow-y-auto p-4 sm:p-8">
            <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl mx-auto p-6 space-y-4 shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="font-bold text-slate-900 text-base">
                  {editingEntity.action === 'add' ? 'Add' : 'Edit'} {editingEntity.type.toUpperCase()}
                  {operatorRole === 'store' && ' (Requires Admin Approval)'}
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingEntity(null)}
                  className="text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveEntity} className="space-y-3">
                {editingEntity.type === 'bin' && (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Bin Code (e.g. A01-R01-B05)
                      </label>
                      <input
                        type="text"
                        required
                        value={editingEntity.data.binCode || ''}
                        onChange={(e) =>
                          setEditingEntity({
                            ...editingEntity,
                            data: { ...editingEntity.data, binCode: e.target.value },
                          })
                        }
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 font-mono focus:bg-white focus:outline-none focus:border-indigo-600"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Aisle Code
                        </label>
                        <input
                          type="text"
                          required
                          value={editingEntity.data.aisleCode || 'A01'}
                          onChange={(e) =>
                            setEditingEntity({
                              ...editingEntity,
                              data: { ...editingEntity.data, aisleCode: e.target.value },
                            })
                          }
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 font-mono focus:bg-white focus:outline-none focus:border-indigo-600"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Max Capacity (Units)
                        </label>
                        <input
                          type="number"
                          required
                          min={5}
                          value={editingEntity.data.maxCapacityUnits || 50}
                          onChange={(e) =>
                            setEditingEntity({
                              ...editingEntity,
                              data: {
                                ...editingEntity.data,
                                maxCapacityUnits: parseInt(e.target.value) || 50,
                              },
                            })
                          }
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 font-mono focus:bg-white focus:outline-none focus:border-indigo-600"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Bin Status
                      </label>
                      <select
                        value={editingEntity.data.status || 'active'}
                        onChange={(e) =>
                          setEditingEntity({
                            ...editingEntity,
                            data: {
                              ...editingEntity.data,
                              status: e.target.value as 'active' | 'inactive',
                            },
                          })
                        }
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 font-semibold focus:bg-white focus:outline-none focus:border-indigo-600"
                      >
                        <option value="active">Active</option>
                        <option value="inactive">Inactive</option>
                      </select>
                    </div>
                  </>
                )}

                {editingEntity.type === 'aisle_floor' && (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Floor / Aisle Code (e.g. A05)
                      </label>
                      <input
                        type="text"
                        required
                        value={editingEntity.data.code || ''}
                        onChange={(e) =>
                          setEditingEntity({
                            ...editingEntity,
                            data: { ...editingEntity.data, code: e.target.value },
                          })
                        }
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 font-mono focus:bg-white focus:outline-none focus:border-indigo-600"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Aisle Section Name
                      </label>
                      <input
                        type="text"
                        required
                        value={editingEntity.data.name || ''}
                        onChange={(e) =>
                          setEditingEntity({
                            ...editingEntity,
                            data: { ...editingEntity.data, name: e.target.value },
                          })
                        }
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 focus:bg-white focus:outline-none focus:border-indigo-600"
                      />
                    </div>
                  </>
                )}

                {editingEntity.type === 'warehouse' && (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Warehouse Code
                      </label>
                      <input
                        type="text"
                        required
                        value={editingEntity.data.code || ''}
                        onChange={(e) =>
                          setEditingEntity({
                            ...editingEntity,
                            data: { ...editingEntity.data, code: e.target.value },
                          })
                        }
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 font-mono focus:bg-white focus:outline-none focus:border-indigo-600"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Warehouse Hub Name
                      </label>
                      <input
                        type="text"
                        required
                        value={editingEntity.data.name || ''}
                        onChange={(e) =>
                          setEditingEntity({
                            ...editingEntity,
                            data: { ...editingEntity.data, name: e.target.value },
                          })
                        }
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 focus:bg-white focus:outline-none focus:border-indigo-600"
                      />
                    </div>
                  </>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Reason / Operational Justification
                  </label>
                  <textarea
                    rows={2}
                    value={editingEntity.data.reason || ''}
                    onChange={(e) =>
                      setEditingEntity({
                        ...editingEntity,
                        data: { ...editingEntity.data, reason: e.target.value },
                      })
                    }
                    placeholder="Provide operational reason (recorded in transaction log)..."
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 focus:bg-white focus:outline-none focus:border-indigo-600"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setEditingEntity(null)}
                    className="px-3.5 py-2 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 text-xs font-bold cursor-pointer transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-xs cursor-pointer transition"
                  >
                    {operatorRole === 'store' ? 'Submit for Admin Approval' : 'Save & Execute (Admin)'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ==================================================================== */}
        {/* MODAL FOOTER WITH DEDICATED PROMINENT EXIT BUTTON */}
        {/* ==================================================================== */}
        <div className="bg-white px-4 sm:px-6 py-3 border-t border-slate-200 flex items-center justify-between shrink-0">
          <div className="text-xs text-slate-600">
            Current Hub: <strong className="text-slate-900">{currentWarehouse?.name}</strong>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition cursor-pointer border border-slate-300 shadow-2xs"
            >
              <X className="w-4 h-4" />
              <span>Exit Setup</span>
            </button>
          </div>
        </div>

        <BulkBinExcelModal
          isOpen={showBulkBinExcelModal}
          onClose={() => setShowBulkBinExcelModal(false)}
          warehouseId={currentWarehouse?.id}
        />
      </div>
    </div>
  );
};
