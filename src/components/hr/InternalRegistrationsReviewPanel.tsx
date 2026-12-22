import React, { useEffect, useMemo, useState } from 'react';
import {
  BadgeCheck,
  Building2,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  Mail,
  MapPin,
  Phone,
  Search,
  ShieldCheck,
  UserCheck,
  UserPlus,
  X,
  XCircle,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { useActionConfirmation } from '../../context/ActionConfirmationContext';
import type { Role } from '../../types';
import {
  INTERNAL_ACCESS_MODULES,
  INTERNAL_OPERATIONAL_ROLE_OPTIONS,
  type InternalStaffRegistrationApplication,
  maskAadhaar,
  maskPan,
} from '../../types/internalRegistration';

export const InternalRegistrationsReviewPanel: React.FC = () => {
  const {
    internalStaffApplications,
    getNextAutoEmployeeId,
    approveInternalStaffApplication,
    rejectInternalStaffApplication,
    outlets,
    setActiveModal,
    currentUser,
    currentRole,
  } = useStore();
  const { confirmAction } = useActionConfirmation();

  const canReview =
    currentRole === 'super_admin' ||
    currentRole === 'hr_manager' ||
    currentUser.role === 'super_admin' ||
    currentUser.role === 'hr_manager';

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'pending_hr_approval' | 'approved' | 'rejected'
  >('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // HR Approval Assignment state
  const [assignStoreId, setAssignStoreId] = useState<string>('');
  const [assignRole, setAssignRole] = useState<Role>('store_manager');
  const [assignModules, setAssignModules] = useState<string[]>(
    INTERNAL_OPERATIONAL_ROLE_OPTIONS[0].defaultModules
  );
  const [reviewRemarks, setReviewRemarks] = useState('');
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Attached Document Preview Modal
  const [docPreview, setDocPreview] = useState<{ title: string; dataUrl: string } | null>(null);

  const filteredApplications = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return internalStaffApplications.filter((app) => {
      if (statusFilter !== 'all' && app.status !== statusFilter) return false;
      if (!q) return true;
      return (
        app.applicationRef.toLowerCase().includes(q) ||
        app.fullName.toLowerCase().includes(q) ||
        app.email.toLowerCase().includes(q) ||
        app.mobileNumber.toLowerCase().includes(q) ||
        app.pincode.includes(q) ||
        app.panNumber.toLowerCase().includes(q) ||
        (app.assignedEmployeeId || '').toLowerCase().includes(q)
      );
    });
  }, [internalStaffApplications, searchQuery, statusFilter]);

  useEffect(() => {
    if (!selectedId && filteredApplications.length > 0) {
      setSelectedId(filteredApplications[0].id);
    } else if (
      selectedId &&
      !internalStaffApplications.some((a) => a.id === selectedId)
    ) {
      setSelectedId(filteredApplications[0]?.id || null);
    }
  }, [filteredApplications, internalStaffApplications, selectedId]);

  const selectedApp: InternalStaffRegistrationApplication | null = useMemo(
    () => internalStaffApplications.find((a) => a.id === selectedId) || null,
    [internalStaffApplications, selectedId]
  );

  // Reset assignment form defaults when switching application
  useEffect(() => {
    if (!selectedApp) return;
    if (selectedApp.status === 'pending_hr_approval') {
      setAssignStoreId(outlets[0]?.id || 'ALL_STORES');
      const defaultRole = INTERNAL_OPERATIONAL_ROLE_OPTIONS[0];
      setAssignRole(defaultRole.role);
      setAssignModules(defaultRole.defaultModules);
      setReviewRemarks('');
    }
  }, [selectedApp?.id, selectedApp?.status, outlets]);

  const counts = useMemo(() => {
    return {
      total: internalStaffApplications.length,
      pending: internalStaffApplications.filter((a) => a.status === 'pending_hr_approval').length,
      approved: internalStaffApplications.filter((a) => a.status === 'approved').length,
      rejected: internalStaffApplications.filter((a) => a.status === 'rejected').length,
    };
  }, [internalStaffApplications]);

  const nextEmployeeIdPreview = useMemo(
    () => getNextAutoEmployeeId(),
    [getNextAutoEmployeeId]
  );

  const handleRoleChange = (role: Role) => {
    setAssignRole(role);
    const meta = INTERNAL_OPERATIONAL_ROLE_OPTIONS.find((r) => r.role === role);
    if (meta) {
      setAssignModules(meta.defaultModules);
    }
  };

  const toggleModule = (modId: string) => {
    setAssignModules((prev) =>
      prev.includes(modId) ? prev.filter((m) => m !== modId) : [...prev, modId]
    );
  };

  const handleApprove = () => {
    if (!selectedApp) return;
    if (!canReview) {
      setBanner({
        type: 'error',
        text: 'Only HR Manager or Super Admin can approve internal staff registrations.',
      });
      return;
    }
    if (!assignStoreId) {
      setBanner({ type: 'error', text: 'Please select an assigned Store before approving.' });
      return;
    }
    if (assignModules.length === 0) {
      setBanner({ type: 'error', text: 'Please assign at least one access module.' });
      return;
    }

    const roleLabel =
      INTERNAL_OPERATIONAL_ROLE_OPTIONS.find((r) => r.role === assignRole)?.label || assignRole;
    const storeName =
      outlets.find((o) => o.id === assignStoreId)?.name ||
      (assignStoreId === 'ALL_STORES' ? 'All Stores / Central HQ' : assignStoreId);

    void confirmAction({
      action: `approve ${selectedApp.fullName} (${selectedApp.applicationRef}) and auto-assign Employee ID ${nextEmployeeIdPreview}`,
      module: 'employee_hr',
      targetId: selectedApp.applicationRef,
      acknowledgementText: `I consent and acknowledge approving ${selectedApp.fullName} with auto-assigned Employee ID ${nextEmployeeIdPreview}, Store "${storeName}", Role "${roleLabel}", and activating their operational login.`,
      onConfirm: () => {
        const res = approveInternalStaffApplication(selectedApp.id, {
          storeId: assignStoreId,
          role: assignRole,
          accessModules: assignModules,
          remarks: reviewRemarks,
        });
        setBanner({ type: res.success ? 'success' : 'error', text: res.message });
        return res;
      },
    });
  };

  const handleReject = () => {
    if (!selectedApp) return;
    if (!canReview) {
      setBanner({
        type: 'error',
        text: 'Only HR Manager or Super Admin can reject internal staff registrations.',
      });
      return;
    }
    if (reviewRemarks.trim().length < 3) {
      setBanner({
        type: 'error',
        text: 'Please enter a rejection reason in HR Remarks before rejecting this application.',
      });
      return;
    }

    void confirmAction({
      action: `reject internal registration ${selectedApp.applicationRef} (${selectedApp.fullName})`,
      module: 'employee_hr',
      targetId: selectedApp.applicationRef,
      variant: 'danger',
      acknowledgementText: `I consent and acknowledge rejecting ${selectedApp.fullName}'s registration application. No operational login or Employee ID will be issued.`,
      onConfirm: () => {
        const res = rejectInternalStaffApplication(selectedApp.id, reviewRemarks.trim());
        setBanner({ type: res.success ? 'success' : 'error', text: res.message });
        return res;
      },
    });
  };

  const isDataUrlImage = (url: string) => url.startsWith('data:image/');

  return (
    <div className="space-y-4">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Total Submissions', value: counts.total, cls: 'text-slate-900' },
          { label: 'Pending HR Approval', value: counts.pending, cls: 'text-amber-700' },
          { label: 'Approved & Active', value: counts.approved, cls: 'text-emerald-700' },
          { label: 'Rejected', value: counts.rejected, cls: 'text-rose-700' },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs"
          >
            <div className="text-[11px] font-semibold text-slate-500">{kpi.label}</div>
            <div className={`text-xl font-extrabold tabular-nums mt-0.5 ${kpi.cls}`}>
              {kpi.value}
            </div>
          </div>
        ))}
      </div>

      {banner && (
        <div
          className={`p-3 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 ${
            banner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <span>{banner.text}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Split View */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left List */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide">
              Registration Queue
            </h3>
            <button
              type="button"
              onClick={() => setActiveModal('operational_register')}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 hover:text-emerald-900 cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Open Form</span>
            </button>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search ref, name, email, mobile, ID..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'pending_hr_approval', label: 'Pending' },
                { id: 'approved', label: 'Approved' },
                { id: 'rejected', label: 'Rejected' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setStatusFilter(f.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                  statusFilter === f.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="space-y-2 max-h-[580px] overflow-y-auto pr-1">
            {filteredApplications.map((app) => {
              const selected = app.id === selectedId;
              return (
                <button
                  key={app.id}
                  type="button"
                  onClick={() => setSelectedId(app.id)}
                  className={`w-full text-left p-3 rounded-xl border transition cursor-pointer ${
                    selected
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-900 border-slate-200 hover:border-slate-400'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">{app.fullName}</div>
                      <div
                        className={`text-[11px] font-mono ${
                          selected ? 'text-slate-300' : 'text-slate-500'
                        }`}
                      >
                        {app.assignedEmployeeId || app.applicationRef}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                        app.status === 'approved'
                          ? 'bg-emerald-100 text-emerald-800'
                          : app.status === 'rejected'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {app.status === 'pending_hr_approval'
                        ? 'Pending'
                        : app.status === 'approved'
                        ? 'Approved'
                        : 'Rejected'}
                    </span>
                  </div>
                  <div
                    className={`mt-1.5 text-[11px] flex items-center justify-between gap-2 ${
                      selected ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    <span className="truncate">{app.email}</span>
                    <span className="shrink-0">{app.pincode}</span>
                  </div>
                </button>
              );
            })}

            {filteredApplications.length === 0 && (
              <div className="py-10 px-4 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl space-y-2">
                <p>No internal registration submissions found.</p>
                <button
                  type="button"
                  onClick={() => setActiveModal('operational_register')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-[11px] font-bold cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Open Registration Form</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right Detail & HR Action Panel */}
        <div className="lg:col-span-8">
          {!selectedApp ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-xs text-slate-500 space-y-3">
              <UserCheck className="w-8 h-8 text-slate-300 mx-auto" />
              <p>
                Select an internal registration application to review KYC details, auto-assign Employee ID, store, role, and access — or reject it.
              </p>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-5">
              {/* Top Applicant Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-base font-extrabold text-slate-900">
                      {selectedApp.fullName}
                    </h3>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md border text-[11px] font-bold ${
                        selectedApp.status === 'approved'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : selectedApp.status === 'rejected'
                          ? 'bg-rose-50 text-rose-800 border-rose-200'
                          : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}
                    >
                      {selectedApp.status === 'approved' ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : selectedApp.status === 'rejected' ? (
                        <XCircle className="w-3.5 h-3.5" />
                      ) : (
                        <Clock className="w-3.5 h-3.5" />
                      )}
                      {selectedApp.status === 'pending_hr_approval'
                        ? 'Waiting for HR Approval'
                        : selectedApp.status === 'approved'
                        ? 'Approved'
                        : 'Rejected'}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="font-mono font-semibold text-slate-700">
                      Ref: {selectedApp.applicationRef}
                    </span>
                    <span>
                      Submitted: {new Date(selectedApp.createdAt).toLocaleString()}
                    </span>
                  </div>
                </div>

                {selectedApp.assignedEmployeeId && (
                  <div className="px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-right shrink-0">
                    <div className="text-[10px] font-bold text-emerald-700 uppercase">
                      Assigned Employee ID
                    </div>
                    <div className="text-sm font-mono font-extrabold text-emerald-900">
                      {selectedApp.assignedEmployeeId}
                    </div>
                  </div>
                )}
              </div>

              {/* Submitted Details Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="font-bold text-slate-900 flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-slate-700" />
                    <span>Contact &amp; Verification</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Primary Email:</span>{' '}
                    <span className="font-mono font-semibold text-slate-900">
                      {selectedApp.email}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-500">Verified Mobile:</span>
                    <span className="font-mono font-semibold text-slate-900">
                      {selectedApp.mobileNumber}
                    </span>
                    {selectedApp.mobileVerified && (
                      <span className="text-[10px] font-bold text-emerald-700">
                        (OTP Verified)
                      </span>
                    )}
                  </div>
                  <div>
                    <span className="text-slate-500">Confirm / Alt Mobile:</span>{' '}
                    <span className="font-mono text-slate-900">
                      {selectedApp.confirmMobileNumber}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500">Alternate Email:</span>{' '}
                    <span className="font-mono text-slate-900">
                      {selectedApp.alternateEmail || '—'}
                    </span>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="font-bold text-slate-900 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-slate-700" />
                    <span>Address &amp; Personal Profile</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Address:</span>{' '}
                    <span className="text-slate-900">
                      {selectedApp.addressLine}, {selectedApp.city}, {selectedApp.state} -{' '}
                      <strong className="font-mono">{selectedApp.pincode}</strong>
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-1">
                    <div>
                      <span className="text-slate-500 block text-[10px] uppercase">Gender</span>
                      <span className="font-semibold capitalize text-slate-900">
                        {selectedApp.gender.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block text-[10px] uppercase">DOB</span>
                      <span className="font-semibold font-mono text-slate-900">
                        {selectedApp.dateOfBirth}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block text-[10px] uppercase">Marital</span>
                      <span className="font-semibold capitalize text-slate-900">
                        {selectedApp.maritalStatus}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="md:col-span-2 p-4 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <div className="font-bold text-slate-900 flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-slate-700" />
                      <span>Aadhaar Card Details</span>
                    </div>
                    <div className="font-mono font-bold text-slate-900 text-sm">
                      {selectedApp.aadhaarNumber.replace(/(\d{4})(\d{4})(\d{4})/, '$1 $2 $3')}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Masked view: {maskAadhaar(selectedApp.aadhaarNumber)}
                    </div>
                    {selectedApp.aadhaarDocDataUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setDocPreview({
                            title: `Aadhaar — ${selectedApp.fullName}`,
                            dataUrl: selectedApp.aadhaarDocDataUrl!,
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-[11px] font-semibold text-slate-800 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View {selectedApp.aadhaarDocName || 'Aadhaar Copy'}</span>
                      </button>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <div className="font-bold text-slate-900 flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-slate-700" />
                      <span>PAN Card Details</span>
                    </div>
                    <div className="font-mono font-bold text-slate-900 text-sm">
                      {selectedApp.panNumber}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Masked view: {maskPan(selectedApp.panNumber)}
                    </div>
                    {selectedApp.panDocDataUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setDocPreview({
                            title: `PAN — ${selectedApp.fullName}`,
                            dataUrl: selectedApp.panDocDataUrl!,
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-[11px] font-semibold text-slate-800 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View {selectedApp.panDocName || 'PAN Copy'}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* HR Review & Decision Block */}
              {selectedApp.status === 'pending_hr_approval' ? (
                <div className="p-4 sm:p-5 rounded-2xl border-2 border-slate-200 bg-slate-50/60 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-emerald-700" />
                      <h4 className="text-sm font-bold text-slate-900">
                        HR Review, Approve &amp; Assign Access
                      </h4>
                    </div>
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] font-mono font-bold text-emerald-800">
                      <BadgeCheck className="w-3.5 h-3.5" />
                      <span>Auto ID: {nextEmployeeIdPreview}</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="font-bold text-slate-700 block mb-1 flex items-center gap-1">
                        <Building2 className="w-3.5 h-3.5" />
                        <span>Assign Store *</span>
                      </label>
                      <select
                        value={assignStoreId}
                        onChange={(e) => setAssignStoreId(e.target.value)}
                        className="w-full px-3 py-2.5 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
                      >
                        <option value="ALL_STORES">All Stores / Central HQ</option>
                        {outlets.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.name} ({o.city})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="font-bold text-slate-700 block mb-1 flex items-center gap-1">
                        <Phone className="w-3.5 h-3.5 hidden" />
                        <span>Assign Operational Role *</span>
                      </label>
                      <select
                        value={assignRole}
                        onChange={(e) => handleRoleChange(e.target.value as Role)}
                        className="w-full px-3 py-2.5 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
                      >
                        {INTERNAL_OPERATIONAL_ROLE_OPTIONS.map((r) => (
                          <option key={r.role} value={r.role}>
                            {r.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="text-xs font-bold text-slate-700">
                      Assign Module Access *
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {INTERNAL_ACCESS_MODULES.map((mod) => {
                        const checked = assignModules.includes(mod.id);
                        return (
                          <label
                            key={mod.id}
                            className={`flex items-start gap-2 p-2.5 rounded-xl border text-xs cursor-pointer transition ${
                              checked
                                ? 'bg-emerald-50 border-emerald-300 text-slate-900'
                                : 'bg-white border-slate-200 text-slate-600'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleModule(mod.id)}
                              className="mt-0.5 w-4 h-4 accent-emerald-600 shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="font-bold leading-tight">{mod.label}</div>
                              <div className="text-[10px] text-slate-500 mt-0.5">
                                {mod.description}
                              </div>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">
                      HR Remarks (Mandatory for Rejection)
                    </label>
                    <textarea
                      rows={2}
                      value={reviewRemarks}
                      onChange={(e) => setReviewRemarks(e.target.value)}
                      placeholder="Enter verification note or rejection reason..."
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900 resize-none"
                    />
                  </div>

                  {!canReview && (
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 font-medium">
                      Only HR Manager or Super Admin can approve or reject applications.
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-200">
                    <button
                      type="button"
                      disabled={!canReview}
                      onClick={handleReject}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:bg-slate-300 text-white text-xs font-bold cursor-pointer"
                    >
                      <XCircle className="w-4 h-4" />
                      <span>Reject Application</span>
                    </button>
                    <button
                      type="button"
                      disabled={!canReview}
                      onClick={handleApprove}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white text-xs font-bold shadow-xs cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Approve &amp; Auto-Assign ID</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  className={`p-4 rounded-xl border text-xs space-y-2 ${
                    selectedApp.status === 'approved'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                      : 'bg-rose-50 border-rose-200 text-rose-950'
                  }`}
                >
                  <div className="font-bold flex items-center gap-1.5 text-sm">
                    {selectedApp.status === 'approved' ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                        <span>Approved &amp; Login Activated</span>
                      </>
                    ) : (
                      <>
                        <XCircle className="w-4 h-4 text-rose-700" />
                        <span>Application Rejected (No Access Issued)</span>
                      </>
                    )}
                  </div>
                  {selectedApp.status === 'approved' && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                      <div>
                        <span className="text-emerald-700/80 block text-[10px] uppercase font-bold">
                          Employee ID
                        </span>
                        <span className="font-mono font-extrabold">
                          {selectedApp.assignedEmployeeId}
                        </span>
                      </div>
                      <div>
                        <span className="text-emerald-700/80 block text-[10px] uppercase font-bold">
                          Assigned Store
                        </span>
                        <span className="font-semibold">{selectedApp.assignedStoreName}</span>
                      </div>
                      <div>
                        <span className="text-emerald-700/80 block text-[10px] uppercase font-bold">
                          Assigned Role
                        </span>
                        <span className="font-semibold capitalize">
                          {(selectedApp.assignedRole || '').replace(/_/g, ' ')}
                        </span>
                      </div>
                    </div>
                  )}
                  {selectedApp.assignedAccessModules && selectedApp.assignedAccessModules.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {selectedApp.assignedAccessModules.map((modId) => {
                        const mod = INTERNAL_ACCESS_MODULES.find((m) => m.id === modId);
                        return (
                          <span
                            key={modId}
                            className="px-2 py-0.5 rounded bg-white border border-emerald-200 text-[11px] font-semibold text-emerald-800"
                          >
                            {mod?.label || modId}
                          </span>
                        );
                      })}
                    </div>
                  )}
                  <div className="text-[11px] pt-1 opacity-85">
                    Reviewed by <strong>{selectedApp.reviewedBy || 'HR'}</strong> on{' '}
                    {selectedApp.reviewedAt
                      ? new Date(selectedApp.reviewedAt).toLocaleString()
                      : '—'}
                    {selectedApp.reviewRemarks ? ` · Remarks: ${selectedApp.reviewRemarks}` : ''}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Document Preview Modal */}
      {docPreview && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between gap-2">
              <div className="text-xs font-bold truncate">{docPreview.title}</div>
              <button
                type="button"
                onClick={() => setDocPreview(null)}
                className="p-1.5 rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-slate-100 max-h-[75vh] overflow-auto flex items-center justify-center">
              {isDataUrlImage(docPreview.dataUrl) ? (
                <img
                  src={docPreview.dataUrl}
                  alt={docPreview.title}
                  className="max-h-[65vh] rounded-lg border border-slate-200"
                />
              ) : (
                <iframe
                  title={docPreview.title}
                  src={docPreview.dataUrl}
                  className="w-full h-[65vh] bg-white rounded-lg border border-slate-200"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
