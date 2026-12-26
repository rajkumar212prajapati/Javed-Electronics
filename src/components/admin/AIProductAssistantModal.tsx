import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Product,
  ProductCategory,
  SellerListing,
  ColorVariantOption,
  SizeVariantOption,
} from '../../types';
import { useStore } from '../../context/StoreContext';
import { formatINR } from '../../utils/currency';
import { calculateVolumetricMetrics } from '../../utils/volumetricWeight';
import { normalizeEanNumbers } from '../../utils/ean';
import { EanNumbersInputSection } from './EanNumbersInputSection';
import { VolumetricWeightCalculatorModal } from '../common/VolumetricWeightCalculatorModal';
import { getAdminAuthHeaders } from '../../utils/adminServerAuth';
import {
  Sparkles,
  Upload,
  Image as ImageIcon,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  TrendingUp,
  Tag,
  Check,
  X,
  Store,
  Layers,
  ShieldCheck,
  RefreshCw,
  Plus,
  Trash2,
  FileText,
  Box,
  Scale,
  Maximize2,
  Minimize2,
  Sliders,
  Award,
  HelpCircle,
  ExternalLink,
  Search,
  ArrowLeft,
  Copy,
  Building2,
  Video,
} from 'lucide-react';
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

interface AIProductAssistantModalProps {
  isOpen: boolean;
  onClose: () => void;
  productToEdit?: Product | null;
  initialCategory?: ProductCategory;
  onSuccess?: () => void;
}

