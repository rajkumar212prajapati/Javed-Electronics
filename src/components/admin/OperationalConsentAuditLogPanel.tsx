import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  RefreshCw,
  Search,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useActionConfirmation } from '../../context/ActionConfirmationContext';
import { fetchOperationalConsentAudits } from '../../services/actionConsentService';
import type { ActionConsentAuditRecord } from '../../types/actionConfirmation';

export const OperationalConsentAuditLogPanel: React.FC = () => {
  const { recentConsentAudits } = useActionConfirmation();
  const [records, setRecords] = useState<ActionConsentAuditRecord[]>([]);
  const [summary, setSummary] = useState({
    totalConfirmed: 0,
    succeeded: 0,
    failed: 0,
    modulesCovered: 0,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'success' | 'failed'>('all');
  const [moduleFilter, setModuleFilter] = useState('all');

  const loadAudits = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchOperationalConsentAudits({
        module: moduleFilter,
        status: statusFilter,
        search,
        limit: 150,
      });
      setRecords(data.records);
      setSummary(data.summary);
    } catch (err) {
      // Fallback gracefully to in-session local confirmed audits if server session is not unlocked yet
      const msg = err instanceof Error ? err.message : 'Unable to load server consent audit logs.';
      setError(msg);
      const filteredLocal = recentConsentAudits.filter((item) => {
        if (moduleFilter !== 'all' && item.module !== moduleFilter) return false;
        if (statusFilter !== 'all' && item.apiExecutionStatus !== statusFilter) return false;
        if (search.trim()) {
          const hay = `${item.userName} ${item.role} ${item.module} ${item.actionName} ${item.targetRecordId || ''}`.toLowerCase();
          if (!hay.includes(search.trim().toLowerCase())) return false;
        }
        return true;
      });
      setRecords(filteredLocal);
      const mods = new Set(recentConsentAudits.map((r) => r.module));
      setSummary({
        totalConfirmed: recentConsentAudits.length,
        succeeded: recentConsentAudits.filter((r) => r.apiExecutionStatus === 'success').length,
        failed: recentConsentAudits.filter((r) => r.apiExecutionStatus === 'failed').length,
        modulesCovered: mods.size,
      });
    } finally {
      setLoading(false);
    }
  }, [moduleFilter, recentConsentAudits, search, statusFilter]);

  useEffect(() => {
    void loadAudits();
  }, [loadAudits]);

  const moduleOptions = Array.from(
    new Set([
      ...records.map((r) => r.module),
      ...recentConsentAudits.map((r) => r.module),
    ])
  ).sort();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-slate-900 text-white flex items-center justify-center">
            <ShieldCheck className="h-4.5 w-4.5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">Action Consent Audit Trail</h3>
            <p className="text-xs text-slate-500">Confirmed operational mutations logged after explicit YES consent</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadAudits()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Compact Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <div className="text-[11px] font-medium text-slate-500">Confirmed Actions</div>
          <div className="text-xl font-bold text-slate-900 mt-0.5">{summary.totalConfirmed}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <div className="text-[11px] font-medium text-slate-500">Executed Successfully</div>
          <div className="text-xl font-bold text-emerald-700 mt-0.5">{summary.succeeded}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <div className="text-[11px] font-medium text-slate-500">Failed Executions</div>
          <div className="text-xl font-bold text-rose-700 mt-0.5">{summary.failed}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <div className="text-[11px] font-medium text-slate-500">Modules Audited</div>
          <div className="text-xl font-bold text-slate-900 mt-0.5">{summary.modulesCovered}</div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5 bg-white border border-slate-200 rounded-xl p-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search user, action, target ID, IP..."
            className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-800 focus:outline-none focus:border-slate-400"
          />
        </div>
        <select
          value={moduleFilter}
          onChange={(e) => setModuleFilter(e.target.value)}
          className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-700 bg-white"
        >
          <option value="all">All Modules</option>
          {moduleOptions.map((mod) => (
            <option key={mod} value={mod}>
              {mod}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | 'success' | 'failed')}
          className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-700 bg-white"
        >
          <option value="all">All Statuses</option>
          <option value="success">Success</option>
          <option value="failed">Failed</option>
        </select>
      </div>

      {error && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
          Showing session consent records ({error}).
        </div>
      )}

      {/* Clean Data Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="px-3.5 py-2.5">Timestamp</th>
                <th className="px-3.5 py-2.5">User &amp; Role</th>
                <th className="px-3.5 py-2.5">Module</th>
                <th className="px-3.5 py-2.5">Confirmed Action</th>
                <th className="px-3.5 py-2.5">Target ID</th>
                <th className="px-3.5 py-2.5">Execution</th>
                <th className="px-3.5 py-2.5">IP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {records.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    No confirmed operational actions recorded yet.
                  </td>
                </tr>
              ) : (
                records.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50/70">
                    <td className="px-3.5 py-2.5 text-slate-500 whitespace-nowrap">
                      {new Date(rec.timestamp).toLocaleString()}
                    </td>
                    <td className="px-3.5 py-2.5">
                      <div className="font-semibold text-slate-900">{rec.userName}</div>
                      <div className="text-[11px] text-slate-500">{rec.role}</div>
                    </td>
                    <td className="px-3.5 py-2.5 font-medium text-slate-700 whitespace-nowrap">
                      {rec.module}
                    </td>
                    <td className="px-3.5 py-2.5 text-slate-800 max-w-xs">
                      <div className="font-medium">{rec.actionName}</div>
                      {rec.errorMessage && (
                        <div className="text-[11px] text-rose-600 mt-0.5 truncate" title={rec.errorMessage}>
                          {rec.errorMessage}
                        </div>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                      {rec.targetRecordId || '—'}
                    </td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap">
                      {rec.apiExecutionStatus === 'success' ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Success
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-rose-700 font-semibold">
                          <XCircle className="h-3.5 w-3.5" />
                          Failed
                        </span>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                      {rec.ipAddress}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
