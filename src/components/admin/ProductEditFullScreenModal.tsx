import React, { useState } from 'react';
import { Product, ProductCategory } from '../../types';
import { useStore } from '../../context/StoreContext';
import { useActionConfirmation } from '../../context/ActionConfirmationContext';
import { formatINR } from '../../utils/currency';
import { normalizeEanNumbers } from '../../utils/ean';
import { EanNumbersInputSection } from './EanNumbersInputSection';
import { AutoplaySilentVideo, readVideoFileAsMediaUrl } from '../common/AutoplaySilentVideo';
import { ProductSettlementPreviewCard } from '../common/ProductSettlementPreviewCard';
import { WarrantyPolicyFormSection } from './WarrantyPolicyFormSection';
import {
  WarrantyPolicyState,
  resolveProductWarrantyPolicy,
  validateWarrantyPolicy,
  mergeWarrantyIntoDescription,
  parseTimeFrameToMonths,
  formatWarrantyProvidedByLabel,
  formatWarrantyClaimTypeLabel,
} from '../../utils/warrantyPolicy';
import {
  auditImageCopyrightUrl,
  detectUnsupportedAdvertisingClaims,
} from '../../utils/complianceGuards';
import { suggestProductAltTextApi } from '../../services/complianceService';
import {
  X,
  Save,
  Package,
  Tag,
  DollarSign,
  Layers,
  ShieldCheck,
  Image as ImageIcon,
  CheckCircle2,
  AlertTriangle,
  Plus,
  Trash2,
  Sparkles,
  ExternalLink,
  Info,
  Check,
  Video,
  Upload,
} from 'lucide-react';

interface ProductEditFullScreenModalProps {
  product: Product;
  isOpen: boolean;
  onClose: () => void;
  onSave: (updated: Product) => void;
  onRequestJeAssured?: (product: Product) => void;
  isSuperAdmin?: boolean;
}