export const AIProductAssistantModal: React.FC<AIProductAssistantModalProps> = ({
  isOpen,
  onClose,
  productToEdit,
  initialCategory,
  onSuccess,
}) => {
  const {
    products,
    categories,
    addCategory,
    outlets,
    activeOutlet,
    b2bDealers,
    currentRole,
    currentUser,
    addProduct,
    updateProduct,
    submitProductForApproval,
    mapSellerToExistingProduct,
    findMatchingCatalogueProducts,
    getFormatForCategory,
    storeChargeSettings,
  } = useStore();

  const isSuperAdmin = currentRole === 'super_admin';
  const isCatalogueManager = currentRole === 'category_manager' || currentRole === 'catalogue_manager';
  const isCatalogueOrAdmin = isSuperAdmin || isCatalogueManager;
  const canAdjustInventory = !isCatalogueOrAdmin;

  // Automatically resolve the store/seller without asking user to select a store
  const resolvedOutlet = useMemo(() => {
    return (
      outlets.find((o) => o.id === currentUser.storeId) ||
      activeOutlet ||
      outlets[0]
    );
  }, [outlets, currentUser.storeId, activeOutlet]);

  // Step workflow for Product Upload:
  // 1) 'search_first': Search existing products across all stores & B2B sellers
  // 2) 'relist_customize': Relist selected product by customizing Name, Description, and Price
  // 3) 'full_form': Full Product Upload Form when product is not found
  const [uploadStep, setUploadStep] = useState<'search_first' | 'relist_customize' | 'full_form'>(
    productToEdit ? 'full_form' : 'search_first'
  );
  const [catalogSearchQuery, setCatalogSearchQuery] = useState('');
  const [catalogSourceFilter, setCatalogSourceFilter] = useState<'all' | 'stores' | 'b2b'>('all');
  const [catalogCategoryFilter, setCatalogCategoryFilter] = useState<string>('all');

  // Selected Product for Relisting on Store
  const [selectedRelistProduct, setSelectedRelistProduct] = useState<Product | null>(null);
  const [relistName, setRelistName] = useState('');
  const [relistShortDesc, setRelistShortDesc] = useState('');
  const [relistDescription, setRelistDescription] = useState('');
  const [relistMrp, setRelistMrp] = useState<number | ''>('');
  const [relistSellingPrice, setRelistSellingPrice] = useState<number | ''>('');
  const [relistPurchaseCost, setRelistPurchaseCost] = useState<number | ''>('');
  const [relistStock, setRelistStock] = useState<number>(10);

  // 1. Core Product Fields
  const [title, setTitle] = useState('');
  const [brand, setBrand] = useState('');
  const [category, setCategory] = useState<ProductCategory>(initialCategory || 'tvs_accessories');
  const [subCategoryId, setSubCategoryId] = useState<string>('');
  const [subCategoryName, setSubCategoryName] = useState<string>('');
  const [mrp, setMrp] = useState<number | ''>('');
  const [sellingPrice, setSellingPrice] = useState<number | ''>('');
  const [purchaseCost, setPurchaseCost] = useState<number | ''>('');

  // 2. Short Description & About Product
  const [shortDescription, setShortDescription] = useState('');
  const [aboutProduct, setAboutProduct] = useState('');

  // 3. Tax & Compliance (GST & HSN) & Warranty / Return Policy
  const [gstRate, setGstRate] = useState<number>(18);
  const [hsnCode, setHsnCode] = useState<string>('8517');
  const [warrantyMonths, setWarrantyMonths] = useState<number>(12);
  const [warrantyPolicy, setWarrantyPolicy] = useState<WarrantyPolicyState>(() =>
    resolveProductWarrantyPolicy(null)
  );
  const [warrantyError, setWarrantyError] = useState<string | null>(null);
  const [autoSyncWarrantyDesc, setAutoSyncWarrantyDesc] = useState<boolean>(true);

  // 4. Physical Dimensions & Weight
  const [lengthCm, setLengthCm] = useState<number>(18);
  const [widthCm, setWidthCm] = useState<number>(14);
  const [heightCm, setHeightCm] = useState<number>(8);
  const [deadWeightKg, setDeadWeightKg] = useState<number>(0.35);
  const [showVolumetricModal, setShowVolumetricModal] = useState<boolean>(false);

  // 5. Multi-Image Gallery (2 to 4 Images) + JE Verified Front/Main Autoplay Video
  const [images, setImages] = useState<string[]>([]);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isJeAssured, setIsJeAssured] = useState<boolean>(false);
  const [mainVideoUrl, setMainVideoUrl] = useState<string>('');
  const [useVideoAsBanner, setUseVideoAsBanner] = useState<boolean>(false);
  const [videoUploadMsg, setVideoUploadMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const videoFileInputRef = useRef<HTMLInputElement | null>(null);
  const [reelVideoUrl, setReelVideoUrl] = useState<string>('');
  const [reelUploadMsg, setReelUploadMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const reelFileInputRef = useRef<HTMLInputElement | null>(null);

  // 6. Model, Series, EAN Numbers & Variants
  const [modelNumber, setModelNumber] = useState<string>('');
  const [moduleName, setModuleName] = useState<string>('');
  const [eanNumbers, setEanNumbers] = useState<string[]>(['']);
  const [eanError, setEanError] = useState<string | null>(null);
  const [specifications, setSpecifications] = useState<Array<{ key: string; value: string }>>([]);
  const [newSpecKey, setNewSpecKey] = useState('');
  const [newSpecValue, setNewSpecValue] = useState('');

  // 7. Store Stock Allocation (No manual store selection dropdown)
  const [stockOnHand, setStockOnHand] = useState<number>(10);

  // 8. AI Auto-Segregation State
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [pricingRationale, setPricingRationale] = useState('');

  // 9. Quick Add Category State
  const [showNewCategoryForm, setShowNewCategoryForm] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryDesc, setNewCategoryDesc] = useState('');
  const [categoryFeedback, setCategoryFeedback] = useState<string | null>(null);

  // Duplicate / Multi-Seller Matching State
  const [matchingProducts, setMatchingProducts] = useState<Product[]>([]);

  // Category-Based Format Field Values
  const [formatFieldValues, setFormatFieldValues] = useState<Record<string, string>>({});

  const activeCategoryFormat = useMemo(() => {
    return getFormatForCategory(category, subCategoryId);
  }, [category, subCategoryId, getFormatForCategory]);

  // Initialize form state
  useEffect(() => {
    if (productToEdit) {
      setUploadStep('full_form');
      setSelectedRelistProduct(null);
      setTitle(productToEdit.name);
      setBrand(productToEdit.brand);
      setCategory(productToEdit.categoryId);
      setSubCategoryId(productToEdit.subCategoryId || '');
      setSubCategoryName(productToEdit.subCategoryName || '');
      setMrp(productToEdit.mrp);
      setSellingPrice(productToEdit.dealPrice || productToEdit.regularPrice);
      setPurchaseCost(productToEdit.purchaseCost || '');
      setShortDescription(productToEdit.shortDescription || productToEdit.description.slice(0, 140));
      setAboutProduct(productToEdit.description);
      setGstRate(productToEdit.gstRate ?? 18);
      setHsnCode(productToEdit.hsnCode || '8517');
      const resolvedPol = resolveProductWarrantyPolicy(productToEdit);
      setWarrantyPolicy(resolvedPol);
      setWarrantyError(null);
      setWarrantyMonths(
        resolvedPol.isWarrantyApplicable
          ? parseTimeFrameToMonths(resolvedPol.warrantyTimeFrame, productToEdit.warrantyMonths || 12)
          : 0
      );
      setLengthCm(productToEdit.lengthCm || 18);
      setWidthCm(productToEdit.widthCm || 14);
      setHeightCm(productToEdit.heightCm || 8);
      setDeadWeightKg(productToEdit.deadWeightKg || productToEdit.weightKg || 0.35);
      setModelNumber(productToEdit.modelNumber || productToEdit.partNumber || '');
      setModuleName(productToEdit.moduleName || '');
      const existingEans = normalizeEanNumbers(productToEdit.eanNumbers, productToEdit.barcode);
      setEanNumbers(existingEans.length > 0 ? existingEans : ['']);
      setEanError(null);
      setStockOnHand(productToEdit.stock.onHand);
      setImages(productToEdit.images && productToEdit.images.length > 0 ? productToEdit.images : []);
      setIsJeAssured(Boolean(productToEdit.isJeAssured));
      setMainVideoUrl(productToEdit.mainVideoUrl || '');
      setUseVideoAsBanner(Boolean(productToEdit.useVideoAsBanner));
      setVideoUploadMsg(null);
      setReelVideoUrl(productToEdit.reelVideoUrl || '');
      setReelUploadMsg(null);

      const specs = Object.entries(productToEdit.specifications || {}).map(([key, value]) => ({
        key,
        value: String(value),
      }));
      setSpecifications(specs);

      const fmt = getFormatForCategory(productToEdit.categoryId, productToEdit.subCategoryId);
      const initialFmtVals: Record<string, string> = { ...(productToEdit.categoryFormatValues || {}) };
      fmt.fields.forEach((f) => {
        if (!initialFmtVals[f.key]) {
          if (f.key === 'brand') initialFmtVals[f.key] = productToEdit.brand || '';
          else if (f.key === 'product_name') initialFmtVals[f.key] = productToEdit.name || '';
          else if (f.key === 'module') initialFmtVals[f.key] = productToEdit.moduleName || '';
          else if (f.key === 'part_number') initialFmtVals[f.key] = productToEdit.partNumber || productToEdit.modelNumber || '';
          else if (f.key === 'warranty_info') initialFmtVals[f.key] = productToEdit.warrantyInfo || `${productToEdit.warrantyMonths || 12} Months Official Warranty`;
          else if (f.key === 'manufacturer_name') initialFmtVals[f.key] = productToEdit.manufacturerName || '';
          else if (f.key === 'packer_name') initialFmtVals[f.key] = productToEdit.packerName || '';
          else if (productToEdit.specifications?.[f.label]) initialFmtVals[f.key] = productToEdit.specifications[f.label];
        }
      });
      setFormatFieldValues(initialFmtVals);
    } else {
      // Defaults for new product: Open Search Box First
      setUploadStep('search_first');
      setCatalogSearchQuery('');
      setCatalogSourceFilter('all');
      setCatalogCategoryFilter('all');
      setSelectedRelistProduct(null);

      const defaultCat = initialCategory || 'tvs_accessories';
      const catObj = categories.find((c) => c.id === defaultCat);
      const defaultSub = catObj?.subCategories?.[0];
      const defaultSubId = defaultSub?.id || '';
      const defaultSubName = defaultSub?.name || '';

      const fmt = getFormatForCategory(defaultCat, defaultSubId);
      setTitle('');
      setBrand('');
      setCategory(defaultCat);
      setSubCategoryId(defaultSubId);
      setSubCategoryName(defaultSubName);
      setMrp('');
      setSellingPrice('');
      setPurchaseCost('');
      setShortDescription('');
      setAboutProduct('');
      setGstRate(fmt.defaultGstRate || 18);
      setHsnCode(fmt.defaultHsnCode || '8528');
      setWarrantyMonths(12);
      setWarrantyPolicy({
        isWarrantyApplicable: true,
        warrantyTimeFrame: '1 Year',
        warrantyProvidedBy: 'brand',
        warrantyProviderName: '',
        warrantyClaimType: 'visit_service_center',
        serviceCenterAddress: '',
        serviceCenterContact: '',
        isReturnable: true,
        returnEligibleDays: 7,
        openBoxDeliveryEnabled: false,
      });
      setWarrantyError(null);
      setLengthCm(18);
      setWidthCm(14);
      setHeightCm(8);
      setDeadWeightKg(0.35);
      setModelNumber('');
      setModuleName('');
      setEanNumbers(['']);
      setEanError(null);
      setStockOnHand(canAdjustInventory ? 10 : 0);
      setImages([]);
      setIsJeAssured(false);
      setMainVideoUrl('');
      setUseVideoAsBanner(false);
      setVideoUploadMsg(null);
      setReelVideoUrl('');
      setReelUploadMsg(null);
      setSpecifications([]);
      setMatchingProducts([]);
      setPricingRationale('');
      const initialFmtVals: Record<string, string> = {};
      fmt.fields.forEach((f) => {
        initialFmtVals[f.key] = f.type === 'select' && f.options?.length ? f.options[0] : '';
      });
      setFormatFieldValues(initialFmtVals);
    }
  }, [productToEdit, isOpen, initialCategory]);

  const handleCategoryChange = (newCat: ProductCategory, newSubCatId?: string) => {
    setCategory(newCat);
    const catObj = categories.find((c) => c.id === newCat);
    const targetSubId = newSubCatId !== undefined ? newSubCatId : (catObj?.subCategories?.[0]?.id || '');
    const subObj = catObj?.subCategories?.find((sc) => sc.id === targetSubId);
    setSubCategoryId(targetSubId);
    setSubCategoryName(subObj?.name || '');

    const fmt = getFormatForCategory(newCat, targetSubId);
    setGstRate(fmt.defaultGstRate || 18);
    setHsnCode(fmt.defaultHsnCode || '8517');
    const nextVals: Record<string, string> = {};
    fmt.fields.forEach((f) => {
      if (f.key === 'brand' && brand) nextVals[f.key] = brand;
      else if (f.key === 'product_name' && title) nextVals[f.key] = title;
      else if (f.key === 'module' && moduleName) nextVals[f.key] = moduleName;
      else if (f.key === 'part_number' && modelNumber) nextVals[f.key] = modelNumber;
      else nextVals[f.key] = f.type === 'select' && f.options?.length ? f.options[0] : '';
    });
    setFormatFieldValues(nextVals);
  };

  const handleSubCategoryChange = (newSubId: string) => {
    setSubCategoryId(newSubId);
    const catObj = categories.find((c) => c.id === category);
    const subObj = catObj?.subCategories?.find((sc) => sc.id === newSubId);
    setSubCategoryName(subObj?.name || '');

    const fmt = getFormatForCategory(category, newSubId);
    setGstRate(fmt.defaultGstRate || 18);
    setHsnCode(fmt.defaultHsnCode || '8517');
  };

  const handleFormatFieldChange = (fieldKey: string, val: string) => {
    setFormatFieldValues((prev) => ({ ...prev, [fieldKey]: val }));
    if (fieldKey === 'brand') setBrand(val);
    if (fieldKey === 'product_name') setTitle(val);
    if (fieldKey === 'module') setModuleName(val);
    if (fieldKey === 'part_number') setModelNumber(val);
  };

  const handleFillCategoryFormatSample = () => {
    const sampleVals: Record<string, string> = {};
    activeCategoryFormat.fields.forEach((f) => {
      const sVal = f.sampleValue || (f.options && f.options[0]) || '';
      sampleVals[f.key] = sVal;
      if (f.key === 'brand' && sVal) setBrand(sVal);
      if (f.key === 'product_name' && sVal) setTitle(sVal);
      if (f.key === 'module' && sVal) setModuleName(sVal);
      if (f.key === 'part_number' && sVal) setModelNumber(sVal);
    });
    setFormatFieldValues(sampleVals);
    if (!mrp) setMrp(49990);
    if (!sellingPrice) setSellingPrice(36990);
    if (!purchaseCost) setPurchaseCost(31500);
    if (!shortDescription) {
      setShortDescription(
        `${sampleVals['product_name'] || activeCategoryFormat.categoryName} with ${sampleVals['display_size'] || ''} ${sampleVals['display_type'] || ''}, ${sampleVals['watt'] || ''}.`
      );
    }
    if (!aboutProduct) {
      setAboutProduct(
        `${sampleVals['product_name'] || ''} by ${sampleVals['brand'] || ''}. Module: ${sampleVals['module'] || ''}. Part No: ${sampleVals['part_number'] || ''}. Warranty: ${sampleVals['warranty_info'] || ''}. Manufacturer: ${sampleVals['manufacturer_name'] || ''}. Packer: ${sampleVals['packer_name'] || ''}. ${sampleVals['other_info'] || ''}`
      );
    }
    if (normalizeEanNumbers(eanNumbers).length === 0) {
      setEanNumbers([`890${Date.now().toString().slice(-10)}`]);
      setEanError(null);
    }
  };

  // Real-time Master Catalogue Match Check
  useEffect(() => {
    if (productToEdit) return;
    if (title.trim().length >= 4) {
      const matches = findMatchingCatalogueProducts({
        title,
        brand,
        category,
      });
      setMatchingProducts(matches);
    } else {
      setMatchingProducts([]);
    }
  }, [title, brand, category, findMatchingCatalogueProducts, productToEdit]);

  // Quick Add Category
  const handleQuickAddCategory = () => {
    if (!newCategoryName.trim()) return;
    const res = addCategory({
      name: newCategoryName.trim(),
      description: newCategoryDesc.trim() || undefined,
      defaultGstRate: gstRate || 18,
    });
    if (res.success && res.category) {
      setCategory(res.category.id);
      setNewCategoryName('');
      setNewCategoryDesc('');
      setShowNewCategoryForm(false);
      setCategoryFeedback(res.message);
      setTimeout(() => setCategoryFeedback(null), 3000);
    }
  };

  // Image Upload handler (supports 2 to 4 images)
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const remainingSlots = 4 - images.length;
    if (remainingSlots <= 0) {
      setAnalysisError('You can upload a maximum of 4 images for a product listing.');
      return;
    }

    const filesToRead = Array.from(files).slice(0, remainingSlots);

    filesToRead.forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        const base64 = reader.result as string;
        setImages((prev) => (prev.length < 4 ? [...prev, base64] : prev));
      };
      reader.readAsDataURL(file);
    });

    // Reset input
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // Add Image via URL
  const handleAddImageUrl = () => {
    if (!imageUrlInput.trim()) return;
    if (images.length >= 4) {
      setAnalysisError('Maximum 4 images allowed.');
      return;
    }
    setImages((prev) => [...prev, imageUrlInput.trim()]);
    setImageUrlInput('');
  };

  const handleRemoveImage = (index: number) => {
    setImages((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSetCoverImage = (index: number) => {
    if (index === 0) return;
    setImages((prev) => {
      const target = prev[index];
      const rest = prev.filter((_, i) => i !== index);
      return [target, ...rest];
    });
  };

  // AI Auto-Segregate & Optimize
  const handleAutoSegregate = async () => {
    if (!title.trim() && !aboutProduct.trim() && images.length === 0) {
      setAnalysisError('Please enter a product title, description, or add an image for AI analysis.');
      return;
    }

    setIsAnalyzing(true);
    setAnalysisError(null);

    try {
      const response = await fetch('/api/ai/product-assistant', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...getAdminAuthHeaders(),
        },
        body: JSON.stringify({
          rawTitle: title,
          brand,
          category,
          mrp: mrp ? Number(mrp) : undefined,
          purchaseCost: purchaseCost ? Number(purchaseCost) : undefined,
          rawNotes: aboutProduct,
          imageBase64: images[0]?.startsWith('data:') ? images[0] : undefined,
        }),
      });

      const result = await response.json().catch(() => ({}));
      if (response.status === 401 || response.status === 403) {
        setAnalysisError(
          result.error ||
            'Server authentication or catalogue.create permission is required to use the AI Product Assistant. Please re-authenticate.'
        );
        return;
      }
      if (result.success && result.data) {
        const d = result.data;
        if (d.name) setTitle(d.name);
        if (d.brand) setBrand(d.brand);
        if (d.categoryId) setCategory(d.categoryId);
        if (d.description) {
          setAboutProduct(d.description);
          if (!shortDescription) {
            setShortDescription(d.description.slice(0, 130).replace(/\n/g, ' '));
          }
        }
        if (d.recommendedSalePrice) setSellingPrice(d.recommendedSalePrice);
        if (d.hsnCode) setHsnCode(d.hsnCode);
        if (d.gstRate) setGstRate(d.gstRate);
        if (d.pricingRationale) setPricingRationale(d.pricingRationale);

        if (d.specifications && typeof d.specifications === 'object') {
          const specs = Object.entries(d.specifications).map(([key, value]) => ({
            key,
            value: String(value),
          }));
          setSpecifications(specs);
        }

        // If no images yet, add recommended sample
        if (images.length === 0) {
          const sampleImg =
            d.categoryId === 'audio'
              ? 'https://images.unsplash.com/photo-1590658268037-6bf12165a8df?auto=format&fit=crop&w=800&q=80'
              : d.categoryId === 'chargers_cables'
              ? 'https://images.unsplash.com/photo-1583863788434-e58a36330cf0?auto=format&fit=crop&w=800&q=80'
              : d.categoryId === 'smartwatches'
              ? 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=800&q=80'
              : 'https://images.unsplash.com/photo-1598327105666-5b89351aff97?auto=format&fit=crop&w=800&q=80';
          setImages([sampleImg]);
        }
      } else {
        setAnalysisError(result.error || 'Failed to auto-segregate product. Please refine your inputs.');
      }
    } catch (err: any) {
      console.error('AI Product Assistant error:', err);
      setAnalysisError('Network error connecting to AI assistant. Please try again.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  // Add specification row
  const handleAddSpec = () => {
    if (!newSpecKey.trim() || !newSpecValue.trim()) return;
    setSpecifications([...specifications, { key: newSpecKey.trim(), value: newSpecValue.trim() }]);
    setNewSpecKey('');
    setNewSpecValue('');
  };

  const handleRemoveSpec = (index: number) => {
    setSpecifications(specifications.filter((_, i) => i !== index));
  };

  // Volumetric Courier Metrics
  const volMetrics = useMemo(() => {
    return calculateVolumetricMetrics({
      lengthCm,
      widthCm,
      heightCm,
      deadWeightKg,
    });
  }, [lengthCm, widthCm, heightCm, deadWeightKg]);

  // ============================================================================
  // PRODUCT LISTING HEALTH SCORE (1 to 100 Rank)
  // ============================================================================
  const listingHealth = useMemo(() => {
    let score = 0;
    const checks: Array<{ label: string; passed: boolean; points: number }> = [];

    // 1. Title Quality (max 20 pts)
    const titleLen = title.trim().length;
    if (titleLen >= 20) {
      score += 20;
      checks.push({ label: 'Title is descriptive with brand/model (≥20 chars)', passed: true, points: 20 });
    } else if (titleLen >= 8) {
      score += 10;
      checks.push({ label: 'Title provided (expand to 20+ chars for +10 pts)', passed: false, points: 10 });
    } else {
      checks.push({ label: 'Product title is missing or too short', passed: false, points: 0 });
    }

    // 2. Images (max 25 pts) - 2 to 4 images
    const imgCount = images.filter(Boolean).length;
    if (imgCount >= 4) {
      score += 25;
      checks.push({ label: '4 high-resolution images uploaded (Optimal 100%)', passed: true, points: 25 });
    } else if (imgCount === 3) {
      score += 22;
      checks.push({ label: '3 images uploaded (Add 1 more for +3 pts)', passed: true, points: 22 });
    } else if (imgCount === 2) {
      score += 18;
      checks.push({ label: '2 images uploaded (Meets minimum; add 2 more for +7 pts)', passed: true, points: 18 });
    } else if (imgCount === 1) {
      score += 8;
      checks.push({ label: 'Only 1 image uploaded (Upload at least 2 to 4 images for +10 pts)', passed: false, points: 8 });
    } else {
      checks.push({ label: 'No images uploaded (Upload 2 to 4 images for +25 pts)', passed: false, points: 0 });
    }

    // 3. Short Description & About Product (max 20 pts)
    const hasShort = shortDescription.trim().length >= 15;
    if (hasShort) {
      score += 10;
      checks.push({ label: 'Short description added for catalog preview', passed: true, points: 10 });
    } else {
      checks.push({ label: 'Short description missing (+10 pts)', passed: false, points: 0 });
    }

    const hasAbout = aboutProduct.trim().length >= 40;
    if (hasAbout) {
      score += 10;
      checks.push({ label: 'Detailed about product description populated', passed: true, points: 10 });
    } else {
      checks.push({ label: 'About product details too brief (+10 pts)', passed: false, points: 0 });
    }

    // 4. Pricing & Margins (max 15 pts)
    const hasMrp = Number(mrp) > 0;
    const hasPrice = Number(sellingPrice) > 0;
    if (hasMrp && hasPrice) {
      score += 10;
      checks.push({ label: 'MRP and selling price configured', passed: true, points: 10 });
    } else {
      checks.push({ label: 'MRP or selling price missing (+10 pts)', passed: false, points: 0 });
    }

    const hasCost = Number(purchaseCost) > 0;
    if (hasCost) {
      score += 5;
      checks.push({ label: 'Wholesale purchase cost defined for profit margins', passed: true, points: 5 });
    } else {
      checks.push({ label: 'Wholesale purchase cost missing (+5 pts)', passed: false, points: 0 });
    }

    // 5. GST & HSN Compliance (max 10 pts)
    const hasHsn = hsnCode.trim().length >= 4;
    if (hasHsn) {
      score += 5;
      checks.push({ label: `Valid HSN code (${hsnCode})`, passed: true, points: 5 });
    } else {
      checks.push({ label: 'HSN code missing (+5 pts)', passed: false, points: 0 });
    }

    if (gstRate >= 0) {
      score += 5;
      checks.push({ label: `GST tax rate assigned (${gstRate}%)`, passed: true, points: 5 });
    }

    // 6. Dimensions & Dead Weight (max 10 pts)
    const hasDim = lengthCm > 0 && widthCm > 0 && heightCm > 0;
    if (hasDim) {
      score += 5;
      checks.push({ label: `Dimensions set (${lengthCm}×${widthCm}×${heightCm} cm)`, passed: true, points: 5 });
    } else {
      checks.push({ label: 'Dimensions missing (+5 pts)', passed: false, points: 0 });
    }

    if (deadWeightKg > 0) {
      score += 5;
      checks.push({ label: `Dead weight set (${deadWeightKg} kg)`, passed: true, points: 5 });
    } else {
      checks.push({ label: 'Weight missing (+5 pts)', passed: false, points: 0 });
    }

    // Determine Rank Grade
    let rankGrade = 'C';
    let rankLabel = 'Needs Attention';
    let badgeColor = 'text-rose-700 bg-rose-50 border-rose-300';
    let barColor = 'bg-rose-500';

    if (score >= 85) {
      rankGrade = 'Rank A+';
      rankLabel = 'Excellent Listing Quality';
      badgeColor = 'text-emerald-800 bg-emerald-50 border-emerald-300';
      barColor = 'bg-emerald-500';
    } else if (score >= 70) {
      rankGrade = 'Rank A';
      rankLabel = 'Good Listing Quality';
      badgeColor = 'text-blue-800 bg-blue-50 border-blue-300';
      barColor = 'bg-blue-500';
    } else if (score >= 50) {
      rankGrade = 'Rank B';
      rankLabel = 'Fair Quality — Missing Key Info';
      badgeColor = 'text-amber-800 bg-amber-50 border-amber-300';
      barColor = 'bg-amber-500';
    }

    return {
      score: Math.min(100, Math.max(0, score)),
      rankGrade,
      rankLabel,
      badgeColor,
      barColor,
      checks,
    };
  }, [
    title,
    images,
    shortDescription,
    aboutProduct,
    mrp,
    sellingPrice,
    purchaseCost,
    hsnCode,
    gstRate,
    lengthCm,
    widthCm,
    heightCm,
    deadWeightKg,
  ]);

  // ============================================================================
  // UNIVERSAL STORE & B2B SELLER CATALOGUE SEARCH + RELIST HANDLERS
  // ============================================================================
  const enrichedSearchableCatalogue = useMemo(() => {
    return products.map((p) => {
      const storeSellers = new Set<string>();
      (p.sellerListings || []).forEach((sl) => {
        if (sl.outletName || sl.sellerName) {
          storeSellers.add(sl.outletName || sl.sellerName);
        }
      });
      if (p.submittedBy?.storeName) {
        storeSellers.add(p.submittedBy.storeName);
      }
      if (storeSellers.size === 0 && outlets[0]?.name) {
        storeSellers.add(outlets[0].name);
      }

      // Match B2B Dealers by brand or category so B2B seller products are visible & filterable
      const brandLower = (p.brand || '').toLowerCase();
      const matchedB2BDealers = b2bDealers.filter(
        (d) =>
          d.name.toLowerCase().includes(brandLower) ||
          d.shortName.toLowerCase().includes(brandLower) ||
          d.categories.some((c) => c.toLowerCase().includes((p.categoryId || '').toLowerCase()))
      );
      const b2bSellerNames =
        matchedB2BDealers.length > 0
          ? matchedB2BDealers.map((d) => d.shortName || d.name)
          : b2bDealers[0]
          ? [b2bDealers[0].shortName || b2bDealers[0].name]
          : ['Authorised B2B Distributor'];

      const isAlreadyOnMyStore = Boolean(
        resolvedOutlet && p.sellerListings?.some((sl) => sl.outletId === resolvedOutlet.id)
      );

      const eans = normalizeEanNumbers(p.eanNumbers, p.barcode);

      return {
        product: p,
        storeSellerList: Array.from(storeSellers),
        b2bSellerList: b2bSellerNames,
        isAlreadyOnMyStore,
        eans,
      };
    });
  }, [products, b2bDealers, outlets, resolvedOutlet]);

  const filteredSearchCatalogue = useMemo(() => {
    const q = catalogSearchQuery.trim().toLowerCase();
    return enrichedSearchableCatalogue.filter((item) => {
      const p = item.product;
      if (catalogCategoryFilter !== 'all' && p.categoryId !== catalogCategoryFilter) {
        return false;
      }
      if (catalogSourceFilter === 'stores' && item.storeSellerList.length === 0) {
        return false;
      }
      if (catalogSourceFilter === 'b2b' && item.b2bSellerList.length === 0) {
        return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.modelNumber && p.modelNumber.toLowerCase().includes(q)) ||
        (p.description && p.description.toLowerCase().includes(q)) ||
        item.eans.some((ean) => ean.toLowerCase().includes(q)) ||
        item.storeSellerList.some((s) => s.toLowerCase().includes(q)) ||
        item.b2bSellerList.some((b) => b.toLowerCase().includes(q))
      );
    });
  }, [enrichedSearchableCatalogue, catalogSearchQuery, catalogCategoryFilter, catalogSourceFilter]);

  const handleSelectProductToRelist = (targetProduct: Product) => {
    setSelectedRelistProduct(targetProduct);
    setRelistName(targetProduct.name);
    setRelistShortDesc(targetProduct.shortDescription || targetProduct.description.slice(0, 140));
    setRelistDescription(targetProduct.description);
    setRelistMrp(targetProduct.mrp);
    setRelistSellingPrice(targetProduct.dealPrice || targetProduct.regularPrice);
    setRelistPurchaseCost(
      targetProduct.purchaseCost || Math.round((targetProduct.dealPrice || targetProduct.regularPrice) * 0.78)
    );
    setRelistStock(canAdjustInventory ? 10 : targetProduct.stock.onHand);
    setAnalysisError(null);
    setUploadStep('relist_customize');
  };

  const handleOpenInFullEditorFromRelist = (targetProduct: Product) => {
    setTitle(relistName || targetProduct.name);
    setBrand(targetProduct.brand);
    setCategory(targetProduct.categoryId);
    setSubCategoryId(targetProduct.subCategoryId || '');
    setSubCategoryName(targetProduct.subCategoryName || '');
    setMrp(relistMrp || targetProduct.mrp);
    setSellingPrice(relistSellingPrice || targetProduct.dealPrice || targetProduct.regularPrice);
    setPurchaseCost(relistPurchaseCost || targetProduct.purchaseCost || '');
    setShortDescription(relistShortDesc || targetProduct.shortDescription || '');
    setAboutProduct(relistDescription || targetProduct.description);
    setGstRate(targetProduct.gstRate ?? 18);
    setHsnCode(targetProduct.hsnCode || '8517');
    setWarrantyMonths(targetProduct.warrantyMonths || 12);
    setLengthCm(targetProduct.lengthCm || 18);
    setWidthCm(targetProduct.widthCm || 14);
    setHeightCm(targetProduct.heightCm || 8);
    setDeadWeightKg(targetProduct.deadWeightKg || targetProduct.weightKg || 0.35);
    setModelNumber(targetProduct.modelNumber || targetProduct.partNumber || '');
    setModuleName(targetProduct.moduleName || '');
    const existingEans = normalizeEanNumbers(targetProduct.eanNumbers, targetProduct.barcode);
    setEanNumbers(existingEans.length > 0 ? existingEans : ['']);
    setImages(targetProduct.images && targetProduct.images.length > 0 ? targetProduct.images : []);
    setStockOnHand(canAdjustInventory ? Number(relistStock || 10) : 0);
    setUploadStep('full_form');
  };

  const handleConfirmRelistProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRelistProduct) return;

    const finalName = relistName.trim() || selectedRelistProduct.name;
    const finalPrice = Number(relistSellingPrice) || selectedRelistProduct.dealPrice || selectedRelistProduct.regularPrice;
    const finalMrp = Math.max(finalPrice, Number(relistMrp) || selectedRelistProduct.mrp);
    const finalCost =
      Number(relistPurchaseCost) ||
      selectedRelistProduct.purchaseCost ||
      Math.round(finalPrice * 0.78);
    const finalDesc = relistDescription.trim() || selectedRelistProduct.description;
    const finalShortDesc = relistShortDesc.trim() || finalDesc.slice(0, 140);
    const outlet = resolvedOutlet;

    const newListing: SellerListing = {
      id: `sl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      sellerId: outlet.id,
      sellerName: outlet.name,
      outletId: outlet.id,
      outletName: outlet.name,
      sellingPrice: finalPrice,
      mrp: finalMrp,
      purchaseCost: finalCost,
      stock: canAdjustInventory ? Number(relistStock) : selectedRelistProduct.stock.onHand,
      isAvailable: true,
      deliveryPromiseHours: 4,
      isFeaturedSeller: true,
      lastUpdated: new Date().toISOString(),
    };

    const existingListings = selectedRelistProduct.sellerListings || [];
    const hasStoreListing = existingListings.some((l) => l.outletId === outlet.id || l.sellerId === outlet.id);
    const updatedSellerListings = hasStoreListing
      ? existingListings.map((l) =>
          l.outletId === outlet.id || l.sellerId === outlet.id ? newListing : l
        )
      : [...existingListings, newListing];

    // Update the product with the store's customized name, description, price, and seller listing
    updateProduct({
      ...selectedRelistProduct,
      name: finalName,
      description: finalDesc,
      shortDescription: finalShortDesc,
      mrp: finalMrp,
      regularPrice: finalPrice,
      dealPrice: finalPrice,
      purchaseCost: finalCost,
      status: 'published',
      approvalStatus: 'approved',
      stock: {
        ...selectedRelistProduct.stock,
        onHand: canAdjustInventory
          ? Math.max(selectedRelistProduct.stock.onHand, Number(relistStock))
          : selectedRelistProduct.stock.onHand,
      },
      sellerListings: updatedSellerListings,
    });

    if (onSuccess) onSuccess();
    onClose();
  };

  // Handle Mapping to Existing Master Catalogue
  const handleMapToCatalogue = (targetProduct: Product) => {
    const outlet = resolvedOutlet;
    const cost = purchaseCost
      ? Number(purchaseCost)
      : targetProduct.purchaseCost || Math.round(targetProduct.regularPrice * 0.78);
    const price = sellingPrice ? Number(sellingPrice) : targetProduct.dealPrice || targetProduct.regularPrice;

    const res = mapSellerToExistingProduct(targetProduct.id, {
      sellerId: outlet.id,
      sellerName: outlet.name,
      outletId: outlet.id,
      outletName: outlet.name,
      sellingPrice: price,
      mrp: targetProduct.mrp,
      purchaseCost: cost,
      stock: canAdjustInventory ? Number(stockOnHand) : 0,
      isAvailable: true,
      deliveryPromiseHours: 4,
      isFeaturedSeller: price <= (targetProduct.dealPrice || targetProduct.regularPrice),
    });

    if (res.success) {
      if (onSuccess) onSuccess();
      onClose();
    }
  };

  // Submit Form
  const handleSubmitProduct = (e: React.FormEvent) => {
    e.preventDefault();

    if (!title.trim()) {
      setAnalysisError('Product title is required.');
      return;
    }

    const validEans = normalizeEanNumbers(eanNumbers);
    if (validEans.length === 0) {
      const msg = 'At least one EAN number is mandatory for every product.';
      setEanError(msg);
      setAnalysisError(msg);
      return;
    }
    setEanError(null);

    // Enforce mandatory Warranty & Return Policy validations
    const polErr = validateWarrantyPolicy(warrantyPolicy);
    if (polErr) {
      setWarrantyError(polErr);
      setAnalysisError(polErr);
      return;
    }
    setWarrantyError(null);

    const finalPrice = sellingPrice ? Number(sellingPrice) : mrp ? Math.round(Number(mrp) * 0.8) : 999;
    const finalMrp = mrp ? Number(mrp) : Math.round(finalPrice * 1.25);
    const finalCost = purchaseCost ? Number(purchaseCost) : Math.round(finalPrice * 0.75);

    const finalTitle = (title || formatFieldValues['product_name'] || '').trim();
    const finalBrand = (brand || formatFieldValues['brand'] || 'Javed Select').trim();
    const finalPartNo = (modelNumber || formatFieldValues['part_number'] || '').trim();
    const finalModule = (moduleName || formatFieldValues['module'] || '').trim();

    const effectiveProvidedBy =
      warrantyPolicy.openBoxDeliveryEnabled && warrantyPolicy.isWarrantyApplicable
        ? 'brand'
        : warrantyPolicy.warrantyProvidedBy;
    const effectiveWarrantyMonths = warrantyPolicy.isWarrantyApplicable
      ? parseTimeFrameToMonths(warrantyPolicy.warrantyTimeFrame, warrantyMonths || 12)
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
          finalBrand
        )} (${formatWarrantyClaimTypeLabel(warrantyPolicy.warrantyClaimType)})`
      : 'Non-Warranty Product';

    // Build specs from both Category Format fields and custom specifications
    const specsObj: Record<string, string> = {
      'EAN Number(s)': validEans.join(', '),
      'Warranty Status': warrantyPolicy.isWarrantyApplicable ? 'Warranty' : 'Non-Warranty',
      ...(warrantyPolicy.isWarrantyApplicable
        ? {
            'Warranty Time Frame': warrantyPolicy.warrantyTimeFrame.trim(),
            'Warranty Provided By': formatWarrantyProvidedByLabel(
              effectiveProvidedBy,
              warrantyPolicy.warrantyProviderName,
              finalBrand
            ),
            'Warranty Claim Type': formatWarrantyClaimTypeLabel(warrantyPolicy.warrantyClaimType),
            ...(warrantyPolicy.serviceCenterAddress.trim()
              ? { 'Service Center Address': warrantyPolicy.serviceCenterAddress.trim() }
              : {}),
            ...(warrantyPolicy.serviceCenterContact.trim()
              ? { 'Service Center Contact': warrantyPolicy.serviceCenterContact.trim() }
              : {}),
          }
        : {}),
      'Return Policy': warrantyPolicy.openBoxDeliveryEnabled
        ? 'Non-Returnable (Open-Box Delivery — Return/Replacement Auto-Closed; Brand Warranty Only)'
        : effectiveReturnable
        ? `Returnable (${effectiveReturnDays} Days)`
        : 'Non-Returnable',
    };
    activeCategoryFormat.fields.forEach((f) => {
      if (f.key === 'ean_number') return;
      const val = (formatFieldValues[f.key] || '').trim();
      if (val) {
        specsObj[f.label] = val;
      }
    });
    specifications.forEach((s) => {
      specsObj[s.key] = s.value;
    });

    const finalManufacturer = (formatFieldValues['manufacturer_name'] || '').trim();
    const finalPacker = (formatFieldValues['packer_name'] || '').trim();
    const baseAbout =
      aboutProduct.trim() ||
      (productToEdit
        ? productToEdit.description
        : `${finalTitle} available at Javed Electronics.`);
    const finalMergedDescription = mergeWarrantyIntoDescription(
      baseAbout,
      warrantyPolicy,
      finalBrand
    );

    const outlet = resolvedOutlet;

    const initialSellerListing: SellerListing = {
      id: `sl-${Date.now()}`,
      sellerId: outlet.id,
      sellerName: outlet.name,
      outletId: outlet.id,
      outletName: outlet.name,
      sellingPrice: finalPrice,
      mrp: finalMrp,
      purchaseCost: finalCost,
      stock: Number(stockOnHand),
      isAvailable: true,
      deliveryPromiseHours: 4,
      isFeaturedSeller: true,
      lastUpdated: new Date().toISOString(),
    };

    const finalImages =
      images.length > 0
        ? images
        : ['https://images.unsplash.com/photo-1598327105666-5b89351aff97?auto=format&fit=crop&w=800&q=80'];

    const dimString = `${lengthCm} × ${widthCm} × ${heightCm} cm`;

    if (productToEdit) {
      updateProduct({
        ...productToEdit,
        barcode: validEans[0],
        eanNumbers: validEans,
        name: finalTitle,
        brand: finalBrand,
        categoryId: category,
        description: finalMergedDescription,
        shortDescription: shortDescription.trim() || undefined,
        mrp: finalMrp,
        regularPrice: finalPrice,
        dealPrice: finalPrice,
        purchaseCost: finalCost,
        hsnCode: hsnCode.trim() || '8517',
        gstRate,
        warrantyMonths: effectiveWarrantyMonths,
        returnEligibleDays: effectiveReturnDays,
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
        images: finalImages,
        isJeAssured: isCatalogueOrAdmin ? isJeAssured : productToEdit.isJeAssured,
        mainVideoUrl:
          isCatalogueOrAdmin && isJeAssured && mainVideoUrl.trim()
            ? mainVideoUrl.trim()
            : isCatalogueOrAdmin
              ? undefined
              : productToEdit.mainVideoUrl,
        useVideoAsBanner:
          isCatalogueOrAdmin && isJeAssured && Boolean(mainVideoUrl.trim())
            ? useVideoAsBanner
            : isCatalogueOrAdmin
              ? false
              : productToEdit.useVideoAsBanner,
        reelVideoUrl: reelVideoUrl.trim() || undefined,
        specifications: specsObj,
        stock: {
          ...productToEdit.stock,
          onHand: canAdjustInventory ? Number(stockOnHand) : productToEdit.stock.onHand,
        },
        lengthCm,
        widthCm,
        heightCm,
        deadWeightKg,
        volumetricWeightKg: volMetrics.volumetricWeightKg,
        billableWeightKg: volMetrics.billableWeightKg,
        weightKg: deadWeightKg,
        dimensions: dimString,
        modelNumber: finalPartNo,
        moduleName: finalModule,
        partNumber: finalPartNo,
        manufacturerName: finalManufacturer,
        packerName: finalPacker,
        warrantyInfo: finalWarrantyInfo,
        categoryFormatId: activeCategoryFormat.id,
        categoryFormatValues: { ...formatFieldValues, ean_number: validEans.join(', ') },
      });
      if (onSuccess) onSuccess();
      onClose();
      return;
    }

    const productPayload: Omit<Product, 'id'> = {
      sku: finalPartNo || `JE-${finalBrand.slice(0, 2).toUpperCase()}-${Date.now().toString().slice(-6)}`,
      barcode: validEans[0],
      eanNumbers: validEans,
      name: finalTitle,
      brand: finalBrand,
      categoryId: category,
      subCategoryId: subCategoryId || undefined,
      subCategoryName: subCategoryName || undefined,
      images: finalImages,
      isJeAssured: isCatalogueOrAdmin ? isJeAssured : false,
      mainVideoUrl:
        isCatalogueOrAdmin && isJeAssured && mainVideoUrl.trim()
          ? mainVideoUrl.trim()
          : undefined,
      useVideoAsBanner:
        isCatalogueOrAdmin && isJeAssured && Boolean(mainVideoUrl.trim())
          ? useVideoAsBanner
          : false,
      reelVideoUrl: reelVideoUrl.trim() || undefined,
      description: finalMergedDescription,
      shortDescription: shortDescription.trim() || undefined,
      specifications: specsObj,
      mrp: finalMrp,
      regularPrice: finalPrice,
      dealPrice: finalPrice,
      purchaseCost: finalCost,
      gstRate,
      hsnCode: hsnCode.trim() || '8517',
      isTaxInclusive: true,
      stock: {
        onHand: canAdjustInventory ? Number(stockOnHand) : 0,
        reserved: 0,
        minStockLevel: 3,
      },
      warrantyMonths: effectiveWarrantyMonths,
      returnEligibleDays: effectiveReturnDays,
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
      lengthCm,
      widthCm,
      heightCm,
      deadWeightKg,
      volumetricWeightKg: volMetrics.volumetricWeightKg,
      billableWeightKg: volMetrics.billableWeightKg,
      weightKg: deadWeightKg,
      dimensions: dimString,
      modelNumber: finalPartNo,
      moduleName: finalModule,
      partNumber: finalPartNo,
      manufacturerName: finalManufacturer,
      packerName: finalPacker,
      warrantyInfo: finalWarrantyInfo,
      categoryFormatId: activeCategoryFormat.id,
      categoryFormatValues: { ...formatFieldValues, ean_number: validEans.join(', ') },
      status: isCatalogueOrAdmin ? 'published' : 'draft',
      rating: 4.8,
      reviewsCount: 0,
      seoTitle: `Buy ${finalTitle} | Javed Electronics`,
      seoDescription: shortDescription.trim() || `Buy genuine ${finalTitle} with fast express delivery.`,
      approvalStatus: isCatalogueOrAdmin ? 'approved' : 'pending',
      sellerListings: [{
        ...initialSellerListing,
        stock: canAdjustInventory ? Number(stockOnHand) : 0,
      }],
    };

    if (isCatalogueOrAdmin) {
      addProduct(productPayload);
    } else {
      submitProductForApproval(productPayload, {
        userId: currentUser.id || 'usr_seller',
        userName: currentUser.name || 'Store Manager',
        role: currentRole,
        storeName: outlet.name,
      });
    }

    if (onSuccess) onSuccess();
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-white flex flex-col w-screen h-screen overflow-hidden animate-in fade-in duration-150"
    >
      {/* FULL-SCREEN TOP NAVIGATION HEADER */}
      <header className="h-16 px-4 sm:px-6 bg-white text-slate-900 flex items-center justify-between border-b border-slate-200 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-[#0F7652] flex items-center justify-center text-white shrink-0">
            <Box className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-semibold text-slate-900 truncate">
              {productToEdit ? `Catalogue Manager — Edit Product: ${productToEdit.name}` : 'Catalogue Manager & Product Studio'}
            </h1>
            <p className="text-xs text-slate-500 hidden sm:block">
              {canAdjustInventory
                ? 'Store Product Submission — Any new or edited product will be routed to the Catalogue Manager for approval.'
                : 'Catalogue Manager Mode — Create & edit master products (Store inventory adjustment is restricted).'}
            </p>
          </div>
        </div>

        {/* Header Right: Listing Health & Close */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200">
            <span className="text-xs text-slate-500 font-medium">Listing Health:</span>
            <span className="text-xs font-mono font-semibold text-slate-900 tabular-nums">{listingHealth.score}/100</span>
            <span className={`text-[11px] font-medium px-1.5 py-0.5 rounded border ${listingHealth.badgeColor}`}>
              {listingHealth.rankGrade}
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            title="Close Full Screen Modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Duplicate / Existing Catalogue Warning Banner */}
      {matchingProducts.length > 0 && !productToEdit && uploadStep === 'full_form' && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 sm:px-6 py-2.5 text-xs text-amber-950 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              <strong>Matching Catalogue Found:</strong> &quot;{matchingProducts[0].name}&quot; already exists.
            </span>
          </div>
          <button
            type="button"
            onClick={() => handleSelectProductToRelist(matchingProducts[0])}
            className="px-3 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold cursor-pointer transition-colors shrink-0"
          >
            Relist This Product on Store
          </button>
        </div>
      )}

      {/* Error Message */}
      {analysisError && (
        <div className="bg-rose-50 border-b border-rose-200 px-4 sm:px-6 py-2 text-xs text-rose-800 flex items-center justify-between shrink-0">
          <span>{analysisError}</span>
          <button type="button" onClick={() => setAnalysisError(null)} className="underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* ===================================================================== */}
      {/* STEP 1: SEARCH BOX FIRST — SEARCH & RELIST ACROSS ALL STORES & B2B    */}
      {/* ===================================================================== */}
      {!productToEdit && uploadStep === 'search_first' && (
        <div className="flex-1 overflow-y-auto bg-slate-50 px-4 sm:px-8 py-6">
          <div className="max-w-5xl mx-auto space-y-5">
            {/* Search Box Hero Card */}
            <div className="bg-white rounded-2xl border-2 border-blue-200 p-5 sm:p-6 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[11px] font-bold mb-1.5">
                    <Search className="w-3 h-3" />
                    <span>Step 1: Search Existing Product Before Uploading</span>
                  </div>
                  <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                    Search Product to Relist on Your Store
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Search any product from <strong>All Stores</strong> or <strong>B2B Sellers</strong>. If found, relist the same product on your store by customizing its <strong>Name, Price &amp; Description</strong>. If not found, open the full product upload form.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (catalogSearchQuery.trim()) {
                      setTitle(catalogSearchQuery.trim());
                    }
                    setUploadStep('full_form');
                  }}
                  className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer shrink-0 self-start sm:self-auto"
                >
                  <Plus className="w-4 h-4 text-emerald-400" />
                  <span>Product Not Found? Open Full Upload Form</span>
                </button>
              </div>

              {/* Search Input Bar */}
              <div className="relative">
                <Search className="w-5 h-5 text-blue-600 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  autoFocus
                  value={catalogSearchQuery}
                  onChange={(e) => setCatalogSearchQuery(e.target.value)}
                  placeholder="Search by Product Name, Brand, SKU, Model Number, EAN Barcode, Store Name, or B2B Seller..."
                  className="w-full pl-12 pr-28 py-3.5 bg-slate-50 border-2 border-slate-300 focus:border-blue-600 focus:bg-white rounded-2xl text-xs sm:text-sm font-bold text-slate-900 focus:outline-none transition-all"
                />
                {catalogSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setCatalogSearchQuery('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 px-2.5 py-1 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg text-[11px] font-bold cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>

              {/* Filters Row: Source Filter (All / All Stores / B2B Sellers) + Category Filter */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCatalogSourceFilter('all')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                      catalogSourceFilter === 'all'
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    All Stores &amp; B2B Sellers ({enrichedSearchableCatalogue.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setCatalogSourceFilter('stores')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer flex items-center gap-1 ${
                      catalogSourceFilter === 'stores'
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <Store className="w-3.5 h-3.5" />
                    <span>All Store Products</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCatalogSourceFilter('b2b')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer flex items-center gap-1 ${
                      catalogSourceFilter === 'b2b'
                        ? 'bg-purple-600 text-white border-purple-600'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <Building2 className="w-3.5 h-3.5" />
                    <span>B2B Seller Products</span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-slate-500">Category:</span>
                  <select
                    value={catalogCategoryFilter}
                    onChange={(e) => setCatalogCategoryFilter(e.target.value)}
                    className="px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800 focus:outline-none"
                  >
                    <option value="all">All Categories</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Search Results List */}
            {filteredSearchCatalogue.length > 0 ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-bold text-slate-700">
                    Showing {filteredSearchCatalogue.length} Product{filteredSearchCatalogue.length === 1 ? '' : 's'} Available to Relist
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Click <strong>&quot;Relist on My Store&quot;</strong> to customize Name, Price &amp; Description
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3">
                  {filteredSearchCatalogue.map(({ product: p, storeSellerList, b2bSellerList, isAlreadyOnMyStore, eans }) => {
                    const activePrice = p.dealPrice || p.regularPrice;
                    return (
                      <div
                        key={p.id}
                        className="bg-white rounded-2xl border border-slate-200 hover:border-blue-400 p-4 shadow-2xs transition-all flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
                      >
                        <div className="flex items-start gap-3.5 min-w-0 flex-1">
                          <img
                            src={
                              p.images?.[0] ||
                              'https://images.unsplash.com/photo-1598327105666-5b89351aff97?auto=format&fit=crop&w=200&q=80'
                            }
                            alt={p.name}
                            className="w-16 h-16 rounded-xl object-contain bg-slate-50 border border-slate-200 p-1 shrink-0"
                          />
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-bold text-[10px] uppercase">
                                {p.brand}
                              </span>
                              <span className="text-[11px] font-mono text-slate-500">SKU: {p.sku}</span>
                              {eans.length > 0 && (
                                <span className="text-[10px] font-mono text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                                  EAN: {eans[0]}
                                </span>
                              )}
                              {isAlreadyOnMyStore && (
                                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                                  ✓ Listed on Your Store
                                </span>
                              )}
                            </div>

                            <h3 className="text-sm font-bold text-slate-900 leading-snug">{p.name}</h3>

                            <p className="text-xs text-slate-500 line-clamp-1">
                              {p.shortDescription || p.description}
                            </p>

                            {/* Seller & B2B Source Badges */}
                            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                              {storeSellerList.slice(0, 2).map((sName, idx) => (
                                <span
                                  key={idx}
                                  className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-800 border border-indigo-200"
                                >
                                  <Store className="w-2.5 h-2.5" />
                                  <span>Store: {sName}</span>
                                </span>
                              ))}
                              {storeSellerList.length > 2 && (
                                <span className="text-[10px] font-bold text-indigo-700">
                                  +{storeSellerList.length - 2} more stores
                                </span>
                              )}
                              {b2bSellerList.slice(0, 1).map((bName, idx) => (
                                <span
                                  key={idx}
                                  className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-md bg-purple-50 text-purple-800 border border-purple-200"
                                >
                                  <Building2 className="w-2.5 h-2.5" />
                                  <span>B2B Seller: {bName}</span>
                                </span>
                              ))}
                            </div>
                          </div>
                        </div>

                        {/* Right Pricing & Relist Button */}
                        <div className="flex sm:flex-col items-center sm:items-end justify-between w-full sm:w-auto gap-2 shrink-0 border-t sm:border-t-0 pt-2.5 sm:pt-0 border-slate-100">
                          <div className="text-left sm:text-right">
                            <div className="text-sm font-mono font-black text-slate-900">
                              {formatINR(activePrice)}
                            </div>
                            <div className="text-[10px] text-slate-400 font-mono">
                              MRP: <span className="line-through">{formatINR(p.mrp)}</span>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleSelectProductToRelist(p)}
                            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer transition-colors"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            <span>Relist on My Store</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              /* Not Found State -> Prompt to Open Full Product Upload Form */
              <div className="bg-white rounded-2xl border-2 border-dashed border-slate-300 p-8 text-center space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto">
                  <Search className="w-6 h-6" />
                </div>
                <div className="max-w-md mx-auto space-y-1">
                  <h3 className="text-base font-extrabold text-slate-900">
                    No Matching Product Found for &quot;{catalogSearchQuery}&quot;
                  </h3>
                  <p className="text-xs text-slate-500">
                    This product is not yet listed by any store or B2B seller. Click below to open the Full Product Upload Form and create a new product listing.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (catalogSearchQuery.trim()) {
                      setTitle(catalogSearchQuery.trim());
                    }
                    setUploadStep('full_form');
                  }}
                  className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold inline-flex items-center gap-2 shadow-md cursor-pointer"
                >
                  <Plus className="w-4 h-4 text-emerald-400" />
                  <span>Open Full Product Upload Form</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* STEP 2A: RELIST PRODUCT ON STORE (CHANGE NAME, DESCRIPTION, PRICE)    */}
      {/* ===================================================================== */}
      {!productToEdit && uploadStep === 'relist_customize' && selectedRelistProduct && (
        <form
          onSubmit={handleConfirmRelistProduct}
          className="flex-1 overflow-y-auto bg-slate-50 px-4 sm:px-8 py-6"
        >
          <div className="max-w-3xl mx-auto space-y-5">
            {/* Top Navigation Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setUploadStep('search_first')}
                className="px-3.5 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Product Search</span>
              </button>

              <button
                type="button"
                onClick={() => handleOpenInFullEditorFromRelist(selectedRelistProduct)}
                className="px-3.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>Open Full Product Specification Editor</span>
              </button>
            </div>

            {/* Source Product Summary Banner */}
            <div className="bg-white rounded-2xl border border-blue-200 p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row items-start sm:items-center gap-4">
              <img
                src={
                  selectedRelistProduct.images?.[0] ||
                  'https://images.unsplash.com/photo-1598327105666-5b89351aff97?auto=format&fit=crop&w=200&q=80'
                }
                alt={selectedRelistProduct.name}
                className="w-16 h-16 rounded-xl object-contain bg-slate-50 border border-slate-200 p-1 shrink-0"
              />
              <div className="flex-1 min-w-0">
                <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 text-[10px] font-extrabold uppercase mb-1">
                  <Copy className="w-3 h-3" />
                  <span>Relisting Existing Product on Your Store</span>
                </div>
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
                  {selectedRelistProduct.name}
                </h2>
                <p className="text-xs text-slate-500 font-mono mt-0.5">
                  Brand: {selectedRelistProduct.brand} • SKU: {selectedRelistProduct.sku} • EAN:{' '}
                  {normalizeEanNumbers(selectedRelistProduct.eanNumbers, selectedRelistProduct.barcode)[0] || 'Verified'}
                </p>
              </div>
            </div>

            {/* Customize Name, Price & Description Card */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <h3 className="text-sm font-extrabold text-slate-900">
                  Customize Product Name, Price &amp; Description for Your Store
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Modify the product title, selling price, and description below to list this product on your store.
                </p>
              </div>

              <div className="space-y-4 text-xs">
                {/* Custom Product Name */}
                <div>
                  <label className="font-bold text-slate-800 block mb-1">
                    Product Name / Title *
                  </label>
                  <input
                    type="text"
                    value={relistName}
                    onChange={(e) => setRelistName(e.target.value)}
                    required
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs sm:text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    placeholder="Enter product name for your store..."
                  />
                </div>

                {/* Pricing & Stock Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  <div>
                    <label className="font-bold text-slate-800 block mb-1">Selling Price (₹) *</label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold">₹</span>
                      <input
                        type="number"
                        value={relistSellingPrice}
                        onChange={(e) => setRelistSellingPrice(e.target.value ? Number(e.target.value) : '')}
                        required
                        className="w-full pl-7 pr-3 py-2 bg-emerald-50 border border-emerald-300 rounded-xl font-mono font-black text-slate-900 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="font-bold text-slate-800 block mb-1">MRP (₹) *</label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold">₹</span>
                      <input
                        type="number"
                        value={relistMrp}
                        onChange={(e) => setRelistMrp(e.target.value ? Number(e.target.value) : '')}
                        required
                        className="w-full pl-7 pr-3 py-2 bg-white border border-slate-300 rounded-xl font-mono font-bold text-slate-900 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="font-bold text-slate-800 block mb-1">Purchase Cost (₹)</label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold">₹</span>
                      <input
                        type="number"
                        value={relistPurchaseCost}
                        onChange={(e) => setRelistPurchaseCost(e.target.value ? Number(e.target.value) : '')}
                        className="w-full pl-7 pr-3 py-2 bg-white border border-slate-300 rounded-xl font-mono font-bold text-slate-900 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="font-bold text-slate-800 block mb-1">
                      Opening Stock (Units) {canAdjustInventory ? '*' : '(Locked)'}
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={canAdjustInventory ? relistStock : selectedRelistProduct.stock.onHand}
                      onChange={(e) => canAdjustInventory && setRelistStock(Number(e.target.value))}
                      disabled={!canAdjustInventory}
                      required={canAdjustInventory}
                      className={`w-full px-3 py-2 border rounded-xl font-mono font-bold focus:outline-none ${
                        canAdjustInventory
                          ? 'bg-white border-slate-300 text-slate-900'
                          : 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                      }`}
                    />
                  </div>
                </div>

                {/* Live Seller Commission & Final Settlement Breakdown */}
                <ProductSettlementPreviewCard
                  salePrice={Number(relistSellingPrice) || 0}
                  regularPrice={Number(relistMrp) || Number(relistSellingPrice) || 0}
                  isPromoOrSalePrice={Boolean(
                    selectedRelistProduct?.isFestiveDeal || selectedRelistProduct?.isMahaSaleActive
                  )}
                  promoLabel={
                    selectedRelistProduct?.isMahaSaleActive
                      ? 'Maha Sale Price'
                      : selectedRelistProduct?.isFestiveDeal
                      ? 'Festive Deal Price'
                      : undefined
                  }
                  categoryId={selectedRelistProduct?.categoryId}
                  outletCommissionRate={resolvedOutlet?.commissionRate}
                  chargeSettings={storeChargeSettings}
                  compact
                />

                {/* Short Description */}
                <div>
                  <label className="font-bold text-slate-800 block mb-1">
                    Short Description / Summary
                  </label>
                  <textarea
                    rows={2}
                    value={relistShortDesc}
                    onChange={(e) => setRelistShortDesc(e.target.value)}
                    className="w-full p-2.5 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    placeholder="Brief 1-2 sentence product highlight..."
                  />
                </div>

                {/* Detailed Product Description */}
                <div>
                  <label className="font-bold text-slate-800 block mb-1">
                    Detailed Product Description *
                  </label>
                  <textarea
                    rows={4}
                    value={relistDescription}
                    onChange={(e) => setRelistDescription(e.target.value)}
                    required
                    className="w-full p-2.5 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-600"
                    placeholder="Customize full product description, features, warranty & offer details..."
                  />
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setUploadStep('search_first')}
                  className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-extrabold flex items-center gap-2 shadow-md cursor-pointer transition-colors"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>List Product on My Store</span>
                </button>
              </div>
            </div>
          </div>
        </form>
      )}

      {/* ===================================================================== */}
      {/* STEP 2B: MAIN FULL-SCREEN PRODUCT UPLOAD FORM (WHEN NOT FOUND)        */}
      {/* ===================================================================== */}
      {(productToEdit || uploadStep === 'full_form') && (
      <form onSubmit={handleSubmitProduct} className="flex-1 overflow-y-auto px-4 sm:px-8 py-6 space-y-6 max-w-6xl mx-auto w-full">
        {/* Back to Search Bar (when uploading a new product) */}
        {!productToEdit && (
          <div className="bg-blue-50 border border-blue-200 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs text-blue-950">
              <Search className="w-4 h-4 text-blue-600 shrink-0" />
              <span>
                <strong>Creating New Product Listing:</strong> Want to check if another store or B2B seller already listed this item?
              </span>
            </div>
            <button
              type="button"
              onClick={() => setUploadStep('search_first')}
              className="px-3 py-1.5 bg-white hover:bg-blue-100 text-blue-700 border border-blue-300 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Search &amp; Relist Box</span>
            </button>
          </div>
        )}

        {/* SECTION 1: BASIC PRODUCT INFORMATION & MANDATORY EAN NUMBER(S) */}
        <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Tag className="w-4 h-4 text-blue-600" />
              <h2 className="text-sm font-bold text-slate-900">Basic Information &amp; Mandatory EAN Barcode(s)</h2>
            </div>
            <button
              type="button"
              onClick={handleAutoSegregate}
              disabled={isAnalyzing}
              className="px-3.5 py-1.5 bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              {isAnalyzing ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>AI Analyzing...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5 text-purple-600" />
                  <span>Auto-Format with AI</span>
                </>
              )}
            </button>
          </div>

          <div className="space-y-3.5 text-xs">
            {/* Title */}
            <div>
              <label className="font-semibold text-slate-800 block mb-1">
                Product Title *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. boAt Rockerz 450 Bluetooth On-Ear Headphones with 40mm Drivers"
                required
                className="w-full px-3 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>

            {/* Mandatory EAN Numbers right under Title */}
            <EanNumbersInputSection
              eanNumbers={eanNumbers}
              onChange={(next) => {
                setEanNumbers(next);
                if (eanError && normalizeEanNumbers(next).length > 0) {
                  setEanError(null);
                  setAnalysisError(null);
                }
              }}
              error={eanError}
            />

            {/* Brand, Category, Subcategory, Model */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div>
                <label className="font-semibold text-slate-800 block mb-1">Brand Name *</label>
                <input
                  type="text"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  placeholder="e.g. boAt, Realme, Xiaomi, Sony"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-slate-800">Category *</label>
                  <button
                    type="button"
                    onClick={() => setShowNewCategoryForm((p) => !p)}
                    className="text-[11px] font-bold text-blue-600 hover:underline cursor-pointer"
                  >
                    {showNewCategoryForm ? 'Close Custom' : '+ Write Custom'}
                  </button>
                </div>
                <select
                  value={category}
                  onChange={(e) => {
                    if (e.target.value === '__add_new__' || e.target.value === 'other') {
                      setShowNewCategoryForm(true);
                      handleCategoryChange('other');
                    } else {
                      handleCategoryChange(e.target.value as ProductCategory);
                    }
                  }}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 font-semibold focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                  <option value="__add_new__">✍️ Other (Write Your Category Name)...</option>
                </select>

                {/* Inline Write-in Category Form for "Other" or custom input */}
                {(showNewCategoryForm || category === 'other') && (
                  <div className="mt-2 p-3 bg-indigo-50 border border-indigo-200 rounded-xl space-y-2 animate-in fade-in">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-indigo-900">
                        ✍️ Write Your Custom Category Name:
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowNewCategoryForm(false)}
                        className="text-[10px] text-slate-500 hover:text-slate-700"
                      >
                        Hide
                      </button>
                    </div>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={newCategoryName}
                        onChange={(e) => setNewCategoryName(e.target.value)}
                        placeholder="e.g. Footwear, Handbags, Ethnic Sarees, Gym Gear..."
                        className="flex-1 px-2.5 py-1.5 bg-white border border-indigo-300 rounded-lg text-xs font-medium text-slate-900 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                      />
                      <button
                        type="button"
                        onClick={handleQuickAddCategory}
                        disabled={!newCategoryName.trim()}
                        className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-lg text-[11px] font-bold cursor-pointer transition-colors shrink-0"
                      >
                        Apply &amp; Select
                      </button>
                    </div>
                    {categoryFeedback && (
                      <span className="text-[11px] font-bold text-emerald-700 block">
                        ✓ {categoryFeedback}
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div>
                <label className="font-semibold text-slate-800 block mb-1">Subcategory</label>
                {(() => {
                  const activeCatObj = categories.find((c) => c.id === category);
                  const subs = activeCatObj?.subCategories || [];
                  if (subs.length === 0) {
                    return (
                      <div className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-400">
                        General / None
                      </div>
                    );
                  }
                  return (
                    <select
                      value={subCategoryId}
                      onChange={(e) => handleSubCategoryChange(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 font-semibold focus:outline-none focus:ring-1 focus:ring-blue-500"
                    >
                      <option value="">General (All Subcategories)</option>
                      {subs.map((sc) => (
                        <option key={sc.id} value={sc.id}>
                          {sc.name}
                        </option>
                      ))}
                    </select>
                  );
                })()}
              </div>

              <div>
                <label className="font-semibold text-slate-800 block mb-1">Model / Part Number</label>
                <input
                  type="text"
                  value={modelNumber}
                  onChange={(e) => {
                    setModelNumber(e.target.value);
                    setFormatFieldValues((prev) => ({ ...prev, part_number: e.target.value }));
                  }}
                  placeholder="e.g. UA55DUE77AKLXL"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono text-slate-900 focus:outline-none"
                />
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 2: PRODUCT IMAGES (ASK TO UPLOAD 2 TO 4 IMAGES) */}
        <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <div className="flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-blue-600" />
                <h2 className="text-sm font-bold text-slate-900">Product Images (Upload 2 to 4 Images)</h2>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                    images.length >= 2 && images.length <= 4
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-amber-50 text-amber-700 border-amber-200'
                  }`}
                >
                  {images.length}/4 Uploaded
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Upload 2 to 4 high-resolution images of your product for best listing quality, zoom display, and customer trust.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={images.length >= 4}
                className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload Photos</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handleFileUpload}
                className="hidden"
              />
            </div>
          </div>

          {/* 4-Slot Image Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            {[0, 1, 2, 3].map((slotIndex) => {
              const img = images[slotIndex];
              const slotLabels = [
                '1. Cover / Front View',
                '2. Back / Side Angle',
                '3. Ports / Features',
                '4. Packaging / Box',
              ];

              return (
                <div
                  key={slotIndex}
                  className={`rounded-xl border p-2 flex flex-col justify-between min-h-[160px] transition-all relative ${
                    img
                      ? 'bg-slate-50 border-slate-300'
                      : 'bg-slate-50/50 border-dashed border-slate-300 hover:border-blue-400'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 mb-1">
                    <span>{slotLabels[slotIndex]}</span>
                    {slotIndex === 0 && img && (
                      <span className="px-1.5 py-0.5 rounded bg-blue-600 text-white text-[9px] font-extrabold uppercase">
                        Cover
                      </span>
                    )}
                  </div>

                  {img ? (
                    <div className="flex-1 flex flex-col items-center justify-center relative group py-1">
                      <img
                        src={img}
                        alt={`Product ${slotIndex + 1}`}
                        className="w-full h-24 object-contain rounded-lg bg-white border border-slate-200"
                      />
                      <div className="mt-2 flex items-center gap-1 w-full justify-between">
                        {slotIndex !== 0 && (
                          <button
                            type="button"
                            onClick={() => handleSetCoverImage(slotIndex)}
                            className="px-2 py-0.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded text-[10px] font-semibold cursor-pointer"
                            title="Make this the main cover image"
                          >
                            Set Cover
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRemoveImage(slotIndex)}
                          className="px-2 py-0.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded text-[10px] font-bold cursor-pointer ml-auto"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div
                      onClick={() => fileInputRef.current?.click()}
                      className="flex-1 flex flex-col items-center justify-center cursor-pointer text-slate-400 hover:text-blue-600 py-3"
                    >
                      <Plus className="w-6 h-6 mb-1 text-slate-400" />
                      <span className="text-[11px] font-semibold text-slate-600">Add Image</span>
                      <span className="text-[10px] text-slate-400">Click to upload</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Quick Paste Image URL */}
          <div className="flex items-center gap-2 pt-1">
            <input
              type="url"
              value={imageUrlInput}
              onChange={(e) => setImageUrlInput(e.target.value)}
              placeholder="Or paste an image web URL (https://...)"
              className="flex-1 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
            <button
              type="button"
              onClick={handleAddImageUrl}
              disabled={!imageUrlInput.trim() || images.length >= 4}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-white rounded-xl text-xs font-semibold cursor-pointer"
            >
              Add URL
            </button>
          </div>

          {/* JE Verified Front / Main Autoplay Video (Catalogue Manager & Super Admin) */}
          {isCatalogueOrAdmin && (
            <div className="mt-4 pt-4 border-t border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                    <Video className="w-4 h-4 text-indigo-600" />
                    <span>JE Verified Front / Main Video (Autoplay Loop, No Controls)</span>
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Plays continuously without pause, forward, or playback buttons. Clicking the video redirects to the product page.
                  </p>
                </div>

                <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isJeAssured}
                    onChange={(e) => setIsJeAssured(e.target.checked)}
                    className="rounded border-amber-400 text-amber-600 focus:ring-amber-500"
                  />
                  <span className="text-xs font-bold text-amber-900 flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-amber-600" />
                    <span>JE Verified (JE Assured)</span>
                  </span>
                </label>
              </div>

              {isJeAssured ? (
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start bg-indigo-50/50 border border-indigo-200 rounded-2xl p-3.5">
                  <div className="md:col-span-8 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        ref={videoFileInputRef}
                        type="file"
                        accept="video/mp4,video/webm,video/quicktime,video/*"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          try {
                            const res = await readVideoFileAsMediaUrl(file);
                            setMainVideoUrl(res.url);
                            setVideoUploadMsg({
                              type: 'success',
                              text:
                                res.mode === 'data_url'
                                  ? `Uploaded "${res.fileName}" (${res.sizeMb} MB) — saved permanently.`
                                  : `Loaded "${res.fileName}" (${res.sizeMb} MB) for live session playback.`,
                            });
                          } catch (err) {
                            setVideoUploadMsg({
                              type: 'error',
                              text: err instanceof Error ? err.message : 'Failed to upload video.',
                            });
                          }
                        }}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => videoFileInputRef.current?.click()}
                        className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Upload Video (MP4 / WebM)</span>
                      </button>
                      {mainVideoUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            setMainVideoUrl('');
                            setUseVideoAsBanner(false);
                            setVideoUploadMsg(null);
                          }}
                          className="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold cursor-pointer"
                        >
                          Remove Video
                        </button>
                      )}
                    </div>

                    <input
                      type="url"
                      value={mainVideoUrl}
                      onChange={(e) => setMainVideoUrl(e.target.value)}
                      placeholder="Or paste direct video URL (https://.../video.mp4)"
                      className="w-full px-3 py-1.5 bg-white border border-indigo-200 rounded-xl text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />

                    <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={useVideoAsBanner}
                        disabled={!mainVideoUrl.trim()}
                        onChange={(e) => setUseVideoAsBanner(e.target.checked)}
                        className="rounded border-indigo-400 text-indigo-600 focus:ring-indigo-500"
                      />
                      <span>Also feature this video as Homepage Banner (clicking banner opens this product page)</span>
                    </label>

                    {videoUploadMsg && (
                      <div
                        className={`text-[11px] font-semibold px-2.5 py-1.5 rounded-lg ${
                          videoUploadMsg.type === 'success'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-rose-50 text-rose-700 border border-rose-200'
                        }`}
                      >
                        {videoUploadMsg.text}
                      </div>
                    )}
                  </div>

                  <div className="md:col-span-4 flex justify-center md:justify-end">
                    <div className="w-28 aspect-[4/5] rounded-xl overflow-hidden bg-slate-900 border border-indigo-200 flex items-center justify-center">
                      {mainVideoUrl.trim() ? (
                        <AutoplaySilentVideo
                          src={mainVideoUrl.trim()}
                          poster={images[0]}
                          alt={title || 'Product video preview'}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="text-center p-2 text-slate-400">
                          <Video className="w-5 h-5 mx-auto mb-1 opacity-60" />
                          <span className="text-[10px] font-semibold block">Video Preview</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-2.5 rounded-xl bg-amber-50/70 border border-amber-200 text-[11px] text-amber-900">
                  Enable <strong>JE Verified (JE Assured)</strong> above to upload an autoplaying front/main video for this product.
                </div>
              )}
            </div>
          )}

          {/* Optional Product Reel (Auto-Play Forward/Reverse Boomerang, Silent, No Controls) */}
          <div className="mt-4 pt-4 border-t border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                  <Video className="w-4 h-4 text-emerald-600" />
                  <span>Product Reel (Optional — Auto-Play Forward &amp; Reverse, No Audio)</span>
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Appears after all uploaded product images. Loops smoothly forward and backward silently with no stop or playback buttons.
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 text-[10px] font-bold uppercase tracking-wide border border-slate-200">
                Optional
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start bg-emerald-50/40 border border-emerald-200 rounded-2xl p-3.5">
              <div className="md:col-span-8 space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={reelFileInputRef}
                    type="file"
                    accept="video/mp4,video/webm,video/quicktime,video/*"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      try {
                        const res = await readVideoFileAsMediaUrl(file);
                        setReelVideoUrl(res.url);
                        setReelUploadMsg({
                          type: 'success',
                          text:
                            res.mode === 'data_url'
                              ? `Uploaded reel "${res.fileName}" (${res.sizeMb} MB) — saved permanently.`
                              : `Loaded reel "${res.fileName}" (${res.sizeMb} MB) for live session playback.`,
                        });
                      } catch (err) {
                        setReelUploadMsg({
                          type: 'error',
                          text: err instanceof Error ? err.message : 'Failed to upload product reel.',
                        });
                      }
                    }}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => reelFileInputRef.current?.click()}
                    className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload Reel (MP4 / WebM)</span>
                  </button>
                  {reelVideoUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setReelVideoUrl('');
                        setReelUploadMsg(null);
                      }}
                      className="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold cursor-pointer"
                    >
                      Remove Reel
                    </button>
                  )}
                </div>

                <input
                  type="url"
                  value={reelVideoUrl}
                  onChange={(e) => setReelVideoUrl(e.target.value)}
                  placeholder="Or paste direct reel video URL (https://.../reel.mp4)"
                  className="w-full px-3 py-1.5 bg-white border border-emerald-200 rounded-xl text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />

                {reelUploadMsg && (
                  <div
                    className={`text-[11px] font-semibold px-2.5 py-1.5 rounded-lg ${
                      reelUploadMsg.type === 'success'
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : 'bg-rose-50 text-rose-700 border border-rose-200'
                    }`}
                  >
                    {reelUploadMsg.text}
                  </div>
                )}
              </div>

              <div className="md:col-span-4 flex justify-center md:justify-end">
                <div className="w-28 aspect-[9/16] max-h-40 rounded-xl overflow-hidden bg-slate-900 border border-emerald-200 flex items-center justify-center">
                  {reelVideoUrl.trim() ? (
                    <AutoplaySilentVideo
                      src={reelVideoUrl.trim()}
                      poster={images[0]}
                      alt={title || 'Product reel preview'}
                      className="w-full h-full object-cover"
                      boomerang
                    />
                  ) : (
                    <div className="text-center p-2 text-slate-400">
                      <Video className="w-5 h-5 mx-auto mb-1 opacity-60" />
                      <span className="text-[10px] font-semibold block">Reel Preview</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 2B: CATEGORY-BASED PRODUCT LISTING FORMAT FIELDS */}
        <section className="bg-gradient-to-br from-indigo-50/70 via-white to-blue-50/50 rounded-2xl border-2 border-indigo-200 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2.5 border-b border-indigo-200/80 pb-3">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-indigo-600" />
              <h2 className="text-sm font-extrabold text-slate-900">
                {activeCategoryFormat.categoryName}
              </h2>
            </div>

            <button
              type="button"
              onClick={handleFillCategoryFormatSample}
              className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold cursor-pointer shadow-xs shrink-0"
            >
              Fill Sample
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 text-xs">
            {activeCategoryFormat.fields
              .filter((field) => field.key !== 'ean_number')
              .map((field) => (
              <div
                key={field.id}
                className={field.type === 'textarea' ? 'sm:col-span-2 lg:col-span-3' : ''}
              >
                <div className="flex items-center justify-between mb-1">
                  <label className="font-bold text-slate-800">
                    {field.label} {field.required && <span className="text-rose-600">*</span>}
                  </label>
                  {field.sampleValue && (
                    <span className="text-[10px] text-slate-400 truncate max-w-[160px]" title={field.sampleValue}>
                      e.g. {field.sampleValue}
                    </span>
                  )}
                </div>

                {field.type === 'select' && field.options && field.options.length > 0 ? (
                  <select
                    value={formatFieldValues[field.key] || ''}
                    onChange={(e) => handleFormatFieldChange(field.key, e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-semibold text-slate-900 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  >
                    <option value="">-- Select {field.label} --</option>
                    {field.options.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                ) : field.type === 'textarea' ? (
                  <textarea
                    rows={2}
                    value={formatFieldValues[field.key] || ''}
                    onChange={(e) => handleFormatFieldChange(field.key, e.target.value)}
                    placeholder={field.placeholder || `Enter ${field.label}`}
                    className="w-full p-2.5 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                ) : (
                  <input
                    type={field.type === 'number' ? 'number' : 'text'}
                    value={formatFieldValues[field.key] || ''}
                    onChange={(e) => handleFormatFieldChange(field.key, e.target.value)}
                    placeholder={field.placeholder || `Enter ${field.label}`}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-medium text-slate-900 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                )}
              </div>
            ))}
          </div>
        </section>

        {/* SECTION 2C: WARRANTY, RETURN POLICY & OPEN-BOX DELIVERY RULES */}
        <WarrantyPolicyFormSection
          value={warrantyPolicy}
          brandName={brand}
          error={warrantyError}
          autoSyncDescription={autoSyncWarrantyDesc}
          onToggleAutoSyncDescription={setAutoSyncWarrantyDesc}
          onSyncNowToDescription={() => {
            setAboutProduct((prev) => mergeWarrantyIntoDescription(prev, warrantyPolicy, brand));
          }}
          onChange={(nextPol) => {
            setWarrantyPolicy(nextPol);
            setWarrantyError(null);
            setWarrantyMonths(
              nextPol.isWarrantyApplicable
                ? parseTimeFrameToMonths(nextPol.warrantyTimeFrame, 12)
                : 0
            );
            if (autoSyncWarrantyDesc) {
              setAboutProduct((prev) => mergeWarrantyIntoDescription(prev, nextPol, brand));
            }
          }}
        />

        {/* SECTION 3: SHORT DESCRIPTION & ABOUT PRODUCT */}
        <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <FileText className="w-4 h-4 text-blue-600" />
            <h2 className="text-sm font-bold text-slate-900">Product Descriptions (Short &amp; About Product)</h2>
          </div>

          <div className="space-y-4 text-xs">
            {/* Short Description */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-semibold text-slate-800">
                  Short Description (Summary for Catalog &amp; Cards) *
                </label>
                <span className="text-[10px] text-slate-400 font-mono">
                  {shortDescription.length} characters (1-2 sentences)
                </span>
              </div>
              <textarea
                rows={2}
                value={shortDescription}
                onChange={(e) => setShortDescription(e.target.value)}
                placeholder="Brief highlight: e.g. Lightweight on-ear wireless headphones with deep bass, 15-hour playback, and fast charging support."
                className="w-full p-2.5 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 leading-relaxed focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>

            {/* About Product (Detailed) */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-semibold text-slate-800">
                  About Product (Detailed Overview, Features &amp; In-Box Contents) *
                </label>
                <span className="text-[10px] text-slate-400 font-mono">
                  {aboutProduct.length} characters
                </span>
              </div>
              <textarea
                rows={5}
                value={aboutProduct}
                onChange={(e) => setAboutProduct(e.target.value)}
                placeholder="Comprehensive details about driver size, battery life, connectivity, physical warranty, and box items..."
                className="w-full p-2.5 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 leading-relaxed focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
          </div>
        </section>

        {/* SECTION 4: PRICING, MARGINS & TAX COMPLIANCE (GST & HSN) */}
        <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <TrendingUp className="w-4 h-4 text-emerald-600" />
            <h2 className="text-sm font-bold text-slate-900">Pricing, Wholesale Cost &amp; Tax Compliance (GST / HSN)</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 text-xs">
            {/* MRP */}
            <div>
              <label className="font-semibold text-slate-800 block mb-1">MRP (Maximum Retail Price in ₹) *</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold">₹</span>
                <input
                  type="number"
                  value={mrp}
                  onChange={(e) => setMrp(e.target.value ? Number(e.target.value) : '')}
                  placeholder="3990"
                  required
                  className="w-full pl-7 pr-3 py-2 bg-white border border-slate-300 rounded-xl font-mono font-bold text-slate-900 focus:outline-none"
                />
              </div>
            </div>

            {/* Selling Price */}
            <div>
              <label className="font-semibold text-slate-800 block mb-1">Selling / Offer Price (₹) *</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold">₹</span>
                <input
                  type="number"
                  value={sellingPrice}
                  onChange={(e) => setSellingPrice(e.target.value ? Number(e.target.value) : '')}
                  placeholder="1499"
                  required
                  className="w-full pl-7 pr-3 py-2 bg-emerald-50/50 border border-emerald-300 rounded-xl font-mono font-black text-slate-900 focus:outline-none"
                />
              </div>
            </div>

            {/* Wholesale Cost */}
            <div>
              <label className="font-semibold text-slate-800 block mb-1">Wholesale Cost (Wholesale in ₹)</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold">₹</span>
                <input
                  type="number"
                  value={purchaseCost}
                  onChange={(e) => setPurchaseCost(e.target.value ? Number(e.target.value) : '')}
                  placeholder="890"
                  className="w-full pl-7 pr-3 py-2 bg-white border border-slate-300 rounded-xl font-mono font-bold text-slate-900 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Live Commission & Final Settlement Amount Preview */}
          <ProductSettlementPreviewCard
            salePrice={Number(sellingPrice) || 0}
            regularPrice={Number(mrp) || Number(sellingPrice) || 0}
            isPromoOrSalePrice={Boolean(
              productToEdit?.isFestiveDeal ||
                productToEdit?.isMahaSaleActive ||
                (mrp && sellingPrice && Number(sellingPrice) < Number(mrp) && productToEdit?.dealPrice)
            )}
            promoLabel={
              productToEdit?.isMahaSaleActive
                ? 'Maha Sale Promo Price'
                : productToEdit?.isFestiveDeal
                ? 'Festive Sale Price'
                : undefined
            }
            categoryId={category}
            outletCommissionRate={resolvedOutlet?.commissionRate}
            chargeSettings={storeChargeSettings}
          />

          {/* GST Rate, HSN Code, Warranty */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-2 text-xs">
            {/* GST Rate */}
            <div>
              <label className="font-semibold text-slate-800 block mb-1">GST Tax Rate *</label>
              <select
                value={gstRate}
                onChange={(e) => setGstRate(Number(e.target.value))}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-semibold text-slate-900 focus:outline-none"
              >
                <option value={0}>0% (Exempt / Nil)</option>
                <option value={5}>5% GST (Essential)</option>
                <option value={12}>12% GST (Electronics / Accessories)</option>
                <option value={18}>18% GST (Standard Electronics / Mobile)</option>
                <option value={28}>28% GST (Luxury Displays &amp; Audio)</option>
              </select>
            </div>

            {/* HSN Code */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-semibold text-slate-800">HSN / SAC Code *</label>
                <span className="text-[10px] text-slate-400">e.g. 8517, 8518</span>
              </div>
              <input
                type="text"
                value={hsnCode}
                onChange={(e) => setHsnCode(e.target.value)}
                placeholder="8517"
                required
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-mono font-bold text-slate-900 focus:outline-none"
              />
            </div>

            {/* Warranty Summary Indicator (Configured in Warranty Section Above) */}
            <div>
              <label className="font-semibold text-slate-800 block mb-1">Warranty Status (Auto-Synced)</label>
              <div className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-800 text-xs">
                {warrantyPolicy.isWarrantyApplicable
                  ? `Warranty • ${warrantyPolicy.warrantyTimeFrame || `${warrantyMonths} Months`}`
                  : 'Non-Warranty Product'}
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 5: PRODUCT DIMENSIONS & WEIGHT (COURIER SHIPPING) */}
        <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Scale className="w-4 h-4 text-blue-600" />
              <h2 className="text-sm font-bold text-slate-900">Product Dimensions &amp; Dead Weight (Courier Shipping)</h2>
            </div>
            <button
              type="button"
              onClick={() => setShowVolumetricModal(true)}
              className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-xl text-xs font-bold cursor-pointer transition-colors"
            >
              📐 Volumetric Calculator
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="font-semibold text-slate-700 block mb-1">Length (cm) *</label>
              <input
                type="number"
                step="0.1"
                min="0.1"
                value={lengthCm}
                onChange={(e) => setLengthCm(Math.max(0.1, parseFloat(e.target.value) || 0.1))}
                className="w-full p-2 bg-white border border-slate-300 rounded-xl font-mono font-bold text-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label className="font-semibold text-slate-700 block mb-1">Width (cm) *</label>
              <input
                type="number"
                step="0.1"
                min="0.1"
                value={widthCm}
                onChange={(e) => setWidthCm(Math.max(0.1, parseFloat(e.target.value) || 0.1))}
                className="w-full p-2 bg-white border border-slate-300 rounded-xl font-mono font-bold text-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label className="font-semibold text-slate-700 block mb-1">Height (cm) *</label>
              <input
                type="number"
                step="0.1"
                min="0.1"
                value={heightCm}
                onChange={(e) => setHeightCm(Math.max(0.1, parseFloat(e.target.value) || 0.1))}
                className="w-full p-2 bg-white border border-slate-300 rounded-xl font-mono font-bold text-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label className="font-semibold text-slate-700 block mb-1">Dead Weight (kg) *</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={deadWeightKg}
                onChange={(e) => setDeadWeightKg(Math.max(0.01, parseFloat(e.target.value) || 0.01))}
                className="w-full p-2 bg-white border border-slate-300 rounded-xl font-mono font-bold text-slate-900 focus:outline-none"
              />
            </div>
          </div>

          {/* Courier Billable Weight Pill */}
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="text-slate-600">
              Formula: <code>(L × W × H) ÷ 5000</code> ={' '}
              <strong className="text-blue-700 font-mono">{volMetrics.volumetricWeightKg} kg</strong> (Volumetric)
            </span>
            <div className="flex items-center gap-2">
              <span className="text-slate-500">Billable Courier Weight:</span>
              <span className="px-2.5 py-0.5 rounded-lg bg-emerald-100 text-emerald-900 font-mono font-bold text-xs">
                {volMetrics.billableWeightKg} kg
              </span>
            </div>
          </div>
        </section>

        {/* SECTION 6: OPENING STOCK COUNT (NO STORE SELECTION DROPDOWN) */}
        <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <Store className="w-4 h-4 text-blue-600" />
              <h2 className="text-sm font-bold text-slate-900">Opening Stock Count</h2>
            </div>
            {!canAdjustInventory && (
              <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300">
                🔒 Store Inventory Locked for {isCatalogueManager ? 'Catalogue Manager' : 'Admin'}
              </span>
            )}
          </div>

          {!canAdjustInventory && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900">
              <strong>Policy Notice:</strong> As <strong>{isCatalogueManager ? 'Catalogue Manager' : 'Admin'}</strong>, you can create and edit product catalogue details, but <strong>cannot adjust any store inventory</strong>. Store stock will remain at <code>{productToEdit ? productToEdit.stock.onHand : 0}</code> units until updated by the Store or WMS receiving.
            </div>
          )}

          <div className="max-w-sm text-xs">
            <label className="font-semibold text-slate-800 block mb-1">
              Opening Stock (Units) {canAdjustInventory ? '*' : '(Locked — Store Only)'}
            </label>
            <input
              type="number"
              value={canAdjustInventory ? stockOnHand : productToEdit ? productToEdit.stock.onHand : 0}
              onChange={(e) => canAdjustInventory && setStockOnHand(Number(e.target.value))}
              disabled={!canAdjustInventory}
              min={0}
              required={canAdjustInventory}
              className={`w-full px-3 py-2 border rounded-xl font-mono font-bold focus:outline-none ${
                canAdjustInventory
                  ? 'bg-white border-slate-300 text-slate-900'
                  : 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
              }`}
            />
          </div>
        </section>

        {/* SECTION 7: PRODUCT LISTING HEALTH (1 TO 100 RANK) */}
        <section className="bg-slate-900 text-white rounded-2xl p-5 sm:p-6 shadow-md space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center text-white shrink-0 shadow-sm">
                <Award className="w-5 h-5 text-amber-300" />
              </div>
              <div>
                <h2 className="text-base font-bold text-white">Product Listing Health Score</h2>
                <p className="text-xs text-slate-400">
                  Evaluates listing completeness, images, descriptions, pricing, and courier parameters.
                </p>
              </div>
            </div>

            {/* Score & Rank Display */}
            <div className="flex items-center gap-3 self-start sm:self-auto">
              <div className="text-right">
                <div className="text-2xl font-mono font-black text-white">{listingHealth.score}/100</div>
                <div className="text-[11px] text-slate-400">{listingHealth.rankLabel}</div>
              </div>
              <span className={`px-3 py-1.5 rounded-xl font-extrabold text-xs border ${listingHealth.badgeColor}`}>
                {listingHealth.rankGrade}
              </span>
            </div>
          </div>

          {/* Progress Bar */}
          <div className="space-y-1.5">
            <div className="w-full h-3 bg-slate-800 rounded-full overflow-hidden p-0.5 border border-slate-700">
              <div
                className={`h-full rounded-full transition-all duration-500 ${listingHealth.barColor}`}
                style={{ width: `${listingHealth.score}%` }}
              />
            </div>
            <div className="flex justify-between text-[10px] text-slate-400 font-mono">
              <span>0 (Incomplete)</span>
              <span>50 (Basic)</span>
              <span>85 (Recommended)</span>
              <span>100 (Optimal)</span>
            </div>
          </div>

          {/* Actionable Health Checklist */}
          <div className="pt-2">
            <span className="text-xs font-bold text-slate-300 block mb-2">Listing Quality Checklist:</span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              {listingHealth.checks.map((check, idx) => (
                <div
                  key={idx}
                  className={`p-2.5 rounded-xl border flex items-center gap-2.5 ${
                    check.passed
                      ? 'bg-emerald-950/40 border-emerald-800/60 text-emerald-200'
                      : 'bg-slate-800/60 border-slate-700 text-slate-400'
                  }`}
                >
                  {check.passed ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : (
                    <div className="w-4 h-4 rounded-full border border-slate-500 shrink-0" />
                  )}
                  <span className="text-[11px] font-medium leading-tight flex-1">{check.label}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Space at bottom for fixed action bar */}
        <div className="h-20" />
      </form>
      )}

      {/* FULL-SCREEN FIXED BOTTOM ACTION BAR */}
      {(productToEdit || uploadStep === 'full_form') && (
      <footer className="h-18 px-4 sm:px-8 bg-white border-t border-slate-200 flex items-center justify-between gap-3 shrink-0 shadow-lg">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-600 hidden sm:inline">Health:</span>
            <span className="text-sm font-mono font-black text-slate-900">{listingHealth.score}/100</span>
            <span className={`text-[11px] font-extrabold px-2 py-0.5 rounded-md border ${listingHealth.badgeColor}`}>
              {listingHealth.rankGrade}
            </span>
          </div>
          <span className="text-xs text-slate-400 hidden md:inline">• {images.length}/4 images</span>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-xl text-xs font-semibold cursor-pointer transition-colors"
          >
            Cancel
          </button>

          {matchingProducts.length > 0 && !productToEdit && (
            <button
              type="button"
              onClick={() => handleSelectProductToRelist(matchingProducts[0])}
              className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-xl text-xs font-bold cursor-pointer shadow-xs transition-colors"
            >
              Relist Existing Product
            </button>
          )}

          <button
            type="button"
            onClick={handleSubmitProduct}
            className="px-6 py-2.5 bg-slate-950 hover:bg-slate-800 text-white rounded-xl text-xs font-bold shadow-md cursor-pointer flex items-center gap-1.5 transition-all"
          >
            <span>
              {productToEdit
                ? isCatalogueOrAdmin
                  ? 'Save Catalogue Changes'
                  : 'Submit Edit for Catalogue Manager Approval'
                : isCatalogueOrAdmin
                ? 'Publish to Catalogue'
                : 'Submit for Catalogue Manager Approval'}
            </span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </footer>
      )}

      {/* Volumetric Weight Calculator Modal */}
      {showVolumetricModal && (
        <VolumetricWeightCalculatorModal
          isOpen={showVolumetricModal}
          onClose={() => setShowVolumetricModal(false)}
          initialValues={{
            lengthCm,
            widthCm,
            heightCm,
            deadWeightKg,
            productName: title || 'New Product',
          }}
          onApply={(metrics) => {
            setLengthCm(metrics.lengthCm);
            setWidthCm(metrics.widthCm);
            setHeightCm(metrics.heightCm);
            setDeadWeightKg(metrics.deadWeightKg);
            setShowVolumetricModal(false);
          }}
        />
      )}
    </div>
  );
};
