import React, { useState } from 'react';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Lock,
  PackageCheck,
  Paperclip,
  ShoppingCart,
} from 'lucide-react';
import {
  APPROVED_LAUNCH_STAGES,
  WORKFLOW_STAGES,
  type DarkStoreAuditEntry,
  type DarkStorePlan,
  type WorkflowAttachmentRef,
  type WorkflowStageId,
} from '../../../types/darkStoreExpansion';
import { getStageMeta, getStageTextTone } from './formatters';

interface StoreWorkflowApprovalTabProps {
  plan: DarkStorePlan;
  auditLogs: DarkStoreAuditEntry[];
  canEdit: boolean;
  canApprove: boolean;
  saving: boolean;
  onTransitionStage: (payload: {
    toStage: WorkflowStageId;
    department?: string;
    responsiblePerson?: string;
    remarks?: string;
    attachments?: WorkflowAttachmentRef[];
  }) => Promise<void>;
  onConvertToLiveStore: (details: {
    ownerName: string;
    ownerPhone: string;
    ownerEmail: string;
    managerPhone: string;
    gstin: string;
  }) => Promise<void>;
  onConvertAssetsToRegister: () => Promise<void>;
  onGenerateInitialPos: () => Promise<void>;
}

export const StoreWorkflowApprovalTab: React.FC<StoreWorkflowApprovalTabProps> = ({
  plan,
  auditLogs,
  canEdit,
  canApprove,
  saving,
  onTransitionStage,
  onConvertToLiveStore,
  onConvertAssetsToRegister,
  onGenerateInitialPos,
}) => {
  const currentStage = getStageMeta(plan.workflowStage);
  const nextDefault =
    WORKFLOW_STAGES.find((s) => s.order === currentStage.order + 1 && s.id !== 'live')?.id ||
    plan.workflowStage;

  const [toStage, setToStage] = useState<WorkflowStageId>(nextDefault);
  const [department, setDepartment] = useState(currentStage.department);
  const [responsiblePerson, setResponsiblePerson] = useState(plan.storeManagerName || '');
  const [remarks, setRemarks] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [attachments, setAttachments] = useState<WorkflowAttachmentRef[]>([]);

  // Live Outlet conversion form fields
  const [showConvertForm, setShowConvertForm] = useState(false);
  const [ownerName, setOwnerName] = useState(
    plan.businessModelType === 'COCO' ? 'Javed Electronics Retail Pvt Ltd' : ''
  );
  const [ownerPhone, setOwnerPhone] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [managerPhone, setManagerPhone] = useState('');
  const [gstin, setGstin] = useState('');

  const isEligibleForLiveConvert =
    canApprove &&
    !plan.convertedBranchId &&
    ['approved', 'store_setup_in_progress', 'ready_to_launch'].includes(plan.workflowStage);

  const isApprovedOrLive = APPROVED_LAUNCH_STAGES.includes(plan.workflowStage);
  const unconvertedAssetsCount = plan.fixedAssets.filter((a) => !a.isConvertedToRegister).length;
  const ungeneratedPoSkusCount = plan.inventoryItems.filter((i) => !i.poGeneratedId).length;

  const handleAddAttachment = () => {
    if (!attachmentName.trim()) return;
    setAttachments((prev) => [
      ...prev,
      {
        id: `att_${Date.now()}`,
        fileName: attachmentName.trim(),
        urlOrRef: attachmentUrl.trim() || attachmentName.trim(),
        uploadedAt: new Date().toISOString(),
      },
    ]);
    setAttachmentName('');
    setAttachmentUrl('');
  };

  const handleSubmitTransition = async () => {
    await onTransitionStage({
      toStage,
      department: department.trim() || undefined,
      responsiblePerson: responsiblePerson.trim() || undefined,
      remarks: remarks.trim() || undefined,
      attachments,
    });
    setRemarks('');
    setAttachments([]);
  };

  const handleLiveStoreSubmit = async () => {
    await onConvertToLiveStore({
      ownerName: ownerName.trim() || 'Javed Electronics Retail Pvt Ltd',
      ownerPhone: ownerPhone.trim(),
      ownerEmail: ownerEmail.trim(),
      managerPhone: managerPhone.trim(),
      gstin: gstin.trim(),
    });
    setShowConvertForm(false);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            15-Stage Store Approval Workflow & Post-Approval Launch Controls
          </h3>
          <p className="text-xs text-slate-500">
            Role-gated stage transitions, immutable approval trail, and safe conversion into a live Javed Electronics outlet without duplicates.
          </p>
        </div>
        <div className="text-xs">
          Current Stage:{' '}
          <span className={getStageTextTone(plan.workflowStage)}>
            {currentStage.order}. {currentStage.label}
          </span>
          {plan.isLocked && (
            <span className="ml-2 inline-flex items-center gap-1 text-[11px] text-amber-700 font-semibold">
              <Lock className="w-3 h-3" /> Locked (v{plan.versionNumber})
            </span>
          )}
        </div>
      </div>

      {/* 15-Stage Stepper Grid */}
      <div className="bg-white border border-slate-200 rounded-lg p-4">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
          {WORKFLOW_STAGES.map((stage) => {
            const isCurrent = stage.id === plan.workflowStage;
            const isPast =
              plan.workflowStage !== 'rejected' &&
              stage.id !== 'rejected' &&
              stage.order < currentStage.order;
            return (
              <div
                key={stage.id}
                className={`p-2.5 rounded-md border text-xs transition-colors ${
                  isCurrent
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : isPast
                      ? 'border-teal-200 bg-teal-50/50 text-teal-900'
                      : 'border-slate-200 bg-white text-slate-600'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] opacity-75">Stage {stage.order}</span>
                  {isPast && <CheckCircle2 className="w-3.5 h-3.5 text-teal-700" />}
                </div>
                <div className="font-semibold mt-0.5 leading-tight">{stage.label}</div>
                <div className={`text-[10px] mt-0.5 ${isCurrent ? 'text-slate-300' : 'text-slate-400'}`}>
                  {stage.department}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Post-Approval Execution Bar (Submit -> Admin Approval -> Convert to Warehouse) */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div>
            <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              Admin Approval &amp; Convert to Warehouse
            </h4>
            <p className="text-xs text-slate-500 mt-0.5">
              Once approved, the dark store plan converts into a Warehouse (WMS enabled, POS disabled). Manager &amp; manpower run operations, Inventory Manager handles stock, and HR manages staff salary.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canEdit &&
              ['draft', 'area_planning', 'asset_planning', 'investment_planning', 'inventory_planning', 'manpower_planning', 'financial_review'].includes(
                plan.workflowStage
              ) && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    void onTransitionStage({
                      toStage: 'management_approval',
                      department: 'Executive',
                      remarks: 'All planning sections completed; submitted for Admin approval to convert into Warehouse.',
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                >
                  <ClipboardCheck className="w-3.5 h-3.5" />
                  Submit for Admin Approval
                </button>
              )}

            {canApprove && plan.workflowStage === 'management_approval' && (
              <button
                type="button"
                disabled={saving}
                onClick={() =>
                  void onTransitionStage({
                    toStage: 'approved',
                    department: 'Executive',
                    remarks: 'Approved by Admin for conversion into a live Warehouse (WMS enabled, POS disabled).',
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 disabled:opacity-40 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Approve Plan for Warehouse
              </button>
            )}

            {plan.convertedBranchId ? (
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Warehouse Live: {plan.convertedBranchCode || plan.convertedBranchId}
              </div>
            ) : (
              <button
                type="button"
                disabled={!isEligibleForLiveConvert || saving}
                onClick={() => setShowConvertForm((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                title={
                  isEligibleForLiveConvert
                    ? 'Convert this approved dark store plan into a live Warehouse (WMS only, no POS)'
                    : 'Requires Admin Approval first'
                }
              >
                <Building2 className="w-3.5 h-3.5" />
                Convert Approved Plan to Warehouse
              </button>
            )}

            <button
              type="button"
              disabled={!isApprovedOrLive || !plan.convertedBranchId || unconvertedAssetsCount === 0 || !canEdit || saving}
              onClick={onConvertAssetsToRegister}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-md disabled:opacity-40 cursor-pointer"
            >
              <PackageCheck className="w-3.5 h-3.5 text-teal-700" />
              Register Assets ({unconvertedAssetsCount})
            </button>

            <button
              type="button"
              disabled={!isApprovedOrLive || ungeneratedPoSkusCount === 0 || !canEdit || saving}
              onClick={onGenerateInitialPos}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-md disabled:opacity-40 cursor-pointer"
            >
              <ShoppingCart className="w-3.5 h-3.5 text-teal-700" />
              Generate Initial PO ({ungeneratedPoSkusCount} SKUs)
            </button>
          </div>
        </div>

        {showConvertForm && isEligibleForLiveConvert && (
          <div className="border-t border-slate-200 pt-3 space-y-3">
            <div className="text-xs font-semibold text-slate-900">
              Confirm Warehouse Activation Details (Creates Live Warehouse in WMS — POS Disabled)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
              <input
                type="text"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="Legal Owner / Entity Name"
                className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-md"
              />
              <input
                type="text"
                value={ownerPhone}
                onChange={(e) => setOwnerPhone(e.target.value)}
                placeholder="Unique Owner Mobile (10-digit)"
                className="px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-md"
              />
              <input
                type="email"
                value={ownerEmail}
                onChange={(e) => setOwnerEmail(e.target.value)}
                placeholder="Unique Store Email"
                className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-md"
              />
              <input
                type="text"
                value={managerPhone}
                onChange={(e) => setManagerPhone(e.target.value)}
                placeholder="Unique Manager Mobile"
                className="px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-md"
              />
              <input
                type="text"
                value={gstin}
                onChange={(e) => setGstin(e.target.value.toUpperCase())}
                placeholder="GSTIN (Optional / Unique)"
                className="px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-md"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={handleLiveStoreSubmit}
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 disabled:opacity-50"
              >
                {saving ? 'Activating Live Store...' : 'Confirm & Activate Live Store'}
              </button>
              <button
                type="button"
                onClick={() => setShowConvertForm(false)}
                className="px-3 py-1.5 text-xs text-slate-600 hover:text-slate-900"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Stage Transition Form */}
        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
          <div className="flex items-center gap-1.5">
            <ClipboardCheck className="w-4 h-4 text-slate-700" />
            <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              Update Workflow Stage
            </h4>
          </div>

          {!canEdit ? (
            <div className="text-xs text-slate-500">
              Your current role has read-only access and cannot change workflow stages.
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-slate-600">Target Workflow Stage</span>
                  <select
                    value={toStage}
                    onChange={(e) => {
                      const next = e.target.value as WorkflowStageId;
                      setToStage(next);
                      const m = WORKFLOW_STAGES.find((s) => s.id === next);
                      if (m) setDepartment(m.department);
                    }}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                  >
                    {WORKFLOW_STAGES.filter((s) => s.id !== 'live').map((s) => {
                      const needsApprove = s.id === 'approved' || s.id === 'rejected';
                      return (
                        <option key={s.id} value={s.id} disabled={needsApprove && !canApprove}>
                          {s.order}. {s.label} {needsApprove ? '(Requires Approval Right)' : ''}
                        </option>
                      );
                    })}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-slate-600">Reviewing Department</span>
                  <input
                    type="text"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-slate-600">Responsible Owner / Approver</span>
                <input
                  type="text"
                  value={responsiblePerson}
                  onChange={(e) => setResponsiblePerson(e.target.value)}
                  placeholder="Name of accountable lead"
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-slate-600">Remarks / Decision Notes</span>
                <textarea
                  rows={2}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Document review checks, lease verification, negotiation notes, or approval conditions..."
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md"
                />
              </label>

              {/* Attachment references */}
              <div className="space-y-1.5">
                <span className="text-[11px] font-medium text-slate-600">Attach Document Reference (Optional)</span>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={attachmentName}
                    onChange={(e) => setAttachmentName(e.target.value)}
                    placeholder="e.g. Site_Lease_LOI.pdf"
                    className="flex-1 px-2.5 py-1.5 text-xs border border-slate-200 rounded-md"
                  />
                  <input
                    type="text"
                    value={attachmentUrl}
                    onChange={(e) => setAttachmentUrl(e.target.value)}
                    placeholder="Document Ref / Drive URL"
                    className="flex-1 px-2.5 py-1.5 text-xs border border-slate-200 rounded-md"
                  />
                  <button
                    type="button"
                    onClick={handleAddAttachment}
                    className="px-2.5 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 rounded-md"
                  >
                    <Paperclip className="w-3.5 h-3.5" />
                  </button>
                </div>
                {attachments.length > 0 && (
                  <div className="text-[11px] text-teal-700 space-y-0.5">
                    {attachments.map((att) => (
                      <div key={att.id}>• {att.fileName}</div>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                disabled={saving}
                onClick={handleSubmitTransition}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-50"
              >
                <ArrowRight className="w-3.5 h-3.5" />
                {saving ? 'Updating Stage...' : `Move Plan to ${getStageMeta(toStage).label}`}
              </button>
            </div>
          )}
        </div>

        {/* Immutable Workflow & Audit Trail */}
        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-slate-700" />
              <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                Immutable Approval & Audit History ({plan.workflowHistory.length})
              </h4>
            </div>
            <span className="text-[11px] text-slate-500">Audit Events: {auditLogs.length}</span>
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 text-xs">
            {plan.workflowHistory.map((h) => (
              <div key={h.id} className="py-2.5 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">
                    {getStageMeta(h.fromStage).label} → {getStageMeta(h.toStage).label}
                  </span>
                  <span className="text-[11px] font-mono text-slate-400">
                    {new Date(h.createdAt).toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="text-[11px] text-slate-600">
                  {h.department} · By <strong>{h.actorName}</strong> ({h.actorRole})
                  {h.responsiblePerson ? ` · Owner: ${h.responsiblePerson}` : ''}
                </div>
                {h.remarks && <div className="text-xs text-slate-800">{h.remarks}</div>}
                {h.attachments && h.attachments.length > 0 && (
                  <div className="text-[11px] text-teal-700">
                    Attachments: {h.attachments.map((a) => a.fileName).join(', ')}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
