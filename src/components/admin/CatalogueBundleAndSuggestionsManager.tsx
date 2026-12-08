import React, { useMemo, useRef, useState } from 'react';
import { useStore } from '../../context/StoreContext';
import { formatINR } from '../../utils/currency';
import { computeSmartProductSuggestions } from '../../utils/smartSuggestionsUtils';
import {
  BuyTogetherComboRule,
  Product,
  ProductCategory,
  SmartCategorySuggestionRule,
} from '../../types';
import {
  PackagePlus,
  Layers,
  Sparkles,
  ShoppingBag,
  Users,
  Plus,
  Trash2,
  Pencil,
  Upload,
  Image as ImageIcon,
  Store,
  CheckCircle2,
  AlertTriangle,
  ToggleLeft,
  ToggleRight,
  Eye,
  X,
  Tag,
  Percent,
  Search,
  Lock,
  ArrowRightLeft,
} from 'lucide-react';

export const CatalogueBundleAndSuggestionsManager: React.FC = () => {
  const {
    currentRole,
    setCurrentRole,
    products,
    categories,
    outlets,
    accounts,
    smartSuggestionRules,
    buyTogetherCombos,
    createBundleProduct,
    updateBundleProduct,
    deleteBundleProduct,
    saveSmartSuggestionRule,
    deleteSmartSuggestionRule,
    toggleSmartSuggestionRule,
    saveBuyTogetherCombo,
    deleteBuyTogetherCombo,
    toggleBuyTogetherCombo,
    createCatalogueStaffAccount,
    toggleCatalogueStaffAccount,
    deleteCatalogueStaffAccount,
    setSelectedProductForDetail,
    setActiveModal,
  } = useStore();

  const isCatalogueManager =
    currentRole === 'catalogue_manager' || currentRole === 'category_manager';
  const isCatalogueStaff = currentRole === 'catalogue_staff';
  const canEdit = isCatalogueManager || isCatalogueStaff;
  const isSuperAdmin = currentRole === 'super_admin';

  const [activeTab, setActiveTab] = useState<'bundles' | 'buy_together' | 'smart_rules' | 'staff'>(
    'bundles'
  );
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4500);
  };

  // Standard (non-bundle) SKUs available as building blocks
  const baseProducts = useMemo(
    () => products.filter((p) => !p.isBundle && p.status === 'published'),
    [products]
  );

  const bundleProducts = useMemo(
    () => products.filter((p) => p.isBundle),
    [products]
  );

  const catalogueStaffList = useMemo(
    () => accounts.filter((a) => a.role === 'catalogue_staff'),
    [accounts]
  );

  // =========================================================================
  // TAB 1: SKU BUNDLE / QTY PACK & STORE RELISTING STATE
  // =========================================================================
  const [editingBundleId, setEditingBundleId] = useState<string | null>(null);
  const [bundleType, setBundleType] = useState<'qty_pack' | 'multi_product'>('multi_product');
  const [bundleItems, setBundleItems] = useState<Array<{ productId: string; qty: number }>>(() => {
    const p1 = products.find((p) => p.id === 'prod-prt-001') || products[0];
    const p2 = products.find((p) => p.id === 'prod-prt-005') || products[1];
    return [
      { productId: p1?.id || '', qty: 1 },
      ...(p2 ? [{ productId: p2.id, qty: 2 }] : []),
    ];
  });
  const [bundleTargetOutletId, setBundleTargetOutletId] = useState<string>('all');
  const [bundleTitle, setBundleTitle] = useState('');
  const [bundleSku, setBundleSku] = useState('');
  const [bundleBrand, setBundleBrand] = useState('');
  const [bundleCategoryId, setBundleCategoryId] = useState<ProductCategory>(
    (categories.find((c) => c.id === 'printers_office')?.id || categories[0]?.id || 'other') as ProductCategory
  );
  const [bundleSubCategoryId, setBundleSubCategoryId] = useState<string>('inktank_printers');
  const [bundleDescription, setBundleDescription] = useState('');
  const [bundleSellingPrice, setBundleSellingPrice] = useState<number>(0);
  const [bundleMrp, setBundleMrp] = useState<number>(0);
  const [bundleStock, setBundleStock] = useState<number>(15);
  const [bundleWarrantyMonths, setBundleWarrantyMonths] = useState<number>(12);
  const [bundleImages, setBundleImages] = useState<string[]>([]);
  const [bundleImageUrlInput, setBundleImageUrlInput] = useState('');
  const [confirmDeleteBundleId, setConfirmDeleteBundleId] = useState<string | null>(null);
  const [bundleSearch, setBundleSearch] = useState('');

  const bundlePricingSummary = useMemo(() => {
    let regularTotal = 0;
    let mrpTotal = 0;
    let totalUnits = 0;
    bundleItems.forEach((item) => {
      const p = products.find((x) => x.id === item.productId);
      if (!p) return;
      const qty = Math.max(1, Number(item.qty) || 1);
      regularTotal += (p.dealPrice || p.regularPrice) * qty;
      mrpTotal += p.mrp * qty;
      totalUnits += qty;
    });
    const effectiveSell = bundleSellingPrice > 0 ? bundleSellingPrice : regularTotal;
    const savings = Math.max(0, regularTotal - effectiveSell);
    const savingsPct = regularTotal > 0 ? Math.round((savings / regularTotal) * 100) : 0;
    return { regularTotal, mrpTotal, totalUnits, effectiveSell, savings, savingsPct };
  }, [bundleItems, products, bundleSellingPrice]);

  const selectedBundleCat = categories.find((c) => c.id === bundleCategoryId);

  const handleAutoFillBundleDetails = () => {
    const resolved = bundleItems
      .map((it) => ({
        prod: products.find((p) => p.id === it.productId),
        qty: Math.max(1, Number(it.qty) || 1),
      }))
      .filter((x): x is { prod: Product; qty: number } => Boolean(x.prod));

    if (resolved.length === 0) return;

    const first = resolved[0].prod;
    if (bundleType === 'qty_pack') {
      setBundleTitle(`${first.name} (Pack of ${resolved[0].qty})`);
      setBundleSku(`${first.sku}-PK${resolved[0].qty}`);
    } else {
      const parts = resolved.map((r) =>
        r.qty > 1 ? `${r.prod.brand} ${r.prod.name.split(' ').slice(0, 3).join(' ')} (x${r.qty})` : `${r.prod.brand} ${r.prod.name.split(' ').slice(0, 3).join(' ')}`
      );
      setBundleTitle(`${parts.join(' + ')} Combo Bundle`);
      setBundleSku(`JE-BND-${Date.now().toString().slice(-4)}`);
    }
    setBundleBrand(first.brand);
    setBundleCategoryId(first.categoryId);
    setBundleSubCategoryId(first.subCategoryId || '');
    const suggestedSell = Math.round(bundlePricingSummary.regularTotal * 0.92);
    setBundleSellingPrice(suggestedSell);
    setBundleMrp(bundlePricingSummary.mrpTotal);
    setBundleImages(
      Array.from(new Set(resolved.map((r) => r.prod.images[0]).filter(Boolean)))
    );
    setBundleDescription(
      `Special ${bundleType === 'qty_pack' ? 'Quantity Pack' : 'Multi-Product Bundle'} created by Catalogue Manager: ${resolved
        .map((r) => `${r.qty}x ${r.prod.name} (${r.prod.sku})`)
        .join(' + ')}.`
    );
  };

  const handleUploadBundleImages = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    Array.from(files).forEach((file) => {
      if (!file.type.startsWith('image/')) return;
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setBundleImages((prev) => [...prev, reader.result as string]);
        }
      };
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  };

  const resetBundleForm = () => {
    setEditingBundleId(null);
    setBundleTitle('');
    setBundleSku('');
    setBundleBrand('');
    setBundleDescription('');
    setBundleSellingPrice(0);
    setBundleMrp(0);
    setBundleStock(15);
    setBundleImages([]);
    setBundleTargetOutletId('all');
  };

  const handleStartEditBundle = (prod: Product) => {
    setEditingBundleId(prod.id);
    setBundleType(prod.bundleType || 'multi_product');
    setBundleItems(
      prod.bundleItems?.map((bi) => ({ productId: bi.productId, qty: bi.qty })) || []
    );
    setBundleTargetOutletId(prod.targetOutletId || 'all');
    setBundleTitle(prod.name);
    setBundleSku(prod.sku);
    setBundleBrand(prod.brand);
    setBundleCategoryId(prod.categoryId);
    setBundleSubCategoryId(prod.subCategoryId || '');
    setBundleDescription(prod.description);
    setBundleSellingPrice(prod.dealPrice || prod.regularPrice);
    setBundleMrp(prod.mrp);
    setBundleStock(prod.stock.onHand);
    setBundleWarrantyMonths(prod.warrantyMonths || 12);
    setBundleImages(prod.images || []);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveBundle = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      title: bundleTitle,
      sku: bundleSku,
      brand: bundleBrand,
      description: bundleDescription,
      categoryId: bundleCategoryId,
      subCategoryId: bundleSubCategoryId || undefined,
      bundleType,
      items: bundleType === 'qty_pack' ? bundleItems.slice(0, 1) : bundleItems,
      sellingPrice: bundleSellingPrice > 0 ? bundleSellingPrice : bundlePricingSummary.regularTotal,
      mrp: bundleMrp > 0 ? bundleMrp : bundlePricingSummary.mrpTotal,
      images: bundleImages,
      stockOnHand: bundleStock,
      targetOutletId: bundleTargetOutletId,
      warrantyMonths: bundleWarrantyMonths,
    };

    const res = editingBundleId
      ? updateBundleProduct(editingBundleId, payload)
      : createBundleProduct(payload);
    showToast(res.success ? 'success' : 'error', res.message);
    if (res.success) resetBundleForm();
  };

  // =========================================================================
  // TAB 2: BUY TOGETHER COMBOS (E.G., PRINTER + PAPER + INK) STATE
  // =========================================================================
  const [editingComboId, setEditingComboId] = useState<string | null>(null);
  const [comboTitle, setComboTitle] = useState('');
  const [comboSubtitle, setComboSubtitle] = useState('');
  const [comboAnchorMode, setComboAnchorMode] = useState<'category' | 'product'>('category');
  const [comboAnchorCategoryId, setComboAnchorCategoryId] = useState<string>('printers_office');
  const [comboAnchorSubCategoryId, setComboAnchorSubCategoryId] = useState<string>('inktank_printers');
  const [comboAnchorProductId, setComboAnchorProductId] = useState<string>('prod-prt-001');
  const [comboCompanions, setComboCompanions] = useState<Array<{ productId: string; qty: number }>>([
    { productId: 'prod-prt-005', qty: 1 },
    { productId: 'prod-prt-006', qty: 1 },
  ]);
  const [comboDiscountPct, setComboDiscountPct] = useState<number>(8);
  const [comboTargetOutletId, setComboTargetOutletId] = useState<string>('all');
  const [confirmDeleteComboId, setConfirmDeleteComboId] = useState<string | null>(null);

  const selectedComboAnchorCat = categories.find((c) => c.id === comboAnchorCategoryId);

  const resetComboForm = () => {
    setEditingComboId(null);
    setComboTitle('');
    setComboSubtitle('');
    setComboDiscountPct(8);
    setComboTargetOutletId('all');
  };

  const handleStartEditCombo = (c: BuyTogetherComboRule) => {
    setEditingComboId(c.id);
    setComboTitle(c.title);
    setComboSubtitle(c.subtitle || '');
    if (c.anchorProductId) {
      setComboAnchorMode('product');
      setComboAnchorProductId(c.anchorProductId);
    } else {
      setComboAnchorMode('category');
      setComboAnchorCategoryId(c.anchorCategoryId || categories[0]?.id || '');
      setComboAnchorSubCategoryId(c.anchorSubCategoryId || '');
    }
    setComboCompanions(c.companionItems.map((ci) => ({ ...ci })));
    setComboDiscountPct(c.discountPercent);
    setComboTargetOutletId(c.targetOutletId || 'all');
  };

  const handleSaveCombo = (e: React.FormEvent) => {
    e.preventDefault();
    const res = saveBuyTogetherCombo({
      id: editingComboId || undefined,
      title: comboTitle,
      subtitle: comboSubtitle,
      anchorProductId: comboAnchorMode === 'product' ? comboAnchorProductId : undefined,
      anchorCategoryId: comboAnchorMode === 'category' ? comboAnchorCategoryId : undefined,
      anchorSubCategoryId:
        comboAnchorMode === 'category' && comboAnchorSubCategoryId
          ? comboAnchorSubCategoryId
          : undefined,
      companionItems: comboCompanions,
      discountPercent: comboDiscountPct,
      targetOutletId: comboTargetOutletId,
      isActive: true,
    });
    showToast(res.success ? 'success' : 'error', res.message);
    if (res.success) resetComboForm();
  };

  // =========================================================================
  // TAB 3: CATEGORY-BASED SMART PRODUCT SUGGESTION RULES STATE
  // =========================================================================
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [ruleName, setRuleName] = useState('');
  const [ruleSourceCatId, setRuleSourceCatId] = useState<string>('printers_office');
  const [ruleSourceSubCatId, setRuleSourceSubCatId] = useState<string>('');
  const [ruleSourceKeywords, setRuleSourceKeywords] = useState('printer, inktank, thermal');
  const [ruleRelatedCatIds, setRuleRelatedCatIds] = useState<string[]>([
    'printers_office',
    'computer_accessories',
  ]);
  const [ruleRelatedKeywords, setRuleRelatedKeywords] = useState(
    'paper, a4, ink, thermal, toner, cartridge'
  );
  const [ruleIncludeOtherBrands, setRuleIncludeOtherBrands] = useState(true);
  const [rulePinnedIds, setRulePinnedIds] = useState<string[]>([]);
  const [confirmDeleteRuleId, setConfirmDeleteRuleId] = useState<string | null>(null);

  // Simulator product selector
  const [previewProductId, setPreviewProductId] = useState<string>(
    products.find((p) => p.id === 'prod-prt-001')?.id || products[0]?.id || ''
  );

  const previewProduct = products.find((p) => p.id === previewProductId) || products[0] || null;
  const livePreviewSuggestions = useMemo(
    () =>
      computeSmartProductSuggestions(
        previewProduct,
        products,
        smartSuggestionRules,
        buyTogetherCombos
      ),
    [previewProduct, products, smartSuggestionRules, buyTogetherCombos]
  );

  const resetRuleForm = () => {
    setEditingRuleId(null);
    setRuleName('');
    setRuleSourceKeywords('');
    setRuleRelatedKeywords('');
    setRulePinnedIds([]);
  };

  const handleStartEditRule = (rule: SmartCategorySuggestionRule) => {
    setEditingRuleId(rule.id);
    setRuleName(rule.name);
    setRuleSourceCatId(rule.sourceCategoryId);
    setRuleSourceSubCatId(rule.sourceSubCategoryId || '');
    setRuleSourceKeywords(rule.sourceKeywords.join(', '));
    setRuleRelatedCatIds(rule.relatedCategoryIds);
    setRuleRelatedKeywords(rule.relatedKeywords.join(', '));
    setRuleIncludeOtherBrands(rule.includeOtherBrandsInSameCategory);
    setRulePinnedIds(rule.pinnedProductIds);
  };

  const handleSaveRule = (e: React.FormEvent) => {
    e.preventDefault();
    const res = saveSmartSuggestionRule({
      id: editingRuleId || undefined,
      name: ruleName,
      sourceCategoryId: ruleSourceCatId,
      sourceSubCategoryId: ruleSourceSubCatId || undefined,
      sourceKeywords: ruleSourceKeywords
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean),
      relatedCategoryIds: ruleRelatedCatIds,
      relatedKeywords: ruleRelatedKeywords
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean),
      includeOtherBrandsInSameCategory: ruleIncludeOtherBrands,
      pinnedProductIds: rulePinnedIds,
      isActive: true,
    });
    showToast(res.success ? 'success' : 'error', res.message);
    if (res.success) resetRuleForm();
  };

  // =========================================================================
  // TAB 4: CATALOGUE STAFF TEAM STATE
  // =========================================================================
  const [staffName, setStaffName] = useState('');
  const [staffPhone, setStaffPhone] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [confirmDeleteStaffId, setConfirmDeleteStaffId] = useState<string | null>(null);

  const handleCreateStaff = (e: React.FormEvent) => {
    e.preventDefault();
    const res = createCatalogueStaffAccount({
      name: staffName,
      phone: staffPhone,
      email: staffEmail,
      password: staffPassword,
    });
    showToast(res.success ? 'success' : 'error', res.message);
    if (res.success) {
      setStaffName('');
      setStaffPhone('');
      setStaffEmail('');
      setStaffPassword('');
    }
  };

  const filteredBundles = useMemo(() => {
    const q = bundleSearch.trim().toLowerCase();
    if (!q) return bundleProducts;
    return bundleProducts.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        b.sku.toLowerCase().includes(q) ||
        (b.targetOutletName || '').toLowerCase().includes(q)
    );
  }, [bundleProducts, bundleSearch]);

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="rounded-2xl bg-linear-to-r from-slate-900 via-purple-950 to-indigo-950 text-white p-5 sm:p-6 border border-purple-800/40 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-purple-500/20 border border-purple-400/30 text-purple-200 text-[11px] font-bold">
                <PackagePlus className="w-3.5 h-3.5" />
                Catalogue Manager &amp; Staff Merchandising Studio
              </span>
              {canEdit ? (
                <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-200 text-[11px] font-bold">
                  Full Edit &amp; Publish Access
                </span>
              ) : (
                <span className="px-2.5 py-1 rounded-full bg-amber-500/20 border border-amber-400/30 text-amber-200 text-[11px] font-bold flex items-center gap-1">
                  <Lock className="w-3 h-3" /> Read-Only Audit View
                </span>
              )}
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight">
              SKU Bundles, Store Relisting, Smart Suggestions &amp; Buy-Together Combos
            </h2>
            <p className="text-xs sm:text-sm text-purple-200/90 max-w-3xl">
              Create Qty-based Packs or Multi-Product Bundles from existing SKUs, upload custom
              images &amp; titles, relist for any specific store, and configure category-based Smart
              Suggestions &amp; &ldquo;Buy Printer + Paper + Ink&rdquo; combos.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2 shrink-0">
            <div className="bg-white/10 rounded-xl px-3 py-2 border border-white/10">
              <span className="text-[10px] uppercase text-purple-200 font-bold block">
                SKU Bundles
              </span>
              <span className="text-lg font-extrabold">{bundleProducts.length}</span>
            </div>
            <div className="bg-white/10 rounded-xl px-3 py-2 border border-white/10">
              <span className="text-[10px] uppercase text-emerald-300 font-bold block">
                Buy Together
              </span>
              <span className="text-lg font-extrabold">{buyTogetherCombos.length}</span>
            </div>
            <div className="bg-white/10 rounded-xl px-3 py-2 border border-white/10">
              <span className="text-[10px] uppercase text-sky-300 font-bold block">
                Smart Rules
              </span>
              <span className="text-lg font-extrabold">{smartSuggestionRules.length}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Super Admin Read-Only Notice with 1-Click Role Switch */}
      {!canEdit && isSuperAdmin && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-start gap-2">
            <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <p className="font-semibold">
              SKU Bundles, Store Relistings, Smart Suggestions, and Buy-Together Combos are managed
              exclusively by <strong>Catalogue Manager</strong> and{' '}
              <strong>Catalogue Staff</strong>. Switch to Catalogue Manager preview to create or
              edit.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCurrentRole('category_manager')}
            className="px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-extrabold flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <ArrowRightLeft className="w-3.5 h-3.5" />
            <span>Switch to Catalogue Manager</span>
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 bg-slate-100 p-1.5 rounded-xl border border-slate-200">
        <button
          type="button"
          onClick={() => setActiveTab('bundles')}
          className={`px-3.5 py-2 rounded-lg text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition-colors ${
            activeTab === 'bundles'
              ? 'bg-purple-600 text-white shadow-xs'
              : 'text-slate-700 hover:bg-white'
          }`}
        >
          <PackagePlus className="w-4 h-4" />
          <span>SKU Bundles / Qty Packs &amp; Store Relisting ({bundleProducts.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('buy_together')}
          className={`px-3.5 py-2 rounded-lg text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition-colors ${
            activeTab === 'buy_together'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-slate-700 hover:bg-white'
          }`}
        >
          <ShoppingBag className="w-4 h-4" />
          <span>Buy Together Combos ({buyTogetherCombos.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('smart_rules')}
          className={`px-3.5 py-2 rounded-lg text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition-colors ${
            activeTab === 'smart_rules'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-slate-700 hover:bg-white'
          }`}
        >
          <Sparkles className="w-4 h-4" />
          <span>Smart Category Suggestions ({smartSuggestionRules.length})</span>
        </button>

        {(isCatalogueManager || isSuperAdmin) && (
          <button
            type="button"
            onClick={() => setActiveTab('staff')}
            className={`px-3.5 py-2 rounded-lg text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition-colors ${
              activeTab === 'staff'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-700 hover:bg-white'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Catalogue Staff ({catalogueStaffList.length})</span>
          </button>
        )}
      </div>

      {/* Toast */}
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

      {/* ===================================================================== */}
      {/* TAB 1: SKU BUNDLE / QTY PACK & SPECIFIC-STORE RELISTING               */}
      {/* ===================================================================== */}
      {activeTab === 'bundles' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Creator / Editor Form */}
          <form
            onSubmit={handleSaveBundle}
            className="xl:col-span-6 bg-white rounded-2xl border border-slate-200 p-5 space-y-4 text-xs shadow-2xs h-fit"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                {editingBundleId ? (
                  <Pencil className="w-4 h-4 text-purple-600" />
                ) : (
                  <PackagePlus className="w-4 h-4 text-purple-600" />
                )}
                {editingBundleId
                  ? 'Update SKU Bundle / Store Relisting'
                  : 'Create SKU Bundle / Qty Pack & Relist for Store'}
              </h3>
              {editingBundleId && (
                <button
                  type="button"
                  onClick={resetBundleForm}
                  className="text-slate-500 hover:text-slate-900 font-bold cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            {/* Bundle Type Selector */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={!canEdit}
                onClick={() => {
                  setBundleType('qty_pack');
                  setBundleItems((prev) => [
                    { productId: prev[0]?.productId || baseProducts[0]?.id || '', qty: Math.max(2, prev[0]?.qty || 2) },
                  ]);
                }}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  bundleType === 'qty_pack'
                    ? 'border-purple-600 bg-purple-50 text-purple-950 ring-2 ring-purple-100'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span className="font-extrabold block">Qty-Based Pack (Single SKU)</span>
                <span className="text-[11px] text-slate-500">
                  e.g., Pack of 2, 3, or 5 units of an existing SKU
                </span>
              </button>

              <button
                type="button"
                disabled={!canEdit}
                onClick={() => {
                  setBundleType('multi_product');
                  if (bundleItems.length < 2) {
                    const second =
                      baseProducts.find((p) => p.id !== bundleItems[0]?.productId) || baseProducts[0];
                    setBundleItems([
                      bundleItems[0] || { productId: baseProducts[0]?.id || '', qty: 1 },
                      { productId: second?.id || '', qty: 1 },
                    ]);
                  }
                }}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  bundleType === 'multi_product'
                    ? 'border-purple-600 bg-purple-50 text-purple-950 ring-2 ring-purple-100'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span className="font-extrabold block">Multiple Product Bundle</span>
                <span className="text-[11px] text-slate-500">
                  e.g., Printer + A4 Paper + 4-Color Ink Kit
                </span>
              </button>
            </div>

            {/* Existing SKUs Picker */}
            <div className="space-y-2 rounded-xl bg-slate-50 border border-slate-200 p-3.5">
              <div className="flex items-center justify-between">
                <label className="font-extrabold text-slate-800">
                  {bundleType === 'qty_pack'
                    ? 'Select Existing SKU & Pack Quantity *'
                    : 'Select Existing SKUs & Quantities in Bundle *'}
                </label>
                {bundleType === 'multi_product' && canEdit && (
                  <button
                    type="button"
                    onClick={() =>
                      setBundleItems([
                        ...bundleItems,
                        { productId: baseProducts[0]?.id || '', qty: 1 },
                      ])
                    }
                    className="text-purple-700 font-extrabold hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add SKU
                  </button>
                )}
              </div>

              {(bundleType === 'qty_pack' ? bundleItems.slice(0, 1) : bundleItems).map(
                (item, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <select
                      disabled={!canEdit}
                      value={item.productId}
                      onChange={(e) => {
                        const next = [...bundleItems];
                        next[idx] = { ...next[idx], productId: e.target.value };
                        setBundleItems(next);
                      }}
                      className="col-span-8 px-2.5 py-2 rounded-lg border border-slate-300 bg-white font-semibold"
                    >
                      {baseProducts.map((p) => (
                        <option key={p.id} value={p.id}>
                          [{p.sku}] {p.brand} — {p.name} ({formatINR(p.dealPrice || p.regularPrice)})
                        </option>
                      ))}
                    </select>
                    <div className="col-span-3 flex items-center gap-1">
                      <span className="text-[11px] font-bold text-slate-500">Qty</span>
                      <input
                        type="number"
                        disabled={!canEdit}
                        min={bundleType === 'qty_pack' ? 2 : 1}
                        value={item.qty}
                        onChange={(e) => {
                          const minQty = bundleType === 'qty_pack' ? 2 : 1;
                          const next = [...bundleItems];
                          next[idx] = {
                            ...next[idx],
                            qty: Math.max(minQty, Number(e.target.value) || minQty),
                          };
                          setBundleItems(next);
                        }}
                        className="w-full px-2 py-2 rounded-lg border border-slate-300 bg-white font-mono font-bold text-center"
                      />
                    </div>
                    {bundleType === 'multi_product' && bundleItems.length > 2 && canEdit && (
                      <button
                        type="button"
                        onClick={() => setBundleItems(bundleItems.filter((_, i) => i !== idx))}
                        className="col-span-1 p-2 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200">
                <div className="text-[11px] font-bold text-slate-600">
                  Combined Component Value:{' '}
                  <span className="font-mono text-slate-900">
                    {formatINR(bundlePricingSummary.regularTotal)}
                  </span>{' '}
                  (MRP {formatINR(bundlePricingSummary.mrpTotal)})
                </div>
                {canEdit && (
                  <button
                    type="button"
                    onClick={handleAutoFillBundleDetails}
                    className="px-2.5 py-1 rounded-lg bg-purple-100 hover:bg-purple-200 text-purple-900 text-[11px] font-extrabold cursor-pointer"
                  >
                    Auto-Fill Title, Price &amp; Images
                  </button>
                )}
              </div>
            </div>

            {/* Target Store Relisting */}
            <div className="rounded-xl bg-blue-50/70 border border-blue-200 p-3.5 space-y-1.5">
              <label className="font-extrabold text-blue-950 flex items-center gap-1.5">
                <Store className="w-4 h-4 text-blue-600" />
                Relist For Specific Store / Outlet
              </label>
              <select
                disabled={!canEdit}
                value={bundleTargetOutletId}
                onChange={(e) => setBundleTargetOutletId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-blue-300 bg-white font-bold text-slate-900"
              >
                <option value="all">All Stores (Master Catalogue Listing)</option>
                {outlets.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name} ({o.code} · {o.city})
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-blue-800">
                Relists this SKU pack/bundle directly for the selected store with its own custom
                title, image, price, and inventory like a normal product listing.
              </p>
            </div>

            {/* Listing Title, SKU, Brand */}
            <div className="space-y-3">
              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  Custom Relisting Product Title *
                </label>
                <input
                  type="text"
                  required
                  disabled={!canEdit}
                  value={bundleTitle}
                  onChange={(e) => setBundleTitle(e.target.value)}
                  placeholder="e.g., HP Smart Tank 580 + JK A4 Paper (2 Reams) + 4-Color Ink Office Pack"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Bundle / Pack SKU Code
                  </label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={bundleSku}
                    onChange={(e) => setBundleSku(e.target.value)}
                    placeholder="Auto-generated if blank"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Brand Name</label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={bundleBrand}
                    onChange={(e) => setBundleBrand(e.target.value)}
                    placeholder="e.g., HP / Multi-Brand Combo"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Category</label>
                  <select
                    disabled={!canEdit}
                    value={bundleCategoryId}
                    onChange={(e) => {
                      const nextCatId = e.target.value as ProductCategory;
                      setBundleCategoryId(nextCatId);
                      const nextCat = categories.find((c) => c.id === nextCatId);
                      setBundleSubCategoryId(nextCat?.subCategories?.[0]?.id || '');
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Subcategory</label>
                  <select
                    disabled={!canEdit}
                    value={bundleSubCategoryId}
                    onChange={(e) => setBundleSubCategoryId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                  >
                    <option value="">-- Optional Subcategory --</option>
                    {(selectedBundleCat?.subCategories || []).map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Custom Image Upload (Like Normal Product Listing) */}
              <div className="space-y-2 rounded-xl border border-slate-200 p-3.5 bg-slate-50/70">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="font-extrabold text-slate-800 flex items-center gap-1.5">
                    <ImageIcon className="w-4 h-4 text-purple-600" />
                    Upload Bundle / Relisting Images
                  </label>
                  {canEdit && (
                    <div className="flex items-center gap-1.5">
                      <input
                        ref={imageInputRef}
                        type="file"
                        accept="image/*"
                        multiple
                        onChange={handleUploadBundleImages}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => imageInputRef.current?.click()}
                        className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-extrabold flex items-center gap-1 cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Upload Photo</span>
                      </button>
                    </div>
                  )}
                </div>

                {canEdit && (
                  <div className="flex gap-2">
                    <input
                      type="url"
                      value={bundleImageUrlInput}
                      onChange={(e) => setBundleImageUrlInput(e.target.value)}
                      placeholder="Or paste custom product image URL..."
                      className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-[11px]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!bundleImageUrlInput.trim()) return;
                        setBundleImages((prev) => [...prev, bundleImageUrlInput.trim()]);
                        setBundleImageUrlInput('');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 font-bold text-[11px] cursor-pointer"
                    >
                      Add URL
                    </button>
                  </div>
                )}

                {bundleImages.length > 0 ? (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {bundleImages.map((img, i) => (
                      <div
                        key={i}
                        className="relative w-16 h-16 rounded-xl border border-slate-200 bg-white overflow-hidden"
                      >
                        <img src={img} alt="Bundle preview" className="w-full h-full object-cover" />
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() =>
                              setBundleImages((prev) => prev.filter((_, idx) => idx !== i))
                            }
                            className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-slate-900/80 text-white flex items-center justify-center cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500">
                    Upload a custom bundle image above, or component SKU images will be attached automatically.
                  </p>
                )}
              </div>

              {/* Pricing & Stock */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Bundle Price (₹) *</label>
                  <input
                    type="number"
                    min={1}
                    disabled={!canEdit}
                    value={bundleSellingPrice || ''}
                    onChange={(e) => setBundleSellingPrice(Math.max(0, Number(e.target.value) || 0))}
                    placeholder={String(bundlePricingSummary.regularTotal)}
                    className="w-full px-2.5 py-2 rounded-xl border border-emerald-300 bg-emerald-50/40 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Bundle MRP (₹)</label>
                  <input
                    type="number"
                    min={1}
                    disabled={!canEdit}
                    value={bundleMrp || ''}
                    onChange={(e) => setBundleMrp(Math.max(0, Number(e.target.value) || 0))}
                    placeholder={String(bundlePricingSummary.mrpTotal)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-300 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Stock Qty</label>
                  <input
                    type="number"
                    min={0}
                    disabled={!canEdit}
                    value={bundleStock}
                    onChange={(e) => setBundleStock(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-300 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Warranty (Mo)</label>
                  <input
                    type="number"
                    min={0}
                    disabled={!canEdit}
                    value={bundleWarrantyMonths}
                    onChange={(e) => setBundleWarrantyMonths(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-300 font-mono font-bold"
                  />
                </div>
              </div>

              {bundlePricingSummary.savings > 0 && (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-[11px] font-bold text-emerald-900 flex items-center justify-between">
                  <span>Customer Bundle Savings Preview</span>
                  <span className="font-mono">
                    Save {formatINR(bundlePricingSummary.savings)} ({bundlePricingSummary.savingsPct}% OFF)
                  </span>
                </div>
              )}

              <div>
                <label className="font-bold text-slate-700 block mb-1">Listing Description</label>
                <textarea
                  rows={2}
                  disabled={!canEdit}
                  value={bundleDescription}
                  onChange={(e) => setBundleDescription(e.target.value)}
                  placeholder="Describe what customers receive in this pack or multi-product bundle..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
            </div>

            {canEdit && (
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-extrabold cursor-pointer"
              >
                {editingBundleId
                  ? 'Save Updated Bundle / Store Relisting'
                  : 'Publish SKU Bundle / Store Relisting'}
              </button>
            )}
          </form>

          {/* Published Bundles & Store Relistings List */}
          <div className="xl:col-span-6 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={bundleSearch}
                onChange={(e) => setBundleSearch(e.target.value)}
                placeholder="Search SKU bundles, packs or target stores..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
              />
            </div>

            {filteredBundles.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-xs text-slate-500">
                No SKU bundles or store relistings created yet.
              </div>
            ) : (
              filteredBundles.map((bnd) => {
                const sellPrice = bnd.dealPrice || bnd.regularPrice;
                return (
                  <div
                    key={bnd.id}
                    className={`bg-white rounded-2xl border p-4 space-y-3 shadow-2xs ${
                      editingBundleId === bnd.id
                        ? 'border-purple-400 ring-2 ring-purple-100'
                        : 'border-slate-200'
                    }`}
                  >
                    <div className="flex gap-3">
                      <img
                        src={bnd.images[0]}
                        alt={bnd.name}
                        className="w-16 h-16 rounded-xl object-cover border border-slate-200 bg-slate-50 shrink-0"
                      />
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-md bg-purple-100 text-purple-900 text-[10px] font-extrabold uppercase">
                            {bnd.badge ||
                              (bnd.bundleType === 'qty_pack' ? 'QTY PACK' : 'MULTI-SKU BUNDLE')}
                          </span>
                          <span className="font-mono text-[10px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                            {bnd.sku}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-800 border border-blue-200 text-[10px] font-bold flex items-center gap-1">
                            <Store className="w-3 h-3" />
                            {bnd.targetOutletName || 'All Stores'}
                          </span>
                        </div>
                        <h4 className="text-xs sm:text-sm font-extrabold text-slate-900 line-clamp-2">
                          {bnd.name}
                        </h4>
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono font-black text-slate-900">
                            {formatINR(sellPrice)}
                          </span>
                          {bnd.mrp > sellPrice && (
                            <span className="font-mono text-slate-400 line-through text-[11px]">
                              {formatINR(bnd.mrp)}
                            </span>
                          )}
                          <span className="text-[11px] font-bold text-emerald-700">
                            Stock: {bnd.stock.onHand}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Included Component SKUs */}
                    {bnd.bundleItems && bnd.bundleItems.length > 0 && (
                      <div className="bg-slate-50 rounded-xl p-2.5 border border-slate-100 space-y-1">
                        <span className="text-[10px] uppercase font-bold text-slate-400 block">
                          Included Existing SKUs
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {bnd.bundleItems.map((bi, i) => (
                            <span
                              key={i}
                              className="px-2 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-semibold text-slate-800"
                            >
                              <strong className="text-purple-700">{bi.qty}×</strong> {bi.name}{' '}
                              <span className="font-mono text-[10px] text-slate-400">({bi.sku})</span>
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedProductForDetail(bnd);
                          setActiveModal('product_detail');
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Preview</span>
                      </button>

                      {canEdit && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleStartEditBundle(bnd)}
                            className="px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>

                          {confirmDeleteBundleId === bnd.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  const res = deleteBundleProduct(bnd.id);
                                  showToast(res.success ? 'success' : 'error', res.message);
                                  setConfirmDeleteBundleId(null);
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-extrabold cursor-pointer"
                              >
                                Confirm Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteBundleId(null)}
                                className="px-2 py-1.5 rounded-lg bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteBundleId(bnd.id)}
                              className="p-1.5 rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-600 cursor-pointer"
                              title="Delete Bundle"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: BUY TOGETHER COMBOS (E.G., BUY PRINTER + PAPER + INK)          */}
      {/* ===================================================================== */}
      {activeTab === 'buy_together' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <form
            onSubmit={handleSaveCombo}
            className="xl:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 space-y-3.5 text-xs shadow-2xs h-fit"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-emerald-600" />
                {editingComboId ? 'Update Buy Together Combo' : 'Create Buy Together Combo'}
              </h3>
              {editingComboId && (
                <button
                  type="button"
                  onClick={resetComboForm}
                  className="text-slate-500 hover:text-slate-900 font-bold cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <p className="text-[11px] text-slate-600">
              Displayed right on the customer&apos;s Product Page so they can buy companion items in
              1 click (e.g., <strong>Printer + A4 Printer Paper + 4-Color Ink</strong>).
            </p>

            <div>
              <label className="font-bold text-slate-700 block mb-1">Combo Headline *</label>
              <input
                type="text"
                required
                disabled={!canEdit}
                value={comboTitle}
                onChange={(e) => setComboTitle(e.target.value)}
                placeholder="e.g., Buy Printer + A4 Paper + 4-Color Ink Together"
                className="w-full px-3 py-2 rounded-xl border border-slate-300"
              />
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">Subtitle / Pitch</label>
              <input
                type="text"
                disabled={!canEdit}
                value={comboSubtitle}
                onChange={(e) => setComboSubtitle(e.target.value)}
                placeholder="e.g., Complete ready-to-print office starter kit"
                className="w-full px-3 py-2 rounded-xl border border-slate-300"
              />
            </div>

            {/* Anchor Mode */}
            <div className="space-y-2 rounded-xl bg-slate-50 border border-slate-200 p-3">
              <label className="font-extrabold text-slate-800 block">
                Show This Combo On Which Product Pages?
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={!canEdit}
                  onClick={() => setComboAnchorMode('category')}
                  className={`py-2 px-3 rounded-lg font-bold border cursor-pointer ${
                    comboAnchorMode === 'category'
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white text-slate-700 border-slate-300'
                  }`}
                >
                  Entire Category / Subcategory
                </button>
                <button
                  type="button"
                  disabled={!canEdit}
                  onClick={() => setComboAnchorMode('product')}
                  className={`py-2 px-3 rounded-lg font-bold border cursor-pointer ${
                    comboAnchorMode === 'product'
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white text-slate-700 border-slate-300'
                  }`}
                >
                  Specific Product SKU
                </button>
              </div>

              {comboAnchorMode === 'category' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  <select
                    disabled={!canEdit}
                    value={comboAnchorCategoryId}
                    onChange={(e) => {
                      setComboAnchorCategoryId(e.target.value);
                      setComboAnchorSubCategoryId('');
                    }}
                    className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white font-semibold"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <select
                    disabled={!canEdit}
                    value={comboAnchorSubCategoryId}
                    onChange={(e) => setComboAnchorSubCategoryId(e.target.value)}
                    className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white font-semibold"
                  >
                    <option value="">All Subcategories</option>
                    {(selectedComboAnchorCat?.subCategories || []).map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <select
                  disabled={!canEdit}
                  value={comboAnchorProductId}
                  onChange={(e) => setComboAnchorProductId(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white font-semibold"
                >
                  {baseProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      [{p.sku}] {p.brand} — {p.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Companion Products */}
            <div className="space-y-2 rounded-xl bg-emerald-50/60 border border-emerald-200 p-3">
              <div className="flex items-center justify-between">
                <label className="font-extrabold text-emerald-950">
                  Companion Products (+ Paper, + Ink, etc.) *
                </label>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() =>
                      setComboCompanions([
                        ...comboCompanions,
                        { productId: baseProducts[0]?.id || '', qty: 1 },
                      ])
                    }
                    className="text-emerald-700 font-extrabold hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Companion
                  </button>
                )}
              </div>

              {comboCompanions.map((ci, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <select
                    disabled={!canEdit}
                    value={ci.productId}
                    onChange={(e) => {
                      const next = [...comboCompanions];
                      next[idx] = { ...next[idx], productId: e.target.value };
                      setComboCompanions(next);
                    }}
                    className="col-span-8 px-2.5 py-2 rounded-lg border border-emerald-300 bg-white font-semibold"
                  >
                    {baseProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        [{p.sku}] {p.name} ({formatINR(p.dealPrice || p.regularPrice)})
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    disabled={!canEdit}
                    value={ci.qty}
                    onChange={(e) => {
                      const next = [...comboCompanions];
                      next[idx] = { ...next[idx], qty: Math.max(1, Number(e.target.value) || 1) };
                      setComboCompanions(next);
                    }}
                    className="col-span-3 px-2 py-2 rounded-lg border border-emerald-300 bg-white font-mono font-bold text-center"
                  />
                  {comboCompanions.length > 1 && canEdit && (
                    <button
                      type="button"
                      onClick={() =>
                        setComboCompanions(comboCompanions.filter((_, i) => i !== idx))
                      }
                      className="col-span-1 p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  Extra Combo Discount (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  disabled={!canEdit}
                  value={comboDiscountPct}
                  onChange={(e) =>
                    setComboDiscountPct(Math.max(0, Math.min(50, Number(e.target.value) || 0)))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono font-bold"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Store Scope</label>
                <select
                  disabled={!canEdit}
                  value={comboTargetOutletId}
                  onChange={(e) => setComboTargetOutletId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                >
                  <option value="all">All Stores</option>
                  {outlets.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {canEdit && (
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer"
              >
                {editingComboId ? 'Update Buy Together Combo' : 'Publish Buy Together Combo'}
              </button>
            )}
          </form>

          {/* Existing Buy Together Combos List */}
          <div className="xl:col-span-7 space-y-3">
            {buyTogetherCombos.map((combo) => {
              const anchorCat = categories.find((c) => c.id === combo.anchorCategoryId);
              const anchorProd = combo.anchorProductId
                ? products.find((p) => p.id === combo.anchorProductId)
                : undefined;

              return (
                <div
                  key={combo.id}
                  className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-2xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold ${
                            combo.isActive
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {combo.isActive ? 'Live on Product Pages' : 'Paused'}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 font-mono text-[10px] font-extrabold flex items-center gap-0.5">
                          <Percent className="w-3 h-3" /> {combo.discountPercent}% Combo Savings
                        </span>
                      </div>
                      <h4 className="text-sm font-extrabold text-slate-900">{combo.title}</h4>
                      {combo.subtitle && (
                        <p className="text-xs text-slate-500">{combo.subtitle}</p>
                      )}
                      <p className="text-[11px] font-semibold text-blue-700">
                        Trigger:{' '}
                        {anchorProd
                          ? `Product "${anchorProd.name}"`
                          : `Category "${anchorCat?.name || combo.anchorCategoryId}"${
                              combo.anchorSubCategoryId ? ` → ${combo.anchorSubCategoryId}` : ''
                            }`}
                      </p>
                    </div>

                    {canEdit && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleStartEditCombo(combo)}
                          className="px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const res = toggleBuyTogetherCombo(combo.id);
                            showToast(res.success ? 'success' : 'error', res.message);
                          }}
                          className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer"
                          title={combo.isActive ? 'Pause' : 'Activate'}
                        >
                          {combo.isActive ? (
                            <ToggleRight className="w-4 h-4 text-emerald-600" />
                          ) : (
                            <ToggleLeft className="w-4 h-4 text-slate-400" />
                          )}
                        </button>
                        {confirmDeleteComboId === combo.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                const res = deleteBuyTogetherCombo(combo.id);
                                showToast(res.success ? 'success' : 'error', res.message);
                                setConfirmDeleteComboId(null);
                              }}
                              className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteComboId(null)}
                              className="px-2 py-1 rounded-lg bg-slate-200 text-slate-700 text-[11px] font-bold cursor-pointer"
                            >
                              No
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteComboId(combo.id)}
                            className="p-1.5 rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Visual Companion Chain */}
                  <div className="flex flex-wrap items-center gap-2 bg-slate-50 rounded-xl p-2.5 border border-slate-100 text-[11px]">
                    <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-white font-bold">
                      Main Product ({anchorProd ? anchorProd.brand : anchorCat?.name || 'Anchor'})
                    </span>
                    {combo.companionItems.map((ci, i) => {
                      const comp = products.find((p) => p.id === ci.productId);
                      return (
                        <React.Fragment key={i}>
                          <span className="font-black text-emerald-600">+</span>
                          <span className="px-2.5 py-1 rounded-lg bg-white border border-emerald-200 font-bold text-slate-800">
                            {ci.qty}× {comp?.name || ci.productId}{' '}
                            {comp && (
                              <span className="font-mono text-emerald-700">
                                ({formatINR(comp.dealPrice || comp.regularPrice)})
                              </span>
                            )}
                          </span>
                        </React.Fragment>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: CATEGORY-BASED SMART PRODUCT SUGGESTION RULES & SIMULATOR      */}
      {/* ===================================================================== */}
      {activeTab === 'smart_rules' && (
        <div className="space-y-5">
          {/* Live Product Page Smart Suggestion Simulator */}
          <div className="bg-linear-to-r from-blue-50 to-indigo-50 rounded-2xl border border-blue-200 p-4 sm:p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-blue-600" />
                  Live Product Page Smart Suggestion Preview
                </h3>
                <p className="text-[11px] text-slate-600">
                  Test what customers see when they search &amp; open any product (e.g., HP Smart
                  Tank 580 Printer → Epson/Canon Printers, Thermal Printer, A4 Paper &amp; Ink).
                </p>
              </div>
              <select
                value={previewProductId}
                onChange={(e) => setPreviewProductId(e.target.value)}
                className="px-3 py-2 rounded-xl border border-blue-300 bg-white text-xs font-bold text-slate-900 max-w-sm"
              >
                {baseProducts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.brand} — {p.name}
                  </option>
                ))}
              </select>
            </div>

            {previewProduct && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div className="bg-white rounded-xl border border-blue-200 p-3 space-y-1.5">
                  <span className="text-[10px] uppercase font-extrabold text-blue-700 block">
                    Other Brand Alternatives ({livePreviewSuggestions.otherBrandProducts.length})
                  </span>
                  {livePreviewSuggestions.otherBrandProducts.length === 0 ? (
                    <span className="text-slate-400 text-[11px]">None matched</span>
                  ) : (
                    livePreviewSuggestions.otherBrandProducts.slice(0, 4).map((s) => (
                      <div key={s.product.id} className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-800 truncate">
                          {s.product.brand} {s.product.name}
                        </span>
                        <span className="text-[10px] font-bold text-blue-700 shrink-0">
                          {formatINR(s.product.dealPrice || s.product.regularPrice)}
                        </span>
                      </div>
                    ))
                  )}
                </div>

                <div className="bg-white rounded-xl border border-emerald-200 p-3 space-y-1.5">
                  <span className="text-[10px] uppercase font-extrabold text-emerald-700 block">
                    Companion Supplies &amp; Accessories ({livePreviewSuggestions.companionProducts.length})
                  </span>
                  {livePreviewSuggestions.companionProducts.length === 0 ? (
                    <span className="text-slate-400 text-[11px]">None matched</span>
                  ) : (
                    livePreviewSuggestions.companionProducts.slice(0, 4).map((s) => (
                      <div key={s.product.id} className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-800 truncate">
                          {s.product.name}
                        </span>
                        <span className="text-[10px] font-bold text-emerald-700 shrink-0">
                          {formatINR(s.product.dealPrice || s.product.regularPrice)}
                        </span>
                      </div>
                    ))
                  )}
                </div>

                <div className="bg-white rounded-xl border border-purple-200 p-3 space-y-1.5">
                  <span className="text-[10px] uppercase font-extrabold text-purple-700 block">
                    Buy Together Combos ({livePreviewSuggestions.buyTogetherCombos.length})
                  </span>
                  {livePreviewSuggestions.buyTogetherCombos.length === 0 ? (
                    <span className="text-slate-400 text-[11px]">None configured</span>
                  ) : (
                    livePreviewSuggestions.buyTogetherCombos.map((c) => (
                      <div key={c.rule.id} className="space-y-0.5">
                        <p className="font-bold text-slate-900 line-clamp-1">{c.rule.title}</p>
                        <p className="text-[11px] font-mono text-purple-700 font-bold">
                          Combo: {formatINR(c.comboTotal)} (Save {formatINR(c.savingsAmount)})
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            {/* Smart Rule Form */}
            <form
              onSubmit={handleSaveRule}
              className="xl:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 space-y-3.5 text-xs shadow-2xs h-fit"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                  <Layers className="w-4 h-4 text-blue-600" />
                  {editingRuleId ? 'Update Smart Suggestion Rule' : 'Add Category Suggestion Rule'}
                </h3>
                {editingRuleId && (
                  <button
                    type="button"
                    onClick={resetRuleForm}
                    className="text-slate-500 hover:text-slate-900 font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Rule Name *</label>
                <input
                  type="text"
                  required
                  disabled={!canEdit}
                  value={ruleName}
                  onChange={(e) => setRuleName(e.target.value)}
                  placeholder="e.g., Printer -> Other Brands, Thermal, Paper & Ink"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Source Category *</label>
                <select
                  disabled={!canEdit}
                  value={ruleSourceCatId}
                  onChange={(e) => {
                    setRuleSourceCatId(e.target.value);
                    setRuleSourceSubCatId('');
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-semibold"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  Source Trigger Keywords (comma-separated)
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={ruleSourceKeywords}
                  onChange={(e) => setRuleSourceKeywords(e.target.value)}
                  placeholder="printer, inktank, laser, thermal"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>

              <label className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl p-3 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!canEdit}
                  checked={ruleIncludeOtherBrands}
                  onChange={(e) => setRuleIncludeOtherBrands(e.target.checked)}
                  className="rounded"
                />
                <span className="font-bold text-slate-800">
                  Automatically recommend Other Brands &amp; Variants in same category (e.g., Epson,
                  Canon, Thermal Printer)
                </span>
              </label>

              <div>
                <label className="font-bold text-slate-700 block mb-1.5">
                  Related / Companion Categories to Suggest From
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {categories.map((c) => {
                    const checked = ruleRelatedCatIds.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        disabled={!canEdit}
                        onClick={() =>
                          setRuleRelatedCatIds((prev) =>
                            checked ? prev.filter((id) => id !== c.id) : [...prev, c.id]
                          )
                        }
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                          checked
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-white text-slate-700 border-slate-300'
                        }`}
                      >
                        {c.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  Recommended Companion Keywords (comma-separated)
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={ruleRelatedKeywords}
                  onChange={(e) => setRuleRelatedKeywords(e.target.value)}
                  placeholder="paper, a4, ink, toner, thermal, cable"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>

              {canEdit && (
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold cursor-pointer"
                >
                  {editingRuleId ? 'Update Smart Suggestion Rule' : 'Save Smart Suggestion Rule'}
                </button>
              )}
            </form>

            {/* Existing Rules List */}
            <div className="xl:col-span-7 space-y-3">
              {smartSuggestionRules.map((rule) => {
                const srcCat = categories.find((c) => c.id === rule.sourceCategoryId);
                return (
                  <div
                    key={rule.id}
                    className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5 shadow-2xs"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold ${
                              rule.isActive
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {rule.isActive ? 'Active' : 'Paused'}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-bold">
                            Source: {srcCat?.name || rule.sourceCategoryId}
                          </span>
                          {rule.includeOtherBrandsInSameCategory && (
                            <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 text-[10px] font-bold">
                              + Other Brands Enabled
                            </span>
                          )}
                        </div>
                        <h4 className="text-sm font-extrabold text-slate-900">{rule.name}</h4>
                      </div>

                      {canEdit && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleStartEditRule(rule)}
                            className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-bold cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const res = toggleSmartSuggestionRule(rule.id);
                              showToast(res.success ? 'success' : 'error', res.message);
                            }}
                            className="p-1.5 rounded-lg border border-slate-200 cursor-pointer"
                          >
                            {rule.isActive ? (
                              <ToggleRight className="w-4 h-4 text-emerald-600" />
                            ) : (
                              <ToggleLeft className="w-4 h-4 text-slate-400" />
                            )}
                          </button>
                          {confirmDeleteRuleId === rule.id ? (
                            <button
                              type="button"
                              onClick={() => {
                                const res = deleteSmartSuggestionRule(rule.id);
                                showToast(res.success ? 'success' : 'error', res.message);
                                setConfirmDeleteRuleId(null);
                              }}
                              className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                            >
                              Confirm
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteRuleId(rule.id)}
                              className="p-1.5 rounded-lg border border-rose-200 text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-1.5 text-[11px]">
                      {rule.relatedKeywords.map((kw, i) => (
                        <span
                          key={i}
                          className="px-2 py-0.5 rounded-md bg-slate-50 border border-slate-200 text-slate-700 font-semibold flex items-center gap-1"
                        >
                          <Tag className="w-3 h-3 text-blue-500" />
                          {kw}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 4: CATALOGUE STAFF TEAM (FOR CATALOGUE MANAGER & THEIR STAFF)     */}
      {/* ===================================================================== */}
      {activeTab === 'staff' && (isCatalogueManager || isSuperAdmin) && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <form
            onSubmit={handleCreateStaff}
            className="xl:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 space-y-3.5 text-xs shadow-2xs h-fit"
          >
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2 border-b border-slate-100 pb-2.5">
              <Users className="w-4 h-4 text-purple-600" />
              Create Catalogue Staff Login
            </h3>
            <p className="text-[11px] text-slate-600">
              Catalogue Staff can log in via Operational Login to create SKU Bundles, Store
              Relistings, Smart Suggestions, and Buy-Together Combos (like Printer + Paper + Ink).
            </p>
            <div>
              <label className="font-bold text-slate-700 block mb-1">Staff Full Name *</label>
              <input
                type="text"
                required
                value={staffName}
                onChange={(e) => setStaffName(e.target.value)}
                placeholder="e.g., Priya Verma"
                className="w-full px-3 py-2 rounded-xl border border-slate-300"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Mobile Number *</label>
                <input
                  type="tel"
                  required
                  value={staffPhone}
                  onChange={(e) => setStaffPhone(e.target.value)}
                  placeholder="+91 98XXXXXXXX"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Login Email *</label>
                <input
                  type="email"
                  required
                  value={staffEmail}
                  onChange={(e) => setStaffEmail(e.target.value)}
                  placeholder="cataloguestaff@store.com"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
            </div>
            <div>
              <label className="font-bold text-slate-700 block mb-1">Login Password *</label>
              <input
                type="text"
                required
                value={staffPassword}
                onChange={(e) => setStaffPassword(e.target.value)}
                placeholder="e.g., catstaff123"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold cursor-pointer"
            >
              Create Catalogue Staff Account
            </button>
          </form>

          <div className="xl:col-span-7 space-y-3">
            {catalogueStaffList.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
                No Catalogue Staff accounts created yet.
              </div>
            ) : (
              catalogueStaffList.map((st) => (
                <div
                  key={st.id}
                  className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-extrabold text-slate-900">{st.name}</span>
                      <span className="px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 text-[10px] font-extrabold">
                        Catalogue Staff
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                          st.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'
                        }`}
                      >
                        {st.isActive ? 'Active' : 'Disabled'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">
                      {st.email} · {st.phone}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const res = toggleCatalogueStaffAccount(st.id);
                        showToast(res.success ? 'success' : 'error', res.message);
                      }}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
                    >
                      {st.isActive ? 'Disable' : 'Activate'}
                    </button>
                    {confirmDeleteStaffId === st.id ? (
                      <button
                        type="button"
                        onClick={() => {
                          const res = deleteCatalogueStaffAccount(st.id);
                          showToast(res.success ? 'success' : 'error', res.message);
                          setConfirmDeleteStaffId(null);
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold cursor-pointer"
                      >
                        Confirm
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteStaffId(st.id)}
                        className="p-1.5 rounded-lg border border-rose-200 text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
