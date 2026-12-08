import React, { useMemo, useRef, useState } from 'react';
import { exportSheetsToExcel, readSheetFromFile } from '../../utils/excelHelper';
import { useStore } from '../../context/StoreContext';
import { formatINR } from '../../utils/currency';
import { resolveServiceCategoryCommission } from '../../utils/serviceStoreUtils';
import { ServiceCategoryItem, ServiceSubCategory } from '../../types/serviceStore';
import {
  Wrench,
  Plus,
  Pencil,
  Trash2,
  Check,
  X,
  Upload,
  Download,
  FileSpreadsheet,
  Percent,
  ShieldCheck,
  Lock,
  Search,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  IndianRupee,
  Layers,
} from 'lucide-react';

export const ServiceCategoryManager: React.FC = () => {
  const {
    currentRole,
    serviceCategories,
    serviceListings,
    serviceRequests,
    addServiceCategory,
    updateServiceCategory,
    deleteServiceCategory,
    addServiceSubCategory,
    updateServiceSubCategory,
    deleteServiceSubCategory,
    bulkUpsertServiceCategories,
    updateServiceCategoryCommission,
  } = useStore();

  const isCatalogueManager =
    currentRole === 'catalogue_manager' || currentRole === 'category_manager';
  const isSuperAdmin = currentRole === 'super_admin';

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedCatIds, setExpandedCatIds] = useState<Record<string, boolean>>({});
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Add Category form state (Catalogue Manager ONLY)
  const [showAddCategoryForm, setShowAddCategoryForm] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');
  const [newCatSubs, setNewCatSubs] = useState<Array<{ name: string; defaultBasicCharge: number }>>([
    { name: '', defaultBasicCharge: 199 },
  ]);

  // Edit Category state (Catalogue Manager ONLY)
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editCatName, setEditCatName] = useState('');
  const [editCatDesc, setEditCatDesc] = useState('');
  const [confirmDeleteCatId, setConfirmDeleteCatId] = useState<string | null>(null);

  // Add / Edit / Delete Subcategory state (Catalogue Manager ONLY)
  const [addingSubToCatId, setAddingSubToCatId] = useState<string | null>(null);
  const [newSubName, setNewSubName] = useState('');
  const [newSubCharge, setNewSubCharge] = useState<number>(199);

  const [editingSubKey, setEditingSubKey] = useState<string | null>(null); // `${catId}::${subId}`
  const [editSubName, setEditSubName] = useState('');
  const [editSubCharge, setEditSubCharge] = useState<number>(199);
  const [confirmDeleteSubKey, setConfirmDeleteSubKey] = useState<string | null>(null);

  // Admin Commission Editor state (Super Admin ONLY)
  const [editingCommissionCatId, setEditingCommissionCatId] = useState<string | null>(null);
  const [commPercentInput, setCommPercentInput] = useState<string>('10');
  const [commFixedFeeInput, setCommFixedFeeInput] = useState<string>('0');
  const [subCommOverridesInput, setSubCommOverridesInput] = useState<Record<string, string>>({});

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4500);
  };

  const toggleExpand = (catId: string) => {
    setExpandedCatIds((prev) => ({
      ...prev,
      [catId]: prev[catId] === false ? true : prev[catId] === undefined ? false : !prev[catId],
    }));
  };

  const isExpanded = (catId: string) => expandedCatIds[catId] !== false;

  // KPI & Commission Earnings Analytics
  const stats = useMemo(() => {
    const totalCategories = serviceCategories.length;
    const totalSubCategories = serviceCategories.reduce(
      (sum, c) => sum + c.subCategories.length,
      0
    );
    const avgCommission =
      totalCategories > 0
        ? Math.round(
            (serviceCategories.reduce((s, c) => s + (Number(c.adminCommissionPercent) || 0), 0) /
              totalCategories) *
              10
          ) / 10
        : 0;

    let grossServiceValue = 0;
    let totalAdminCommission = 0;
    let totalProviderPayout = 0;
    let billedCount = 0;

    serviceRequests.forEach((req) => {
      const amount =
        req.payment?.amount ?? req.invoice?.totalAmount ?? req.quotation?.totalAmount ?? 0;
      if (amount > 0) {
        billedCount += 1;
        grossServiceValue += amount;
        if (
          req.payment?.adminCommissionAmount !== undefined &&
          req.payment?.providerNetPayout !== undefined
        ) {
          totalAdminCommission += req.payment.adminCommissionAmount;
          totalProviderPayout += req.payment.providerNetPayout;
        } else if (
          req.invoice?.adminCommissionAmount !== undefined &&
          req.invoice?.providerNetPayout !== undefined
        ) {
          totalAdminCommission += req.invoice.adminCommissionAmount;
          totalProviderPayout += req.invoice.providerNetPayout;
        } else {
          const calc = resolveServiceCategoryCommission(
            serviceCategories,
            req.categoryId,
            req.subCategoryId,
            amount
          );
          totalAdminCommission += calc.commissionAmount;
          totalProviderPayout += calc.providerNetPayout;
        }
      }
    });

    return {
      totalCategories,
      totalSubCategories,
      avgCommission,
      grossServiceValue,
      totalAdminCommission,
      totalProviderPayout,
      billedCount,
    };
  }, [serviceCategories, serviceRequests]);

  const filteredCategories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return serviceCategories;
    return serviceCategories.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.subCategories.some((s) => s.name.toLowerCase().includes(q))
    );
  }, [serviceCategories, searchQuery]);

  // =========================================================================
  // CATALOGUE MANAGER: BULK EXCEL / CSV UPLOAD & TEMPLATE EXPORT
  // =========================================================================
  const handleDownloadTemplate = async () => {
    const templateRows = [
      {
        'Category Name': 'AC & Cooling Appliances',
        'Category Description': 'Split AC, Window AC, Refrigerator & Cooler servicing',
        'Subcategory Name': 'Split AC PCB Repair',
        'Default Basic Charge (INR)': 249,
      },
      {
        'Category Name': 'Home Security & Smart Locks',
        'Category Description': 'Digital door locks, video doorbells & smart home sensors',
        'Subcategory Name': 'Smart Biometric Door Lock Installation',
        'Default Basic Charge (INR)': 349,
      },
      {
        'Category Name': 'Home Security & Smart Locks',
        'Category Description': 'Digital door locks, video doorbells & smart home sensors',
        'Subcategory Name': 'Video Doorbell Wiring & Setup',
        'Default Basic Charge (INR)': 299,
      },
    ];
    await exportSheetsToExcel(
      [
        {
          name: 'Service_Categories_Template',
          rows: templateRows,
          colWidths: [30, 46, 38, 24],
        },
      ],
      'Service_Categories_Upload_Template.xlsx'
    );
    showToast('success', 'Downloaded Service Categories Excel upload template.');
  };

  const handleExportCurrentCatalogue = async () => {
    const exportRows: Array<Record<string, string | number>> = [];
    serviceCategories.forEach((cat) => {
      if (cat.subCategories.length === 0) {
        exportRows.push({
          'Category Name': cat.name,
          'Category Description': cat.description,
          'Subcategory Name': '',
          'Default Basic Charge (INR)': 199,
          'Admin Commission (%)': cat.adminCommissionPercent,
          'Admin Fixed Fee (INR)': cat.adminFixedFee || 0,
        });
      } else {
        cat.subCategories.forEach((sub) => {
          exportRows.push({
            'Category Name': cat.name,
            'Category Description': cat.description,
            'Subcategory Name': sub.name,
            'Default Basic Charge (INR)': sub.defaultBasicCharge,
            'Admin Commission (%)':
              sub.adminCommissionPercent !== undefined
                ? sub.adminCommissionPercent
                : cat.adminCommissionPercent,
            'Admin Fixed Fee (INR)': cat.adminFixedFee || 0,
          });
        });
      }
    });
    await exportSheetsToExcel(
      [
        {
          name: 'Service_Categories',
          rows: exportRows,
          colWidths: [30, 46, 38, 24, 20, 20],
        },
      ],
      'Service_Categories_Master_Export.xlsx'
    );
    showToast('success', `Exported ${exportRows.length} service category rows to Excel.`);
  };

  const handleBulkFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!isCatalogueManager) {
      showToast('error', 'Only Catalogue Manager can upload Service Categories & Subcategories.');
      e.target.value = '';
      return;
    }

    try {
      const { sheetName: firstSheetName, rows: rawRows } = await readSheetFromFile(file, {
        maxRows: 5000,
        maxBytes: 5 * 1024 * 1024,
      });
      if (!firstSheetName) {
        showToast('error', 'Uploaded file contains no worksheet.');
        e.target.value = '';
        return;
      }

      const parsedRows = rawRows
        .map((row) => {
          const normalized: Record<string, unknown> = {};
          Object.entries(row).forEach(([k, v]) => {
            normalized[k.trim().toLowerCase()] = v;
          });
          const categoryName = String(
            normalized['category name'] ??
              normalized['service category'] ??
              normalized['category'] ??
              ''
          ).trim();
          const categoryDescription = String(
            normalized['category description'] ?? normalized['description'] ?? ''
          ).trim();
          const subCategoryName = String(
            normalized['subcategory name'] ??
              normalized['sub category name'] ??
              normalized['subcategory'] ??
              normalized['sub category'] ??
              ''
          ).trim();
          const chargeRaw =
            normalized['default basic charge (inr)'] ??
            normalized['default basic charge'] ??
            normalized['basic charge'] ??
            normalized['charge'] ??
            199;
          const defaultBasicCharge = Math.max(0, Number(chargeRaw) || 199);

          return {
            categoryName,
            categoryDescription,
            subCategoryName,
            defaultBasicCharge,
          };
        })
        .filter((r) => r.categoryName && r.subCategoryName);

      if (parsedRows.length === 0) {
        showToast(
          'error',
          'No valid rows found. Include columns: "Category Name", "Subcategory Name", and "Default Basic Charge (INR)".'
        );
        e.target.value = '';
        return;
      }

      const res = bulkUpsertServiceCategories(parsedRows);
      showToast(res.success ? 'success' : 'error', res.message);
    } catch {
      showToast('error', 'Failed to parse file. Please upload a valid .xlsx, .xls, or .csv file.');
    } finally {
      e.target.value = '';
    }
  };

  // =========================================================================
  // CATALOGUE MANAGER: MANUAL CRUD HANDLERS
  // =========================================================================
  const handleCreateCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedSubs = newCatSubs
      .map((s) => ({
        name: s.name.trim(),
        defaultBasicCharge: Math.max(0, Number(s.defaultBasicCharge) || 199),
      }))
      .filter((s) => s.name.length > 0);

    const res = addServiceCategory({
      name: newCatName,
      description: newCatDesc,
      subCategories: cleanedSubs,
    });
    showToast(res.success ? 'success' : 'error', res.message);
    if (res.success) {
      setNewCatName('');
      setNewCatDesc('');
      setNewCatSubs([{ name: '', defaultBasicCharge: 199 }]);
      setShowAddCategoryForm(false);
    }
  };

  const startEditCategory = (cat: ServiceCategoryItem) => {
    setEditingCatId(cat.id);
    setEditCatName(cat.name);
    setEditCatDesc(cat.description);
    setConfirmDeleteCatId(null);
  };

  const handleSaveCategoryEdit = (catId: string) => {
    const res = updateServiceCategory(catId, {
      name: editCatName,
      description: editCatDesc,
    });
    showToast(res.success ? 'success' : 'error', res.message);
    if (res.success) {
      setEditingCatId(null);
    }
  };

  const handleConfirmDeleteCategory = (catId: string) => {
    const res = deleteServiceCategory(catId);
    showToast(res.success ? 'success' : 'error', res.message);
    setConfirmDeleteCatId(null);
  };

  const handleCreateSubCategory = (catId: string) => {
    const res = addServiceSubCategory(catId, {
      name: newSubName,
      defaultBasicCharge: Math.max(0, Number(newSubCharge) || 199),
    });
    showToast(res.success ? 'success' : 'error', res.message);
    if (res.success) {
      setAddingSubToCatId(null);
      setNewSubName('');
      setNewSubCharge(199);
    }
  };

  const startEditSubCategory = (catId: string, sub: ServiceSubCategory) => {
    setEditingSubKey(`${catId}::${sub.id}`);
    setEditSubName(sub.name);
    setEditSubCharge(sub.defaultBasicCharge);
    setConfirmDeleteSubKey(null);
  };

  const handleSaveSubCategoryEdit = (catId: string, subId: string) => {
    const res = updateServiceSubCategory(catId, subId, {
      name: editSubName,
      defaultBasicCharge: Math.max(0, Number(editSubCharge) || 0),
    });
    showToast(res.success ? 'success' : 'error', res.message);
    if (res.success) {
      setEditingSubKey(null);
    }
  };

  const handleConfirmDeleteSubCategory = (catId: string, subId: string) => {
    const res = deleteServiceSubCategory(catId, subId);
    showToast(res.success ? 'success' : 'error', res.message);
    setConfirmDeleteSubKey(null);
  };

  // =========================================================================
  // SUPER ADMIN: CATEGORY-BASED ADMIN COMMISSION HANDLERS
  // =========================================================================
  const startEditCommission = (cat: ServiceCategoryItem) => {
    setEditingCommissionCatId(cat.id);
    setCommPercentInput(String(cat.adminCommissionPercent ?? 10));
    setCommFixedFeeInput(String(cat.adminFixedFee ?? 0));
    const overrides: Record<string, string> = {};
    cat.subCategories.forEach((s) => {
      overrides[s.id] = s.adminCommissionPercent !== undefined ? String(s.adminCommissionPercent) : '';
    });
    setSubCommOverridesInput(overrides);
    setExpandedCatIds((prev) => ({ ...prev, [cat.id]: true }));
  };

  const handleSaveCommission = (cat: ServiceCategoryItem) => {
    const pct = Number(commPercentInput);
    const fixedFee = Number(commFixedFeeInput);
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
      showToast('error', 'Admin Commission % must be between 0% and 100%.');
      return;
    }
    if (!Number.isFinite(fixedFee) || fixedFee < 0) {
      showToast('error', 'Fixed Admin Fee must be ₹0 or more.');
      return;
    }

    const subCategoryOverrides: Record<string, number | undefined> = {};
    for (const sub of cat.subCategories) {
      const raw = (subCommOverridesInput[sub.id] ?? '').trim();
      if (raw === '') {
        subCategoryOverrides[sub.id] = undefined;
      } else {
        const val = Number(raw);
        if (!Number.isFinite(val) || val < 0 || val > 100) {
          showToast('error', `Invalid override % for "${sub.name}". Use 0–100 or leave blank.`);
          return;
        }
        subCategoryOverrides[sub.id] = val;
      }
    }

    const res = updateServiceCategoryCommission(cat.id, {
      adminCommissionPercent: pct,
      adminFixedFee: fixedFee,
      subCategoryOverrides,
    });
    showToast(res.success ? 'success' : 'error', res.message);
    if (res.success) {
      setEditingCommissionCatId(null);
    }
  };

  if (!isCatalogueManager && !isSuperAdmin) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-2">
        <Lock className="w-8 h-8 text-slate-400 mx-auto" />
        <h3 className="text-base font-extrabold text-slate-900">Restricted Governance Section</h3>
        <p className="text-xs text-slate-600 max-w-md mx-auto">
          Service Categories &amp; Subcategories can only be added, edited, deleted, or uploaded by
          Catalogue Manager. Category-based Admin Commission is configured by Super Admin.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="rounded-2xl bg-linear-to-r from-slate-900 via-indigo-950 to-blue-950 text-white p-5 sm:p-6 border border-indigo-800/40 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-500/20 border border-blue-400/30 text-blue-200 text-[11px] font-bold">
                <Wrench className="w-3.5 h-3.5" />
                {isCatalogueManager
                  ? 'Catalogue Manager · Service Taxonomy Master'
                  : 'Super Admin · Service Category Commission Engine'}
              </span>
              {isCatalogueManager ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-200 text-[11px] font-bold">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Exclusive Add / Edit / Delete / Bulk Upload Rights
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/20 border border-amber-400/30 text-amber-200 text-[11px] font-bold">
                  <Percent className="w-3.5 h-3.5" />
                  Category-Based Admin Commission Control
                </span>
              )}
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight">
              {isCatalogueManager
                ? 'Service Categories & Subcategories Master'
                : 'Service Category Admin Commission Setup'}
            </h2>
            <p className="text-xs sm:text-sm text-indigo-200/90 max-w-3xl">
              {isCatalogueManager
                ? 'Only Catalogue Manager can add, edit, delete, or bulk-upload (Excel/CSV) Service Categories and Subcategories used across the Service Store & Customer Service Request forms.'
                : 'Set Admin Platform Commission (%) and optional fixed fee per Service Category (with optional Subcategory % override). Category & Subcategory creation/editing/deletion is strictly governed by Catalogue Manager.'}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 shrink-0">
            <div className="bg-white/10 border border-white/10 rounded-xl px-3.5 py-2.5">
              <span className="text-[10px] uppercase text-sky-300 font-bold block">Categories</span>
              <span className="text-lg font-extrabold">{stats.totalCategories}</span>
            </div>
            <div className="bg-white/10 border border-white/10 rounded-xl px-3.5 py-2.5">
              <span className="text-[10px] uppercase text-indigo-300 font-bold block">
                Subcategories
              </span>
              <span className="text-lg font-extrabold">{stats.totalSubCategories}</span>
            </div>
            <div className="bg-white/10 border border-white/10 rounded-xl px-3.5 py-2.5 col-span-2 sm:col-span-1">
              <span className="text-[10px] uppercase text-emerald-300 font-bold block">
                Avg Admin Comm.
              </span>
              <span className="text-lg font-extrabold">{stats.avgCommission}%</span>
            </div>
          </div>
        </div>
      </div>

      {/* Super Admin Financial Commission Summary */}
      {isSuperAdmin && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase text-slate-400">
                Billed Service Volume ({stats.billedCount})
              </p>
              <p className="text-xl font-black text-slate-900 font-mono mt-0.5">
                {formatINR(stats.grossServiceValue)}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
              <IndianRupee className="w-5 h-5" />
            </div>
          </div>
          <div className="bg-emerald-50/70 rounded-2xl border border-emerald-200 p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase text-emerald-700">
                Admin Commission Earned
              </p>
              <p className="text-xl font-black text-emerald-900 font-mono mt-0.5">
                {formatINR(stats.totalAdminCommission)}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center">
              <Percent className="w-5 h-5" />
            </div>
          </div>
          <div className="bg-indigo-50/70 rounded-2xl border border-indigo-200 p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase text-indigo-700">
                Service Provider Net Payout
              </p>
              <p className="text-xl font-black text-indigo-950 font-mono mt-0.5">
                {formatINR(stats.totalProviderPayout)}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center">
              <Layers className="w-5 h-5" />
            </div>
          </div>
        </div>
      )}

      {/* Role Governance Notice Banner */}
      <div
        className={`rounded-xl px-4 py-3 border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
          isCatalogueManager
            ? 'bg-blue-50 border-blue-200 text-blue-950'
            : 'bg-amber-50 border-amber-200 text-amber-950'
        }`}
      >
        <div className="flex items-start gap-2">
          {isCatalogueManager ? (
            <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
          ) : (
            <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          )}
          <p className="font-semibold">
            {isCatalogueManager
              ? 'Catalogue Manager Access Active: You can add, edit, delete, and bulk-upload Service Categories & Subcategories. Admin Commission % on each category is read-only here and configured by Super Admin.'
              : 'Super Admin Commission Access: Set Admin Commission % and Fixed Fee per Service Category below. Adding, editing, deleting, or uploading Service Categories & Subcategories is strictly restricted to Catalogue Manager.'}
          </p>
        </div>
      </div>

      {/* Toast Feedback */}
      {toast && (
        <div
          className={`rounded-xl px-4 py-2.5 text-xs font-bold flex items-center gap-2 border ${
            toast.type === 'success'
              ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
              : 'bg-rose-50 text-rose-900 border-rose-200'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Action Toolbar: Search + Catalogue Manager Bulk Upload / Add Category */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search service categories or subcategories..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/30"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCurrentCatalogue}
            className="px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Excel</span>
          </button>

          {isCatalogueManager && (
            <>
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="px-3 py-2 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Download Template</span>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleBulkFileUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Bulk Upload Excel / CSV</span>
              </button>

              <button
                type="button"
                onClick={() => setShowAddCategoryForm((prev) => !prev)}
                className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{showAddCategoryForm ? 'Close Form' : 'Add Service Category'}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* CATALOGUE MANAGER ONLY: ADD NEW SERVICE CATEGORY FORM */}
      {isCatalogueManager && showAddCategoryForm && (
        <form
          onSubmit={handleCreateCategory}
          className="bg-white rounded-2xl border-2 border-blue-200 p-5 space-y-4 text-xs shadow-xs"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <Plus className="w-4 h-4 text-blue-600" />
              Create New Service Category &amp; Initial Subcategories
            </h3>
            <button
              type="button"
              onClick={() => setShowAddCategoryForm(false)}
              className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="font-bold text-slate-700 block mb-1">
                Service Category Name *
              </label>
              <input
                type="text"
                required
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder="e.g., Water Geyser & Plumbing Appliances"
                className="w-full px-3 py-2 rounded-xl border border-slate-300"
              />
            </div>
            <div>
              <label className="font-bold text-slate-700 block mb-1">
                Category Description
              </label>
              <input
                type="text"
                value={newCatDesc}
                onChange={(e) => setNewCatDesc(e.target.value)}
                placeholder="Short summary of services covered in this category"
                className="w-full px-3 py-2 rounded-xl border border-slate-300"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="font-bold text-slate-700">Initial Subcategories (Optional)</label>
              <button
                type="button"
                onClick={() =>
                  setNewCatSubs([...newCatSubs, { name: '', defaultBasicCharge: 199 }])
                }
                className="text-blue-600 font-extrabold hover:underline flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Subcategory Row
              </button>
            </div>
            {newCatSubs.map((sub, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                <input
                  type="text"
                  value={sub.name}
                  onChange={(e) => {
                    const next = [...newCatSubs];
                    next[idx] = { ...next[idx], name: e.target.value };
                    setNewCatSubs(next);
                  }}
                  placeholder="Subcategory name (e.g., Geyser Heating Coil Replacement)"
                  className="col-span-7 sm:col-span-8 px-3 py-2 rounded-xl border border-slate-300"
                />
                <input
                  type="number"
                  min={0}
                  value={sub.defaultBasicCharge}
                  onChange={(e) => {
                    const next = [...newCatSubs];
                    next[idx] = {
                      ...next[idx],
                      defaultBasicCharge: Math.max(0, Number(e.target.value) || 0),
                    };
                    setNewCatSubs(next);
                  }}
                  placeholder="Basic ₹"
                  className="col-span-4 sm:col-span-3 px-3 py-2 rounded-xl border border-slate-300 font-mono font-bold"
                />
                <button
                  type="button"
                  onClick={() => setNewCatSubs(newCatSubs.filter((_, i) => i !== idx))}
                  className="col-span-1 p-2 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer"
                  title="Remove row"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowAddCategoryForm(false)}
              className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold cursor-pointer"
            >
              Save Service Category
            </button>
          </div>
        </form>
      )}

      {/* SERVICE CATEGORIES LIST */}
      {filteredCategories.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-xs text-slate-500">
          No service categories match your search.
        </div>
      ) : (
        <div className="space-y-3.5">
          {filteredCategories.map((cat) => {
            const expanded = isExpanded(cat.id);
            const listingsCount = serviceListings.filter((l) => l.categoryId === cat.id).length;
            const requestsCount = serviceRequests.filter((r) => r.categoryId === cat.id).length;
            const isEditingComm = editingCommissionCatId === cat.id;

            return (
              <div
                key={cat.id}
                className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden"
              >
                {/* Category Header */}
                <div className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-slate-50/70 border-b border-slate-100">
                  <div className="flex-1 min-w-0 space-y-1">
                    {isCatalogueManager && editingCatId === cat.id ? (
                      <div className="space-y-2 max-w-xl">
                        <input
                          type="text"
                          value={editCatName}
                          onChange={(e) => setEditCatName(e.target.value)}
                          className="w-full px-3 py-1.5 rounded-lg border border-blue-400 bg-white text-sm font-bold"
                          placeholder="Category Name"
                        />
                        <input
                          type="text"
                          value={editCatDesc}
                          onChange={(e) => setEditCatDesc(e.target.value)}
                          className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                          placeholder="Category Description"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleSaveCategoryEdit(cat.id)}
                            className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-extrabold flex items-center gap-1 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" /> Save Changes
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingCatId(null)}
                            className="px-3 py-1.5 rounded-lg bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                            {cat.name}
                          </h3>
                          <span className="px-2 py-0.5 rounded-md bg-slate-200/80 text-slate-700 text-[10px] font-bold">
                            {cat.subCategories.length} Subcategor
                            {cat.subCategories.length === 1 ? 'y' : 'ies'}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-900 text-[11px] font-extrabold font-mono flex items-center gap-1">
                            <Percent className="w-3 h-3" />
                            Admin Commission: {cat.adminCommissionPercent}%
                            {(cat.adminFixedFee || 0) > 0
                              ? ` + ${formatINR(cat.adminFixedFee || 0)} fee`
                              : ''}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600">{cat.description}</p>
                        <p className="text-[11px] text-slate-500">
                          {listingsCount} active service listing{listingsCount === 1 ? '' : 's'} ·{' '}
                          {requestsCount} ticket{requestsCount === 1 ? '' : 's'}
                          {cat.updatedBy ? ` · Updated by ${cat.updatedBy}` : ''}
                        </p>
                      </>
                    )}
                  </div>

                  {/* Category Right-Side Actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {/* SUPER ADMIN ONLY: SET ADMIN COMMISSION */}
                    {isSuperAdmin && (
                      <button
                        type="button"
                        onClick={() =>
                          isEditingComm ? setEditingCommissionCatId(null) : startEditCommission(cat)
                        }
                        className={`px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer ${
                          isEditingComm
                            ? 'bg-slate-900 text-white'
                            : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                        }`}
                      >
                        <Percent className="w-3.5 h-3.5" />
                        <span>{isEditingComm ? 'Close Commission' : 'Set Admin Commission'}</span>
                      </button>
                    )}

                    {/* CATALOGUE MANAGER ONLY: ADD SUB / EDIT / DELETE CATEGORY */}
                    {isCatalogueManager && editingCatId !== cat.id && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setAddingSubToCatId(addingSubToCatId === cat.id ? null : cat.id);
                            setNewSubName('');
                            setNewSubCharge(199);
                            setExpandedCatIds((prev) => ({ ...prev, [cat.id]: true }));
                          }}
                          className="px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-800 text-xs font-extrabold flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Subcategory</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => startEditCategory(cat)}
                          className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        {confirmDeleteCatId === cat.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleConfirmDeleteCategory(cat.id)}
                              className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-extrabold cursor-pointer"
                            >
                              Confirm Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteCatId(null)}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteCatId(cat.id)}
                            className="p-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                            title="Delete Service Category"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() => toggleExpand(cat.id)}
                      className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer"
                      aria-label={expanded ? 'Collapse subcategories' : 'Expand subcategories'}
                    >
                      {expanded ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {/* SUPER ADMIN ONLY: COMMISSION EDITOR PANEL */}
                {isSuperAdmin && isEditingComm && (
                  <div className="p-4 sm:p-5 bg-emerald-50/70 border-b border-emerald-200 space-y-4 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="font-extrabold text-emerald-950 text-sm flex items-center gap-1.5">
                        <Percent className="w-4 h-4 text-emerald-700" />
                        Configure Category-Based Admin Commission — {cat.name}
                      </h4>
                      <span className="text-[11px] font-semibold text-emerald-800">
                        Automatically applied on Service Invoices &amp; Payment Collection
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="font-bold text-emerald-950 block mb-1">
                          Category Admin Commission (%) *
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step={0.5}
                          value={commPercentInput}
                          onChange={(e) => setCommPercentInput(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-emerald-300 bg-white font-mono font-bold text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="font-bold text-emerald-950 block mb-1">
                          Optional Fixed Admin Fee per Job (₹)
                        </label>
                        <input
                          type="number"
                          min={0}
                          step={1}
                          value={commFixedFeeInput}
                          onChange={(e) => setCommFixedFeeInput(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-emerald-300 bg-white font-mono font-bold text-slate-900"
                        />
                      </div>
                    </div>

                    {cat.subCategories.length > 0 && (
                      <div className="space-y-2">
                        <p className="font-bold text-emerald-950">
                          Optional Subcategory Commission % Overrides (leave blank to use category{' '}
                          {commPercentInput || 0}%)
                        </p>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                          {cat.subCategories.map((sub) => (
                            <div
                              key={sub.id}
                              className="flex items-center justify-between gap-2 bg-white rounded-xl border border-emerald-200 px-3 py-2"
                            >
                              <span className="font-semibold text-slate-800 truncate">
                                {sub.name}
                              </span>
                              <div className="flex items-center gap-1 shrink-0">
                                <input
                                  type="number"
                                  min={0}
                                  max={100}
                                  step={0.5}
                                  placeholder={`${commPercentInput || 0}`}
                                  value={subCommOverridesInput[sub.id] ?? ''}
                                  onChange={(e) =>
                                    setSubCommOverridesInput((prev) => ({
                                      ...prev,
                                      [sub.id]: e.target.value,
                                    }))
                                  }
                                  className="w-20 px-2 py-1 rounded-lg border border-slate-300 font-mono font-bold text-right"
                                />
                                <span className="font-bold text-slate-500">%</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Sample Commission Preview on ₹1,000 service bill */}
                    <div className="bg-white rounded-xl border border-emerald-200 p-3 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="font-bold text-slate-700">
                        Live Preview on ₹1,000 Service Invoice:
                      </span>
                      <div className="flex flex-wrap items-center gap-3 font-mono font-bold">
                        <span className="text-emerald-700">
                          Admin Earns:{' '}
                          {formatINR(
                            Math.min(
                              1000,
                              Math.round((1000 * (Number(commPercentInput) || 0)) / 100) +
                                (Number(commFixedFeeInput) || 0)
                            )
                          )}
                        </span>
                        <span className="text-indigo-700">
                          Provider Net:{' '}
                          {formatINR(
                            Math.max(
                              0,
                              1000 -
                                Math.min(
                                  1000,
                                  Math.round((1000 * (Number(commPercentInput) || 0)) / 100) +
                                    (Number(commFixedFeeInput) || 0)
                                )
                            )
                          )}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingCommissionCatId(null)}
                        className="px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 font-bold cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveCommission(cat)}
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Check className="w-4 h-4" />
                        <span>Save Category Commission</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* SUBCATEGORIES LIST */}
                {expanded && (
                  <div className="p-4 sm:p-5 space-y-2.5">
                    {/* CATALOGUE MANAGER ONLY: ADD SUBCATEGORY INLINE FORM */}
                    {isCatalogueManager && addingSubToCatId === cat.id && (
                      <div className="bg-blue-50/80 border border-blue-200 rounded-xl p-3 flex flex-col sm:flex-row gap-2 items-stretch sm:items-center text-xs">
                        <input
                          type="text"
                          value={newSubName}
                          onChange={(e) => setNewSubName(e.target.value)}
                          placeholder="New Subcategory Name (e.g., Split AC PCB Repair)"
                          className="flex-1 px-3 py-2 rounded-lg border border-blue-300 bg-white"
                        />
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] font-bold text-slate-600 whitespace-nowrap">
                            Basic ₹
                          </span>
                          <input
                            type="number"
                            min={0}
                            value={newSubCharge}
                            onChange={(e) =>
                              setNewSubCharge(Math.max(0, Number(e.target.value) || 0))
                            }
                            className="w-24 px-2.5 py-2 rounded-lg border border-blue-300 bg-white font-mono font-bold"
                          />
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleCreateSubCategory(cat.id)}
                            className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-extrabold cursor-pointer"
                          >
                            Add
                          </button>
                          <button
                            type="button"
                            onClick={() => setAddingSubToCatId(null)}
                            className="px-3 py-2 rounded-lg bg-white border border-slate-300 text-slate-700 font-bold cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}

                    {cat.subCategories.length === 0 ? (
                      <p className="text-xs text-slate-400 italic py-2">
                        No subcategories yet.{' '}
                        {isCatalogueManager
                          ? 'Click "Add Subcategory" or bulk upload via Excel.'
                          : 'Catalogue Manager can add subcategories here.'}
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 overflow-hidden">
                        {cat.subCategories.map((sub) => {
                          const subKey = `${cat.id}::${sub.id}`;
                          const isEditingThisSub = isCatalogueManager && editingSubKey === subKey;
                          const effectivePct =
                            sub.adminCommissionPercent !== undefined
                              ? sub.adminCommissionPercent
                              : cat.adminCommissionPercent;

                          return (
                            <div
                              key={sub.id}
                              className="px-3.5 py-2.5 bg-white hover:bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                            >
                              {isEditingThisSub ? (
                                <div className="flex-1 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                                  <input
                                    type="text"
                                    value={editSubName}
                                    onChange={(e) => setEditSubName(e.target.value)}
                                    className="flex-1 px-2.5 py-1.5 rounded-lg border border-blue-400 bg-white font-semibold"
                                  />
                                  <div className="flex items-center gap-1">
                                    <span className="text-[11px] font-bold text-slate-500">₹</span>
                                    <input
                                      type="number"
                                      min={0}
                                      value={editSubCharge}
                                      onChange={(e) =>
                                        setEditSubCharge(Math.max(0, Number(e.target.value) || 0))
                                      }
                                      className="w-24 px-2 py-1.5 rounded-lg border border-blue-400 bg-white font-mono font-bold"
                                    />
                                  </div>
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => handleSaveSubCategoryEdit(cat.id, sub.id)}
                                      className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-extrabold cursor-pointer"
                                    >
                                      Save
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingSubKey(null)}
                                      className="px-2.5 py-1.5 rounded-lg bg-slate-200 text-slate-700 font-bold cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <>
                                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                                    <span className="font-bold text-slate-900">{sub.name}</span>
                                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono text-[11px] font-bold">
                                      Default Basic: {formatINR(sub.defaultBasicCharge)}
                                    </span>
                                    <span
                                      className={`px-2 py-0.5 rounded-md font-mono text-[10px] font-extrabold ${
                                        sub.adminCommissionPercent !== undefined
                                          ? 'bg-amber-100 text-amber-900'
                                          : 'bg-emerald-50 text-emerald-800'
                                      }`}
                                    >
                                      Commission: {effectivePct}%
                                      {sub.adminCommissionPercent !== undefined ? ' (Override)' : ''}
                                    </span>
                                  </div>

                                  {isCatalogueManager && (
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => startEditSubCategory(cat.id, sub)}
                                        className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold flex items-center gap-1 cursor-pointer"
                                      >
                                        <Pencil className="w-3 h-3" />
                                        <span>Edit</span>
                                      </button>
                                      {confirmDeleteSubKey === subKey ? (
                                        <div className="flex items-center gap-1">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              handleConfirmDeleteSubCategory(cat.id, sub.id)
                                            }
                                            className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-extrabold cursor-pointer"
                                          >
                                            Delete
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setConfirmDeleteSubKey(null)}
                                            className="px-2 py-1 rounded-lg bg-slate-200 text-slate-700 text-[11px] font-bold cursor-pointer"
                                          >
                                            No
                                          </button>
                                        </div>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => setConfirmDeleteSubKey(subKey)}
                                          className="p-1.5 rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-600 cursor-pointer"
                                          title="Delete Subcategory"
                                        >
                                          <Trash2 className="w-3 h-3" />
                                        </button>
                                      )}
                                    </div>
                                  )}
                                </>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
