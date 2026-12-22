import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  UserCheck,
  ArrowLeftRight,
  FileCheck2,
  Landmark,
  Search,
  RefreshCw,
  ShieldCheck,
  ShieldAlert,
  Eye,
  CheckCircle2,
  XCircle,
  Clock,
  Lock,
  Building2,
  History,
  UserPlus,
  X,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { useActionConfirmation } from '../../context/ActionConfirmationContext';
import {
  approveOrRejectEmployeeApi,
  fetchEmployeeProfileFullApi,
  fetchEmployeeRolesRegistryApi,
  fetchEmployeeTransferRequestsApi,
  fetchSignedDocumentUrlApi,
  initiateEmployeeTransferApi,
  reviewEmployeeTransferApi,
  searchOperationalEmployeesApi,
  verifyEmployeeBankDetailApi,
  verifyEmployeeKycDocumentApi,
  type RoleRegistryOption,
} from '../../services/employeeOnboardingApi';
import type {
  EmployeeAccountApprovalStatus,
  EmployeeProfileFullResponse,
  EmployeeTransferRequestRecord,
  EmploymentType,
  OperationalEmployeeRecord,
  TransferChangeType,
} from '../../types/employeeOnboarding';
import { InternalRegistrationsReviewPanel } from '../hr/InternalRegistrationsReviewPanel';

type HubTab = 'internal_registrations' | 'applications' | 'transfers' | 'profile' | 'bank_payout';

const TRANSFER_CHANGE_OPTIONS: Array<{ value: TransferChangeType; label: string }> = [
  { value: 'change_working_role', label: '1. Change Working Role' },
  { value: 'change_department', label: '2. Change Department' },
  { value: 'change_designation', label: '3. Change Designation' },
  { value: 'change_city', label: '4. Change Working City' },
  { value: 'change_zone', label: '5. Change Working Zone' },
  { value: 'transfer_store_warehouse', label: '6. Transfer Store / Warehouse' },
  { value: 'change_reporting_manager', label: '7. Change Reporting Manager' },
  { value: 'add_additional_role', label: '8. Add Additional Role' },
  { value: 'remove_existing_role', label: '9. Remove Existing Role' },
  { value: 'add_additional_store_access', label: '10. Add Additional Store Access' },
  { value: 'remove_store_access', label: '11. Remove Store Access' },
  { value: 'change_employment_status', label: '12. Change Employment Status' },
];

const STATUS_BADGE_MAP: Record<string, string> = {
  approved: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  verified: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  applied: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  pending_hr_approval: 'bg-amber-50 text-amber-800 border-amber-200',
  pending_verification: 'bg-amber-50 text-amber-800 border-amber-200',
  pending_approval: 'bg-amber-50 text-amber-800 border-amber-200',
  pending: 'bg-amber-50 text-amber-800 border-amber-200',
  approved_scheduled: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  resubmission_required: 'bg-orange-50 text-orange-800 border-orange-200',
  rejected: 'bg-rose-50 text-rose-800 border-rose-200',
  verification_failed: 'bg-rose-50 text-rose-800 border-rose-200',
  suspended: 'bg-rose-50 text-rose-800 border-rose-200',
  inactive: 'bg-slate-100 text-slate-700 border-slate-200',
  not_submitted: 'bg-slate-100 text-slate-700 border-slate-200',
};

