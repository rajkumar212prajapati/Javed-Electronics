import * as XLSX from 'xlsx';
import {
  CocoWarehouse,
  ProductCategory,
  VelocityTier,
  WarehouseBin,
  WarehouseZoneType,
} from '../types';

export interface ParsedBinImportRow {
  binCode: string;
  aisleCode: string;
  rackCode: string;
  shelfLevel: number;
  zone: WarehouseZoneType;
  velocityTier: VelocityTier;
  maxCapacityUnits: number;
  allowedCategories: ProductCategory[];
  status: 'active' | 'inactive';
}

const VALID_ZONES: WarehouseZoneType[] = [
  'fast_pick',
  'bulk_racks',
  'inbound_dock',
  'packing_dispatch',
];

const VALID_VELOCITIES: VelocityTier[] = ['fast', 'medium', 'slow'];

/**
 * Infers aisleCode, rackCode, and shelfLevel from a standard binCode like "A01-R02-B03"
 */
export function inferBinStructureFromCode(binCode: string): {
  aisleCode: string;
  rackCode: string;
  shelfLevel: number;
} {
  const parts = binCode.trim().toUpperCase().split(/[-_/\s]+/);
  let aisleCode = 'A01';
  let rackCode = 'R01';
  let shelfLevel = 1;

  if (parts.length >= 1 && parts[0]) {
    aisleCode = parts[0].startsWith('A') ? parts[0] : `A${parts[0].replace(/\D/g, '') || '01'}`;
  }
  if (parts.length >= 2 && parts[1]) {
    rackCode = parts[1].startsWith('R') ? parts[1] : `R${parts[1].replace(/\D/g, '') || '01'}`;
  }
  if (parts.length >= 3 && parts[2]) {
    const num = parseInt(parts[2].replace(/\D/g, ''), 10);
    if (!Number.isNaN(num) && num >= 1) {
      shelfLevel = num;
    }
  }

  return { aisleCode, rackCode, shelfLevel };
}

/**
 * Exports all bins (and their stored SKU items) for a warehouse into a multi-sheet .xlsx Excel file
 */
export function exportBinsToExcel(bins: WarehouseBin[], warehouse?: CocoWarehouse): void {
  const whName = warehouse?.name || 'COCO_Warehouse';
  const whCode = warehouse?.code || 'WH';

  // Sheet 1: Bins Master (compatible with re-importing!)
  const masterRows = bins.map((b) => ({
    'Bin Code': b.binCode,
    'Aisle Code': b.aisleCode,
    'Rack Code': b.rackCode,
    'Shelf Level': b.shelfLevel,
    'Max Capacity Units': b.maxCapacityUnits,
    'Current Occupancy Units': b.currentOccupancyUnits,
    'Available Capacity': Math.max(0, b.maxCapacityUnits - b.currentOccupancyUnits),
    Zone: b.zone,
    'Velocity Tier': b.velocityTier,
    'Allowed Categories': (b.allowedCategories || []).join(', '),
    Status: b.status || 'active',
    'Warehouse ID': b.warehouseId,
    'Warehouse Name': b.warehouseName || whName,
    'Total SKUs Stored': b.items?.length || 0,
    'Stored SKU Summary': (b.items || [])
      .map((it) => `${it.sku} (${it.quantity})`)
      .join('; '),
  }));

  // Sheet 2: Bin Inventory Details (every SKU inside each bin)
  const inventoryRows: Record<string, any>[] = [];
  bins.forEach((b) => {
    if (b.items && b.items.length > 0) {
      b.items.forEach((it) => {
        inventoryRows.push({
          'Bin Code': b.binCode,
          'Aisle Code': b.aisleCode,
          'Rack Code': b.rackCode,
          'Bin Status': b.status || 'active',
          SKU: it.sku,
          'Product Name': it.productName,
          'Product ID': it.productId,
          'EAN / Barcode': it.barcode || '',
          Quantity: it.quantity,
          'MRP (INR)': it.mrp || '',
          'Batch Number': it.batchNumber || '',
          'Expiry Date': it.expiryDate || '',
          'Last Audited At': it.lastAuditedAt || '',
        });
      });
    }
  });

  const workbook = XLSX.utils.book_new();

  const masterSheet = XLSX.utils.json_to_sheet(
    masterRows.length > 0
      ? masterRows
      : [
          {
            'Bin Code': 'A01-R01-B01',
            'Aisle Code': 'A01',
            'Rack Code': 'R01',
            'Shelf Level': 1,
            'Max Capacity Units': 50,
            'Current Occupancy Units': 0,
            'Available Capacity': 50,
            Zone: 'fast_pick',
            'Velocity Tier': 'fast',
            'Allowed Categories': 'smartphones, phone_accessories',
            Status: 'active',
            'Warehouse ID': warehouse?.id || '',
            'Warehouse Name': whName,
            'Total SKUs Stored': 0,
            'Stored SKU Summary': '',
          },
        ]
  );

  masterSheet['!cols'] = [
    { wch: 18 },
    { wch: 12 },
    { wch: 12 },
    { wch: 12 },
    { wch: 18 },
    { wch: 22 },
    { wch: 18 },
    { wch: 18 },
    { wch: 14 },
    { wch: 30 },
    { wch: 12 },
    { wch: 20 },
    { wch: 28 },
    { wch: 16 },
    { wch: 36 },
  ];

  XLSX.utils.book_append_sheet(workbook, masterSheet, 'Bins Master');

  if (inventoryRows.length > 0) {
    const invSheet = XLSX.utils.json_to_sheet(inventoryRows);
    invSheet['!cols'] = [
      { wch: 18 },
      { wch: 12 },
      { wch: 12 },
      { wch: 12 },
      { wch: 18 },
      { wch: 32 },
      { wch: 16 },
      { wch: 18 },
      { wch: 12 },
      { wch: 12 },
      { wch: 16 },
      { wch: 14 },
      { wch: 22 },
    ];
    XLSX.utils.book_append_sheet(workbook, invSheet, 'Bin Inventory Items');
  }

  const dateStamp = new Date().toISOString().split('T')[0];
  const safeCode = whCode.replace(/[^a-zA-Z0-9_-]/g, '_');
  XLSX.writeFile(workbook, `Bins_Export_${safeCode}_${dateStamp}.xlsx`);
}

