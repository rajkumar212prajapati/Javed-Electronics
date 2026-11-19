import React, { useState, useMemo } from 'react';
import {
  FileText,
  Search,
  Calendar,
  X,
  Copy,
  Check,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import {
  WmsTransactionLogEntry,
  WmsTransactionCategory,
} from '../../types';

interface WmsTransactionLogModalProps {
  onClose: () => void;
  initialCategory?: WmsTransactionCategory | 'all';
}

export const WmsTransactionLogModal: React.FC<WmsTransactionLogModalProps> = ({
  onClose,
  initialCategory = 'all',
}) => {
  const { wmsTransactionLogs, wmsStaff, wmsPackerRequests } = useStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<WmsTransactionCategory | 'all'>(
    initialCategory
  );
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [selectedTimeRange, setSelectedTimeRange] = useState<'all' | 'today' | '7days' | '30days'>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'audit_stream' | 'inactive_staff'>('audit_stream');

  // Inactive / suspended staff & rejected applicants from live store
  const inactiveStaff = useMemo(() => {
    return wmsStaff.filter((s) => s.status === 'suspended');
  }, [wmsStaff]);

  const rejectedRequests = useMemo(() => {
    return wmsPackerRequests.filter((r) => r.status === 'rejected');
  }, [wmsPackerRequests]);

  const handleCopy = (text: string) => {
    navigator.clipboard?.writeText?.(text);
    setCopiedId(text);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const filteredLogs = useMemo(() => {
    return wmsTransactionLogs.filter((log) => {
      if (selectedCategory !== 'all' && log.category !== selectedCategory) {
        return false;
      }

      if (selectedStatus !== 'all' && log.status !== selectedStatus) {
        return false;
      }

      if (selectedTimeRange !== 'all') {
        const logDate = new Date(log.timestamp).getTime();
        const now = Date.now();
        const diffHours = (now - logDate) / (1000 * 60 * 60);

        if (selectedTimeRange === 'today' && diffHours > 24) return false;
        if (selectedTimeRange === '7days' && diffHours > 24 * 7) return false;
        if (selectedTimeRange === '30days' && diffHours > 24 * 30) return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          log.referenceId.toLowerCase().includes(q) ||
          log.title.toLowerCase().includes(q) ||
          log.description.toLowerCase().includes(q) ||
          log.action.toLowerCase().includes(q) ||
          (log.operatorName || '').toLowerCase().includes(q)
        );
      }

      return true;
    });
  }, [wmsTransactionLogs, selectedCategory, selectedStatus, selectedTimeRange, searchQuery]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: wmsTransactionLogs.length };
    wmsTransactionLogs.forEach((log) => {
      counts[log.category] = (counts[log.category] || 0) + 1;
    });
    return counts;
  }, [wmsTransactionLogs]);

  const getStatusText = (status: WmsTransactionLogEntry['status']) => {
    switch (status) {
      case 'completed':
        return <span className="text-xs font-semibold text-emerald-700">Completed</span>;
      case 'in_progress':
        return <span className="text-xs font-semibold text-amber-700">In Progress</span>;
      case 'pending_approval':
        return <span className="text-xs font-semibold text-slate-700">Pending</span>;
      case 'rejected':
        return <span className="text-xs font-semibold text-rose-600">Rejected</span>;
      case 'inactive':
        return <span className="text-xs font-semibold text-slate-500">Inactive</span>;
    }
  };

  const formatOperatorLabel = (name?: string, role?: string) => {
    if (!name) return '';
    if (!role) return name;
    const normalizedName = name.toLowerCase();
    const normalizedRole = role.toLowerCase();
    if (normalizedName.includes(`(${normalizedRole})`)) {
      return name;
    }
    return `${name} (${role})`;
  };

  return (
    <div className="fixed inset-0 z-60 bg-white w-screen h-screen flex flex-col overflow-hidden text-slate-800">
      {/* Top Header */}
      <div className="bg-white px-4 sm:px-6 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700 shrink-0">
            <FileText className="w-4 h-4" />
          </div>
          <h2 className="text-base sm:text-lg font-bold text-slate-900 truncate">
            Transaction Log
          </h2>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer shrink-0"
          aria-label="Close"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Tab Bar */}
      <div className="bg-slate-50 px-4 sm:px-6 py-2.5 border-b border-slate-200 flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => setActiveTab('audit_stream')}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
            activeTab === 'audit_stream'
              ? 'bg-slate-900 text-white'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
          }`}
        >
          All Transactions
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('inactive_staff')}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
            activeTab === 'inactive_staff'
              ? 'bg-slate-900 text-white'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
          }`}
        >
          Inactive / Past Users
        </button>
      </div>

      {/* Filters (Audit Stream only) */}
      {activeTab === 'audit_stream' && (
        <div className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3 space-y-2.5 shrink-0">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            {/* Search */}
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search ID, user, or action..."
                className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:border-slate-400"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs cursor-pointer"
                >
                  ✕
                </button>
              )}
            </div>

            {/* Status & Time Dropdowns */}
            <div className="grid grid-cols-2 sm:flex items-center gap-2">
              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none cursor-pointer"
              >
                <option value="all">All Statuses</option>
                <option value="completed">Completed</option>
                <option value="in_progress">In Progress</option>
                <option value="pending_approval">Pending</option>
                <option value="rejected">Rejected</option>
                <option value="inactive">Inactive</option>
              </select>

              <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs">
                <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <select
                  value={selectedTimeRange}
                  onChange={(e) => setSelectedTimeRange(e.target.value as any)}
                  className="bg-transparent text-slate-800 font-semibold focus:outline-none cursor-pointer w-full"
                >
                  <option value="all">All Time</option>
                  <option value="today">Today</option>
                  <option value="7days">Last 7 Days</option>
                  <option value="30days">Last 30 Days</option>
                </select>
              </div>
            </div>
          </div>

          {/* Module Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 text-xs">
            {[
              { id: 'all', label: 'All' },
              { id: 'order_picking', label: 'Order Picking' },
              { id: 'packing_dispatch', label: 'Packing & Dispatch' },
              { id: 'putaway', label: 'Putaway' },
              { id: 'inbound_receiving', label: 'Receiving' },
              { id: 'bin_audit', label: 'Bin Audit' },
              { id: 'user_lifecycle', label: 'Users' },
              { id: 'warehouse_master', label: 'Master' },
            ].map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id as any)}
                className={`px-2.5 py-1 rounded-lg font-semibold transition cursor-pointer whitespace-nowrap flex items-center gap-1 ${
                  selectedCategory === cat.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                <span>{cat.label}</span>
                <span className="text-[10px] opacity-75 font-mono">
                  ({categoryCounts[cat.id] || 0})
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Body Stream */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-50">
        {activeTab === 'inactive_staff' ? (
          <div className="max-w-4xl mx-auto space-y-3">
            {inactiveStaff.length === 0 && rejectedRequests.length === 0 ? (
              <div className="text-center py-14 bg-white rounded-2xl border border-slate-200">
                <p className="text-sm font-semibold text-slate-700">No inactive or past users</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-200 bg-white rounded-2xl border border-slate-200 overflow-hidden">
                {inactiveStaff.map((staff) => (
                  <div key={staff.id} className="p-4 flex items-center justify-between gap-3">
                    <div>
                      <h4 className="font-bold text-slate-900 text-sm">{staff.name}</h4>
                      <p className="text-xs text-slate-500 font-mono mt-0.5">
                        {staff.phone || '-'} • {staff.role}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-slate-500">Inactive</span>
                  </div>
                ))}
                {rejectedRequests.map((req) => (
                  <div key={req.id} className="p-4 flex items-center justify-between gap-3">
                    <div>
                      <h4 className="font-bold text-slate-900 text-sm">{req.packerName}</h4>
                      <p className="text-xs text-slate-500 font-mono mt-0.5">
                        {req.id} • {req.mobileNumber}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-rose-600">Rejected</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : filteredLogs.length === 0 ? (
          <div className="text-center py-16 bg-white rounded-2xl border border-slate-200">
            <FileText className="w-9 h-9 text-slate-400 mx-auto mb-2" />
            <p className="text-sm font-semibold text-slate-700">No transactions found</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200 bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
            {filteredLogs.map((log) => (
              <div key={log.id} className="p-4 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap min-w-0">
                    <span className="font-mono text-xs font-bold text-slate-900">
                      {log.referenceId}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(log.referenceId)}
                      className="text-slate-400 hover:text-slate-700 cursor-pointer"
                      aria-label="Copy ID"
                    >
                      {copiedId === log.referenceId ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <span className="text-xs font-semibold text-slate-800">{log.action}</span>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    {getStatusText(log.status)}
                    <span className="text-[11px] text-slate-400 font-mono whitespace-nowrap">
                      {new Date(log.timestamp).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                </div>

                {log.description && (
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {log.description}
                  </p>
                )}

                {log.operatorName && (
                  <p className="text-[11px] text-slate-500">
                    Performed by{' '}
                    <span className="font-semibold text-slate-800">
                      {formatOperatorLabel(log.operatorName, log.operatorRole)}
                    </span>
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="bg-white px-4 sm:px-6 py-3 border-t border-slate-200 flex items-center justify-between gap-3 shrink-0">
        <span className="text-xs text-slate-500">
          Showing <strong className="text-slate-900">{filteredLogs.length}</strong> of{' '}
          <strong className="text-slate-900">{wmsTransactionLogs.length}</strong>
        </span>

        <button
          type="button"
          onClick={onClose}
          className="px-4 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0"
        >
          Close
        </button>
      </div>
    </div>
  );
};