function StatusBadge({ value }: { value: string }) {
  const cls = STATUS_BADGE_MAP[value] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-semibold capitalize ${cls}`}>
      {String(value || '').replace(/_/g, ' ')}
    </span>
  );
}

export const HrEmployeeOnboardingTransferHub: React.FC = () => {
  const { outlets, internalStaffApplications, setActiveModal } = useStore();
  const { confirmAction } = useActionConfirmation();

  const [activeTab, setActiveTab] = useState<HubTab>('internal_registrations');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Employee list & search
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [employees, setEmployees] = useState<OperationalEmployeeRecord[]>([]);
  const [rolesRegistry, setRolesRegistry] = useState<RoleRegistryOption[]>([]);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string | null>(null);
  const [selectedProfile, setSelectedProfile] = useState<EmployeeProfileFullResponse | null>(null);

  // HR Approval Form (Sections E–H)
  const [assignEmployeeCode, setAssignEmployeeCode] = useState('');
  const [assignDepartment, setAssignDepartment] = useState('Store Operations');
  const [assignDesignation, setAssignDesignation] = useState('');
  const [assignRoleId, setAssignRoleId] = useState('store_staff');
  const [assignAdditionalRoles, setAssignAdditionalRoles] = useState<string[]>([]);
  const [assignCity, setAssignCity] = useState('');
  const [assignZone, setAssignZone] = useState('');
  const [assignStoreIds, setAssignStoreIds] = useState<string[]>([]);
  const [assignWarehouseIds, setAssignWarehouseIds] = useState<string[]>([]);
  const [assignEmploymentType, setAssignEmploymentType] = useState<EmploymentType>('permanent');
  const [assignReportingManager, setAssignReportingManager] = useState('');
  const [approvalRemarks, setApprovalRemarks] = useState('');

  // KYC & Bank verification remarks
  const [docRemarks, setDocRemarks] = useState<Record<string, string>>({});
  const [bankRemarks, setBankRemarks] = useState<Record<string, string>>({});

  // Signed Private Document Preview Modal
  const [signedPreview, setSignedPreview] = useState<{
    fileName: string;
    mimeType: string;
    signedUrl: string;
    expiresAt: string;
  } | null>(null);

  // Two-Step Transfer State
  const [transferRequests, setTransferRequests] = useState<EmployeeTransferRequestRecord[]>([]);
  const [transferFilter, setTransferFilter] = useState('all');
  const [transferChangeTypes, setTransferChangeTypes] = useState<TransferChangeType[]>(['transfer_store_warehouse']);
  const [proposedRoleId, setProposedRoleId] = useState('');
  const [proposedAdditionalRoles, setProposedAdditionalRoles] = useState<string[]>([]);
  const [proposedDepartment, setProposedDepartment] = useState('');
  const [proposedDesignation, setProposedDesignation] = useState('');
  const [proposedCity, setProposedCity] = useState('');
  const [proposedZone, setProposedZone] = useState('');
  const [proposedStoreIds, setProposedStoreIds] = useState<string[]>([]);
  const [proposedWarehouseIds, setProposedWarehouseIds] = useState<string[]>([]);
  const [proposedReportingManager, setProposedReportingManager] = useState('');
  const [proposedAccountStatus, setProposedAccountStatus] = useState<EmployeeAccountApprovalStatus>('approved');
  const [transferEffectiveDate, setTransferEffectiveDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [transferReason, setTransferReason] = useState('');
  const [reviewRemarks, setReviewRemarks] = useState<Record<string, string>>({});

  const availableStores = useMemo(() => {
    const base = outlets.map((o) => ({ id: o.id, name: o.name }));
    const defaults = [
      { id: 'STORE-MAIN-01', name: 'Main Dark Store (Nalasopara East)' },
      { id: 'STORE-NORTH-02', name: 'North Dark Store (Virar West)' },
      { id: 'STORE-SOUTH-03', name: 'South Express Hub (Vasai East)' },
    ];
    const map = new Map<string, string>();
    for (const s of [...defaults, ...base]) map.set(s.id, s.name);
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [outlets]);

  const loadDirectory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [empRes, roleRes, trfRes] = await Promise.all([
        searchOperationalEmployeesApi({ q: searchQuery.trim() || undefined, status: statusFilter }),
        fetchEmployeeRolesRegistryApi().catch(() => ({ ok: true, roles: [] })),
        fetchEmployeeTransferRequestsApi({ status: transferFilter }).catch(() => ({ ok: true, transferRequests: [] })),
      ]);
      setEmployees(empRes.employees || []);
      if (roleRes.roles?.length) setRolesRegistry(roleRes.roles);
      setTransferRequests(trfRes.transferRequests || []);
      if (!selectedEmployeeId && empRes.employees?.length) {
        setSelectedEmployeeId(empRes.employees[0].id);
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load HR onboarding & transfer directory.');
    } finally {
      setLoading(false);
    }
  }, [searchQuery, statusFilter, transferFilter, selectedEmployeeId]);

  const loadSelectedProfile = useCallback(async (empId: string) => {
    try {
      const res = await fetchEmployeeProfileFullApi(empId);
      setSelectedProfile(res.profile);
      const emp = res.profile.employee;
      setAssignEmployeeCode(emp.employeeCode || '');
      setAssignDepartment(emp.department || 'Store Operations');
      setAssignDesignation(emp.designation || '');
      setAssignRoleId(emp.officialRoleId || 'store_staff');
      setAssignAdditionalRoles(emp.additionalRoleIds || []);
      setAssignCity(emp.assignedCity || emp.requestedCity || '');
      setAssignZone(emp.assignedZone || emp.requestedZone || '');
      setAssignStoreIds(emp.assignedStoreIds?.length ? emp.assignedStoreIds : emp.preferredStoreId ? [emp.preferredStoreId] : []);
      setAssignWarehouseIds(emp.assignedWarehouseIds || []);
      setAssignEmploymentType(emp.employmentType || 'permanent');
      setAssignReportingManager(emp.reportingManagerName || '');

      // Pre-fill proposed transfer fields from current employee assignment
      setProposedRoleId(emp.officialRoleId || 'store_staff');
      setProposedAdditionalRoles(emp.additionalRoleIds || []);
      setProposedDepartment(emp.department || 'Store Operations');
      setProposedDesignation(emp.designation || '');
      setProposedCity(emp.assignedCity || emp.requestedCity || '');
      setProposedZone(emp.assignedZone || emp.requestedZone || '');
      setProposedStoreIds(emp.assignedStoreIds || []);
      setProposedWarehouseIds(emp.assignedWarehouseIds || []);
      setProposedReportingManager(emp.reportingManagerName || '');
      setProposedAccountStatus(emp.accountApprovalStatus);
    } catch (err: any) {
      setError(err?.message || 'Unable to load employee profile.');
    }
  }, []);

  useEffect(() => {
    void loadDirectory();
  }, [loadDirectory]);

  useEffect(() => {
    if (selectedEmployeeId) {
      void loadSelectedProfile(selectedEmployeeId);
    }
  }, [selectedEmployeeId, loadSelectedProfile]);

  const handleOpenSignedDocument = async (docId: string) => {
    setError(null);
    try {
      const res = await fetchSignedDocumentUrlApi(docId);
      setSignedPreview({
        fileName: res.document.fileName,
        mimeType: res.document.mimeType,
        signedUrl: res.signedUrl,
        expiresAt: res.expiresAt,
      });
    } catch (err: any) {
      setError(err?.message || 'Unauthorized to view private KYC document.');
    }
  };

  const handleVerifyDocument = async (docId: string, decision: 'verified' | 'rejected' | 'resubmission_required') => {
    const remarks = (docRemarks[docId] || '').trim();
    if (decision !== 'verified' && remarks.length < 3) {
      setError('Enter remarks explaining why the document is rejected or needs resubmission.');
      return;
    }
    await confirmAction({
      action: `${decision === 'verified' ? 'verify' : decision.replace(/_/g, ' ')} KYC document ${docId}`,
      module: 'employee_hr',
      targetId: docId,
      variant: decision === 'verified' ? 'default' : 'danger',
      onConfirm: async () => {
        await verifyEmployeeKycDocumentApi(docId, { decision, remarks });
        if (selectedEmployeeId) await loadSelectedProfile(selectedEmployeeId);
        await loadDirectory();
      },
    });
  };

  const handleVerifyBank = async (bankId: string, decision: 'verified' | 'rejected' | 'verification_failed') => {
    const remarks = (bankRemarks[bankId] || '').trim();
    if (decision !== 'verified' && remarks.length < 3) {
      setError('Enter verification remarks when rejecting employee bank details.');
      return;
    }
    await confirmAction({
      action: `${decision === 'verified' ? 'verify and enable payout for' : 'reject'} bank record ${bankId}`,
      module: 'finance_accounting',
      targetId: bankId,
      variant: decision === 'verified' ? 'default' : 'danger',
      onConfirm: async () => {
        await verifyEmployeeBankDetailApi(bankId, { decision, remarks });
        if (selectedEmployeeId) await loadSelectedProfile(selectedEmployeeId);
        await loadDirectory();
      },
    });
  };

  const handleApproveOrRejectAccount = async (decision: 'approved' | 'rejected' | 'suspended') => {
    if (!selectedProfile) return;
    const emp = selectedProfile.employee;
    if (decision !== 'approved' && approvalRemarks.trim().length < 3) {
      setError('Provide remarks when rejecting or suspending an employee application.');
      return;
    }
    await confirmAction({
      action:
        decision === 'approved'
          ? `approve employee ${emp.fullName} and assign official role ${assignRoleId}`
          : `${decision} employee account for ${emp.fullName}`,
      module: 'employee_hr',
      targetId: emp.id,
      variant: decision === 'approved' ? 'default' : 'danger',
      onConfirm: async () => {
        await approveOrRejectEmployeeApi(emp.id, {
          decision,
          employeeCode: assignEmployeeCode.trim() || undefined,
          department: assignDepartment.trim() || undefined,
          designation: assignDesignation.trim() || undefined,
          officialRoleId: decision === 'approved' ? assignRoleId : undefined,
          additionalRoleIds: decision === 'approved' ? assignAdditionalRoles : undefined,
          reportingManagerName: assignReportingManager.trim() || undefined,
          assignedCity: assignCity.trim() || undefined,
          assignedZone: assignZone.trim() || undefined,
          assignedStoreIds: assignStoreIds,
          assignedWarehouseIds: assignWarehouseIds,
          employmentType: assignEmploymentType,
          remarks: approvalRemarks.trim() || undefined,
        });
        setApprovalRemarks('');
        await loadSelectedProfile(emp.id);
        await loadDirectory();
      },
    });
  };

  const handleInitiateTransfer = async () => {
    if (!selectedProfile) return;
    const emp = selectedProfile.employee;
    if (transferChangeTypes.length === 0) {
      setError('Select at least one transfer or role modification option.');
      return;
    }
    if (transferReason.trim().length < 4) {
      setError('Transfer / role modification reason is mandatory.');
      return;
    }

    await confirmAction({
      action: `submit transfer request for ${emp.fullName} (pending second-step approval)`,
      module: 'employee_hr',
      targetId: emp.id,
      onConfirm: async () => {
        await initiateEmployeeTransferApi(emp.id, {
          changeTypes: transferChangeTypes,
          proposed: {
            officialRoleId: proposedRoleId,
            additionalRoleIds: proposedAdditionalRoles,
            department: proposedDepartment,
            designation: proposedDesignation,
            assignedCity: proposedCity,
            assignedZone: proposedZone,
            assignedStoreIds: proposedStoreIds,
            assignedWarehouseIds: proposedWarehouseIds,
            reportingManagerName: proposedReportingManager,
            accountApprovalStatus: proposedAccountStatus,
          },
          effectiveDate: transferEffectiveDate,
          reason: transferReason.trim(),
        });
        setTransferReason('');
        await loadSelectedProfile(emp.id);
        await loadDirectory();
      },
    });
  };

  const handleReviewTransfer = async (transfer: EmployeeTransferRequestRecord, decision: 'approve' | 'reject') => {
    await confirmAction({
      action: `${decision} transfer ${transfer.requestCode} for ${transfer.employeeName}`,
      module: 'employee_hr',
      targetId: transfer.id,
      variant: decision === 'approve' ? 'default' : 'danger',
      onConfirm: async () => {
        await reviewEmployeeTransferApi(transfer.id, {
          decision,
          remarks: (reviewRemarks[transfer.id] || '').trim() || undefined,
        });
        if (selectedEmployeeId) await loadSelectedProfile(selectedEmployeeId);
        await loadDirectory();
      },
    });
  };

  const toggleItem = <T extends string>(list: T[], value: T, setter: (next: T[]) => void) => {
    if (list.includes(value)) setter(list.filter((i) => i !== value));
    else setter([...list, value]);
  };

  const pendingInternalRegCount = internalStaffApplications.filter(
    (a) => a.status === 'pending_hr_approval'
  ).length;
  const pendingApprovalsCount = employees.filter((e) => e.accountApprovalStatus === 'pending_hr_approval').length;
  const pendingTransfersCount = transferRequests.filter((t) => t.approvalStatus === 'pending_approval').length;

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">HR Onboarding, KYC, Bank &amp; Transfer Governance</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Official role assignment, private KYC document verification, restricted bank payout approvals, and two-step employee transfers
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveModal('operational_register')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Open Internal User Registration</span>
          </button>
          <button
            type="button"
            onClick={() => void loadDirectory()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Sub-Navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'internal_registrations' as HubTab, label: `Internal Registrations (${pendingInternalRegCount} pending)`, icon: UserPlus },
          { id: 'applications' as HubTab, label: `HR Approval (${pendingApprovalsCount} pending)`, icon: UserCheck },
          { id: 'transfers' as HubTab, label: `Role & Location Transfers (${pendingTransfersCount} pending)`, icon: ArrowLeftRight },
          { id: 'profile' as HubTab, label: 'Employee Profile & History', icon: History },
          { id: 'bank_payout' as HubTab, label: 'Restricted Bank & Payouts', icon: Landmark },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
              activeTab === id
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <Icon className="w-4 h-4" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center justify-between gap-2">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="text-rose-600 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {activeTab === 'internal_registrations' ? (
        <InternalRegistrationsReviewPanel />
      ) : (
      /* Search Bar & Directory Split Layout */
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Directory Rail */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Employee ID, Name, Mobile, Email..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {['all', 'pending_hr_approval', 'approved', 'rejected'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold capitalize cursor-pointer ${
                  statusFilter === st ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {st.replace(/_/g, ' ')}
              </button>
            ))}
          </div>

          <div className="space-y-2 max-h-[620px] overflow-y-auto pr-1">
            {employees.map((emp) => {
              const selected = emp.id === selectedEmployeeId;
              return (
                <button
                  key={emp.id}
                  type="button"
                  onClick={() => setSelectedEmployeeId(emp.id)}
                  className={`w-full text-left p-3 rounded-xl border transition cursor-pointer ${
                    selected
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-900 border-slate-200 hover:border-slate-400'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-xs truncate">{emp.fullName}</span>
                    <span className={`font-mono text-[10px] ${selected ? 'text-slate-300' : 'text-slate-500'}`}>
                      {emp.employeeCode || emp.id.slice(0, 12)}
                    </span>
                  </div>
                  <div className={`text-[11px] mt-0.5 truncate ${selected ? 'text-slate-300' : 'text-slate-500'}`}>
                    {emp.officialRoleId ? emp.officialRoleId.replace(/_/g, ' ') : 'No Role Assigned (Pending HR)'} · {emp.assignedCity || emp.requestedCity}
                  </div>
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    <StatusBadge value={emp.accountApprovalStatus} />
                    <StatusBadge value={emp.kycStatus} />
                    <StatusBadge value={emp.bankVerificationStatus} />
                  </div>
                </button>
              );
            })}
            {employees.length === 0 && (
              <div className="py-8 text-center text-xs text-slate-500">No employees match the current filter.</div>
            )}
          </div>
        </div>

        {/* Right Detail Workspace */}
        <div className="lg:col-span-8 space-y-4">
          {!selectedProfile ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-xs text-slate-500">
              Select an employee from the directory to review details, verify KYC/Bank records, assign roles, or initiate transfers.
            </div>
          ) : (
            <>
              {/* Independent 3-Workflow Status Banner */}
              <div className="bg-white border border-slate-200 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <div className="text-[10px] font-semibold text-slate-500 uppercase">Employee</div>
                  <div className="text-sm font-bold text-slate-900 truncate">{selectedProfile.employee.fullName}</div>
                  <div className="text-[11px] font-mono text-slate-500">{selectedProfile.employee.employeeCode || 'Unassigned ID'}</div>
                </div>
                <div>
                  <div className="text-[10px] font-semibold text-slate-500 uppercase">1. Account Approval</div>
                  <div className="mt-1"><StatusBadge value={selectedProfile.employee.accountApprovalStatus} /></div>
                  <div className="text-[10px] text-slate-500 mt-0.5">
                    Dashboard: {selectedProfile.employee.dashboardAccessEnabled ? 'Active' : 'Blocked'}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-semibold text-slate-500 uppercase">2. KYC Verification</div>
                  <div className="mt-1"><StatusBadge value={selectedProfile.employee.kycStatus} /></div>
                  <div className="text-[10px] text-slate-500 mt-0.5">
                    {selectedProfile.documents.length} private doc(s)
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-semibold text-slate-500 uppercase">3. Bank &amp; Payout</div>
                  <div className="mt-1"><StatusBadge value={selectedProfile.employee.bankVerificationStatus} /></div>
                  <div className="text-[10px] text-slate-500 mt-0.5">
                    Payout: {selectedProfile.employee.payoutEligible ? 'Eligible' : 'Blocked until verified'}
                  </div>
                </div>
              </div>

              {/* TAB 1: HR APPROVAL CONSOLE (SECTIONS A–H) */}
              {activeTab === 'applications' && (
                <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-5">
                  {/* Sections A & B: Personal & Employment Info */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
                      <div className="font-bold text-slate-900">A. Personal Information</div>
                      <div><span className="text-slate-500">Mobile:</span> {selectedProfile.employee.mobileNumber} {selectedProfile.employee.mobileVerified ? '(Verified)' : ''}</div>
                      <div><span className="text-slate-500">Email:</span> {selectedProfile.employee.email} {selectedProfile.employee.emailVerified ? '(Verified)' : ''}</div>
                      <div><span className="text-slate-500">Address:</span> {selectedProfile.employee.residentialAddress}</div>
                      <div><span className="text-slate-500">Aadhaar (Masked):</span> <span className="font-mono">{selectedProfile.employee.aadhaarMasked || '—'}</span></div>
                      <div><span className="text-slate-500">PAN (Masked):</span> <span className="font-mono">{selectedProfile.employee.panMasked || '—'}</span></div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
                      <div className="font-bold text-slate-900">B &amp; E. Employment &amp; Requested Location</div>
                      <div><span className="text-slate-500">Entity:</span> {selectedProfile.employee.companyEntity}</div>
                      <div><span className="text-slate-500">Requested City:</span> {selectedProfile.employee.requestedCity}</div>
                      <div><span className="text-slate-500">Requested Zone:</span> {selectedProfile.employee.requestedZone}</div>
                      <div><span className="text-slate-500">Preferred Store:</span> {selectedProfile.employee.preferredStoreId || 'Any'}</div>
                      <div><span className="text-slate-500">Type / Joining:</span> {selectedProfile.employee.employmentType} · {selectedProfile.employee.joiningDate || 'TBD'}</div>
                    </div>
                  </div>

                  {/* Section C: Private KYC Documents Verification */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide flex items-center gap-1.5">
                        <FileCheck2 className="w-4 h-4 text-slate-700" />
                        <span>C. Private KYC Document Verification</span>
                      </h3>
                      <span className="text-[11px] text-slate-500">Private vault · Signed short-lived viewing links</span>
                    </div>
                    {selectedProfile.documents.length === 0 ? (
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500">No KYC documents uploaded yet.</div>
                    ) : (
                      <div className="space-y-2">
                        {selectedProfile.documents.map((doc) => (
                          <div key={doc.id} className="p-3 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="space-y-0.5 text-xs min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-bold text-slate-900 capitalize">{doc.documentType.replace(/_/g, ' ')}</span>
                                <StatusBadge value={doc.verificationStatus} />
                              </div>
                              <div className="text-[11px] text-slate-500 truncate">
                                {doc.fileName} · {(doc.fileSizeBytes / 1024).toFixed(1)} KB · Uploaded {new Date(doc.uploadedAt).toLocaleString()}
                              </div>
                              {doc.rejectionReason && (
                                <div className="text-[11px] text-rose-700 font-medium">Reason: {doc.rejectionReason}</div>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => void handleOpenSignedDocument(doc.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>Secure View</span>
                              </button>
                              {selectedProfile.canApproveKyc && (
                                <>
                                  <input
                                    type="text"
                                    value={docRemarks[doc.id] || ''}
                                    onChange={(e) => setDocRemarks((p) => ({ ...p, [doc.id]: e.target.value }))}
                                    placeholder="Remarks / reason"
                                    className="w-36 px-2 py-1 text-xs border border-slate-300 rounded-lg"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => void handleVerifyDocument(doc.id, 'verified')}
                                    className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                                  >
                                    Verify
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleVerifyDocument(doc.id, 'resubmission_required')}
                                    className="px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer"
                                  >
                                    Resubmit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleVerifyDocument(doc.id, 'rejected')}
                                    className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
                                  >
                                    Reject
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Section D: Restricted Bank Details */}
                  <div className="space-y-2">
                    <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide flex items-center gap-1.5">
                      <Landmark className="w-4 h-4 text-slate-700" />
                      <span>D. Bank &amp; Payout Details (Restricted)</span>
                    </h3>
                    {!selectedProfile.canViewBankDetails ? (
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-center gap-2">
                        <Lock className="w-4 h-4 text-slate-500" />
                        <span>Bank details are hidden for your operational role. Finance or HR authorization is required.</span>
                      </div>
                    ) : selectedProfile.bankDetails.length === 0 ? (
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500">No bank payout record submitted.</div>
                    ) : (
                      <div className="space-y-2">
                        {selectedProfile.bankDetails.slice(0, 2).map((bank) => (
                          <div key={bank.id} className="p-3 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-slate-900">{bank.accountHolderName}</span>
                                <StatusBadge value={bank.verificationStatus} />
                              </div>
                              <div className="font-mono text-[11px] text-slate-600 mt-0.5">
                                {bank.accountNumberMasked} · IFSC {bank.ifscCode} · {bank.bankName} ({bank.branchName})
                              </div>
                            </div>
                            {selectedProfile.canApproveBank && (
                              <div className="flex flex-wrap items-center gap-2">
                                <input
                                  type="text"
                                  value={bankRemarks[bank.id] || ''}
                                  onChange={(e) => setBankRemarks((p) => ({ ...p, [bank.id]: e.target.value }))}
                                  placeholder="Verification remarks"
                                  className="w-36 px-2 py-1 text-xs border border-slate-300 rounded-lg"
                                />
                                <button
                                  type="button"
                                  onClick={() => void handleVerifyBank(bank.id, 'verified')}
                                  className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                                >
                                  Verify Bank
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleVerifyBank(bank.id, 'rejected')}
                                  className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
                                >
                                  Reject
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Sections F, G & H: Official Role Assignment & Final Approval */}
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-emerald-700" />
                        <span>F, G &amp; H. Official Role, Location Assignment &amp; Account Approval</span>
                      </h3>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Official Working Role *</label>
                        <select
                          value={assignRoleId}
                          onChange={(e) => setAssignRoleId(e.target.value)}
                          className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl"
                        >
                          {rolesRegistry.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.name} ({r.department}){r.isHighPrivilege ? ' ★' : ''}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Employee ID</label>
                        <input
                          type="text"
                          value={assignEmployeeCode}
                          onChange={(e) => setAssignEmployeeCode(e.target.value)}
                          placeholder="Auto-generated if blank"
                          className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-mono"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Department</label>
                        <input
                          type="text"
                          value={assignDepartment}
                          onChange={(e) => setAssignDepartment(e.target.value)}
                          className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Designation</label>
                        <input
                          type="text"
                          value={assignDesignation}
                          onChange={(e) => setAssignDesignation(e.target.value)}
                          placeholder="e.g., Senior Store Packer"
                          className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Assigned City</label>
                        <input
                          type="text"
                          value={assignCity}
                          onChange={(e) => setAssignCity(e.target.value)}
                          className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Assigned Zone</label>
                        <input
                          type="text"
                          value={assignZone}
                          onChange={(e) => setAssignZone(e.target.value)}
                          className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Assigned Stores / Dark Stores</label>
                        <div className="flex flex-wrap gap-1.5">
                          {availableStores.map((st) => {
                            const active = assignStoreIds.includes(st.id);
                            return (
                              <button
                                key={st.id}
                                type="button"
                                onClick={() => toggleItem(assignStoreIds, st.id, setAssignStoreIds)}
                                className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                                  active ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-700 border-slate-300'
                                }`}
                              >
                                {st.id}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Reporting Manager &amp; Employment Type</label>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={assignReportingManager}
                            onChange={(e) => setAssignReportingManager(e.target.value)}
                            placeholder="Reporting Manager Name"
                            className="flex-1 px-3 py-1.5 bg-white border border-slate-300 rounded-xl"
                          />
                          <select
                            value={assignEmploymentType}
                            onChange={(e) => setAssignEmploymentType(e.target.value as EmploymentType)}
                            className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-xl"
                          >
                            <option value="permanent">Permanent</option>
                            <option value="contract">Contract</option>
                            <option value="temporary">Temporary</option>
                          </select>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-2 border-t border-slate-200">
                      <input
                        type="text"
                        value={approvalRemarks}
                        onChange={(e) => setApprovalRemarks(e.target.value)}
                        placeholder="HR approval or rejection remarks..."
                        className="flex-1 px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl"
                      />
                      <button
                        type="button"
                        onClick={() => void handleApproveOrRejectAccount('approved')}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Approve &amp; Assign Role</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleApproveOrRejectAccount('rejected')}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                      >
                        <XCircle className="w-4 h-4" />
                        <span>Reject</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: TWO-STEP EMPLOYEE ROLE & LOCATION TRANSFERS */}
              {activeTab === 'transfers' && (
                <div className="space-y-4">
                  <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-slate-900">Step 1: Initiate Employee Role / Location Transfer</h3>
                      <span className="text-[11px] text-slate-500">Pending requests do not alter live permissions until approved</span>
                    </div>

                    {/* 12 Transfer Options */}
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">Select Modification / Transfer Options</label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-1.5">
                        {TRANSFER_CHANGE_OPTIONS.map((opt) => {
                          const checked = transferChangeTypes.includes(opt.value);
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => toggleItem(transferChangeTypes, opt.value, setTransferChangeTypes)}
                              className={`text-left px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                                checked ? 'bg-slate-900 text-white border-slate-900' : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Existing vs Proposed Side-by-Side */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                        <div className="font-bold text-slate-700 uppercase text-[11px]">Current Assignment</div>
                        <div>Role: <span className="font-semibold text-slate-900">{selectedProfile.employee.officialRoleId || 'None'}</span></div>
                        <div>Department: <span className="font-semibold text-slate-900">{selectedProfile.employee.department || '—'}</span></div>
                        <div>Designation: <span className="font-semibold text-slate-900">{selectedProfile.employee.designation || '—'}</span></div>
                        <div>City / Zone: <span className="font-semibold text-slate-900">{selectedProfile.employee.assignedCity || '—'} / {selectedProfile.employee.assignedZone || '—'}</span></div>
                        <div>Stores: <span className="font-mono font-semibold text-slate-900">{selectedProfile.employee.assignedStoreIds.join(', ') || 'None'}</span></div>
                        <div>Status: <StatusBadge value={selectedProfile.employee.accountApprovalStatus} /></div>
                      </div>

                      <div className="p-3.5 rounded-xl bg-indigo-50/50 border border-indigo-200 space-y-2.5">
                        <div className="font-bold text-indigo-900 uppercase text-[11px]">Proposed Assignment</div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700">Proposed Role</label>
                            <select
                              value={proposedRoleId}
                              onChange={(e) => setProposedRoleId(e.target.value)}
                              className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                            >
                              {rolesRegistry.map((r) => (
                                <option key={r.id} value={r.id}>
                                  {r.name}{r.isHighPrivilege ? ' ★' : ''}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700">Department</label>
                            <input
                              type="text"
                              value={proposedDepartment}
                              onChange={(e) => setProposedDepartment(e.target.value)}
                              className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                            />
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700">City</label>
                            <input
                              type="text"
                              value={proposedCity}
                              onChange={(e) => setProposedCity(e.target.value)}
                              className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700">Zone</label>
                            <input
                              type="text"
                              value={proposedZone}
                              onChange={(e) => setProposedZone(e.target.value)}
                              className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">Proposed Store Access</label>
                          <div className="flex flex-wrap gap-1.5">
                            {availableStores.map((st) => {
                              const active = proposedStoreIds.includes(st.id);
                              return (
                                <button
                                  key={st.id}
                                  type="button"
                                  onClick={() => toggleItem(proposedStoreIds, st.id, setProposedStoreIds)}
                                  className={`px-2 py-1 rounded-md border text-[11px] font-semibold cursor-pointer ${
                                    active ? 'bg-indigo-700 text-white border-indigo-700' : 'bg-white text-slate-700 border-slate-300'
                                  }`}
                                >
                                  {st.id}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700">Employment Status</label>
                            <select
                              value={proposedAccountStatus}
                              onChange={(e) => setProposedAccountStatus(e.target.value as EmployeeAccountApprovalStatus)}
                              className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                            >
                              <option value="approved">Active (Approved)</option>
                              <option value="suspended">Suspended</option>
                              <option value="inactive">Inactive</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700">Effective Date</label>
                            <input
                              type="date"
                              value={transferEffectiveDate}
                              onChange={(e) => setTransferEffectiveDate(e.target.value)}
                              className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={transferReason}
                        onChange={(e) => setTransferReason(e.target.value)}
                        placeholder="Mandatory transfer / promotion / reassignment reason..."
                        className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-xl"
                      />
                      <button
                        type="button"
                        onClick={() => void handleInitiateTransfer()}
                        className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                      >
                        Submit Transfer Request
                      </button>
                    </div>
                  </div>

                  {/* Step 2: Transfer Approval Queue */}
                  <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-slate-900">Step 2: Transfer Approval Queue</h3>
                      <div className="flex gap-1.5">
                        {['all', 'pending_approval', 'approved_scheduled', 'applied', 'rejected'].map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => setTransferFilter(st)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold capitalize cursor-pointer ${
                              transferFilter === st ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {st.replace(/_/g, ' ')}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      {transferRequests.map((trf) => (
                        <div key={trf.id} className="p-3.5 rounded-xl border border-slate-200 space-y-2 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-mono font-bold text-slate-900">{trf.requestCode}</span>
                              <span className="font-semibold text-slate-800">{trf.employeeName}</span>
                              <StatusBadge value={trf.approvalStatus} />
                              {trf.requiresHigherAuthority && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-50 text-rose-800 border border-rose-200 text-[10px] font-bold">
                                  <ShieldAlert className="w-3 h-3" /> Super Admin Required
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                              <Clock className="w-3 h-3" /> Effective: {trf.effectiveDate}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-600">
                            <span className="font-semibold">Changes:</span>{' '}
                            {trf.existingAssignment.officialRoleId} ({trf.existingAssignment.assignedStoreIds.join(', ') || '—'})
                            {' -> '}
                            <span className="font-bold text-slate-900">
                              {trf.proposedAssignment.officialRoleId} ({trf.proposedAssignment.assignedStoreIds.join(', ') || '—'})
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500">Reason: {trf.reason} · Initiated by {trf.initiatedBy}</div>
                          {trf.approvalStatus === 'pending_approval' && (
                            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                              <input
                                type="text"
                                value={reviewRemarks[trf.id] || ''}
                                onChange={(e) => setReviewRemarks((p) => ({ ...p, [trf.id]: e.target.value }))}
                                placeholder="Approver remarks..."
                                className="flex-1 min-w-[160px] px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                              />
                              <button
                                type="button"
                                onClick={() => void handleReviewTransfer(trf, 'approve')}
                                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                              >
                                Approve &amp; Apply
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleReviewTransfer(trf, 'reject')}
                                className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                              >
                                Reject
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                      {transferRequests.length === 0 && (
                        <div className="py-6 text-center text-xs text-slate-500">No transfer requests recorded yet.</div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: CENTRALIZED EMPLOYEE PROFILE & AUDIT TIMELINES */}
              {activeTab === 'profile' && (
                <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-5 text-xs">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                      <div className="font-bold text-slate-900 mb-1 flex items-center gap-1.5">
                        <Building2 className="w-4 h-4 text-slate-700" /> Official Placement
                      </div>
                      <div>Employee ID: <span className="font-mono font-semibold">{selectedProfile.employee.employeeCode || 'Pending'}</span></div>
                      <div>Official Role: <span className="font-semibold">{selectedProfile.employee.officialRoleId || 'Unassigned'}</span></div>
                      <div>Additional Roles: <span className="font-semibold">{selectedProfile.employee.additionalRoleIds.join(', ') || 'None'}</span></div>
                      <div>Department / Designation: {selectedProfile.employee.department || '—'} / {selectedProfile.employee.designation || '—'}</div>
                      <div>Stores: <span className="font-mono">{selectedProfile.employee.assignedStoreIds.join(', ') || 'None'}</span></div>
                      <div>Warehouses: <span className="font-mono">{selectedProfile.employee.assignedWarehouseIds.join(', ') || 'None'}</span></div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                      <div className="font-bold text-slate-900 mb-1">Role Change History ({selectedProfile.roleHistory.length})</div>
                      {selectedProfile.roleHistory.slice(0, 4).map((rh) => (
                        <div key={rh.id} className="py-1 border-b border-slate-200/70 last:border-0">
                          <span className="font-semibold">{rh.previousPrimaryRole || 'None'} -&gt; {rh.newPrimaryRole}</span>
                          <div className="text-[10px] text-slate-500">{rh.changeSource} · {new Date(rh.changedAt).toLocaleString()}</div>
                        </div>
                      ))}
                      {selectedProfile.roleHistory.length === 0 && <div className="text-slate-500">No role changes logged.</div>}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                      <div className="font-bold text-slate-900">Location &amp; Store Transfer History ({selectedProfile.locationHistory.length})</div>
                      {selectedProfile.locationHistory.slice(0, 5).map((lh) => (
                        <div key={lh.id} className="py-1 border-b border-slate-200/70 last:border-0">
                          <div className="font-semibold">
                            {(lh.previousStoreIds.join(', ') || 'None')} -&gt; {(lh.newStoreIds.join(', ') || 'None')}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {lh.newCity} ({lh.newZone}) · {new Date(lh.changedAt).toLocaleString()}
                          </div>
                        </div>
                      ))}
                      {selectedProfile.locationHistory.length === 0 && <div className="text-slate-500">No location changes logged.</div>}
                    </div>

                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                      <div className="font-bold text-slate-900">Approval &amp; Audit History ({selectedProfile.approvalHistory.length})</div>
                      {selectedProfile.approvalHistory.slice(0, 6).map((ah) => (
                        <div key={ah.id} className="py-1 border-b border-slate-200/70 last:border-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold capitalize">{ah.workflowType.replace(/_/g, ' ')}</span>
                            <StatusBadge value={ah.decision} />
                          </div>
                          <div className="text-[10px] text-slate-500">
                            By {ah.decidedBy} ({ah.decidedByRole}) · {new Date(ah.decidedAt).toLocaleString()}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 4: RESTRICTED BANK & PAYOUT MANAGEMENT */}
              {activeTab === 'bank_payout' && (
                <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 text-xs">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900">Restricted Bank &amp; Payout Verification</h3>
                    <span className={`px-2.5 py-1 rounded-lg font-bold ${selectedProfile.employee.payoutEligible ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'}`}>
                      Payout: {selectedProfile.employee.payoutEligible ? 'Eligible' : 'Blocked Pending Verification'}
                    </span>
                  </div>

                  {!selectedProfile.canViewBankDetails ? (
                    <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-semibold flex items-center gap-2">
                      <Lock className="w-4 h-4" />
                      <span>Access restricted. Operational managers cannot inspect employee bank account details.</span>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {selectedProfile.bankDetails.map((bank) => (
                        <div key={bank.id} className="p-4 rounded-xl border border-slate-200 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-slate-900">{bank.accountHolderName}</span>
                              <StatusBadge value={bank.verificationStatus} />
                              {bank.isActive && <span className="px-2 py-0.5 rounded bg-slate-900 text-white text-[10px] font-bold">Active</span>}
                              {bank.isChangeRequest && <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-bold">Change Request</span>}
                            </div>
                            <span className="font-mono text-slate-600">{bank.accountNumberMasked} · {bank.ifscCode}</span>
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {bank.bankName} ({bank.branchName}) · Submitted {new Date(bank.submittedAt).toLocaleString()}
                            {bank.verifiedBy ? ` · Reviewed by ${bank.verifiedBy}` : ''}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                            {bank.proofDocumentId && (
                              <button
                                type="button"
                                onClick={() => void handleOpenSignedDocument(bank.proofDocumentId!)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>View Bank Proof</span>
                              </button>
                            )}
                            {selectedProfile.canApproveBank && (
                              <>
                                <input
                                  type="text"
                                  value={bankRemarks[bank.id] || ''}
                                  onChange={(e) => setBankRemarks((p) => ({ ...p, [bank.id]: e.target.value }))}
                                  placeholder="Finance/HR verification remarks"
                                  className="flex-1 min-w-[160px] px-2.5 py-1.5 border border-slate-300 rounded-lg"
                                />
                                <button
                                  type="button"
                                  onClick={() => void handleVerifyBank(bank.id, 'verified')}
                                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                                >
                                  Verify &amp; Activate
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleVerifyBank(bank.id, 'rejected')}
                                  className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer"
                                >
                                  Reject
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      ))}
                      {selectedProfile.bankDetails.length === 0 && (
                        <div className="py-6 text-center text-slate-500">No bank payout details found for this employee.</div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
      )}

      {/* Secure Short-Lived Signed Document Preview Modal */}
      {signedPreview && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4">
          <div className="w-full max-w-3xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-bold truncate">{signedPreview.fileName}</div>
                <div className="text-[10px] text-slate-300">
                  Private signed session · Expires {new Date(signedPreview.expiresAt).toLocaleTimeString()}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSignedPreview(null)}
                className="p-1.5 rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-slate-100 max-h-[75vh] overflow-auto flex items-center justify-center">
              {signedPreview.mimeType.startsWith('image/') ? (
                <img src={signedPreview.signedUrl} alt={signedPreview.fileName} className="max-h-[68vh] rounded-lg border border-slate-200" />
              ) : (
                <iframe
                  title={signedPreview.fileName}
                  src={signedPreview.signedUrl}
                  className="w-full h-[68vh] bg-white rounded-lg border border-slate-200"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