/**
 * Downloads a sample .xlsx Excel template for Bulk Bin Creation / Import
 */
export function downloadBinCreateExcelTemplate(warehouse?: CocoWarehouse): void {
  const sampleRows = [
    {
      'Bin Code': 'A01-R01-B01',
      'Aisle Code': 'A01',
      'Rack Code': 'R01',
      'Shelf Level': 1,
      'Max Capacity Units': 50,
      Zone: 'fast_pick',
      'Velocity Tier': 'fast',
      'Allowed Categories': 'smartphones, phone_accessories',
      Status: 'active',
    },
    {
      'Bin Code': 'A01-R01-B02',
      'Aisle Code': 'A01',
      'Rack Code': 'R01',
      'Shelf Level': 2,
      'Max Capacity Units': 60,
      Zone: 'fast_pick',
      'Velocity Tier': 'fast',
      'Allowed Categories': 'smartphones, audio',
      Status: 'active',
    },
    {
      'Bin Code': 'A02-R01-B01',
      'Aisle Code': 'A02',
      'Rack Code': 'R01',
      'Shelf Level': 1,
      'Max Capacity Units': 80,
      Zone: 'bulk_racks',
      'Velocity Tier': 'medium',
      'Allowed Categories': 'televisions, home_appliances',
      Status: 'active',
    },
    {
      'Bin Code': 'A03-R01-B01',
      'Aisle Code': 'A03',
      'Rack Code': 'R01',
      'Shelf Level': 1,
      'Max Capacity Units': 100,
      Zone: 'fast_pick',
      'Velocity Tier': 'fast',
      'Allowed Categories': 'grocery_staples, snacks_beverages',
      Status: 'active',
    },
  ];

  const guideRows = [
    {
      Column: 'Bin Code (Mandatory)',
      Description: 'Unique Bin identifier in the warehouse (e.g., A01-R01-B01, A02-R03-B04).',
      Example: 'A01-R01-B01',
    },
    {
      Column: 'Aisle Code (Optional)',
      Description: 'Floor / Aisle code. Auto-inferred from Bin Code if omitted.',
      Example: 'A01',
    },
    {
      Column: 'Rack Code (Optional)',
      Description: 'Rack code inside the aisle. Auto-inferred from Bin Code if omitted.',
      Example: 'R01',
    },
    {
      Column: 'Shelf Level (Optional)',
      Description: 'Numeric shelf level (1, 2, 3, 4...). Defaults to 1.',
      Example: '1',
    },
    {
      Column: 'Max Capacity Units (Optional)',
      Description: 'Maximum unit capacity of the bin. Defaults to 50.',
      Example: '50',
    },
    {
      Column: 'Zone (Optional)',
      Description:
        'Allowed values: fast_pick, bulk_racks, inbound_dock, packing_dispatch',
      Example: 'fast_pick',
    },
    {
      Column: 'Velocity Tier (Optional)',
      Description: 'Allowed values: fast, medium, slow',
      Example: 'fast',
    },
    {
      Column: 'Allowed Categories (Optional)',
      Description: 'Comma-separated category IDs allowed in this bin.',
      Example: 'smartphones, phone_accessories',
    },
    {
      Column: 'Status (Optional)',
      Description: 'Allowed values: active, inactive. Defaults to active.',
      Example: 'active',
    },
  ];

  const workbook = XLSX.utils.book_new();
  const templateSheet = XLSX.utils.json_to_sheet(sampleRows);
  templateSheet['!cols'] = [
    { wch: 18 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 20 },
    { wch: 20 },
    { wch: 16 },
    { wch: 34 },
    { wch: 12 },
  ];
  XLSX.utils.book_append_sheet(workbook, templateSheet, 'Bins Bulk Create');

  const guideSheet = XLSX.utils.json_to_sheet(guideRows);
  guideSheet['!cols'] = [{ wch: 28 }, { wch: 65 }, { wch: 28 }];
  XLSX.utils.book_append_sheet(workbook, guideSheet, 'Instructions');

  const whSuffix = warehouse?.code ? `_${warehouse.code.replace(/[^a-zA-Z0-9_-]/g, '_')}` : '';
  XLSX.writeFile(workbook, `Bin_Bulk_Create_Template${whSuffix}.xlsx`);
}

