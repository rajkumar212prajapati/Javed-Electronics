import { exportSheetsToExcel, readSheetFromFile } from './excelHelper';
import {
  CategoryCommissionStructure,
  CategoryItem,
  Product,
  ProductCategory,
  SubCategoryItem,
} from '../types';
import { getProductEans, normalizeEanNumbers } from './ean';
import {
  WarrantyClaimType,
  WarrantyProvidedBy,
  WarrantyPolicyState,
  mergeWarrantyIntoDescription,
  parseTimeFrameToMonths,
  resolveProductWarrantyPolicy,
  validateWarrantyPolicy,
} from './warrantyPolicy';

export interface ParsedProductXlsxRow {
  rowNumber: number;
  action: 'create' | 'update' | 'error';
  existingProductId?: string;
  errors: string[];
  data: Omit<Product, 'id'>;
}

export interface ParsedCategoryXlsxRow {
  rowNumber: number;
  action: 'create' | 'update' | 'error';
  existingCategoryId?: ProductCategory;
  errors: string[];
  data: {
    id: ProductCategory;
    name: string;
    description: string;
    iconName: string;
    imageUrl?: string;
    commissionStructure: CategoryCommissionStructure;
    subCategories: SubCategoryItem[];
  };
}

function slugifyId(input: string): string {
  return (
    input
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || `cat_${Date.now()}`
  );
}

function getField(row: Record<string, unknown>, keys: string[]): string {
  const normalizedMap = new Map<string, unknown>();
  Object.entries(row).forEach(([k, v]) => {
    normalizedMap.set(
      k
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_'),
      v
    );
  });

  for (const key of keys) {
    const val = normalizedMap.get(key.toLowerCase().replace(/[^a-z0-9]+/g, '_'));
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return String(val).trim();
    }
  }
  return '';
}