export const ProductEditFullScreenModal: React.FC<ProductEditFullScreenModalProps> = ({
  product,
  isOpen,
  onClose,
  onSave,
  onRequestJeAssured,
  isSuperAdmin = true,
}) => {
  const { currentRole, approveProduct, rejectProduct, deleteProduct, storeChargeSettings, activeOutlet } = useStore();
  const { confirmAction } = useActionConfirmation();
  const isCatalogueManager = currentRole === 'category_manager' || currentRole === 'catalogue_manager';
  const isCatalogueOrAdmin = isSuperAdmin || isCatalogueManager || currentRole === 'super_admin';
  const canAdjustInventory = !isCatalogueOrAdmin && ['store_manager', 'outlet_owner', 'inventory_manager'].includes(currentRole);

  const [activeTab, setActiveTab] = useState<'basic' | 'pricing' | 'stock' | 'assured' | 'media'>('basic');

  // Form state
  const [name, setName] = useState(product.name);
  const [brand, setBrand] = useState(product.brand);
  const [sku, setSku] = useState(product.sku);
  const [eanNumbers, setEanNumbers] = useState<string[]>(() => {
    const initial = normalizeEanNumbers(product.eanNumbers, product.barcode);
    return initial.length > 0 ? initial : [''];
  });
  const [eanError, setEanError] = useState<string | null>(null);
  const [modelNumber, setModelNumber] = useState(product.modelNumber || '');
  const [categoryId, setCategoryId] = useState<ProductCategory>(product.categoryId);
  const [subCategoryName, setSubCategoryName] = useState(product.subCategoryName || '');
  const [status, setStatus] = useState<'published' | 'draft'>(product.status);

  // Pricing
  const [mrp, setMrp] = useState(product.mrp);
  const [regularPrice, setRegularPrice] = useState(product.regularPrice);
  const [dealPrice, setDealPrice] = useState(product.dealPrice || 0);
  const [purchaseCost, setPurchaseCost] = useState(product.purchaseCost);
  const [gstRate, setGstRate] = useState(product.gstRate || 18);
  const [hsnCode, setHsnCode] = useState(product.hsnCode || '8517');

  // Stock
  const [onHand, setOnHand] = useState(product.stock.onHand);
  const [reserved, setReserved] = useState(product.stock.reserved);
  const [minStockLevel, setMinStockLevel] = useState(product.stock.minStockLevel || 5);

  // Badges & Assured
  const [isJeAssured, setIsJeAssured] = useState(Boolean(product.isJeAssured));
  const [isTrending, setIsTrending] = useState(Boolean(product.isTrending));
  const [isBestSeller, setIsBestSeller] = useState(Boolean(product.isBestSeller));
  const [isNewArrival, setIsNewArrival] = useState(Boolean(product.isNewArrival));
  const [isFestiveDeal, setIsFestiveDeal] = useState(Boolean(product.isFestiveDeal));

  // Content & Warranty/Return Policy
  const [description, setDescription] = useState(product.description || '');
  const [shortDescription, setShortDescription] = useState(product.shortDescription || '');
  const [warrantyPolicy, setWarrantyPolicy] = useState<WarrantyPolicyState>(() =>
    resolveProductWarrantyPolicy(product)
  );
  const [warrantyError, setWarrantyError] = useState<string | null>(null);
  const [autoSyncWarrantyDesc, setAutoSyncWarrantyDesc] = useState<boolean>(true);
  const [images, setImages] = useState<string[]>(product.images && product.images.length > 0 ? product.images : ['']);
  const [newImageUrl, setNewImageUrl] = useState('');
  const [countryOfOrigin, setCountryOfOrigin] = useState(product.countryOfOrigin || '');
  const [importerName, setImporterName] = useState(product.importerName || product.manufacturerName || '');
  const [netQuantity, setNetQuantity] = useState(product.netQuantity || '');
  const [imageLicenseSource, setImageLicenseSource] = useState<NonNullable<Product['imageLicenseSource']>>(
    product.imageLicenseSource || 'unverified'
  );
  const [primaryAltText, setPrimaryAltText] = useState(product.imageAltTexts?.[0] || '');
  const [altTextLoading, setAltTextLoading] = useState(false);
  const [mainVideoUrl, setMainVideoUrl] = useState<string>(product.mainVideoUrl || '');
  const [useVideoAsBanner, setUseVideoAsBanner] = useState<boolean>(Boolean(product.useVideoAsBanner));
  const [videoUploadError, setVideoUploadError] = useState<string | null>(null);
  const [videoUploadNote, setVideoUploadNote] = useState<string | null>(null);
  const videoFileInputRef = React.useRef<HTMLInputElement | null>(null);
  const [reelVideoUrl, setReelVideoUrl] = useState<string>(product.reelVideoUrl || '');
  const [reelUploadError, setReelUploadError] = useState<string | null>(null);
  const [reelUploadNote, setReelUploadNote] = useState<string | null>(null);
  const reelFileInputRef = React.useRef<HTMLInputElement | null>(null);

  // Feedback toast
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [SavedMsgText, setSavedMsgText] = useState('');

  if (!isOpen) return null;

  const currentSellingPrice = dealPrice > 0 ? dealPrice : regularPrice;
  const exGstNetSelling = Math.round((currentSellingPrice / (1 + (Number(gstRate) || 18) / 100)) * 100) / 100;
  const grossMargin = Math.round(exGstNetSelling - purchaseCost);
  const grossMarginPct = exGstNetSelling > 0 ? Math.round((grossMargin / exGstNetSelling) * 100) : 0;
  const availableStock = Math.max(0, onHand - reserved);

  const handleAddImage = () => {
    if (newImageUrl.trim()) {
      setImages([...images, newImageUrl.trim()]);
      setNewImageUrl('');
    }
  };

  const handleRemoveImage = (index: number) => {
    setImages(images.filter((_, idx) => idx !== index));
  };

  const handleMainVideoFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setVideoUploadError(null);
    setVideoUploadNote(null);
    try {
      const result = await readVideoFileAsMediaUrl(file);
      setMainVideoUrl(result.url);
      setVideoUploadNote(
        result.mode === 'data_url'
          ? `Uploaded "${result.fileName}" (${result.sizeMb} MB) — saved permanently.`
          : `Loaded "${result.fileName}" (${result.sizeMb} MB) for live autoplay in this session. For permanent multi-session storage of large videos (>1.8 MB), paste a hosted MP4/WebM URL.`
      );
    } catch (err) {
      setVideoUploadError(err instanceof Error ? err.message : 'Failed to load video file.');
    }
  };

  const handleReelVideoFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setReelUploadError(null);
    setReelUploadNote(null);
    try {
      const result = await readVideoFileAsMediaUrl(file);
      setReelVideoUrl(result.url);
      setReelUploadNote(
        result.mode === 'data_url'
          ? `Uploaded reel "${result.fileName}" (${result.sizeMb} MB) — saved permanently.`
          : `Loaded reel "${result.fileName}" (${result.sizeMb} MB) for live playback in this session. For permanent multi-session storage (>1.8 MB), paste a hosted MP4/WebM URL.`
      );
    } catch (err) {
      setReelUploadError(err instanceof Error ? err.message : 'Failed to load reel video file.');
    }
  };

  const handleSave = (e?: React.FormEvent) => {
    if (e) e.preventDefault();

    const validEans = normalizeEanNumbers(eanNumbers);
    if (validEans.length === 0) {
      setEanError('At least one EAN number is mandatory for every product.');
      setActiveTab('basic');
      return;
    }
    setEanError(null);

    const polErr = validateWarrantyPolicy(warrantyPolicy);
    if (polErr) {
      setWarrantyError(polErr);
      setActiveTab('basic');
      return;
    }
    setWarrantyError(null);

    const effectiveProvidedBy =
      warrantyPolicy.openBoxDeliveryEnabled && warrantyPolicy.isWarrantyApplicable
        ? 'brand'
        : warrantyPolicy.warrantyProvidedBy;
    const effectiveWarrantyMonths = warrantyPolicy.isWarrantyApplicable
      ? parseTimeFrameToMonths(warrantyPolicy.warrantyTimeFrame, product.warrantyMonths || 12)
      : 0;
    const effectiveReturnable = warrantyPolicy.openBoxDeliveryEnabled
      ? false
      : warrantyPolicy.isReturnable;
    const effectiveReturnDays = effectiveReturnable
      ? Math.max(1, warrantyPolicy.returnEligibleDays || 7)
      : 0;

    const finalWarrantyInfo = warrantyPolicy.isWarrantyApplicable
      ? `${warrantyPolicy.warrantyTimeFrame.trim()} — ${formatWarrantyProvidedByLabel(
          effectiveProvidedBy,
          warrantyPolicy.warrantyProviderName,
          brand.trim()
        )} (${formatWarrantyClaimTypeLabel(warrantyPolicy.warrantyClaimType)})`
      : 'Non-Warranty Product';

    const mergedDescription = mergeWarrantyIntoDescription(
      description,
      warrantyPolicy,
      brand.trim()
    );

    const updatedProduct: Product = {
      ...product,
      name: name.trim(),
      brand: brand.trim(),
      sku: sku.trim(),
      barcode: validEans[0],
      eanNumbers: validEans,
      modelNumber: modelNumber.trim(),
      categoryId,
      subCategoryName: subCategoryName.trim(),
      status: !isCatalogueOrAdmin ? 'draft' : status,
      approvalStatus: !isCatalogueOrAdmin ? 'pending' : 'approved',
      mrp: Number(mrp),
      regularPrice: Number(regularPrice),
      dealPrice: dealPrice > 0 ? Number(dealPrice) : undefined,
      purchaseCost: Number(purchaseCost),
      gstRate: Number(gstRate),
      hsnCode: hsnCode.trim(),
      warrantyMonths: effectiveWarrantyMonths,
      returnEligibleDays: effectiveReturnDays,
      warrantyInfo: finalWarrantyInfo,
      isWarrantyApplicable: warrantyPolicy.isWarrantyApplicable,
      warrantyTimeFrame: warrantyPolicy.isWarrantyApplicable
        ? warrantyPolicy.warrantyTimeFrame.trim()
        : undefined,
      warrantyProvidedBy: warrantyPolicy.isWarrantyApplicable ? effectiveProvidedBy : undefined,
      warrantyProviderName:
        warrantyPolicy.isWarrantyApplicable && warrantyPolicy.warrantyProviderName.trim()
          ? warrantyPolicy.warrantyProviderName.trim()
          : undefined,
      warrantyClaimType: warrantyPolicy.isWarrantyApplicable
        ? warrantyPolicy.warrantyClaimType
        : undefined,
      serviceCenterAddress:
        warrantyPolicy.isWarrantyApplicable && warrantyPolicy.serviceCenterAddress.trim()
          ? warrantyPolicy.serviceCenterAddress.trim()
          : undefined,
      serviceCenterContact:
        warrantyPolicy.isWarrantyApplicable && warrantyPolicy.serviceCenterContact.trim()
          ? warrantyPolicy.serviceCenterContact.trim()
          : undefined,
      isReturnable: effectiveReturnable,
      openBoxDeliveryEnabled: warrantyPolicy.openBoxDeliveryEnabled,
      stock: canAdjustInventory
        ? {
            onHand: Number(onHand),
            reserved: Number(reserved),
            minStockLevel: Number(minStockLevel),
          }
        : {
            onHand: product.stock.onHand,
            reserved: product.stock.reserved,
            minStockLevel: Number(minStockLevel),
          },
      isJeAssured,
      isTrending,
      isBestSeller,
      isNewArrival,
      isFestiveDeal,
      description: mergedDescription,
      shortDescription,
      countryOfOrigin: countryOfOrigin.trim() || undefined,
      importerName: importerName.trim() || undefined,
      manufacturerName: importerName.trim() || product.manufacturerName,
      netQuantity: netQuantity.trim() || undefined,
      imageLicenseSource,
      imageAltTexts: primaryAltText.trim() ? [primaryAltText.trim()] : product.imageAltTexts,
      images: images.filter((img) => img.trim().length > 0),
      mainVideoUrl: isJeAssured && mainVideoUrl.trim() ? mainVideoUrl.trim() : undefined,
      useVideoAsBanner: isJeAssured && Boolean(mainVideoUrl.trim()) ? useVideoAsBanner : false,
      reelVideoUrl: reelVideoUrl.trim() || undefined,
    };

    void confirmAction({
      action: `update product "${name.trim() || product.name}"`,
      module: 'admin_dashboard',
      targetId: product.id,
      onConfirm: () => {
        onSave(updatedProduct);
        setSavedMsgText(
          !isCatalogueOrAdmin
            ? 'Product edits submitted to Catalogue Manager for approval!'
            : 'Product changes saved and published!'
        );
        setSavedSuccess(true);
        setTimeout(() => {
          setSavedSuccess(false);
          onClose();
        }, 1200);
        return { success: true, message: `Product "${updatedProduct.name}" updated.` };
      },
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-white w-screen h-screen flex flex-col overflow-hidden animate-in fade-in duration-150">
      {/* Top Header Bar */}
      <header className="bg-white text-slate-900 px-4 sm:px-6 py-3.5 border-b border-slate-200 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-2 rounded-lg bg-slate-50 text-[#0F7652] shrink-0 border border-slate-200">
            <Package className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-base sm:text-lg font-semibold tracking-tight text-slate-900 truncate max-w-[280px] sm:max-w-md">
                {name || 'Edit Product Information'}
              </h1>
              {isJeAssured && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                  <ShieldCheck className="w-3.5 h-3.5 text-amber-600" />
                  <span>JE Assured</span>
                </span>
              )}
              <span
                className={`text-[11px] font-medium px-2 py-0.5 rounded border capitalize ${
                  status === 'published'
                    ? 'bg-emerald-50 text-[#0F7652] border-emerald-200'
                    : 'bg-slate-50 text-slate-600 border-slate-200'
                }`}
              >
                {status}
              </span>
            </div>
            <div className="text-xs text-slate-500 flex items-center gap-2 truncate">
              <span>SKU: {sku}</span>
              <span>· Brand: {brand}</span>
              <span>· Stock: {availableStock} units</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onRequestJeAssured && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onRequestJeAssured(product);
              }}
              className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 font-semibold rounded-lg text-xs border border-slate-200 flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 text-[#0F7652]" />
              <span className="hidden sm:inline">JE Assured Badge</span>
            </button>
          )}

          {isCatalogueOrAdmin && (
            <button
              type="button"
              onClick={() => {
                void confirmAction({
                  action: `delete product "${product.name}"`,
                  module: 'admin_dashboard',
                  targetId: product.id,
                  variant: 'danger',
                  onConfirm: () => {
                    const res = deleteProduct(product.id);
                    if (res.success) {
                      onClose();
                    }
                    return res;
                  },
                });
              }}
              className="px-3 py-1.5 bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Delete this product permanently"
            >
              <Trash2 className="w-4 h-4" />
              <span className="hidden sm:inline">Delete Product</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => handleSave()}
            className="px-4 py-1.5 bg-[#0F7652] hover:bg-[#0D6546] text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>Save Changes</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg bg-white hover:bg-slate-100 text-slate-500 hover:text-slate-900 border border-slate-200 transition-colors cursor-pointer"
            title="Close Full Screen"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Success Banner */}
      {savedSuccess && (
        <div className="bg-emerald-600 text-white px-4 py-2.5 text-xs font-bold flex items-center justify-center gap-2 shadow-inner">
          <CheckCircle2 className="w-4 h-4" />
          <span>{SavedMsgText || 'Product changes saved successfully! Returning...'}</span>
        </div>
      )}

      {/* Catalogue Manager Approval Bar when Store Created or Edited Product */}
      {isCatalogueOrAdmin && product.approvalStatus === 'pending' && (
        <div className="bg-amber-50 border-b border-amber-300 px-4 sm:px-6 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs shrink-0">
          <div className="flex items-center gap-2 text-amber-900">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              <strong>Store Submission Pending Catalogue Manager Review:</strong>{' '}
              {product.submittedBy?.actionType === 'edited' ? 'Edited by' : 'Created by'}{' '}
              <strong>{product.submittedBy?.storeName || product.submittedBy?.userName || 'Store Outlet'}</strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                void confirmAction({
                  action: `approve store product "${product.name}"`,
                  module: 'seller_management',
                  targetId: product.id,
                  onConfirm: () => {
                    const res = approveProduct(product.id);
                    setSavedMsgText('Store product approved and published by Catalogue Manager!');
                    setSavedSuccess(true);
                    setTimeout(() => {
                      setSavedSuccess(false);
                      onClose();
                    }, 1000);
                    return res;
                  },
                });
              }}
              className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg cursor-pointer flex items-center gap-1"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Approve Store Product</span>
            </button>
            <button
              type="button"
              onClick={() => {
                void confirmAction({
                  action: `reject store product "${product.name}"`,
                  module: 'seller_management',
                  targetId: product.id,
                  variant: 'danger',
                  onConfirm: () => {
                    const res = rejectProduct(product.id, 'Rejected by Catalogue Manager during product inspection.');
                    setSavedMsgText('Store product rejected by Catalogue Manager.');
                    setSavedSuccess(true);
                    setTimeout(() => {
                      setSavedSuccess(false);
                      onClose();
                    }, 1000);
                    return res;
                  },
                });
              }}
              className="px-3 py-1 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-lg cursor-pointer flex items-center gap-1"
            >
              <X className="w-3.5 h-3.5" />
              <span>Reject</span>
            </button>
          </div>
        </div>
      )}

      {/* Tab Navigation Strip */}
      <div className="bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center gap-1 sm:gap-2 overflow-x-auto shrink-0">
        <button
          type="button"
          onClick={() => setActiveTab('basic')}
          className={`py-3 px-3 sm:px-4 text-xs font-bold border-b-2 transition-colors whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'basic'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-900'
          }`}
        >
          <Info className="w-3.5 h-3.5" />
          <span>Basic Details</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('pricing')}
          className={`py-3 px-3 sm:px-4 text-xs font-bold border-b-2 transition-colors whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'pricing'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-900'
          }`}
        >
          <DollarSign className="w-3.5 h-3.5" />
          <span>Pricing &amp; Margins</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('stock')}
          className={`py-3 px-3 sm:px-4 text-xs font-bold border-b-2 transition-colors whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'stock'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-900'
          }`}
        >
          <Package className="w-3.5 h-3.5" />
          <span>Stock &amp; Inventory ({availableStock})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('assured')}
          className={`py-3 px-3 sm:px-4 text-xs font-bold border-b-2 transition-colors whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'assured'
              ? 'border-amber-500 text-amber-700'
              : 'border-transparent text-slate-500 hover:text-slate-900'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5 text-amber-500" />
          <span>JE Assured &amp; Badging</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('media')}
          className={`py-3 px-3 sm:px-4 text-xs font-bold border-b-2 transition-colors whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'media'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-900'
          }`}
        >
          <ImageIcon className="w-3.5 h-3.5" />
          <span>Images &amp; Media ({images.length})</span>
        </button>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-y-auto bg-slate-50 p-4 sm:p-6 pb-24">
        <div className="max-w-4xl mx-auto space-y-6">
          {/* TAB 1: BASIC INFORMATION */}
          {activeTab === 'basic' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-5">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-900 border-b border-slate-100 pb-2 flex items-center gap-2">
                <Info className="w-4 h-4 text-blue-600" />
                <span>Product Identification &amp; Information</span>
              </h2>

              <div className="space-y-4">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Product Title / Full Name *
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs sm:text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    placeholder="Enter complete product name..."
                    required
                  />
                </div>

                <EanNumbersInputSection
                  eanNumbers={eanNumbers}
                  onChange={(next) => {
                    setEanNumbers(next);
                    if (eanError && normalizeEanNumbers(next).length > 0) {
                      setEanError(null);
                    }
                  }}
                  error={eanError}
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">
                      Brand Name *
                    </label>
                    <input
                      type="text"
                      value={brand}
                      onChange={(e) => setBrand(e.target.value)}
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                      placeholder="e.g. Javed Select, boAt, Xiaomi"
                      required
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">
                      Category *
                    </label>
                    <select
                      value={categoryId}
                      onChange={(e) => setCategoryId(e.target.value as ProductCategory)}
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 cursor-pointer capitalize"
                    >
                      <option value="smartphones">Smartphones</option>
                      <option value="audio">Audio (Earbuds &amp; Headphones)</option>
                      <option value="chargers_cables">Chargers &amp; Cables</option>
                      <option value="smartwatches">Smartwatches &amp; Wearables</option>
                      <option value="tvs_accessories">TVs &amp; Accessories</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">
                      SKU Code *
                    </label>
                    <input
                      type="text"
                      value={sku}
                      onChange={(e) => setSku(e.target.value)}
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                      placeholder="e.g. JE-JA-569491"
                      required
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">
                      Publish Status
                    </label>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value as 'published' | 'draft')}
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 cursor-pointer"
                    >
                      <option value="published">Published (Live in Store)</option>
                      <option value="draft">Draft (Hidden)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Short Summary / Tagline
                  </label>
                  <input
                    type="text"
                    value={shortDescription}
                    onChange={(e) => setShortDescription(e.target.value)}
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    placeholder="Brief 1-line promotional description..."
                  />
                </div>

                <WarrantyPolicyFormSection
                  value={warrantyPolicy}
                  brandName={brand}
                  error={warrantyError}
                  autoSyncDescription={autoSyncWarrantyDesc}
                  onToggleAutoSyncDescription={setAutoSyncWarrantyDesc}
                  onSyncNowToDescription={() =>
                    setDescription((prev) => mergeWarrantyIntoDescription(prev, warrantyPolicy, brand))
                  }
                  onChange={(nextPol) => {
                    setWarrantyPolicy(nextPol);
                    setWarrantyError(null);
                    if (autoSyncWarrantyDesc) {
                      setDescription((prev) =>
                        mergeWarrantyIntoDescription(prev, nextPol, brand)
                      );
                    }
                  }}
                />

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Detailed Product Description (Includes Warranty &amp; Return Policy Details)
                  </label>
                  <textarea
                    rows={6}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 leading-relaxed"
                    placeholder="Detailed specs, features, warranty terms..."
                  />
                  {(() => {
                    const warnings = detectUnsupportedAdvertisingClaims(
                      `${name} ${shortDescription} ${description}`
                    );
                    if (warnings.length === 0) return null;
                    return (
                      <div className="mt-2 p-3 rounded-xl bg-amber-50 border border-amber-300 space-y-1 text-[11px] text-amber-950">
                        <div className="font-extrabold flex items-center gap-1.5">
                          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                          <span>
                            Compliance Warning — Potentially Unsupported Advertising Claim Detected
                          </span>
                        </div>
                        {warnings.map((w, i) => (
                          <p key={i}>
                            Matched <strong>&ldquo;{w.phrase}&rdquo;</strong>: {w.suggestion} ({w.rule})
                          </p>
                        ))}
                      </div>
                    );
                  })()}
                </div>

                {/* Legal Metrology (Packaged Commodities) Rules, 2011 Mandatory E-Commerce Fields */}
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-indigo-600" />
                    <span>Legal Metrology &amp; E-Commerce Statutory Disclosures</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="text-[11px] font-bold text-slate-700 block mb-1">
                        Country of Origin (Verify from Retail Box)
                      </label>
                      <input
                        type="text"
                        value={countryOfOrigin}
                        onChange={(e) => setCountryOfOrigin(e.target.value)}
                        placeholder="e.g. India / Vietnam / China"
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-700 block mb-1">
                        Manufacturer / Importer / Packer
                      </label>
                      <input
                        type="text"
                        value={importerName}
                        onChange={(e) => setImporterName(e.target.value)}
                        placeholder="As printed on retail package"
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-700 block mb-1">
                        Net Quantity / Pack Contents
                      </label>
                      <input
                        type="text"
                        value={netQuantity}
                        onChange={(e) => setNetQuantity(e.target.value)}
                        placeholder="e.g. 1 Unit + Charger + Manual"
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: PRICING & MARGINS */}
          {activeTab === 'pricing' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-5">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-900 border-b border-slate-100 pb-2 flex items-center gap-2">
                <DollarSign className="w-4 h-4 text-emerald-600" />
                <span>Pricing, Taxes &amp; Profit Margins</span>
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    MRP (Maximum Retail Price ₹) *
                  </label>
                  <input
                    type="number"
                    value={mrp}
                    onChange={(e) => setMrp(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    required
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Store Selling Price (₹) *
                  </label>
                  <input
                    type="number"
                    value={regularPrice}
                    onChange={(e) => setRegularPrice(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono font-black text-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    required
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Deal / Promo Price (₹, optional)
                  </label>
                  <input
                    type="number"
                    value={dealPrice}
                    onChange={(e) => setDealPrice(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono font-bold text-emerald-700 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    placeholder="0 if no deal"
                  />
                </div>
              </div>

              {isSuperAdmin && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-slate-100">
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">
                      Purchase Cost (₹) *
                    </label>
                    <input
                      type="number"
                      value={purchaseCost}
                      onChange={(e) => setPurchaseCost(Number(e.target.value))}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                      required
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">
                      GST Rate (%)
                    </label>
                    <select
                      value={gstRate}
                      onChange={(e) => setGstRate(Number(e.target.value))}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 cursor-pointer"
                    >
                      <option value={0}>0% (Exempt)</option>
                      <option value={5}>5%</option>
                      <option value={12}>12%</option>
                      <option value={18}>18% (Standard Electronics)</option>
                      <option value={28}>28%</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">
                      HSN Code
                    </label>
                    <input
                      type="text"
                      value={hsnCode}
                      onChange={(e) => setHsnCode(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                      placeholder="e.g. 8517"
                    />
                  </div>
                </div>
              )}

              {/* True Net Ex-GST Profit Margin Summary Banner */}
              <div
                className={`border rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  grossMargin < 0
                    ? 'bg-rose-50 border-rose-300'
                    : 'bg-linear-to-r from-blue-50 to-indigo-50 border-blue-200'
                }`}
              >
                <div>
                  <div
                    className={`text-[10px] uppercase font-bold tracking-wider ${
                      grossMargin < 0 ? 'text-rose-700' : 'text-blue-700'
                    }`}
                  >
                    {grossMargin < 0
                      ? 'P&L Alert: Loss-Making SKU After GST!'
                      : 'Calculated Net Profit Margin (Ex-GST Basis)'}
                  </div>
                  <div className="text-xs text-slate-600">
                    Selling: {formatINR(currentSellingPrice)} → Net Ex-GST ({gstRate}%):{' '}
                    <strong>{formatINR(exGstNetSelling)}</strong> • Cost: {formatINR(purchaseCost)}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <div
                      className={`text-base font-black font-mono ${
                        grossMargin < 0 ? 'text-rose-700' : 'text-indigo-900'
                      }`}
                    >
                      {grossMargin >= 0 ? '+' : ''}
                      {formatINR(grossMargin)}
                    </div>
                    <div
                      className={`text-[11px] font-bold ${
                        grossMargin < 0 ? 'text-rose-700' : 'text-emerald-700'
                      }`}
                    >
                      {grossMarginPct}% Ex-GST Margin
                    </div>
                  </div>
                </div>
              </div>

              {/* Live Commission & Final Settlement Breakdown (applies on current Promo/Sale price if active) */}
              <ProductSettlementPreviewCard
                salePrice={currentSellingPrice}
                regularPrice={regularPrice}
                isPromoOrSalePrice={Boolean(
                  (dealPrice > 0 && dealPrice < regularPrice) ||
                    isFestiveDeal ||
                    product.isMahaSaleActive
                )}
                promoLabel={
                  product.isMahaSaleActive
                    ? 'Maha Sale Promo Price'
                    : isFestiveDeal
                    ? 'Festive Sale Price'
                    : dealPrice > 0 && dealPrice < regularPrice
                    ? 'Promotion / Deal Price'
                    : undefined
                }
                categoryId={categoryId}
                outletCommissionRate={activeOutlet?.commissionRate}
                chargeSettings={storeChargeSettings}
              />
            </div>
          )}

          {/* TAB 3: STOCK & INVENTORY */}
          {activeTab === 'stock' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-2">
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-900 flex items-center gap-2">
                  <Package className="w-4 h-4 text-indigo-600" />
                  <span>Stock Levels &amp; Reorder Triggers</span>
                </h2>
                {!canAdjustInventory && (
                  <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 border border-amber-300">
                    🔒 Read-Only: Store Inventory Adjustment Restricted
                  </span>
                )}
              </div>

              {!canAdjustInventory && (
                <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 font-medium">
                  <strong>Inventory Policy:</strong> Catalogue Managers and Super Admins can create, edit, and approve product catalogue details, but <strong>cannot adjust any store inventory</strong>. Physical stock counts are managed exclusively by the Store or WMS receiving.
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    On Hand Stock (Physical Units) {canAdjustInventory ? '*' : '(Store Managed)'}
                  </label>
                  <input
                    type="number"
                    value={onHand}
                    onChange={(e) => canAdjustInventory && setOnHand(Number(e.target.value))}
                    disabled={!canAdjustInventory}
                    className={`w-full px-3.5 py-2.5 border rounded-xl text-xs font-mono font-bold focus:outline-none ${
                      canAdjustInventory
                        ? 'bg-slate-50 border-slate-300 text-slate-900 focus:ring-2 focus:ring-blue-600'
                        : 'bg-slate-100 border-slate-200 text-slate-500 cursor-not-allowed'
                    }`}
                    required={canAdjustInventory}
                  />
                  <span className="text-[10px] text-slate-400 mt-1 block">
                    {canAdjustInventory
                      ? 'Total stock physically present in store'
                      : 'Locked — Only Store can adjust physical stock'}
                  </span>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Reserved in Open Orders
                  </label>
                  <input
                    type="number"
                    value={reserved}
                    onChange={(e) => canAdjustInventory && setReserved(Number(e.target.value))}
                    disabled={!canAdjustInventory}
                    className={`w-full px-3.5 py-2.5 border rounded-xl text-xs font-mono font-bold focus:outline-none ${
                      canAdjustInventory
                        ? 'bg-slate-50 border-slate-300 text-amber-700 focus:ring-2 focus:ring-blue-600'
                        : 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                    }`}
                  />
                  <span className="text-[10px] text-slate-400 mt-1 block">
                    Hold for active customer checkouts
                  </span>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Min Low Stock Alert Level
                  </label>
                  <input
                    type="number"
                    value={minStockLevel}
                    onChange={(e) => setMinStockLevel(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  <span className="text-[10px] text-slate-400 mt-1 block">
                    Trigger reorder notification when stock drops
                  </span>
                </div>
              </div>

              {/* Available Stock Indicator Box */}
              <div
                className={`p-4 rounded-2xl border flex items-center justify-between gap-3 ${
                  availableStock > minStockLevel
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : availableStock > 0
                    ? 'bg-amber-50 border-amber-200 text-amber-900'
                    : 'bg-rose-50 border-rose-200 text-rose-900'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`w-3 h-3 rounded-full ${
                      availableStock > minStockLevel
                        ? 'bg-emerald-500'
                        : availableStock > 0
                        ? 'bg-amber-500'
                        : 'bg-rose-500'
                    }`}
                  />
                  <div>
                    <div className="text-xs font-black uppercase tracking-wider">
                      Net Available for Customers
                    </div>
                    <div className="text-xs opacity-80">
                      Formula: {onHand} on hand - {reserved} reserved = {availableStock} sellable units
                    </div>
                  </div>
                </div>
                <div className="text-xl sm:text-2xl font-black font-mono">
                  {availableStock} <span className="text-xs font-bold">units</span>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: JE ASSURED & BADGING */}
          {activeTab === 'assured' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-6">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3 flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-amber-500" />
                  <div>
                    <h2 className="text-sm font-black text-slate-900">
                      JE Assured Badge &amp; Store Certifications
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      Products with JE Assured earn customer trust, prime promotion spots, and top search ranking.
                    </p>
                  </div>
                </div>

                {onRequestJeAssured && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onRequestJeAssured(product);
                    }}
                    className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold cursor-pointer transition-colors flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open JE Assured Audit Full Screen</span>
                  </button>
                )}
              </div>

              {/* JE Assured Switch Card */}
              <div
                className={`p-4 rounded-2xl border transition-all ${
                  isJeAssured
                    ? 'bg-amber-50/70 border-amber-300 ring-1 ring-amber-300'
                    : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="p-2.5 rounded-xl bg-amber-400 text-slate-950 font-black shrink-0 mt-0.5">
                      <ShieldCheck className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                        <span>JE Assured Trust Badge</span>
                        {isJeAssured && (
                          <span className="bg-amber-400 text-slate-950 text-[10px] font-black px-2 py-0.5 rounded-full">
                            ACTIVE
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                        Guarantees 100% genuine brand OEM authenticity, brand warranty assurance, fast 4-hour local dispatch, and damage-free packaging.
                      </p>
                    </div>
                  </div>

                  <label className="relative inline-flex items-center cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={isJeAssured}
                      onChange={(e) => setIsJeAssured(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-amber-500"></div>
                  </label>
                </div>
              </div>

              {/* Other Badges */}
              <div className="space-y-3 pt-2">
                <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Store Badges &amp; Merchandising Tags
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer hover:bg-slate-100 transition-colors">
                    <input
                      type="checkbox"
                      checked={isTrending}
                      onChange={(e) => setIsTrending(e.target.checked)}
                      className="w-4 h-4 text-blue-600 rounded"
                    />
                    <div>
                      <div className="text-xs font-bold text-slate-900">🔥 Trending Product</div>
                      <div className="text-[10px] text-slate-500">Highlight in popular search feeds</div>
                    </div>
                  </label>

                  <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer hover:bg-slate-100 transition-colors">
                    <input
                      type="checkbox"
                      checked={isBestSeller}
                      onChange={(e) => setIsBestSeller(e.target.checked)}
                      className="w-4 h-4 text-blue-600 rounded"
                    />
                    <div>
                      <div className="text-xs font-bold text-slate-900">⭐ Best Seller</div>
                      <div className="text-[10px] text-slate-500">Show Best Seller gold ribbon</div>
                    </div>
                  </label>

                  <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer hover:bg-slate-100 transition-colors">
                    <input
                      type="checkbox"
                      checked={isNewArrival}
                      onChange={(e) => setIsNewArrival(e.target.checked)}
                      className="w-4 h-4 text-blue-600 rounded"
                    />
                    <div>
                      <div className="text-xs font-bold text-slate-900">✨ New Arrival</div>
                      <div className="text-[10px] text-slate-500">Feature in Latest Launches strip</div>
                    </div>
                  </label>

                  <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer hover:bg-slate-100 transition-colors">
                    <input
                      type="checkbox"
                      checked={isFestiveDeal}
                      onChange={(e) => setIsFestiveDeal(e.target.checked)}
                      className="w-4 h-4 text-blue-600 rounded"
                    />
                    <div>
                      <div className="text-xs font-bold text-slate-900">🎉 Festive Deal Special</div>
                      <div className="text-[10px] text-slate-500">Eligible for festive mega discounts</div>
                    </div>
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: MEDIA & IMAGES */}
          {activeTab === 'media' && (
            <div className="space-y-5">
              {/* JE VERIFIED FRONT / MAIN AUTOPLAY VIDEO (Catalogue Manager & Super Admin) */}
              <div className="bg-white rounded-2xl border border-indigo-200 p-5 sm:p-6 shadow-xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <h2 className="text-sm font-bold uppercase tracking-wider text-slate-900 flex items-center gap-2">
                      <Video className="w-4 h-4 text-indigo-600" />
                      <span>Front / Main Product Video (JE Verified Exclusive)</span>
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Autoplays continuously in a loop with zero pause, forward, or playback buttons. Clicking the video redirects customers directly to the product page.
                    </p>
                  </div>
                  <span
                    className={`self-start sm:self-auto px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border ${
                      isJeAssured
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border-amber-200'
                    }`}
                  >
                    {isJeAssured ? 'JE Verified Active' : 'Requires JE Verified'}
                  </span>
                </div>

                {!isCatalogueOrAdmin ? (
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-center gap-2">
                    <Info className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>
                      Only a <strong>Catalogue Manager</strong> (or Super Admin) can upload or edit the main front video for JE Verified products.
                    </span>
                  </div>
                ) : !isJeAssured ? (
                  <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5 text-xs text-amber-900">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold">Enable JE Verified (JE Assured) to attach a front product video</p>
                        <p className="text-amber-800/90 mt-0.5">
                          Front/main autoplay videos are reserved exclusively for JE Verified products.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsJeAssured(true)}
                      className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shrink-0 cursor-pointer flex items-center gap-1.5"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>Enable JE Verified</span>
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                    {/* Left Controls */}
                    <div className="lg:col-span-7 space-y-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          ref={videoFileInputRef}
                          type="file"
                          accept="video/mp4,video/webm,video/quicktime,video/*"
                          onChange={handleMainVideoFileUpload}
                          className="hidden"
                        />
                        <button
                          type="button"
                          onClick={() => videoFileInputRef.current?.click()}
                          className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>Upload Video File (MP4 / WebM)</span>
                        </button>
                        {mainVideoUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              setMainVideoUrl('');
                              setUseVideoAsBanner(false);
                              setVideoUploadNote(null);
                              setVideoUploadError(null);
                            }}
                            className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Remove Video</span>
                          </button>
                        )}
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Or Paste Direct Video URL (.mp4 / .webm)
                        </label>
                        <input
                          type="url"
                          value={mainVideoUrl}
                          onChange={(e) => {
                            setMainVideoUrl(e.target.value);
                            setVideoUploadError(null);
                          }}
                          placeholder="https://example.com/product-showcase.mp4"
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                        />
                      </div>

                      <label className="flex items-start gap-2.5 p-3 rounded-xl bg-indigo-50/70 border border-indigo-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={useVideoAsBanner}
                          disabled={!mainVideoUrl.trim()}
                          onChange={(e) => setUseVideoAsBanner(e.target.checked)}
                          className="mt-0.5 rounded border-indigo-400 text-indigo-600 focus:ring-indigo-500"
                        />
                        <div className="text-xs">
                          <span className="font-bold text-slate-900 block">
                            Also feature this video as Homepage Banner
                          </span>
                          <span className="text-slate-600 text-[11px]">
                            Displays this looping control-free video in the homepage spotlight &amp; featured video banner slot. Clicking redirects straight to this product page.
                          </span>
                        </div>
                      </label>

                      {videoUploadError && (
                        <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-semibold">
                          {videoUploadError}
                        </div>
                      )}
                      {videoUploadNote && (
                        <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-800 font-medium">
                          {videoUploadNote}
                        </div>
                      )}
                    </div>

                    {/* Right Live Autoplay Preview */}
                    <div className="lg:col-span-5">
                      <div className="text-[11px] font-bold text-slate-600 mb-1.5 flex items-center justify-between">
                        <span>Storefront Front Card Preview</span>
                        <span className="text-[10px] font-mono text-indigo-600">Autoplay • Loop • Zero Controls</span>
                      </div>
                      <div className="relative w-44 sm:w-48 aspect-[4/5] rounded-2xl overflow-hidden bg-slate-900 border border-slate-300 shadow-sm mx-auto lg:mx-0">
                        {mainVideoUrl.trim() ? (
                          <AutoplaySilentVideo
                            src={mainVideoUrl.trim()}
                            poster={images[0]}
                            alt={name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 p-4 text-center">
                            <Video className="w-7 h-7 mb-1.5 opacity-60" />
                            <span className="text-[11px] font-semibold">No front video uploaded</span>
                            <span className="text-[10px] text-slate-500 mt-0.5">Upload MP4/WebM or paste URL</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Optional Product Reel (All Products — Forward/Reverse Boomerang, Silent, No Controls) */}
              <div className="bg-white rounded-2xl border border-emerald-200 p-5 sm:p-6 shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-100 pb-3">
                  <div>
                    <h2 className="text-sm font-bold uppercase tracking-wider text-slate-900 flex items-center gap-2">
                      <Video className="w-4 h-4 text-emerald-600" />
                      <span>Product Reel (Optional)</span>
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Shown after all uploaded product images. Auto-plays forward and backward silently with no stop or playback buttons.
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold uppercase tracking-wide">
                    Optional
                  </span>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                  <div className="lg:col-span-7 space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        ref={reelFileInputRef}
                        type="file"
                        accept="video/mp4,video/webm,video/quicktime,video/*"
                        onChange={handleReelVideoFileUpload}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => reelFileInputRef.current?.click()}
                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Upload Reel (MP4 / WebM)</span>
                      </button>
                      {reelVideoUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            setReelVideoUrl('');
                            setReelUploadNote(null);
                            setReelUploadError(null);
                          }}
                          className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove Reel</span>
                        </button>
                      )}
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Or Paste Direct Reel Video URL (.mp4 / .webm)
                      </label>
                      <input
                        type="url"
                        value={reelVideoUrl}
                        onChange={(e) => {
                          setReelVideoUrl(e.target.value);
                          setReelUploadError(null);
                        }}
                        placeholder="https://example.com/product-reel.mp4"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                    </div>

                    {reelUploadError && (
                      <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-semibold">
                        {reelUploadError}
                      </div>
                    )}
                    {reelUploadNote && (
                      <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-800 font-medium">
                        {reelUploadNote}
                      </div>
                    )}
                  </div>

                  <div className="lg:col-span-5">
                    <div className="text-[11px] font-bold text-slate-600 mb-1.5 flex items-center justify-between">
                      <span>Reel Preview (After Photos)</span>
                      <span className="text-[10px] font-mono text-emerald-600">Muted • Reverse/Forward</span>
                    </div>
                    <div className="relative w-36 sm:w-40 aspect-[9/16] max-h-60 rounded-2xl overflow-hidden bg-slate-900 border border-slate-300 shadow-sm mx-auto lg:mx-0">
                      {reelVideoUrl.trim() ? (
                        <AutoplaySilentVideo
                          src={reelVideoUrl.trim()}
                          poster={images[0]}
                          alt={`${name} reel preview`}
                          className="w-full h-full object-cover"
                          boomerang
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 p-4 text-center">
                          <Video className="w-7 h-7 mb-1.5 opacity-60" />
                          <span className="text-[11px] font-semibold">No reel uploaded</span>
                          <span className="text-[10px] text-slate-500 mt-0.5">Optional MP4/WebM or URL</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-5">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-900 border-b border-slate-100 pb-2 flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-indigo-600" />
                <span>Product Imagery &amp; Photo Gallery</span>
              </h2>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {images.map((img, idx) => (
                  <div
                    key={idx}
                    className="relative group bg-slate-100 rounded-xl overflow-hidden border border-slate-200 aspect-square flex items-center justify-center p-2"
                  >
                    <img
                      src={img || 'https://images.unsplash.com/photo-1598327105666-5b89351aff97?auto=format&fit=crop&w=400&q=80'}
                      alt={`Product preview ${idx + 1}`}
                      className="w-full h-full object-contain"
                    />
                    <div className="absolute top-1.5 right-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button
                        type="button"
                        onClick={() => handleRemoveImage(idx)}
                        className="p-1 bg-rose-600 text-white rounded-lg cursor-pointer hover:bg-rose-700 shadow-sm"
                        title="Remove image"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {idx === 0 && (
                      <span className="absolute bottom-1.5 left-1.5 bg-slate-900/80 text-white text-[9px] font-bold px-1.5 py-0.5 rounded">
                        Cover Image
                      </span>
                    )}
                  </div>
                ))}
              </div>

              <div className="pt-4 border-t border-slate-100 flex items-center gap-2">
                <input
                  type="url"
                  value={newImageUrl}
                  onChange={(e) => setNewImageUrl(e.target.value)}
                  placeholder="Paste additional image URL (https://...)"
                  className="flex-1 px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <button
                  type="button"
                  onClick={handleAddImage}
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl cursor-pointer transition-colors flex items-center gap-1.5 shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Image</span>
                </button>
              </div>

              {/* Image Copyright Licensing & Accessibility Alt-Text Compliance */}
              <div className="pt-4 border-t border-slate-100 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">
                      Image Copyright / License Source
                    </label>
                    <select
                      value={imageLicenseSource}
                      onChange={(e) =>
                        setImageLicenseSource(
                          e.target.value as NonNullable<Product['imageLicenseSource']>
                        )
                      }
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold"
                    >
                      <option value="unverified">Unverified — Review Required Before Launch</option>
                      <option value="owned">Original Owned Store Photography</option>
                      <option value="brand_authorized">Official Brand Press Kit / Authorized Asset</option>
                      <option value="licensed_stock">Commercially Licensed Stock Media</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">
                      Accessible Cover Image Alt Text (WCAG 2.1 AA)
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={primaryAltText}
                        onChange={(e) => setPrimaryAltText(e.target.value)}
                        placeholder="Descriptive alt text for screen readers..."
                        className="flex-1 px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs"
                      />
                      <button
                        type="button"
                        disabled={altTextLoading}
                        onClick={async () => {
                          setAltTextLoading(true);
                          try {
                            const res = await suggestProductAltTextApi({
                              productName: name,
                              brand,
                              category: categoryId,
                              keySpec: shortDescription,
                            });
                            setPrimaryAltText(res.altText);
                          } catch {
                            setPrimaryAltText(
                              `${brand ? `${brand} ` : ''}${name} product image`
                            );
                          } finally {
                            setAltTextLoading(false);
                          }
                        }}
                        className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>{altTextLoading ? '...' : 'Suggest'}</span>
                      </button>
                    </div>
                  </div>
                </div>

                {images.some(
                  (u) => u.trim() && auditImageCopyrightUrl(u, imageLicenseSource).riskLevel !== 'safe'
                ) && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-950 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>
                      <strong>Copyright Review Needed:</strong> One or more product image URLs are
                      hosted on external stock or unverified domains. Confirm licensing above or
                      upload original / brand-authorized product media.
                    </span>
                  </div>
                )}
              </div>
            </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