/**
 * Parses an uploaded .xlsx, .xls, or .csv file into normalized ParsedBinImportRow[]
 */
export async function parseBinExcelFile(file: File): Promise<{
  rows: ParsedBinImportRow[];
  errors: string[];
}> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    return { rows: [], errors: ['The uploaded Excel file contains no sheets.'] };
  }

  const sheet = workbook.Sheets[firstSheetName];
  const rawJson = XLSX.utils.sheet_to_json<Record<string, any>>(sheet, { defval: '' });

  if (!rawJson || rawJson.length === 0) {
    return { rows: [], errors: ['No rows found in the first worksheet.'] };
  }

  const parsedRows: ParsedBinImportRow[] = [];
  const errors: string[] = [];

  rawJson.forEach((raw, idx) => {
    // Case-insensitive column lookup helper
    const getVal = (keys: string[]): string => {
      for (const k of Object.keys(raw)) {
        const normalizedKey = k.trim().toLowerCase().replace(/[\s_-]+/g, '');
        if (keys.includes(normalizedKey)) {
          return String(raw[k] ?? '').trim();
        }
      }
      return '';
    };

    const rawBinCode = getVal(['bincode', 'bin', 'binid', 'binnumber', 'code', 'locationcode']);
    if (!rawBinCode) {
      errors.push(`Row ${idx + 2}: Missing "Bin Code" — skipped.`);
      return;
    }

    const binCode = rawBinCode.toUpperCase();
    const inferred = inferBinStructureFromCode(binCode);

    const rawAisle = getVal(['aislecode', 'aisle', 'floor', 'floorcode']);
    const aisleCode = (rawAisle || inferred.aisleCode).toUpperCase();

    const rawRack = getVal(['rackcode', 'rack', 'racknumber']);
    const rackCode = (rawRack || inferred.rackCode).toUpperCase();

    const rawShelf = getVal(['shelflevel', 'shelf', 'level']);
    const shelfLevelParsed = parseInt(rawShelf, 10);
    const shelfLevel =
      !Number.isNaN(shelfLevelParsed) && shelfLevelParsed >= 1
        ? shelfLevelParsed
        : inferred.shelfLevel;

    const rawCapacity = getVal([
      'maxcapacityunits',
      'maxcapacity',
      'capacity',
      'capacityunits',
      'maxunits',
    ]);
    const capParsed = parseInt(rawCapacity, 10);
    const maxCapacityUnits = !Number.isNaN(capParsed) && capParsed >= 1 ? capParsed : 50;

    const rawZone = getVal(['zone', 'warehousezone', 'zonetype']).toLowerCase() as WarehouseZoneType;
    const zone: WarehouseZoneType = VALID_ZONES.includes(rawZone) ? rawZone : 'fast_pick';

    const rawVelocity = getVal(['velocitytier', 'velocity', 'speed']).toLowerCase() as VelocityTier;
    const velocityTier: VelocityTier = VALID_VELOCITIES.includes(rawVelocity)
      ? rawVelocity
      : 'fast';

    const rawCategories = getVal(['allowedcategories', 'categories', 'category', 'specialty']);
    const allowedCategories: ProductCategory[] = rawCategories
      ? (rawCategories
          .split(/[,;|]+/)
          .map((c) => c.trim().toLowerCase().replace(/\s+/g, '_'))
          .filter(Boolean) as ProductCategory[])
      : ['smartphones', 'phone_accessories'];

    const rawStatus = getVal(['status', 'binstatus', 'state']).toLowerCase();
    const status: 'active' | 'inactive' = rawStatus === 'inactive' ? 'inactive' : 'active';

    parsedRows.push({
      binCode,
      aisleCode,
      rackCode,
      shelfLevel,
      zone,
      velocityTier,
      maxCapacityUnits,
      allowedCategories:
        allowedCategories.length > 0 ? allowedCategories : ['smartphones', 'phone_accessories'],
      status,
    });
  });

  return { rows: parsedRows, errors };
}
