import React, { useState } from 'react';
import { Download, FileSpreadsheet, FileText, Lock, ShieldCheck } from 'lucide-react';
import type { DarkStorePlan, ExpansionReportType } from '../../../types/darkStoreExpansion';
import { downloadExpansionReport } from '../../../services/darkStoreExpansionService';
import { getStageMeta } from './formatters';

interface ExpansionExportsTabProps {
  plan: DarkStorePlan;
  canExport: boolean;
  internalFinancialsRedacted?: boolean;
}

const PDF_REPORTS: Array<{
  type: ExpansionReportType;
  title: string;
  desc: string;
  alwaysRedacted?: boolean;
}> = [
  {
    type: 'complete_investment_pdf',
    title: '1. Complete Dark Store Investment Report (PDF)',
    desc: 'Executive summary, store profile, space allocation, fixed assets, CAPEX, opening inventory, manpower, working capital, and payback.',
  },
  {
    type: 'franchise_proposal_pdf',
    title: '2. Franchise Investment Proposal (PDF)',
    desc: 'Client-ready commercial proposal for prospective FOFO / FOCO / Custom partners. Internal company profit margins are automatically redacted.',
    alwaysRedacted: true,
  },
  {
    type: 'area_space_pdf',
    title: '3. Store Area & Space Planning Sheet (PDF)',
    desc: 'Usable sq.ft / sq.m conversion, 20-zone allocation schedule, storage vs. operational breakdown, and rack capacity notes.',
  },
  {
    type: 'fixed_asset_pdf',
    title: '4. Fixed Asset Requirement Sheet (PDF)',
    desc: 'Category A–H equipment list, unit costs, GST %, Recoverable ITC separation, capitalized depreciable cost, and funding split.',
  },
  {
    type: 'manpower_plan_pdf',
    title: '5. Manpower & Shift Deployment Plan (PDF)',
    desc: 'Role-wise shift roster, weekly hours & workload sizing, override reasons, statutory payroll, agency fees, and cost per order.',
  },
  {
    type: 'financial_projection_pdf',
    title: '6. Financial Forecast, Break-Even & Payback Report (PDF)',
    desc: 'Accounting P&L, Operating Cash Flow, Investment Recovery, 4-model COCO/FOFO/FOCO/Custom comparison, and Calculation Audit.',
  },
];

const XLSX_REPORTS: Array<{
  type: ExpansionReportType;
  title: string;
  desc: string;
}> = [
  {
    type: 'fixed_assets_xlsx',
    title: '7. Fixed Asset Schedule Workbook (.xlsx)',
    desc: 'Multi-sheet spreadsheet with category A–H line items, GST / ITC split, capitalized cost, and funding ownership.',
  },
  {
    type: 'opening_inventory_xlsx',
    title: '8. Opening Inventory & Stock Levels (.xlsx)',
    desc: 'SKU-level Minimum Stock, Safety Stock, Reorder Point, MOQ/Case-Pack Opening Stock, Maximum Stock, and risk flags.',
  },
  {
    type: 'manpower_sheet_xlsx',
    title: '9. Manpower Cost & Shift Model (.xlsx)',
    desc: 'Shift slots, shift vs. workload headcount sizing, statutory & outsourced costs, and per-order unit economics.',
  },
  {
    type: 'complete_financial_model_xlsx',
    title: '10. Master Investment & Model Comparison Workbook (.xlsx)',
    desc: 'Executive KPI summary, Launch Capital waterfall, 4-model comparison, P&L vs. OCF, and complete Calculation Audit sheet.',
  },
];

