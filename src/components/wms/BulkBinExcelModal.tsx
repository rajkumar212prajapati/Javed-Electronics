import React, { useState, useRef } from 'react';
import {
  X,
  Upload,
  Download,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Plus,
  Trash2,
  Grid,
  ArrowRight
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { useStore } from '../../context/StoreContext';
import { WarehouseZoneType, VelocityTier, ProductCategory } from '../../types';
import {
  exportBinsToExcel,
  downloadBinCreateExcelTemplate,
  parseBinExcelFile,
  ParsedBinImportRow
} from '../../utils/binExcelUtils';

interface BulkBinExcelModalProps {
  isOpen: boolean;
  onClose: () => void;
  warehouseId?: string;
}

export const BulkBinExcelModal: React.FC<BulkBinExcelModalProps> = ({
  isOpen,
  onClose,
  warehouseId
}) => {
  const {
    wmsWarehouses,
    activeWmsWarehouseId,
    wmsBins,
    bulkImportWarehouseBins
  } = useStore();

  const activeWhId = warehouseId || activeWmsWarehouseId || wmsWarehouses[0]?.id || 'WH-NSP-01';
  const currentWarehouse = wmsWarehouses.find(w => w.id === activeWhId) || wmsWarehouses[0];
  const warehouseBins = wmsBins.filter(b => b.warehouseId === currentWarehouse?.id);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [parsedRows, setParsedRows] = useState<ParsedBinImportRow[]>([]);
  const [parseErrors, setParseErrors] = useState<string[]>([]);
  const [uploadedFileName, setUploadedFileName] = useState<string>('');
  const [isParsing, setIsParsing] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [importSummary, setImportSummary] = useState<{
    created: number;
    updated: number;
    skipped: number;
  } | null>(null);

  // Quick Range Generator state (lets user generate bins into preview OR download directly as Excel)
  const [genAisle, setGenAisle] = useState('A01');
  const [genRack, setGenRack] = useState('R01');
  const [genShelf, setGenShelf] = useState(1);
  const [genStartBin, setGenStartBin] = useState(1);
  const [genEndBin, setGenEndBin] = useState(10);
  const [genCapacity, setGenCapacity] = useState(50);
  const [genZone, setGenZone] = useState<WarehouseZoneType>('fast_pick');
  const [genVelocity, setGenVelocity] = useState<VelocityTier>('fast');

  const notify = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  if (!isOpen) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsParsing(true);
    setUploadedFileName(file.name);
    setImportSummary(null);

    const { rows, errors } = await parseBinExcelFile(file);
    setParsedRows(rows);
    setParseErrors(errors);
    setIsParsing(false);

    if (rows.length > 0) {
      notify(`Parsed ${rows.length} bin row(s) from ${file.name}`);
    } else if (errors.length > 0) {
      notify(errors[0]);
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const buildGeneratedRows = (): ParsedBinImportRow[] => {
    const start = Math.max(1, Math.min(genStartBin, genEndBin));
    const end = Math.min(start + 200, Math.max(genStartBin, genEndBin));
    const cleanAisle = (genAisle.trim() || 'A01').toUpperCase();
    const cleanRack = (genRack.trim() || 'R01').toUpperCase();
    const defaultCategories: ProductCategory[] = ['smartphones', 'phone_accessories'];
    const rows: ParsedBinImportRow[] = [];

    for (let i = start; i <= end; i++) {
      const binNum = `B${String(i).padStart(2, '0')}`;
      const binCode = `${cleanAisle}-${cleanRack}-${binNum}`;
      rows.push({
        binCode,
        aisleCode: cleanAisle,
        rackCode: cleanRack,
        shelfLevel: Math.max(1, Number(genShelf) || 1),
        maxCapacityUnits: Math.max(1, Number(genCapacity) || 50),
        zone: genZone,
        velocityTier: genVelocity,
        allowedCategories: defaultCategories,
        status: 'active'
      });
    }
    return rows;
  };

  const handleGenerateIntoPreview = () => {
    const newRows = buildGeneratedRows();
    setImportSummary(null);
    setParseErrors([]);
    setUploadedFileName(`Generated Batch (${newRows.length} bins)`);
    setParsedRows(prev => {
      const existingCodes = new Set(prev.map(r => r.binCode.toUpperCase()));
      const filteredNew = newRows.filter(r => !existingCodes.has(r.binCode.toUpperCase()));
      return [...prev, ...filteredNew];
    });
    notify(`Added ${newRows.length} generated bin(s) to preview list`);
  };

  const handleDownloadGeneratedExcel = () => {
    const newRows = buildGeneratedRows();
    const sheetRows = newRows.map(r => ({
      'Bin Code': r.binCode,
      'Aisle Code': r.aisleCode,
      'Rack Code': r.rackCode,
      'Shelf Level': r.shelfLevel,
      'Max Capacity Units': r.maxCapacityUnits,
      'Zone': r.zone,
      'Velocity Tier': r.velocityTier,
      'Allowed Categories': r.allowedCategories.join(', '),
      'Status': r.status
    }));

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(sheetRows);
    ws['!cols'] = [
      { wch: 18 },
      { wch: 12 },
      { wch: 12 },
      { wch: 12 },
      { wch: 18 },
      { wch: 24 },
      { wch: 15 },
      { wch: 26 },
      { wch: 12 }
    ];
    XLSX.utils.book_append_sheet(wb, ws, 'Bins Create Template');
    const whCode = currentWarehouse?.code || 'STORE';
    XLSX.writeFile(wb, `Generated_Bins_${whCode}_${genAisle}_${genRack}.xlsx`);
    notify(`Downloaded ${newRows.length} generated bins as Excel (.xlsx)`);
  };

  const handleRemovePreviewRow = (binCode: string) => {
    setParsedRows(prev => prev.filter(r => r.binCode !== binCode));
  };

  const handleConfirmImport = () => {
    if (!currentWarehouse || parsedRows.length === 0) return;
    const result = bulkImportWarehouseBins({
      warehouseId: currentWarehouse.id,
      warehouseName: currentWarehouse.name,
      rows: parsedRows
    });
    setImportSummary({
      created: result.createdCount,
      updated: result.updatedCount,
      skipped: result.skippedCount
    });
    setParsedRows([]);
    notify(result.message);
  };

  return (
    <div className="fixed inset-0 z-[80] bg-slate-900/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl w-full max-w-5xl shadow-2xl border border-slate-200 overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-black text-base sm:text-lg tracking-tight">
                  Bulk Bin Excel Import & Export (.xlsx)
                </h3>
                {currentWarehouse && (
                  <span className="text-[11px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    {currentWarehouse.name} ({currentWarehouse.code})
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400">
                Download existing bins in Excel, generate bulk bin sheets, or upload an Excel file to create/update bins in one click
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {toastMsg && (
          <div className="bg-emerald-50 border-b border-emerald-200 px-5 py-2 text-xs font-bold text-emerald-800 flex items-center gap-2 shrink-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{toastMsg}</span>
          </div>
        )}

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-6 flex-1">
          {/* Top 3 Action Cards: Export Existing, Download Template, Upload Excel */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Card 1: Export Current Bins */}
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-black uppercase tracking-wider text-emerald-800 bg-emerald-100 px-2.5 py-0.5 rounded-md">
                    1. Export Existing Bins
                  </span>
                  <span className="text-xs font-black text-emerald-700">
                    {warehouseBins.length} Bins
                  </span>
                </div>
                <h4 className="font-bold text-slate-900 text-sm mb-1">
                  Download Live Store Bins (.xlsx)
                </h4>
                <p className="text-xs text-slate-600 leading-relaxed mb-4">
                  Exports all {warehouseBins.length} bins & stored SKU inventory for{' '}
                  <span className="font-semibold text-slate-800">{currentWarehouse?.name}</span> into a multi-sheet Excel file.
                </p>
              </div>
              <button
                onClick={() => {
                  exportBinsToExcel(warehouseBins, currentWarehouse);
                  notify(`Exported ${warehouseBins.length} bins to Excel (.xlsx)`);
                }}
                className="w-full py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition-colors"
              >
                <Download className="w-4 h-4" />
                Export Bins Excel (.xlsx)
              </button>
            </div>

            {/* Card 2: Download Blank/Sample Excel Template */}
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-4 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-black uppercase tracking-wider text-indigo-800 bg-indigo-100 px-2.5 py-0.5 rounded-md">
                    2. Sample Create Format
                  </span>
                  <span className="text-xs font-bold text-indigo-700">.XLSX</span>
                </div>
                <h4 className="font-bold text-slate-900 text-sm mb-1">
                  Download Bin Create Template
                </h4>
                <p className="text-xs text-slate-600 leading-relaxed mb-4">
                  Download ready-to-fill Excel format with sample rows (Bin Code, Aisle, Rack, Shelf, Max Capacity, Zone, Velocity).
                </p>
              </div>
              <button
                onClick={() => {
                  downloadBinCreateExcelTemplate(currentWarehouse);
                  notify('Downloaded Bin Bulk Create Excel template (.xlsx)');
                }}
                className="w-full py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition-colors"
              >
                <FileSpreadsheet className="w-4 h-4" />
                Download Sample Excel (.xlsx)
              </button>
            </div>

            {/* Card 3: Upload Excel File to Bulk Create */}
            <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-black uppercase tracking-wider text-amber-900 bg-amber-200/70 px-2.5 py-0.5 rounded-md">
                    3. Bulk Upload Excel
                  </span>
                  <span className="text-xs font-bold text-amber-800">.XLSX / .CSV</span>
                </div>
                <h4 className="font-bold text-slate-900 text-sm mb-1">
                  Import Bins from Excel File
                </h4>
                <p className="text-xs text-slate-600 leading-relaxed mb-4">
                  Upload your filled Excel sheet to bulk create new bins or update capacities/zones of existing bins.
                </p>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={isParsing}
                className="w-full py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition-colors disabled:opacity-50"
              >
                <Upload className="w-4 h-4 text-amber-400" />
                {isParsing ? 'Reading Excel File...' : 'Upload Excel File (.xlsx / .csv)'}
              </button>
            </div>
          </div>

          {/* Quick Batch Bin Generator & Excel Builder */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-indigo-600" />
                <h4 className="font-black text-slate-900 text-sm">
                  Quick Batch Bin Generator (Create Range or Download as Excel)
                </h4>
              </div>
              <span className="text-[11px] text-slate-500 font-medium">
                Auto-builds Bin Codes like{' '}
                <code className="font-mono font-bold text-slate-800">
                  {genAisle || 'A01'}-{genRack || 'R01'}-B{String(genStartBin).padStart(2, '0')}
                </code>{' '}
                to{' '}
                <code className="font-mono font-bold text-slate-800">
                  {genAisle || 'A01'}-{genRack || 'R01'}-B{String(genEndBin).padStart(2, '0')}
                </code>
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 items-end">
              <div>
                <label className="block text-[10px] font-black uppercase text-slate-500 mb-1">
                  Aisle Code
                </label>
                <input
                  type="text"
                  value={genAisle}
                  onChange={e => setGenAisle(e.target.value.toUpperCase())}
                  placeholder="A01"
                  className="w-full px-2.5 py-2 text-xs font-mono font-bold bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-[10px] font-black uppercase text-slate-500 mb-1">
                  Rack Code
                </label>
                <input
                  type="text"
                  value={genRack}
                  onChange={e => setGenRack(e.target.value.toUpperCase())}
                  placeholder="R01"
                  className="w-full px-2.5 py-2 text-xs font-mono font-bold bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-[10px] font-black uppercase text-slate-500 mb-1">
                  Start Bin #
                </label>
                <input
                  type="number"
                  min={1}
                  max={999}
                  value={genStartBin}
                  onChange={e => setGenStartBin(Number(e.target.value) || 1)}
                  className="w-full px-2.5 py-2 text-xs font-bold bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-[10px] font-black uppercase text-slate-500 mb-1">
                  End Bin #
                </label>
                <input
                  type="number"
                  min={1}
                  max={999}
                  value={genEndBin}
                  onChange={e => setGenEndBin(Number(e.target.value) || 10)}
                  className="w-full px-2.5 py-2 text-xs font-bold bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-[10px] font-black uppercase text-slate-500 mb-1">
                  Shelf Level
                </label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={genShelf}
                  onChange={e => setGenShelf(Number(e.target.value) || 1)}
                  className="w-full px-2.5 py-2 text-xs font-bold bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-[10px] font-black uppercase text-slate-500 mb-1">
                  Max Capacity
                </label>
                <input
                  type="number"
                  min={1}
                  value={genCapacity}
                  onChange={e => setGenCapacity(Number(e.target.value) || 50)}
                  className="w-full px-2.5 py-2 text-xs font-bold bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-[10px] font-black uppercase text-slate-500 mb-1">
                  Zone
                </label>
                <select
                  value={genZone}
                  onChange={e => setGenZone(e.target.value as WarehouseZoneType)}
                  className="w-full px-2 py-2 text-xs font-bold bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="fast_pick">fast_pick</option>
                  <option value="bulk_racks">bulk_racks</option>
                  <option value="inbound_dock">inbound_dock</option>
                  <option value="packing_dispatch">packing_dispatch</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-black uppercase text-slate-500 mb-1">
                  Velocity
                </label>
                <select
                  value={genVelocity}
                  onChange={e => setGenVelocity(e.target.value as VelocityTier)}
                  className="w-full px-2 py-2 text-xs font-bold bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="fast">fast</option>
                  <option value="medium">medium</option>
                  <option value="slow">slow</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 mt-3 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={handleDownloadGeneratedExcel}
                className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs flex items-center gap-1.5 transition-colors"
              >
                <Download className="w-3.5 h-3.5 text-emerald-600" />
                Download Range as Excel (.xlsx)
              </button>
              <button
                type="button"
                onClick={handleGenerateIntoPreview}
                className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                Load Range into Import Preview
              </button>
            </div>
          </div>

          {/* Import Success Banner */}
          {importSummary && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
                <div>
                  <h5 className="font-black text-emerald-950 text-sm">
                    Bulk Bin Import Completed Successfully!
                  </h5>
                  <p className="text-xs text-emerald-800">
                    Created <span className="font-black">{importSummary.created}</span> new bin(s) and updated{' '}
                    <span className="font-black">{importSummary.updated}</span> existing bin(s) in{' '}
                    <span className="font-bold">{currentWarehouse?.name}</span>.
                  </p>
                </div>
              </div>
              <button
                onClick={() => exportBinsToExcel(warehouseBins, currentWarehouse)}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                Export Updated Bins (.xlsx)
              </button>
            </div>
          )}

          {/* Parse Warnings / Errors */}
          {parseErrors.length > 0 && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 space-y-1">
              <div className="flex items-center gap-2 text-rose-800 font-bold text-xs">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>Excel Validation Notice ({parseErrors.length})</span>
              </div>
              <ul className="text-xs text-rose-700 list-disc list-inside space-y-0.5 max-h-24 overflow-y-auto">
                {parseErrors.map((err, idx) => (
                  <li key={idx}>{err}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Preview Table */}
          {parsedRows.length > 0 ? (
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="bg-slate-100 px-4 py-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200">
                <div className="flex items-center gap-2">
                  <Grid className="w-4 h-4 text-slate-700" />
                  <span className="font-black text-xs sm:text-sm text-slate-900">
                    Staged Bins Ready to Import ({parsedRows.length})
                  </span>
                  {uploadedFileName && (
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600">
                      Source: {uploadedFileName}
                    </span>
                  )}
                </div>
                <button
                  onClick={() => {
                    setParsedRows([]);
                    setUploadedFileName('');
                  }}
                  className="text-xs font-bold text-rose-600 hover:text-rose-700 flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Clear Preview
                </button>
              </div>

              <div className="max-h-64 overflow-y-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-slate-50 border-b border-slate-200 sticky top-0">
                    <tr className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                      <th className="py-2.5 px-3">Bin Code</th>
                      <th className="py-2.5 px-3">Aisle</th>
                      <th className="py-2.5 px-3">Rack</th>
                      <th className="py-2.5 px-3">Shelf</th>
                      <th className="py-2.5 px-3">Max Capacity</th>
                      <th className="py-2.5 px-3">Zone</th>
                      <th className="py-2.5 px-3">Velocity</th>
                      <th className="py-2.5 px-3">Action</th>
                      <th className="py-2.5 px-3 text-right">Remove</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {parsedRows.map(row => {
                      const exists = warehouseBins.some(
                        b => b.binCode.toUpperCase() === row.binCode.toUpperCase()
                      );
                      return (
                        <tr key={row.binCode} className="hover:bg-slate-50">
                          <td className="py-2 px-3 font-mono font-black text-slate-900">
                            {row.binCode}
                          </td>
                          <td className="py-2 px-3 font-mono font-bold text-slate-700">
                            {row.aisleCode}
                          </td>
                          <td className="py-2 px-3 font-mono text-slate-600">{row.rackCode}</td>
                          <td className="py-2 px-3 font-semibold text-slate-700">
                            Level {row.shelfLevel}
                          </td>
                          <td className="py-2 px-3 font-bold text-slate-800">
                            {row.maxCapacityUnits} units
                          </td>
                          <td className="py-2 px-3 text-slate-600">{row.zone}</td>
                          <td className="py-2 px-3">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-black ${
                                row.velocityTier === 'fast'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : row.velocityTier === 'medium'
                                  ? 'bg-blue-100 text-blue-800'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {row.velocityTier}
                            </span>
                          </td>
                          <td className="py-2 px-3">
                            {exists ? (
                              <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-bold text-[10px]">
                                UPDATE EXISTING
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                                CREATE NEW
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-right">
                            <button
                              onClick={() => handleRemovePreviewRow(row.binCode)}
                              className="p-1 text-slate-400 hover:text-rose-600 rounded"
                              title="Remove row"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-slate-300 hover:border-indigo-400 rounded-xl p-6 text-center cursor-pointer bg-slate-50/50 hover:bg-indigo-50/20 transition-colors"
            >
              <FileSpreadsheet className="w-8 h-8 text-slate-400 mx-auto mb-2" />
              <p className="text-xs sm:text-sm font-bold text-slate-700">
                Click to select an Excel file (<code className="font-mono">.xlsx</code>,{' '}
                <code className="font-mono">.xls</code>, or <code className="font-mono">.csv</code>) or use the Quick Batch Generator above
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                Columns supported: Bin Code, Aisle Code, Rack Code, Shelf Level, Max Capacity Units, Zone, Velocity Tier, Allowed Categories, Status
              </p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-slate-500">
            Target Store / Hub:{' '}
            <span className="font-bold text-slate-800">{currentWarehouse?.name}</span> (
            {warehouseBins.length} active bins)
          </div>
          <div className="flex items-center gap-2.5">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs transition-colors"
            >
              Close
            </button>
            {parsedRows.length > 0 && (
              <button
                onClick={handleConfirmImport}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs flex items-center gap-2 shadow-md transition-colors"
              >
                <CheckCircle2 className="w-4 h-4" />
                Confirm & Import {parsedRows.length} Bins
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
