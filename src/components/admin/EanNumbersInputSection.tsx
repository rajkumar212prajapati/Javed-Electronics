import React from 'react';
import { Barcode, Plus, Trash2, AlertCircle } from 'lucide-react';

interface EanNumbersInputSectionProps {
  eanNumbers: string[];
  onChange: (nextEans: string[]) => void;
  error?: string | null;
  compact?: boolean;
}

export const EanNumbersInputSection: React.FC<EanNumbersInputSectionProps> = ({
  eanNumbers,
  onChange,
  error,
  compact = false,
}) => {
  const rows = eanNumbers.length > 0 ? eanNumbers : [''];

  const handleRowChange = (index: number, value: string) => {
    const updated = [...rows];
    updated[index] = value;
    onChange(updated);
  };

  const handleAddRow = () => {
    onChange([...rows, '']);
  };

  const handleRemoveRow = (index: number) => {
    if (rows.length <= 1) return;
    onChange(rows.filter((_, i) => i !== index));
  };

  const validCount = rows.filter((e) => e.trim().length > 0).length;

  return (
    <div
      className={`${
        compact ? 'p-3 rounded-xl' : 'p-3.5 sm:p-4 rounded-2xl'
      } bg-blue-50/40 border border-blue-200 space-y-2.5`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Barcode className="w-4 h-4 text-blue-600 shrink-0" />
          <label className="text-xs font-bold text-slate-900">
            EAN Number(s) <span className="text-rose-600">*</span>
          </label>
          <span className="text-[10px] font-semibold text-blue-700 bg-white px-2 py-0.5 rounded-full border border-blue-200">
            Mandatory • {validCount} {validCount === 1 ? 'EAN' : 'EANs'}
          </span>
        </div>

        <button
          type="button"
          onClick={handleAddRow}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[11px] font-bold shadow-2xs transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add New EAN Number</span>
        </button>
      </div>

      <div className="space-y-2">
        {rows.map((ean, index) => (
          <div key={index} className="flex items-center gap-2">
            <div className="flex-1 flex items-stretch overflow-hidden bg-white border border-slate-300 rounded-xl focus-within:ring-2 focus-within:ring-blue-600 focus-within:border-blue-600">
              <span className="px-2.5 py-2 bg-slate-100 border-r border-slate-200 text-[10px] font-bold text-slate-600 uppercase flex items-center shrink-0 select-none">
                {index === 0 ? 'Primary EAN' : `EAN #${index + 1}`}
              </span>
              <input
                type="text"
                value={ean}
                onChange={(e) => handleRowChange(index, e.target.value)}
                required={index === 0}
                placeholder={index === 0 ? 'Enter mandatory EAN (e.g. 8901234567890)' : 'Enter additional EAN number'}
                className="flex-1 min-w-0 px-3 py-2 bg-white text-xs font-mono font-bold text-slate-900 focus:outline-none"
              />
            </div>

            {rows.length > 1 && (
              <button
                type="button"
                onClick={() => handleRemoveRow(index)}
                className="p-2 bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 rounded-xl transition-colors cursor-pointer shrink-0"
                title={`Remove EAN #${index + 1}`}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        ))}
      </div>

      {error && (
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-rose-600 pt-0.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
};
