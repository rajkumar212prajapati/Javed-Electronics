import React, { useState, useRef } from 'react';
import { useStore } from '../../../context/StoreContext';
import { Product, ProductSaleUnit } from '../../../types';
import { formatUnitPrice, formatWeightQty, isLooseWeightProduct } from '../../../utils/productVisibility';
import {
  Barcode,
  Upload,
  Scale,
  EyeOff,
  Eye,
  CheckCircle2,
  AlertCircle,
  PackagePlus,
  Image as ImageIcon,
} from 'lucide-react';

interface POSQuickListPanelProps {
  outletId: string;
  outletName: string;
  canToggleStorefrontVisibility?: boolean;
  onListed?: (product: Product) => void;
}

const UNIT_OPTIONS: Array<{ value: ProductSaleUnit; label: string }> = [
  { value: 'kg', label: 'Kilogram (kg)' },
  { value: 'g', label: 'Gram (g)' },
  { value: 'ltr', label: 'Litre (ltr)' },
  { value: 'ml', label: 'Millilitre (ml)' },
  { value: 'pack', label: 'Pack' },
  { value: 'pcs', label: 'Piece (pcs)' },
];

export const POSQuickListPanel: React.FC<POSQuickListPanelProps> = ({
  outletId,
  outletName,
  canToggleStorefrontVisibility = false,
  onListed,
}) => {
  const { products, quickListPosProduct, updateProduct } = useStore();
  const [ean, setEan] = useState('');
  const [name, setName] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');
  const [mrp, setMrp] = useState('');
  const [openingStock, setOpeningStock] = useState('10');
  const [gstRate, setGstRate] = useState('18');
  const [isLooseItem, setIsLooseItem] = useState(false);
  const [saleUnit, setSaleUnit] = useState<ProductSaleUnit>('kg');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const posOnlyProducts = products.filter(
    (p) =>
      p.listedViaPos &&
      (!p.sellerListings?.length || p.sellerListings.some((l) => l.outletId === outletId))
  );

  const existingMatch = ean.trim()
    ? products.find(
        (p) =>
          p.barcode === ean.trim() ||
          (Array.isArray(p.eanNumbers) && p.eanNumbers.includes(ean.trim()))
      )
    : undefined;

  const handleImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFeedback({ type: 'error', message: 'Please select a valid image file.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const res = quickListPosProduct({
      ean,
      name,
      imageUrl,
      sellingPrice: Number(sellingPrice),
      mrp: mrp ? Number(mrp) : undefined,
      openingStock: Number(openingStock || 0),
      outletId,
      outletName,
      isLooseItem,
      saleUnit: isLooseItem ? saleUnit : 'pcs',
      gstRate: Number(gstRate || 0),
    });

    if (!res.success) {
      setFeedback({ type: 'error', message: res.message });
      return;
    }
    setFeedback({ type: 'success', message: res.message });
    setEan('');
    setName('');
    setImageUrl('');
    setSellingPrice('');
    setMrp('');
    setOpeningStock('10');
    setIsLooseItem(false);
    if (res.product) onListed?.(res.product);
  };

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-lg font-black text-slate-900 flex items-center gap-2">
              <PackagePlus className="w-5 h-5 text-blue-600" />
              Quick EAN Listing &amp; Loose Weight Items
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Scan EAN barcode, add product name, 1 image, and price for instant POS billing at{' '}
              <strong className="text-slate-800">{outletName}</strong>.
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-xl">
            <EyeOff className="w-3.5 h-3.5" />
            <span>Hidden from Customer Storefront</span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Mode toggle: Packed / EAN vs Loose Weight-Based */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                setIsLooseItem(false);
                setSaleUnit('pcs');
              }}
              className={`min-h-[44px] rounded-xl border px-3 py-2 text-left flex items-center gap-2.5 cursor-pointer transition-all ${
                !isLooseItem
                  ? 'border-blue-600 bg-blue-50/70 text-blue-950 ring-1 ring-blue-600'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Barcode className="w-4 h-4 shrink-0" />
              <div>
                <div className="text-xs font-bold">Scan EAN Product</div>
                <div className="text-[11px] text-slate-500">Single barcode, name &amp; 1 image</div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => {
                setIsLooseItem(true);
                setSaleUnit('kg');
              }}
              className={`min-h-[44px] rounded-xl border px-3 py-2 text-left flex items-center gap-2.5 cursor-pointer transition-all ${
                isLooseItem
                  ? 'border-emerald-600 bg-emerald-50/70 text-emerald-950 ring-1 ring-emerald-600'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Scale className="w-4 h-4 shrink-0" />
              <div>
                <div className="text-xs font-bold">Loose / Weight-Based Item</div>
                <div className="text-[11px] text-slate-500">Bill by kg, g, ltr, ml or pack</div>
              </div>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Product EAN Barcode {isLooseItem ? '(Optional)' : '*'}
                </label>
                <input
                  type="text"
                  value={ean}
                  onChange={(e) => setEan(e.target.value)}
                  placeholder="Scan barcode or type EAN (e.g. 8901234567890)"
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                {existingMatch && (
                  <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 mt-1.5">
                    Matches existing item <strong>{existingMatch.name}</strong> — submitting will add opening stock and update price at this store.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Product Name *
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={isLooseItem ? 'e.g. Loose Basmati Rice' : 'e.g. USB-C Fast Cable 1m'}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {isLooseItem ? `Price per ${saleUnit} (₹) *` : 'Selling Price (₹) *'}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={sellingPrice}
                    onChange={(e) => setSellingPrice(e.target.value)}
                    placeholder="0.00"
                    className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">MRP (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={mrp}
                    onChange={(e) => setMrp(e.target.value)}
                    placeholder="Optional"
                    className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Stock ({isLooseItem ? saleUnit : 'pcs'})
                  </label>
                  <input
                    type="number"
                    step={isLooseItem ? '0.01' : '1'}
                    min="0"
                    value={openingStock}
                    onChange={(e) => setOpeningStock(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                {isLooseItem && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Unit</label>
                    <select
                      value={saleUnit}
                      onChange={(e) => setSaleUnit(e.target.value as ProductSaleUnit)}
                      className="w-full min-h-[42px] px-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      {UNIT_OPTIONS.map((u) => (
                        <option key={u.value} value={u.value}>
                          {u.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">GST %</label>
                  <select
                    value={gstRate}
                    onChange={(e) => setGstRate(e.target.value)}
                    className="w-full min-h-[42px] px-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="0">0%</option>
                    <option value="5">5%</option>
                    <option value="12">12%</option>
                    <option value="18">18%</option>
                    <option value="28">28%</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Single Product Image */}
            <div className="space-y-3">
              <label className="block text-xs font-bold text-slate-700">
                Single Product Image (1 image)
              </label>
              <div className="border-2 border-dashed border-slate-300 rounded-2xl p-4 bg-slate-50 flex flex-col items-center justify-center gap-3 min-h-[190px]">
                {imageUrl ? (
                  <img
                    src={imageUrl}
                    alt="Product preview"
                    className="w-32 h-32 object-cover rounded-xl border border-slate-200 bg-white"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-2xl bg-white border border-slate-200 flex items-center justify-center text-slate-400">
                    <ImageIcon className="w-8 h-8" />
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:bg-slate-800"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{imageUrl ? 'Replace Photo' : 'Upload / Camera'}</span>
                  </button>
                  {imageUrl && (
                    <button
                      type="button"
                      onClick={() => setImageUrl('')}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs font-bold cursor-pointer hover:bg-slate-100"
                    >
                      Remove
                    </button>
                  )}
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleImageFile}
                  className="hidden"
                />
                <input
                  type="url"
                  value={imageUrl.startsWith('data:') ? '' : imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="Or paste image URL"
                  className="w-full min-h-[38px] px-3 rounded-xl border border-slate-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          </div>

          {feedback && (
            <div
              className={`p-3 rounded-xl border text-xs font-bold flex items-center gap-2 ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{feedback.message}</span>
            </div>
          )}

          <button
            type="submit"
            className="w-full sm:w-auto min-h-[44px] px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-black cursor-pointer transition-colors"
          >
            {isLooseItem ? 'Save Loose Item to POS Only' : 'Save EAN Item to POS Only'}
          </button>
        </form>
      </div>

      {/* Existing POS-listed items */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-2xs space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-black text-slate-900">
            POS-Listed Items ({posOnlyProducts.length})
          </h3>
          <span className="text-[11px] font-semibold text-slate-500">
            Hidden from online &amp; pickup storefronts by default
          </span>
        </div>

        {posOnlyProducts.length === 0 ? (
          <p className="text-xs text-slate-500 py-6 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200">
            No POS-only items listed yet. Scan an EAN barcode or add a loose weight-based item above.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {posOnlyProducts.map((p) => {
              const outletStock = p.sellerListings?.find((l) => l.outletId === outletId)?.stock ?? p.stock.onHand;
              const loose = isLooseWeightProduct(p);
              return (
                <div
                  key={p.id}
                  className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50/50"
                >
                  <img
                    src={p.images?.[0]}
                    alt={p.name}
                    className="w-14 h-14 rounded-lg object-cover border border-slate-200 bg-white shrink-0"
                  />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="text-xs font-bold text-slate-900 truncate">{p.name}</div>
                    <div className="text-[11px] font-mono text-slate-500 truncate">
                      {p.barcode || p.sku}
                    </div>
                    <div className="text-xs font-black text-blue-700">
                      {formatUnitPrice(p.regularPrice, p.saleUnit)}
                      <span className="text-[11px] font-semibold text-slate-600 ml-2">
                        Stock: {formatWeightQty(outletStock, p.saleUnit)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 pt-0.5">
                      {loose && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">
                          Loose
                        </span>
                      )}
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                        {p.showOnStorefront ? 'Visible Online' : 'POS Only'}
                      </span>
                      {canToggleStorefrontVisibility && (
                        <button
                          type="button"
                          onClick={() =>
                            updateProduct({
                              ...p,
                              showOnStorefront: !p.showOnStorefront,
                            })
                          }
                          className="ml-auto text-[10px] font-bold text-slate-700 hover:text-blue-700 flex items-center gap-1 cursor-pointer"
                          title="Toggle storefront visibility"
                        >
                          {p.showOnStorefront ? (
                            <>
                              <EyeOff className="w-3 h-3" /> Hide
                            </>
                          ) : (
                            <>
                              <Eye className="w-3 h-3" /> Show
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