export const ExpansionExportsTab: React.FC<ExpansionExportsTabProps> = ({
  plan,
  canExport,
  internalFinancialsRedacted,
}) => {
  const [franchiseeSafeMode, setFranchiseeSafeMode] = useState(Boolean(internalFinancialsRedacted));
  const [downloading, setDownloading] = useState<ExpansionReportType | null>(null);
  const [notice, setNotice] = useState('');
  const [err, setErr] = useState('');

  const handleDownload = async (reportType: ExpansionReportType) => {
    if (!canExport) return;
    setDownloading(reportType);
    setErr('');
    setNotice('');
    try {
      const res = await downloadExpansionReport(plan.id, reportType, {
        franchiseeSafe: franchiseeSafeMode || Boolean(internalFinancialsRedacted),
      });
      setNotice(
        `Downloaded "${res.fileName}" (${res.internalRedacted ? 'Franchisee-Safe Redacted Copy' : 'Full Internal Executive Copy'}).`
      );
    } catch (e: any) {
      setErr(e?.message || 'Unable to generate report.');
    } finally {
      setDownloading(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Redaction Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            Branded Document & Spreadsheet Export Center (10 Reports)
          </h3>
          <p className="text-xs text-slate-500">
            Every PDF and XLSX includes Javed Electronics branding, Planning ID ({plan.planningId}), v{plan.versionNumber}, approval status ({getStageMeta(plan.workflowStage).label}), timestamp, and prepared-by stamp.
          </p>
        </div>

        <label className="inline-flex items-center gap-2 px-3 py-2 bg-white border border-slate-200 rounded-md text-xs text-slate-800 cursor-pointer">
          <input
            type="checkbox"
            disabled={Boolean(internalFinancialsRedacted)}
            checked={franchiseeSafeMode || Boolean(internalFinancialsRedacted)}
            onChange={(e) => setFranchiseeSafeMode(e.target.checked)}
          />
          <ShieldCheck className="w-3.5 h-3.5 text-teal-700" />
          <span>Franchisee-Safe Copy (Redact Internal Company Margins)</span>
        </label>
      </div>

      {!canExport && (
        <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg flex items-center gap-2 text-xs text-amber-900">
          <Lock className="w-4 h-4 shrink-0" />
          Export permission (`business_expansion.export`) is required to download branded proposals and workbooks.
        </div>
      )}

      {notice && (
        <div className="p-3 bg-teal-50 border border-teal-200 rounded-lg text-xs text-teal-900">{notice}</div>
      )}
      {err && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800">{err}</div>
      )}

      {/* 6 PDF Reports */}
      <div className="space-y-2.5">
        <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
          <FileText className="w-3.5 h-3.5 text-rose-700" />
          Branded PDF Proposals & Investment Reports (6)
        </h4>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {PDF_REPORTS.map((r) => (
            <div key={r.type} className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-slate-900">{r.title}</div>
                <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">{r.desc}</p>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <span className="text-[10px] text-slate-500 font-mono">
                  {r.alwaysRedacted || franchiseeSafeMode || internalFinancialsRedacted ? 'Redacted Copy' : 'Full Internal Copy'}
                </span>
                <button
                  type="button"
                  disabled={!canExport || downloading !== null}
                  onClick={() => handleDownload(r.type)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-40"
                >
                  <Download className="w-3.5 h-3.5" />
                  {downloading === r.type ? 'Generating...' : 'Download PDF'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 4 Multi-Sheet XLSX Workbooks */}
      <div className="space-y-2.5">
        <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
          <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
          Structured Multi-Sheet Excel Workbooks (4)
        </h4>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {XLSX_REPORTS.map((r) => (
            <div key={r.type} className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-slate-900">{r.title}</div>
                <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">{r.desc}</p>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <span className="text-[10px] text-slate-500 font-mono">.XLSX · ExcelJS Multi-Sheet</span>
                <button
                  type="button"
                  disabled={!canExport || downloading !== null}
                  onClick={() => handleDownload(r.type)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 rounded-md hover:bg-teal-800 disabled:opacity-40"
                >
                  <Download className="w-3.5 h-3.5" />
                  {downloading === r.type ? 'Generating...' : 'Download XLSX'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
