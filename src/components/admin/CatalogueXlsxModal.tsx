import React, { useRef, useState } from 'react';
import { useStore } from '../../context/StoreContext';
import {
  downloadCategoriesTemplateXlsx,
  downloadCategoriesXlsx,
  downloadFullCatalogueXlsx,
  downloadProductsTemplateXlsx,
  downloadProductsXlsx,
  parseCategoriesFromXlsxFile,
  parseProductsFromXlsxFile,
  ParsedCategoryXlsxRow,
  ParsedProductXlsxRow,
} from '../../utils/catalogueXlsx';
import { formatINR } from '../../utils/currency';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Layers,
  Package,
  Upload,
  X,
} from 'lucide-react';

interface CatalogueXlsxModalProps {
  isOpen: boolean;
  initialTab?: 'products' | 'categories';
  onClose: () => void;
  onSuccessToast?: (message: string) => void;
}

export const CatalogueXlsxModal: React.FC<CatalogueXlsxModalProps> = ({
  isOpen,
  initialTab = 'products',
  onClose,
  onSuccessToast,
}) => {
  const {
    products,
    categories,
    addProduct,
    updateProduct,
    addCategory,
    updateCategory,
  } = useStore();

  const [activeTab, setActiveTab] = useState<'products' | 'categories'>(initialTab);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [sheetName, setSheetName] = useState<string | null>(null);
  const [parsedProducts, setParsedProducts] = useState<ParsedProductXlsxRow[]>([]);
  const [parsedCategories, setParsedCategories] = useState<ParsedCategoryXlsxRow[]>([]);
  const [isParsing, setIsParsing] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setUploadError(null);
      setUploadSuccess(null);
      setFileName(null);
      setSheetName(null);
      setParsedProducts([]);
      setParsedCategories([]);
    }
  }, [isOpen, initialTab]);

  if (!isOpen) return null;

  const resetParsedState = () => {
    setUploadError(null);
    setUploadSuccess(null);
    setFileName(null);
    setSheetName(null);
    setParsedProducts([]);
    setParsedCategories([]);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleTabSwitch = (tab: 'products' | 'categories') => {
    setActiveTab(tab);
    resetParsedState();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadError(null);
    setUploadSuccess(null);
    setIsParsing(true);
    setFileName(file.name);

    try {
      if (activeTab === 'products') {
        const res = await parseProductsFromXlsxFile(file, products, categories);
        setSheetName(res.sheetName);
        setParsedProducts(res.rows);
        setParsedCategories([]);
        if (res.rows.length === 0) {
          setUploadError('No product rows were found in the uploaded Excel file.');
        }
      } else {
        const res = await parseCategoriesFromXlsxFile(file, categories);
        setSheetName(res.sheetName);
        setParsedCategories(res.rows);
        setParsedProducts([]);
        if (res.rows.length === 0) {
          setUploadError('No category rows were found in the uploaded Excel file.');
        }
      }
    } catch (err) {
      setUploadError(
        err instanceof Error
          ? err.message
          : 'Could not read the Excel file. Please upload a valid .xlsx or .xls file.'
      );
      setParsedProducts([]);
      setParsedCategories([]);
    } finally {
      setIsParsing(false);
    }
  };

  const handleConfirmImport = () => {
    if (activeTab === 'products') {
      const validRows = parsedProducts.filter((r) => r.action !== 'error');
      if (validRows.length === 0) {
        setUploadError('There are no valid product rows to import.');
        return;
      }

      let createdCount = 0;
      let updatedCount = 0;

      validRows.forEach((row) => {
        if (row.action === 'update' && row.existingProductId) {
          const existing = products.find((p) => p.id === row.existingProductId);
          if (existing) {
            updateProduct({
              ...existing,
              ...row.data,
              id: existing.id,
            });
            updatedCount += 1;
            return;
          }
        }
        addProduct(row.data);
        createdCount += 1;
      });

      const msg = `Products XLSX imported: ${createdCount} new product(s) created, ${updatedCount} existing product(s) updated.`;
      setUploadSuccess(msg);
      setParsedProducts([]);
      if (fileInputRef.current) fileInputRef.current.value = '';
      if (onSuccessToast) onSuccessToast(msg);
    } else {
      const validRows = parsedCategories.filter((r) => r.action !== 'error');
      if (validRows.length === 0) {
        setUploadError('There are no valid category rows to import.');
        return;
      }

      let createdCount = 0;
      let updatedCount = 0;

      validRows.forEach((row) => {
        if (row.action === 'update' && row.existingCategoryId) {
          updateCategory(row.existingCategoryId, {
            name: row.data.name,
            description: row.data.description,
            iconName: row.data.iconName,
            imageUrl: row.data.imageUrl,
            commissionStructure: row.data.commissionStructure,
            subCategories: row.data.subCategories,
          });
          updatedCount += 1;
        } else {
          addCategory({
            name: row.data.name,
            description: row.data.description,
            iconName: row.data.iconName,
            imageUrl: row.data.imageUrl,
            defaultGstRate: row.data.commissionStructure.gstRate,
            commissionStructure: row.data.commissionStructure,
            subCategories: row.data.subCategories,
          });
          createdCount += 1;
        }
      });

      const msg = `Categories XLSX imported: ${createdCount} new categor${createdCount === 1 ? 'y' : 'ies'} created, ${updatedCount} existing categor${updatedCount === 1 ? 'y' : 'ies'} updated.`;
      setUploadSuccess(msg);
      setParsedCategories([]);
      if (fileInputRef.current) fileInputRef.current.value = '';
      if (onSuccessToast) onSuccessToast(msg);
    }
  };

  const productStats = {
    create: parsedProducts.filter((r) => r.action === 'create').length,
    update: parsedProducts.filter((r) => r.action === 'update').length,
    error: parsedProducts.filter((r) => r.action === 'error').length,
  };

  const categoryStats = {
    create: parsedCategories.filter((r) => r.action === 'create').length,
    update: parsedCategories.filter((r) => r.action === 'update').length,
    error: parsedCategories.filter((r) => r.action === 'error').length,
  };

  const activeStats = activeTab === 'products' ? productStats : categoryStats;
  const totalParsed = activeTab === 'products' ? parsedProducts.length : parsedCategories.length;
  const totalValid = activeStats.create + activeStats.update;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-black tracking-tight truncate">
                Excel (.xlsx) Bulk Download &amp; Upload — Products &amp; Categories
              </h2>
              <p className="text-xs text-slate-300 truncate">
                Export current catalogue to .xlsx, download templates, or upload .xlsx sheets to create &amp; update in bulk.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Tabs & Combined Export */}
        <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="inline-flex rounded-xl bg-slate-200/80 p-1">
            <button
              type="button"
              onClick={() => handleTabSwitch('products')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'products'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Package className="w-3.5 h-3.5 text-emerald-600" />
              <span>Products XLSX ({products.length})</span>
            </button>
            <button
              type="button"
              onClick={() => handleTabSwitch('categories')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'categories'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Layers className="w-3.5 h-3.5 text-indigo-600" />
              <span>Categories XLSX ({categories.length})</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => downloadFullCatalogueXlsx(products, categories)}
            className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
            title="Download single Excel workbook with Products & Categories sheets"
          >
            <Download className="w-3.5 h-3.5 text-emerald-400" />
            <span>Download Full Workbook (Both Sheets)</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {/* Step 1: Download Options */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/50 flex flex-col justify-between gap-3">
              <div>
                <h3 className="text-xs font-black uppercase tracking-wider text-emerald-900">
                  1. Download Current {activeTab === 'products' ? 'Products' : 'Categories'} (.xlsx)
                </h3>
                <p className="text-xs text-emerald-800/80 mt-1">
                  {activeTab === 'products'
                    ? `Export all ${products.length} products with SKU, EAN, MRP, prices, GST, stock, images & descriptions. Edit in Excel and re-upload to bulk update.`
                    : `Export all ${categories.length} categories with commission structure, GST rate, icon, image URL & subcategories.`}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  activeTab === 'products'
                    ? downloadProductsXlsx(products, categories)
                    : downloadCategoriesXlsx(categories, products)
                }
                className="w-full py-2 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors shadow-xs"
              >
                <Download className="w-4 h-4" />
                <span>
                  Download {activeTab === 'products' ? 'All Products' : 'All Categories'} (.xlsx)
                </span>
              </button>
            </div>

            <div className="p-4 rounded-xl border border-indigo-200 bg-indigo-50/50 flex flex-col justify-between gap-3">
              <div>
                <h3 className="text-xs font-black uppercase tracking-wider text-indigo-900">
                  2. Download Sample Upload Template (.xlsx)
                </h3>
                <p className="text-xs text-indigo-800/80 mt-1">
                  Need a clean Excel sheet for new entries? Download our formatted template with sample rows and column instructions.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  activeTab === 'products'
                    ? downloadProductsTemplateXlsx(categories)
                    : downloadCategoriesTemplateXlsx(categories)
                }
                className="w-full py-2 px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors shadow-xs"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>
                  Download {activeTab === 'products' ? 'Products' : 'Categories'} Template (.xlsx)
                </span>
              </button>
            </div>
          </div>

          {/* Step 2: Upload .xlsx Dropzone */}
          <div className="rounded-xl border-2 border-dashed border-slate-300 hover:border-emerald-500 bg-slate-50/80 p-5 text-center transition-colors">
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileChange}
              className="hidden"
              id="catalogue-xlsx-upload-input"
            />
            <div className="w-11 h-11 rounded-2xl bg-white border border-slate-200 shadow-2xs flex items-center justify-center mx-auto text-emerald-600">
              <Upload className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-black text-slate-900 mt-2.5">
              Upload {activeTab === 'products' ? 'Products' : 'Categories'} Excel File (.xlsx)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 max-w-md mx-auto">
              {activeTab === 'products'
                ? 'Rows matching an existing SKU or ID will update that product; new SKUs will be added automatically.'
                : 'Rows matching an existing Category ID or Name will update that category; new names will be created.'}
            </p>
            <div className="mt-3 flex items-center justify-center gap-2">
              <label
                htmlFor="catalogue-xlsx-upload-input"
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors shadow-xs"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{isParsing ? 'Reading Excel File...' : 'Choose .xlsx File'}</span>
              </label>
              {fileName && (
                <button
                  type="button"
                  onClick={resetParsedState}
                  className="px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
                >
                  Clear File
                </button>
              )}
            </div>
            {fileName && (
              <p className="text-[11px] font-mono text-slate-600 mt-2">
                Selected: <strong>{fileName}</strong>
                {sheetName ? ` (Sheet: "${sheetName}")` : ''}
              </p>
            )}
          </div>

          {uploadError && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{uploadError}</span>
            </div>
          )}

          {uploadSuccess && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>{uploadSuccess}</span>
            </div>
          )}

          {/* Step 3: Live Preview Table Before Confirming Import */}
          {totalParsed > 0 && (
            <div className="rounded-xl border border-slate-200 overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-100 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-black text-slate-900">
                  Import Preview ({totalParsed} Rows Detected)
                </span>
                <div className="flex items-center gap-1.5 text-[11px] font-bold">
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                    {activeStats.create} New
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 border border-blue-200">
                    {activeStats.update} Updates
                  </span>
                  {activeStats.error > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200">
                      {activeStats.error} Invalid (Skipped)
                    </span>
                  )}
                </div>
              </div>

              <div className="max-h-64 overflow-y-auto overflow-x-auto">
                {activeTab === 'products' ? (
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50 text-slate-600 font-bold uppercase text-[10px] border-b border-slate-200 sticky top-0">
                        <th className="py-2 px-3">Row</th>
                        <th className="py-2 px-3">Action</th>
                        <th className="py-2 px-3">SKU</th>
                        <th className="py-2 px-3">Product Name</th>
                        <th className="py-2 px-3">Category</th>
                        <th className="py-2 px-3 text-right">Price / MRP</th>
                        <th className="py-2 px-3 text-right">Stock</th>
                        <th className="py-2 px-3">Status / Notes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {parsedProducts.map((row) => (
                        <tr
                          key={row.rowNumber}
                          className={row.action === 'error' ? 'bg-rose-50/50' : 'hover:bg-slate-50'}
                        >
                          <td className="py-2 px-3 font-mono text-slate-500">#{row.rowNumber}</td>
                          <td className="py-2 px-3">
                            <span
                              className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full border ${
                                row.action === 'create'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : row.action === 'update'
                                  ? 'bg-blue-50 text-blue-700 border-blue-200'
                                  : 'bg-rose-100 text-rose-800 border-rose-200'
                              }`}
                            >
                              {row.action}
                            </span>
                          </td>
                          <td className="py-2 px-3 font-mono font-bold text-slate-800 whitespace-nowrap">
                            {row.data.sku}
                          </td>
                          <td className="py-2 px-3 font-semibold text-slate-900 max-w-[220px] truncate">
                            {row.data.name || '—'}
                          </td>
                          <td className="py-2 px-3 text-slate-600 whitespace-nowrap">
                            {row.data.categoryId}
                          </td>
                          <td className="py-2 px-3 text-right font-mono whitespace-nowrap">
                            <span className="font-bold text-slate-900">
                              {formatINR(row.data.dealPrice || row.data.regularPrice)}
                            </span>
                            <span className="text-[10px] text-slate-400 ml-1">
                              / {formatINR(row.data.mrp)}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-slate-700">
                            {row.data.stock.onHand}
                          </td>
                          <td className="py-2 px-3 text-[11px]">
                            {row.errors.length > 0 ? (
                              <span className="text-rose-700 font-semibold">
                                {row.errors.join('; ')}
                              </span>
                            ) : (
                              <span className="text-emerald-700 font-medium">Ready</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50 text-slate-600 font-bold uppercase text-[10px] border-b border-slate-200 sticky top-0">
                        <th className="py-2 px-3">Row</th>
                        <th className="py-2 px-3">Action</th>
                        <th className="py-2 px-3">Category ID</th>
                        <th className="py-2 px-3">Category Name</th>
                        <th className="py-2 px-3">Commission &amp; GST</th>
                        <th className="py-2 px-3">Subcategories</th>
                        <th className="py-2 px-3">Notes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {parsedCategories.map((row) => (
                        <tr
                          key={row.rowNumber}
                          className={row.action === 'error' ? 'bg-rose-50/50' : 'hover:bg-slate-50'}
                        >
                          <td className="py-2 px-3 font-mono text-slate-500">#{row.rowNumber}</td>
                          <td className="py-2 px-3">
                            <span
                              className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full border ${
                                row.action === 'create'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : row.action === 'update'
                                  ? 'bg-blue-50 text-blue-700 border-blue-200'
                                  : 'bg-rose-100 text-rose-800 border-rose-200'
                              }`}
                            >
                              {row.action}
                            </span>
                          </td>
                          <td className="py-2 px-3 font-mono text-slate-700 whitespace-nowrap">
                            {row.data.id}
                          </td>
                          <td className="py-2 px-3 font-bold text-slate-900 whitespace-nowrap">
                            {row.data.name || '—'}
                          </td>
                          <td className="py-2 px-3 font-mono text-slate-700 whitespace-nowrap">
                            {row.data.commissionStructure.type === 'fixed'
                              ? `₹${row.data.commissionStructure.fixedFee}`
                              : `${row.data.commissionStructure.commissionPercent}%`}{' '}
                            • GST {row.data.commissionStructure.gstRate}%
                          </td>
                          <td className="py-2 px-3 text-slate-600 max-w-[200px] truncate">
                            {row.data.subCategories.length > 0
                              ? row.data.subCategories.map((s) => s.name).join(', ')
                              : '—'}
                          </td>
                          <td className="py-2 px-3 text-[11px]">
                            {row.errors.length > 0 ? (
                              <span className="text-rose-700 font-semibold">
                                {row.errors.join('; ')}
                              </span>
                            ) : (
                              <span className="text-emerald-700 font-medium">Ready</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <span className="text-[11px] text-slate-500">
            Supports Microsoft Excel (.xlsx, .xls) &amp; CSV spreadsheets.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
            >
              Close
            </button>
            {totalValid > 0 && (
              <button
                type="button"
                onClick={handleConfirmImport}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  Import {totalValid} {activeTab === 'products' ? 'Product' : 'Categor'}
                  {totalValid === 1 ? (activeTab === 'products' ? '' : 'y') : activeTab === 'products' ? 's' : 'ies'}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