function toNum(val: string, fallback = 0): number {
  if (!val) return fallback;
  const cleaned = val.replace(/[₹,\s]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : fallback;
}

function toBool(val: string, fallback = false): boolean {
  if (!val) return fallback;
  const lower = val.trim().toLowerCase();
  if (['true', 'yes', '1', 'y', 'active'].includes(lower)) return true;
  if (['false', 'no', '0', 'n', 'inactive'].includes(lower)) return false;
  return fallback;
}

function buildProductExportRows(products: Product[]) {
  return products.map((p) => {
    const eans = getProductEans(p);
    const wp = resolveProductWarrantyPolicy(p);
    return {
      id: p.id,
      sku: p.sku,
      ean_numbers: eans.join(' | '),
      name: p.name,
      brand: p.brand || '',
      category_id: p.categoryId,
      sub_category_name: p.subCategoryName || '',
      model_number: p.modelNumber || '',
      mrp: p.mrp,
      regular_price: p.regularPrice,
      deal_price: p.dealPrice ?? '',
      purchase_cost: p.purchaseCost,
      gst_rate: p.gstRate ?? 18,
      hsn_code: p.hsnCode || '',
      stock_on_hand: p.stock?.onHand ?? 0,
      min_stock_level: p.stock?.minStockLevel ?? 5,
      warranty_applicable: wp.isWarrantyApplicable ? 'YES' : 'NO',
      warranty_time_frame: wp.isWarrantyApplicable ? wp.warrantyTimeFrame : '',
      warranty_provided_by: wp.isWarrantyApplicable ? wp.warrantyProvidedBy : '',
      warranty_provider_name: wp.isWarrantyApplicable ? wp.warrantyProviderName : '',
      warranty_claim_type: wp.isWarrantyApplicable ? wp.warrantyClaimType : '',
      service_center_address: wp.isWarrantyApplicable ? wp.serviceCenterAddress : '',
      service_center_contact: wp.isWarrantyApplicable ? wp.serviceCenterContact : '',
      warranty_months: wp.isWarrantyApplicable ? p.warrantyMonths ?? 12 : 0,
      returnable: wp.isReturnable ? 'YES' : 'NO',
      return_days: wp.isReturnable ? wp.returnEligibleDays : 0,
      open_box_delivery: wp.openBoxDeliveryEnabled ? 'YES' : 'NO',
      weight_kg: p.weightKg ?? 0.5,
      dimensions: p.dimensions || '20x15x10 cm',
      status: p.status || 'published',
      is_je_assured: p.isJeAssured ? 'YES' : 'NO',
      is_featured: p.isFeatured ? 'YES' : 'NO',
      is_trending: p.isTrending ? 'YES' : 'NO',
      image_urls: (p.images || []).join(' | '),
      main_video_url: p.mainVideoUrl || '',
      short_description: p.shortDescription || '',
      description: p.description || '',
    };
  });
}

function buildCategoryExportRows(categories: CategoryItem[], products: Product[]) {
  return categories.map((c) => {
    const comm = c.commissionStructure || {
      type: 'percentage' as const,
      commissionPercent: 8,
      fixedFee: 15,
      gstRate: 18,
    };
    const subCatNames = (c.subCategories || []).map((sc) => sc.name).join(' | ');
    const count = products.filter((p) => p.categoryId === c.id).length;
    return {
      id: c.id,
      name: c.name,
      description: c.description || '',
      icon_name: c.iconName || 'Layers',
      image_url: c.imageUrl || '',
      commission_type: comm.type,
      commission_percent: comm.commissionPercent,
      fixed_fee: comm.fixedFee ?? 0,
      gst_rate: comm.gstRate ?? 18,
      subcategories: subCatNames,
      product_count: count,
    };
  });
}

function buildInstructionsRows(categories: CategoryItem[]) {
  const validCatIds = categories.map((c) => `${c.id} (${c.name})`).join(', ');
  return [
    {
      Section: 'Products Sheet',
      Required_Columns: 'name, sku (auto-generated if blank), regular_price, mrp, category_id',
      Notes:
        'Matching existing id or sku updates the existing product; new SKU creates a new product. Separate multiple EANs or Image URLs using " | ".',
    },
    {
      Section: 'Categories Sheet',
      Required_Columns: 'name',
      Notes:
        'Matching existing id or name updates the category; otherwise creates a new category. Separate multiple subcategories using " | ". commission_type: percentage | fixed | hybrid.',
    },
    {
      Section: 'Valid Category IDs',
      Required_Columns: 'category_id',
      Notes: validCatIds || 'smartphones, audio, accessories, wearables, laptops, home_appliances',
    },
  ];
}

export async function downloadProductsXlsx(
  products: Product[],
  categories: CategoryItem[],
  filename?: string
): Promise<void> {
  const rows = buildProductExportRows(products);
  const dateTag = new Date().toISOString().slice(0, 10);
  await exportSheetsToExcel(
    [
      {
        name: 'Products',
        rows,
        colWidths: [
          16, 18, 20, 36, 16, 18, 18, 16, 10, 14, 12, 14, 10, 12, 14, 14, 14, 12, 10, 16, 12, 14,
          12, 12, 42, 32, 36, 48,
        ],
      },
      {
        name: 'Instructions',
        rows: buildInstructionsRows(categories),
        colWidths: [22, 44, 95],
      },
    ],
    filename || `products_catalogue_${dateTag}.xlsx`
  );
}

export async function downloadProductsTemplateXlsx(categories: CategoryItem[]): Promise<void> {
  const firstCat = categories[0]?.id || 'smartphones';
  const secondCat = categories[1]?.id || 'audio';
  const sampleRows = [
    {
      id: '',
      sku: 'JE-SAMPLE-001',
      ean_numbers: '8901234567890',
      name: 'Sample 5G Smartphone 128GB',
      brand: 'Samsung',
      category_id: firstCat,
      sub_category_name: '5G Phones',
      model_number: 'SM-A55',
      mrp: 29999,
      regular_price: 25999,
      deal_price: 24499,
      purchase_cost: 21500,
      gst_rate: 18,
      hsn_code: '8517',
      stock_on_hand: 25,
      min_stock_level: 5,
      warranty_applicable: 'YES',
      warranty_time_frame: '1 Year',
      warranty_provided_by: 'brand',
      warranty_provider_name: 'Samsung India',
      warranty_claim_type: 'visit_service_center',
      service_center_address: 'Samsung Authorized Service Plaza, Vasai-Nalasopara Link Road, Palghar - 401209',
      service_center_contact: '1800-40-7267864 / support.india@samsung.com',
      warranty_months: 12,
      returnable: 'NO',
      return_days: 0,
      open_box_delivery: 'YES',
      weight_kg: 0.42,
      dimensions: '17x9x5 cm',
      status: 'published',
      is_je_assured: 'YES',
      is_featured: 'YES',
      is_trending: 'NO',
      image_urls: 'https://images.unsplash.com/photo-1598327105666-5b89351aff97?auto=format&fit=crop&w=600&q=80',
      main_video_url: '',
      short_description: '120Hz AMOLED display with 5000mAh fast-charge battery',
      description: 'Official Indian warranty unit with 5G support and triple camera setup.',
    },
    {
      id: '',
      sku: 'JE-SAMPLE-002',
      ean_numbers: '8901234567891 | 8901234567892',
      name: 'Sample ANC Wireless Earbuds Pro',
      brand: 'boAt',
      category_id: secondCat,
      sub_category_name: 'TWS Earbuds',
      model_number: 'AIR-ANC-02',
      mrp: 3999,
      regular_price: 1999,
      deal_price: '',
      purchase_cost: 1250,
      gst_rate: 18,
      hsn_code: '8518',
      stock_on_hand: 40,
      min_stock_level: 10,
      warranty_applicable: 'YES',
      warranty_time_frame: '1 Year',
      warranty_provided_by: 'brand',
      warranty_provider_name: 'boAt Lifestyle',
      warranty_claim_type: 'home_service',
      service_center_address: 'boAt Authorized Pickup & Service Hub, Mumbai MMR',
      service_center_contact: '022-6918-1920 / info@imaginemarketingindia.com',
      warranty_months: 12,
      returnable: 'YES',
      return_days: 7,
      open_box_delivery: 'NO',
      weight_kg: 0.15,
      dimensions: '10x10x4 cm',
      status: 'published',
      is_je_assured: 'NO',
      is_featured: 'NO',
      is_trending: 'YES',
      image_urls: 'https://images.unsplash.com/photo-1590658268037-6bf12165a8df?auto=format&fit=crop&w=600&q=80',
      main_video_url: '',
      short_description: 'Active Noise Cancellation with 40H playback',
      description: 'Bluetooth 5.3 TWS earbuds with low-latency gaming mode and Type-C fast charge.',
    },
  ];

  await exportSheetsToExcel(
    [
      {
        name: 'Products',
        rows: sampleRows,
        colWidths: [
          12, 18, 24, 32, 14, 18, 16, 14, 10, 14, 12, 14, 10, 12, 14, 14, 14, 12, 10, 14, 12, 14,
          12, 12, 40, 26, 36, 46,
        ],
      },
      {
        name: 'Instructions',
        rows: buildInstructionsRows(categories),
        colWidths: [22, 44, 95],
      },
    ],
    'products_upload_template.xlsx'
  );
}

export async function downloadCategoriesXlsx(
  categories: CategoryItem[],
  products: Product[],
  filename?: string
): Promise<void> {
  const rows = buildCategoryExportRows(categories, products);
  const dateTag = new Date().toISOString().slice(0, 10);
  await exportSheetsToExcel(
    [
      {
        name: 'Categories',
        rows,
        colWidths: [20, 26, 44, 14, 36, 16, 18, 12, 10, 44, 14],
      },
      {
        name: 'Instructions',
        rows: buildInstructionsRows(categories),
        colWidths: [22, 44, 95],
      },
    ],
    filename || `categories_master_${dateTag}.xlsx`
  );
}

export async function downloadCategoriesTemplateXlsx(categories: CategoryItem[]): Promise<void> {
  const sampleRows = [
    {
      id: '',
      name: 'Smart Home & Security',
      description: 'Wi-Fi CCTV cameras, smart locks, video doorbells and sensors',
      icon_name: 'Home',
      image_url: '',
      commission_type: 'percentage',
      commission_percent: 9,
      fixed_fee: 15,
      gst_rate: 18,
      subcategories: 'Wi-Fi Cameras | Smart Locks | Smart Plugs',
    },
    {
      id: '',
      name: 'Gaming & Consoles',
      description: 'Gaming controllers, headsets, keyboards and consoles',
      icon_name: 'Laptop',
      image_url: '',
      commission_type: 'hybrid',
      commission_percent: 7,
      fixed_fee: 20,
      gst_rate: 18,
      subcategories: 'Controllers | Gaming Headsets | Mechanical Keyboards',
    },
  ];
  await exportSheetsToExcel(
    [
      {
        name: 'Categories',
        rows: sampleRows,
        colWidths: [16, 26, 46, 14, 30, 16, 18, 12, 10, 48],
      },
      {
        name: 'Instructions',
        rows: buildInstructionsRows(categories),
        colWidths: [22, 44, 95],
      },
    ],
    'categories_upload_template.xlsx'
  );
}

export async function downloadFullCatalogueXlsx(
  products: Product[],
  categories: CategoryItem[]
): Promise<void> {
  const dateTag = new Date().toISOString().slice(0, 10);
  await exportSheetsToExcel(
    [
      { name: 'Products', rows: buildProductExportRows(products) },
      { name: 'Categories', rows: buildCategoryExportRows(categories, products) },
      { name: 'Instructions', rows: buildInstructionsRows(categories), colWidths: [22, 44, 95] },
    ],
    `full_catalogue_products_and_categories_${dateTag}.xlsx`
  );
}

export async function parseProductsFromXlsxFile(
  file: File,
  existingProducts: Product[],
  existingCategories: CategoryItem[]
): Promise<{ sheetName: string; rows: ParsedProductXlsxRow[] }> {
  const { sheetName: targetSheetName, rows: rawRows } = await readSheetFromFile(file, {
    sheetNameMatcher: /product|catalogue|catalog|item|sku/i,
    maxRows: 5000,
    maxBytes: 5 * 1024 * 1024,
  });
  if (!targetSheetName) {
    throw new Error('The uploaded Excel file does not contain any worksheet.');
  }

  const parsed: ParsedProductXlsxRow[] = rawRows
    .filter((r) => Object.values(r).some((v) => String(v ?? '').trim() !== ''))
    .map((row, idx) => {
      const rowNumber = idx + 2; // Excel row 1 is header
      const errors: string[] = [];

      const id = getField(row, ['id', 'product_id']);
      const rawSku = getField(row, ['sku', 'product_sku', 'item_code']);
      const name = getField(row, ['name', 'product_name', 'title']);
      const brand = getField(row, ['brand', 'brand_name', 'manufacturer']) || 'Javed Select';
      const rawCat = getField(row, ['category_id', 'category', 'category_name']);
      const subCategoryName = getField(row, ['sub_category_name', 'subcategory', 'sub_category']);
      const modelNumber = getField(row, ['model_number', 'model']);

      const regularPrice = toNum(
        getField(row, ['regular_price', 'selling_price', 'price', 'sale_price']),
        0
      );
      const mrp = toNum(getField(row, ['mrp', 'list_price']), regularPrice);
      const rawDeal = getField(row, ['deal_price', 'offer_price', 'promo_price']);
      const dealPrice = rawDeal ? toNum(rawDeal, 0) : undefined;
      const purchaseCost = toNum(
        getField(row, ['purchase_cost', 'cost_price', 'cost']),
        Math.round((regularPrice || mrp) * 0.72)
      );
      const gstRate = toNum(getField(row, ['gst_rate', 'gst', 'tax_rate']), 18);
      const hsnCode = getField(row, ['hsn_code', 'hsn']) || '8517';
      const stockOnHand = Math.max(
        0,
        Math.round(toNum(getField(row, ['stock_on_hand', 'stock', 'qty', 'quantity']), 10))
      );
      const minStockLevel = Math.max(
        0,
        Math.round(toNum(getField(row, ['min_stock_level', 'min_stock', 'reorder_level']), 5))
      );
      const rawWarrantyApplicable = getField(row, [
        'warranty_applicable',
        'is_warranty_applicable',
        'has_warranty',
      ]);
      const rawWarrantyMonths = Math.max(
        0,
        Math.round(toNum(getField(row, ['warranty_months', 'warranty']), 12))
      );
      const isWarrantyApplicable = rawWarrantyApplicable
        ? toBool(rawWarrantyApplicable, rawWarrantyMonths > 0)
        : rawWarrantyMonths > 0;

      const openBoxDeliveryEnabled = toBool(
        getField(row, ['open_box_delivery', 'open_box_delivery_enabled', 'open_box']),
        false
      );

      const rawTimeFrame = getField(row, ['warranty_time_frame', 'warranty_period', 'warranty_duration']);
      const warrantyTimeFrame = isWarrantyApplicable
        ? rawTimeFrame || (rawWarrantyMonths > 0 ? `${rawWarrantyMonths} Months` : '1 Year')
        : '';

      const rawProvidedBy = getField(row, ['warranty_provided_by', 'warranty_provider']).toLowerCase();
      let warrantyProvidedBy: WarrantyProvidedBy = 'brand';
      if (!openBoxDeliveryEnabled) {
        if (rawProvidedBy.includes('seller')) warrantyProvidedBy = 'seller';
        else if (rawProvidedBy.includes('store')) warrantyProvidedBy = 'store';
        else if (rawProvidedBy.includes('third')) warrantyProvidedBy = 'third_party';
      }
      const warrantyProviderName = getField(row, ['warranty_provider_name']) || brand;

      const rawClaimType = getField(row, ['warranty_claim_type', 'claim_type']).toLowerCase();
      const warrantyClaimType: WarrantyClaimType = rawClaimType.includes('home')
        ? 'home_service'
        : 'visit_service_center';

      const serviceCenterAddress = getField(row, ['service_center_address', 'service_address']);
      const serviceCenterContact = getField(row, [
        'service_center_contact',
        'service_contact',
        'service_helpline',
      ]);

      const rawReturnable = getField(row, ['returnable', 'is_returnable']);
      const rawReturnDays = Math.max(
        0,
        Math.round(toNum(getField(row, ['return_days', 'return_eligible_days']), 7))
      );
      const isReturnable = openBoxDeliveryEnabled
        ? false
        : rawReturnable
        ? toBool(rawReturnable, rawReturnDays > 0)
        : rawReturnDays > 0;
      const returnEligibleDays = isReturnable ? Math.max(1, rawReturnDays || 7) : 0;

      const parsedWarrantyPolicy: WarrantyPolicyState = {
        isWarrantyApplicable,
        warrantyTimeFrame,
        warrantyProvidedBy,
        warrantyProviderName,
        warrantyClaimType,
        serviceCenterAddress:
          serviceCenterAddress ||
          (isWarrantyApplicable ? `${brand} Authorized Service Center` : ''),
        serviceCenterContact:
          serviceCenterContact ||
          (isWarrantyApplicable ? `${brand} Official Customer Care` : ''),
        isReturnable,
        returnEligibleDays,
        openBoxDeliveryEnabled,
      };
      const warrantyMonths = isWarrantyApplicable
        ? parseTimeFrameToMonths(warrantyTimeFrame, rawWarrantyMonths || 12)
        : 0;

      const weightKg = Math.max(0.05, toNum(getField(row, ['weight_kg', 'weight']), 0.4));
      const dimensions = getField(row, ['dimensions', 'package_dimensions']) || '20x15x10 cm';
      const statusRaw = getField(row, ['status']).toLowerCase();
      const status: 'published' | 'draft' = statusRaw === 'draft' ? 'draft' : 'published';

      const rawEans = getField(row, ['ean_numbers', 'ean', 'barcode', 'gtin']);
      const splitEans = rawEans
        ? rawEans
            .split(/[|,;]+/)
            .map((e) => e.trim())
            .filter(Boolean)
        : [];
      const eanNumbers = normalizeEanNumbers(splitEans);
      const barcode = eanNumbers[0] || `890${Date.now().toString().slice(-8)}${idx}`;

      const rawImages = getField(row, ['image_urls', 'images', 'image_url', 'image']);
      const images = rawImages
        ? rawImages
            .split(/[|]+/)
            .map((u) => u.trim())
            .filter(Boolean)
        : [
            'https://images.unsplash.com/photo-1598327105666-5b89351aff97?auto=format&fit=crop&w=600&q=80',
          ];

      const mainVideoUrl = getField(row, ['main_video_url', 'video_url']);
      const shortDescription = getField(row, ['short_description', 'summary']);
      const baseDescription =
        getField(row, ['description', 'details']) ||
        shortDescription ||
        `${brand} ${name || 'Product'}`;
      const description = mergeWarrantyIntoDescription(baseDescription, parsedWarrantyPolicy, brand);

      const isJeAssured = toBool(getField(row, ['is_je_assured', 'je_assured']), false);
      const isFeatured = toBool(getField(row, ['is_featured', 'featured']), false);
      const isTrending = toBool(getField(row, ['is_trending', 'trending']), false);

      if (!name) {
        errors.push('Missing product name');
      }
      if (regularPrice <= 0 && mrp <= 0) {
        errors.push('Regular price or MRP must be greater than 0');
      }
      const polErr = validateWarrantyPolicy(parsedWarrantyPolicy);
      if (polErr) {
        errors.push(polErr);
      }

      // Resolve category ID from existing categories by ID or Name
      let categoryId: ProductCategory = existingCategories[0]?.id || 'smartphones';
      if (rawCat) {
        const matchedCat = existingCategories.find(
          (c) =>
            c.id.toLowerCase() === rawCat.toLowerCase() ||
            c.name.toLowerCase() === rawCat.toLowerCase()
        );
        categoryId = matchedCat ? matchedCat.id : slugifyId(rawCat);
      }

      const sku =
        rawSku ||
        `JE-XLS-${(name || 'SKU')
          .replace(/[^a-zA-Z0-9]/g, '')
          .slice(0, 4)
          .toUpperCase()}-${String(1000 + idx)}`;

      const existingMatch = existingProducts.find(
        (p) =>
          (id && p.id.toLowerCase() === id.toLowerCase()) ||
          p.sku.toLowerCase() === sku.toLowerCase()
      );

      const finalRegular = regularPrice > 0 ? regularPrice : mrp;
      const finalMrp = mrp >= finalRegular ? mrp : finalRegular;

      const productPayload: Omit<Product, 'id'> = {
        ...(existingMatch
          ? {
              specifications: existingMatch.specifications || {},
              rating: existingMatch.rating || 4.5,
              reviewsCount: existingMatch.reviewsCount || 0,
              sellerListings: existingMatch.sellerListings,
              variants: existingMatch.variants,
            }
          : {
              specifications: {
                Brand: brand,
                Model: modelNumber || sku,
                'Warranty Status': isWarrantyApplicable ? `Warranty (${warrantyTimeFrame})` : 'Non-Warranty',
              },
              rating: 4.5,
              reviewsCount: 0,
            }),
        sku,
        barcode,
        eanNumbers: eanNumbers.length > 0 ? eanNumbers : [barcode],
        name,
        brand,
        modelNumber: modelNumber || undefined,
        categoryId,
        subCategoryName: subCategoryName || undefined,
        images,
        mainVideoUrl: mainVideoUrl || undefined,
        shortDescription: shortDescription || undefined,
        description,
        mrp: finalMrp,
        regularPrice: finalRegular,
        dealPrice: dealPrice && dealPrice > 0 && dealPrice < finalRegular ? dealPrice : undefined,
        purchaseCost,
        gstRate,
        hsnCode,
        isTaxInclusive: true,
        stock: {
          onHand: stockOnHand,
          reserved: existingMatch?.stock?.reserved ?? 0,
          minStockLevel,
        },
        warrantyMonths,
        returnEligibleDays,
        isWarrantyApplicable,
        warrantyTimeFrame: isWarrantyApplicable ? warrantyTimeFrame : undefined,
        warrantyProvidedBy: isWarrantyApplicable ? warrantyProvidedBy : undefined,
        warrantyProviderName: isWarrantyApplicable ? warrantyProviderName : undefined,
        warrantyClaimType: isWarrantyApplicable ? warrantyClaimType : undefined,
        serviceCenterAddress: isWarrantyApplicable ? parsedWarrantyPolicy.serviceCenterAddress : undefined,
        serviceCenterContact: isWarrantyApplicable ? parsedWarrantyPolicy.serviceCenterContact : undefined,
        isReturnable,
        openBoxDeliveryEnabled,
        weightKg,
        dimensions,
        status,
        isJeAssured,
        isFeatured,
        isTrending,
        approvalStatus: 'approved',
      };

      return {
        rowNumber,
        action: errors.length > 0 ? 'error' : existingMatch ? 'update' : 'create',
        existingProductId: existingMatch?.id,
        errors,
        data: productPayload,
      };
    });

  return { sheetName: targetSheetName, rows: parsed };
}

export async function parseCategoriesFromXlsxFile(
  file: File,
  existingCategories: CategoryItem[]
): Promise<{ sheetName: string; rows: ParsedCategoryXlsxRow[] }> {
  const { sheetName: targetSheetName, rows: rawRows } = await readSheetFromFile(file, {
    sheetNameMatcher: /categor/i,
    maxRows: 2000,
    maxBytes: 5 * 1024 * 1024,
  });
  if (!targetSheetName) {
    throw new Error('The uploaded Excel file does not contain any worksheet.');
  }

  const parsed: ParsedCategoryXlsxRow[] = rawRows
    .filter((r) => Object.values(r).some((v) => String(v ?? '').trim() !== ''))
    .map((row, idx) => {
      const rowNumber = idx + 2;
      const errors: string[] = [];

      const rawId = getField(row, ['id', 'category_id', 'slug']);
      const name = getField(row, ['name', 'category_name', 'title']);
      const description =
        getField(row, ['description', 'details']) ||
        (name ? `${name} products & catalogue` : '');
      const iconName = getField(row, ['icon_name', 'icon']) || 'Layers';
      const imageUrl = getField(row, ['image_url', 'image', 'banner_url']);

      const rawCommType = getField(row, ['commission_type', 'type']).toLowerCase();
      const commType: CategoryCommissionStructure['type'] =
        rawCommType === 'fixed'
          ? 'fixed'
          : rawCommType === 'hybrid'
          ? 'hybrid'
          : 'percentage';

      const commissionPercent = Math.max(
        0,
        toNum(getField(row, ['commission_percent', 'commission', 'commission_pct']), 8)
      );
      const fixedFee = Math.max(0, toNum(getField(row, ['fixed_fee', 'fee']), 15));
      const gstRate = Math.max(0, toNum(getField(row, ['gst_rate', 'gst', 'tax_rate']), 18));

      if (!name) {
        errors.push('Missing category name');
      }

      const resolvedId: ProductCategory = rawId ? slugifyId(rawId) : slugifyId(name || `cat_${idx}`);
      const existingMatch = existingCategories.find(
        (c) =>
          c.id.toLowerCase() === resolvedId.toLowerCase() ||
          (name && c.name.toLowerCase() === name.toLowerCase())
      );

      const rawSubs = getField(row, ['subcategories', 'sub_categories', 'sub_category']);
      const subCategories: SubCategoryItem[] = rawSubs
        ? rawSubs
            .split(/[|,]+/)
            .map((s) => s.trim())
            .filter(Boolean)
            .map((subName, sIdx) => ({
              id: `${existingMatch?.id || resolvedId}_${slugifyId(subName)}_${sIdx + 1}`,
              name: subName,
              parentCategoryId: existingMatch?.id || resolvedId,
              iconName: 'Tag',
            }))
        : existingMatch?.subCategories || [];

      return {
        rowNumber,
        action: errors.length > 0 ? 'error' : existingMatch ? 'update' : 'create',
        existingCategoryId: existingMatch?.id,
        errors,
        data: {
          id: existingMatch?.id || resolvedId,
          name,
          description,
          iconName,
          imageUrl: imageUrl || existingMatch?.imageUrl,
          commissionStructure: {
            type: commType,
            commissionPercent,
            fixedFee,
            gstRate,
          },
          subCategories,
        },
      };
    });

  return { sheetName: targetSheetName, rows: parsed };
}
