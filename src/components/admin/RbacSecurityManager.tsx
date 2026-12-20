import React, { useMemo, useState } from 'react';
import {
  Shield,
  ShieldAlert,
  ShieldCheck,
  Users,
  KeyRound,
  Lock,
  Plus,
  Copy,
  CheckCircle2,
  XCircle,
  Clock,
  Download,
  Search,
  AlertTriangle,
  Activity,
  Building2,
  Eye,
  Trash2,
  Power,
  FileSpreadsheet,
  Smartphone,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { useActionConfirmation } from '../../context/ActionConfirmationContext';
import {
  ALL_PERMISSION_ACTIONS,
  PERMISSION_ACTION_META,
  PermissionAction,
  RbacDepartment,
  RbacModuleId,
  RbacRoleDefinition,
  RolePermissionMatrix,
} from '../../types/rbac';
import { RBAC_MODULES } from '../../utils/rbacEngine';
import { AccessDeniedView } from '../common/AccessDeniedView';
import { DeviceManagementManager } from './DeviceManagementManager';
import { OperationalConsentAuditLogPanel } from './OperationalConsentAuditLogPanel';

const ALL_DEPARTMENTS: { id: RbacDepartment; label: string }[] = [
  { id: 'executive', label: 'Executive / Admin' },
  { id: 'store', label: 'Store Operations' },
  { id: 'catalogue', label: 'Catalogue' },
  { id: 'warehouse', label: 'Warehouse / WMS' },
  { id: 'dispatch', label: 'Dispatch' },
  { id: 'finance', label: 'Finance & Accounts' },
  { id: 'marketing', label: 'Marketing' },
  { id: 'service', label: 'Service Store' },
  { id: 'vendor', label: 'Vendor / External' },
  { id: 'delivery', label: 'Delivery Fleet' },
  { id: 'hr', label: 'Human Resources' },
  { id: 'customer', label: 'Customer' },
];

type SubTab =
  | 'security_control'
  | 'roles'
  | 'matrix'
  | 'users_grants'
  | 'device_management'
  | 'action_consent_audit'
  | 'audit_logs';

export const RbacSecurityManager: React.FC = () => {
  const {
    accounts,
    outlets,
    wmsWarehouses,
    currentUser,
    currentRole,
    rbacRoles,
    rbacAuditLogs,
    securityHealthReport,
    checkPermission,
    logRbacAudit,
    createRbacRole,
    updateRbacRole,
    duplicateRbacRole,
    toggleRbacRoleActive,
    updateUserRbacAssignment,
    grantTemporaryPermission,
    revokeTemporaryPermission,
  } = useStore();
  const { confirmAction } = useActionConfirmation();

  const viewAccess = checkPermission('rbac_security', 'view');
  const canCreateRole = checkPermission('rbac_security', 'create').allowed;
  const canEditRole = checkPermission('rbac_security', 'edit').allowed;
  const canManageRbac = checkPermission('rbac_security', 'manage').allowed;
  const canAssignRbac = checkPermission('rbac_security', 'assign').allowed;

  const [activeSubTab, setActiveSubTab] = useState<SubTab>('security_control');
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Role lifecycle form states
  const [selectedRoleId, setSelectedRoleId] = useState<string>(rbacRoles[1]?.id || 'store_manager');
  const [roleSearch, setRoleSearch] = useState('');
  const [showCreateRoleForm, setShowCreateRoleForm] = useState(false);
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleDesc, setNewRoleDesc] = useState('');
  const [newRoleDept, setNewRoleDept] = useState<RbacDepartment>('store');
  const [newRoleAllowedDepts, setNewRoleAllowedDepts] = useState<RbacDepartment[]>(['store']);
  const [viewingRoleUsersId, setViewingRoleUsersId] = useState<string | null>(null);

  // User assignment & temporary grant states
  const [userSearch, setUserSearch] = useState('');
  const [selectedUserId, setSelectedUserId] = useState<string>(accounts[0]?.id || '');
  const [tempModule, setTempModule] = useState<RbacModuleId>('finance');
  const [tempActions, setTempActions] = useState<PermissionAction[]>(['view', 'export']);
  const [tempHours, setTempHours] = useState<number>(24);
  const [tempReason, setTempReason] = useState('');
  const [tempDeptOverride, setTempDeptOverride] = useState<RbacDepartment | ''>('');

  // Audit log filters
  const [auditSearch, setAuditSearch] = useState('');
  const [auditStatusFilter, setAuditStatusFilter] = useState<'all' | 'success' | 'denied'>('all');

  const showFeedback = (type: 'success' | 'error', text: string) => {
    setFeedbackBanner({ type, text });
  };

  const selectedRole: RbacRoleDefinition | undefined = useMemo(
    () => rbacRoles.find((r) => r.id === selectedRoleId) || rbacRoles[0],
    [rbacRoles, selectedRoleId]
  );

  const selectedUser = useMemo(
    () => accounts.find((a) => a.id === selectedUserId) || accounts[0],
    [accounts, selectedUserId]
  );

  const filteredRoles = useMemo(() => {
    const q = roleSearch.trim().toLowerCase();
    if (!q) return rbacRoles;
    return rbacRoles.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q) ||
        r.department.toLowerCase().includes(q)
    );
  }, [rbacRoles, roleSearch]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return accounts;
    return accounts.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q) ||
        (u.department || '').toLowerCase().includes(q)
    );
  }, [accounts, userSearch]);

  const filteredAuditLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return rbacAuditLogs.filter((log) => {
      if (auditStatusFilter !== 'all' && log.status !== auditStatusFilter) return false;
      if (!q) return true;
      return (
        log.userName.toLowerCase().includes(q) ||
        log.role.toLowerCase().includes(q) ||
        log.action.toLowerCase().includes(q) ||
        log.module.toLowerCase().includes(q) ||
        log.detail.toLowerCase().includes(q)
      );
    });
  }, [rbacAuditLogs, auditSearch, auditStatusFilter]);

  if (!viewAccess.allowed) {
    return (
      <AccessDeniedView
        title="RBAC & Security Center Restricted"
        reason={viewAccess.reason}
        requiredPermission="rbac_security.view"
        targetResource="Role & Access Management"
        userName={currentUser.name}
        userRole={currentRole}
      />
    );
  }

  const handleCreateRole = (e: React.FormEvent) => {
    e.preventDefault();
    void confirmAction({
      action: `create RBAC role "${newRoleName.trim() || 'New Role'}"`,
      module: 'rbac_security',
      targetId: newRoleName.trim() || 'new_role',
      onConfirm: () => {
        const res = createRbacRole({
          name: newRoleName,
          description: newRoleDesc,
          department: newRoleDept,
          allowedDepartments: newRoleAllowedDepts.length ? newRoleAllowedDepts : [newRoleDept],
          permissions: {},
        });
        showFeedback(res.success ? 'success' : 'error', res.message);
        if (res.success && res.role) {
          setSelectedRoleId(res.role.id);
          setNewRoleName('');
          setNewRoleDesc('');
          setShowCreateRoleForm(false);
        }
        return res;
      },
    });
  };

  const handleTogglePermission = (role: RbacRoleDefinition, moduleId: RbacModuleId, action: PermissionAction) => {
    if (!canEditRole) {
      showFeedback('error', 'You do not have rbac_security.edit permission.');
      return;
    }
    if (role.id === 'super_admin') {
      showFeedback('error', 'Super Admin master permissions are protected and cannot be modified.');
      return;
    }
    const existing = role.permissions[moduleId] || [];
    const isRemoving = existing.includes(action);
    const nextActions = isRemoving
      ? existing.filter((a) => a !== action)
      : [...existing, action];

    const updatedMatrix: RolePermissionMatrix = {
      ...role.permissions,
      [moduleId]: nextActions,
    };
    if (nextActions.length === 0) {
      delete updatedMatrix[moduleId];
    }
    void confirmAction({
      action: `${isRemoving ? 'revoke' : 'grant'} "${moduleId}.${action}" permission on role "${role.name}"`,
      module: 'rbac_security',
      targetId: role.id,
      variant: isRemoving ? 'danger' : 'default',
      onConfirm: () => {
        const res = updateRbacRole(role.id, { permissions: updatedMatrix });
        showFeedback(res.success ? 'success' : 'error', res.message);
        return res;
      },
    });
  };

  const handleExportRoleReportCsv = () => {
    const headers = ['Role ID', 'Role Name', 'Department', 'Status', 'Deprecated', 'Assigned Users', 'Granted Permissions'];
    const rows = rbacRoles.map((r) => {
      const assignedCount = accounts.filter(
        (a) => a.role === r.id || (a.additionalRoles || []).includes(r.id)
      ).length;
      const permSummary = Object.entries(r.permissions)
        .map(([mod, acts]) => `${mod}:[${(acts || []).join('|')}]`)
        .join('; ');
      return [
        r.id,
        `"${r.name.replace(/"/g, '""')}"`,
        r.department,
        r.isActive ? 'ACTIVE' : 'INACTIVE',
        r.isDeprecated ? 'YES' : 'NO',
        String(assignedCount),
        `"${permSummary.replace(/"/g, '""')}"`,
      ].join(',');
    });
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `rbac-role-permission-report-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);

    logRbacAudit({
      eventType: 'export_action',
      action: 'rbac.export_role_matrix_csv',
      module: 'rbac_security',
      status: 'success',
      detail: `Exported role-wise permission report (${rbacRoles.length} roles).`,
    });
    showFeedback('success', 'Role-wise permission CSV report downloaded and logged.');
  };

  const handleExportAuditLogsCsv = () => {
    const headers = ['Timestamp', 'User ID', 'User Name', 'Role', 'Event', 'Module', 'Action', 'Record Ref', 'Status', 'IP', 'Integrity Hash', 'Detail'];
    const rows = filteredAuditLogs.map((l) =>
      [
        l.timestamp,
        l.userId,
        `"${l.userName.replace(/"/g, '""')}"`,
        l.role,
        l.eventType,
        l.module,
        l.action,
        `"${(l.recordRef || '').replace(/"/g, '""')}"`,
        l.status,
        l.ipAddress,
        l.integrityHash,
        `"${l.detail.replace(/"/g, '""')}"`,
      ].join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `rbac-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);

    logRbacAudit({
      eventType: 'export_action',
      action: 'rbac.export_audit_logs_csv',
      module: 'rbac_security',
      status: 'success',
      detail: `Exported ${filteredAuditLogs.length} immutable audit log records.`,
    });
  };

  const healthColor =
    securityHealthReport.healthScore >= 85
      ? 'text-emerald-600 bg-emerald-50 border-emerald-200'
      : securityHealthReport.healthScore >= 70
      ? 'text-amber-700 bg-amber-50 border-amber-200'
      : 'text-rose-700 bg-rose-50 border-rose-200';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white text-slate-900 rounded-xl p-4 sm:p-5 border border-slate-200/90 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold tracking-tight text-slate-900">
            Role &amp; Access Control
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="px-3 py-2 rounded-lg bg-slate-50/80 border border-slate-200/80 text-xs font-medium text-slate-700 tabular-nums">
            Health Score:{' '}
            <span className="font-semibold text-[#0F7652]">
              {securityHealthReport.healthScore}/100 ({securityHealthReport.grade})
            </span>
          </div>
          <button
            type="button"
            onClick={handleExportRoleReportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium border border-slate-200 transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-slate-500" />
            Export Role Matrix CSV
          </button>
        </div>
      </div>

      {/* Inline Feedback Banner */}
      {feedbackBanner && (
        <div
          className={`rounded-xl px-4 py-3 text-sm font-medium flex items-center justify-between border ${
            feedbackBanner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedbackBanner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{feedbackBanner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            className="text-xs font-medium opacity-70 hover:opacity-100 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Sub-Navigation */}
      <div className="flex flex-wrap gap-1 border-b border-slate-200">
        {[
          { id: 'security_control', label: 'Security Control & Health', icon: Shield },
          { id: 'roles', label: `Roles Lifecycle (${rbacRoles.length})`, icon: KeyRound },
          { id: 'matrix', label: '12-Action Permission Matrix', icon: Lock },
          { id: 'users_grants', label: 'Users, Scopes & Temp Grants', icon: Users },
          { id: 'device_management', label: 'Device Management', icon: Smartphone },
          { id: 'action_consent_audit', label: 'Action Consent Audit', icon: ShieldCheck },
          { id: 'audit_logs', label: `Immutable Audit Logs (${rbacAuditLogs.length})`, icon: Activity },
        ].map((item) => {
          const Icon = item.icon;
          const active = activeSubTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveSubTab(item.id as SubTab)}
              className={`inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium border-b-2 -mb-px transition-colors cursor-pointer ${
                active
                  ? 'border-[#0F7652] text-[#0F7652]'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* ===================================================================== */}
      {/* TAB 1: SUPER ADMIN SECURITY CONTROL & REAL HEALTH SCORE               */}
      {/* ===================================================================== */}
      {activeSubTab === 'security_control' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className={`rounded-2xl border p-5 ${healthColor}`}>
              <p className="text-xs font-bold uppercase tracking-wider opacity-80">
                Real Security Health Score
              </p>
              <div className="flex items-baseline gap-2 mt-2">
                <span className="text-4xl font-black">{securityHealthReport.healthScore}</span>
                <span className="text-sm font-bold">/ 100 (Grade {securityHealthReport.grade})</span>
              </div>
              <p className="text-xs mt-1 opacity-85">
                Calculated live from RLS, API coverage, conflicts & denials
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <p className="text-xs font-bold uppercase text-slate-500">Registered Users</p>
              <p className="text-3xl font-black text-slate-900 mt-2">
                {securityHealthReport.totalUsers}
              </p>
              <p className="text-xs text-slate-600 mt-1">
                <span className="text-emerald-600 font-semibold">{securityHealthReport.activeUsers} active</span> •{' '}
                <span className="text-slate-500">{securityHealthReport.inactiveUsers} inactive</span> •{' '}
                <span className="text-amber-600 font-semibold">{securityHealthReport.pendingApprovalUsers} pending</span>
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <p className="text-xs font-bold uppercase text-slate-500">Roles & Granted Rules</p>
              <p className="text-3xl font-black text-slate-900 mt-2">
                {securityHealthReport.activeRoles}
                <span className="text-base font-semibold text-slate-400">
                  /{securityHealthReport.totalRoles}
                </span>
              </p>
              <p className="text-xs text-slate-600 mt-1">
                {securityHealthReport.totalPermissionsGranted} granular rules •{' '}
                {securityHealthReport.deprecatedRoles} legacy alias(es)
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <p className="text-xs font-bold uppercase text-slate-500">Unauthorized Attempts</p>
              <p className="text-3xl font-black text-rose-600 mt-2">
                {securityHealthReport.unauthorizedAttempts24h}
              </p>
              <p className="text-xs text-slate-600 mt-1">
                Last 24h ({securityHealthReport.totalUnauthorizedAttempts} total logged)
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* RLS & API Policy Status */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">
                  RLS Policy & Backend API Protection Status
                </h3>
                <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-md">
                  RLS {securityHealthReport.rlsPolicyCoveragePct}% • API {securityHealthReport.apiPolicyCoveragePct}%
                </span>
              </div>

              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {RBAC_MODULES.map((mod) => (
                  <div
                    key={mod.id}
                    className="flex items-center justify-between gap-2 text-xs p-2.5 rounded-xl bg-slate-50 border border-slate-200/70"
                  >
                    <div>
                      <p className="font-bold text-slate-900">{mod.name}</p>
                      <p className="text-[11px] text-slate-500">
                        Dept: <span className="font-semibold">{mod.department}</span> • Submodules:{' '}
                        {mod.submodules.slice(0, 3).join(', ')}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`px-2 py-0.5 rounded font-bold ${
                          mod.rlsProtected
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        RLS {mod.rlsProtected ? 'ON' : 'OFF'}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded font-bold ${
                          mod.apiProtected
                            ? 'bg-indigo-100 text-indigo-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        API {mod.apiProtected ? 'GUARD' : 'OPEN'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Conflicts & Excessive Privileges */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
              <h3 className="text-sm font-bold text-slate-900">
                Permission Conflicts & Excessive Privilege Watchlist
              </h3>

              {securityHealthReport.excessivePrivilegeUsers.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-bold text-amber-800 uppercase">
                    Users with Broad / Excessive Privileges ({securityHealthReport.excessivePrivilegeUsers.length})
                  </p>
                  {securityHealthReport.excessivePrivilegeUsers.map((u) => (
                    <div
                      key={u.userId}
                      className="text-xs p-3 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-2"
                    >
                      <div>
                        <p className="font-bold text-amber-950">
                          {u.name} <span className="font-mono text-amber-700">({u.role})</span>
                        </p>
                        <p className="text-amber-800">{u.reason}</p>
                      </div>
                      <span className="px-2 py-0.5 bg-amber-200 text-amber-900 rounded font-bold shrink-0">
                        {u.moduleCount} modules
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                <p className="text-xs font-bold text-slate-500 uppercase">
                  Detected Conflicts & Audit Findings ({securityHealthReport.conflicts.length})
                </p>
                {securityHealthReport.conflicts.length === 0 ? (
                  <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-semibold flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    No permission conflicts or unprotected modules detected.
                  </div>
                ) : (
                  securityHealthReport.conflicts.map((c) => (
                    <div
                      key={c.id}
                      className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900">{c.title}</span>
                        <div className="flex items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-800 font-mono font-bold text-[10px]">
                            {c.classification}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded font-bold uppercase text-[10px] ${
                              c.severity === 'high'
                                ? 'bg-rose-100 text-rose-800'
                                : c.severity === 'medium'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-blue-100 text-blue-800'
                            }`}
                          >
                            {c.severity}
                          </span>
                        </div>
                      </div>
                      <p className="text-slate-600">{c.detail}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Recent Security Activity Preview */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-slate-900">Recent Security Activity</h3>
              <button
                type="button"
                onClick={() => setActiveSubTab('audit_logs')}
                className="text-xs font-bold text-indigo-600 hover:underline cursor-pointer"
              >
                Open Full Audit Trail →
              </button>
            </div>
            {rbacAuditLogs.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">
                No security events recorded yet in this session. Logins, role updates, approvals, and
                blocked attempts appear here automatically.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {rbacAuditLogs.slice(0, 6).map((log) => (
                  <div key={log.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <span className="font-bold text-slate-900">{log.userName}</span>{' '}
                      <span className="text-slate-500">({log.role})</span> —{' '}
                      <span className="text-slate-700">{log.detail}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`px-2 py-0.5 rounded font-bold uppercase text-[10px] ${
                          log.status === 'denied'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {log.status}
                      </span>
                      <span className="text-slate-400">
                        {new Date(log.timestamp).toLocaleTimeString('en-IN')}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: ROLES LIFECYCLE (CREATE, EDIT, DUPLICATE, ACTIVATE/DEACTIVATE) */}
      {/* ===================================================================== */}
      {activeSubTab === 'roles' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={roleSearch}
                onChange={(e) => setRoleSearch(e.target.value)}
                placeholder="Search roles by name, id, department..."
                className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-xl bg-white"
              />
            </div>

            {canCreateRole && (
              <button
                type="button"
                onClick={() => setShowCreateRoleForm((v) => !v)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {showCreateRoleForm ? 'Close Form' : 'Create New Role'}
              </button>
            )}
          </div>

          {showCreateRoleForm && (
            <form
              onSubmit={handleCreateRole}
              className="bg-white border border-indigo-200 rounded-2xl p-5 space-y-4 shadow-xs"
            >
              <h3 className="text-sm font-bold text-slate-900">Create Custom Role</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Role Name</label>
                  <input
                    type="text"
                    required
                    value={newRoleName}
                    onChange={(e) => setNewRoleName(e.target.value)}
                    placeholder="e.g. Regional Audit Officer"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Primary Department
                  </label>
                  <select
                    value={newRoleDept}
                    onChange={(e) => {
                      const d = e.target.value as RbacDepartment;
                      setNewRoleDept(d);
                      setNewRoleAllowedDepts([d]);
                    }}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white"
                  >
                    {ALL_DEPARTMENTS.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Description</label>
                  <input
                    type="text"
                    value={newRoleDesc}
                    onChange={(e) => setNewRoleDesc(e.target.value)}
                    placeholder="Least-privilege scope summary"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateRoleForm(false)}
                  className="px-4 py-2 text-xs font-bold rounded-xl border border-slate-300 text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-bold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
                >
                  Create Role & Configure Matrix
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredRoles.map((role) => {
              const assignedUsers = accounts.filter(
                (a) => a.role === role.id || (a.additionalRoles || []).includes(role.id)
              );
              const totalPerms = Object.values(role.permissions).reduce(
                (sum, arr) => sum + (arr?.length || 0),
                0
              );
              return (
                <div
                  key={role.id}
                  className={`bg-white rounded-2xl border p-4 flex flex-col justify-between gap-3 ${
                    role.isActive ? 'border-slate-200' : 'border-rose-200 bg-rose-50/30'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h4 className="text-sm font-bold text-slate-900">{role.name}</h4>
                          {role.isDeprecated && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800">
                              LEGACY ALIAS
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] font-mono text-slate-500">
                          {role.id} • dept: {role.department}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          role.isActive
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {role.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 line-clamp-2">{role.description}</p>

                    <div className="flex items-center gap-3 text-[11px] text-slate-600 pt-1">
                      <span className="font-semibold">
                        {assignedUsers.length} user(s)
                      </span>
                      <span>•</span>
                      <span className="font-semibold">
                        {Object.keys(role.permissions).length} module(s)
                      </span>
                      <span>•</span>
                      <span className="font-semibold">{totalPerms} rule(s)</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedRoleId(role.id);
                        setActiveSubTab('matrix');
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-900 text-white text-[11px] font-bold hover:bg-slate-800 cursor-pointer"
                    >
                      Permissions
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setViewingRoleUsersId(viewingRoleUsersId === role.id ? null : role.id)
                      }
                      className="px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-bold hover:bg-slate-200 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3 h-3" />
                      Users ({assignedUsers.length})
                    </button>
                    {canCreateRole && (
                      <button
                        type="button"
                        onClick={() => {
                          void confirmAction({
                            action: `duplicate RBAC role "${role.name}"`,
                            module: 'rbac_security',
                            targetId: role.id,
                            onConfirm: () => {
                              const res = duplicateRbacRole(role.id, `${role.name} Copy`);
                              showFeedback(res.success ? 'success' : 'error', res.message);
                              return res;
                            },
                          });
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-bold hover:bg-slate-200 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        Duplicate
                      </button>
                    )}
                    {canManageRbac && role.id !== 'super_admin' && (
                      <button
                        type="button"
                        onClick={() => {
                          void confirmAction({
                            action: `${role.isActive ? 'deactivate' : 'activate'} RBAC role "${role.name}"`,
                            module: 'rbac_security',
                            targetId: role.id,
                            variant: role.isActive ? 'danger' : 'default',
                            onConfirm: () => {
                              const res = toggleRbacRoleActive(role.id, !role.isActive);
                              showFeedback(res.success ? 'success' : 'error', res.message);
                              return res;
                            },
                          });
                        }}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                          role.isActive
                            ? 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                            : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                        }`}
                      >
                        <Power className="w-3 h-3" />
                        {role.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                    )}
                  </div>

                  {viewingRoleUsersId === role.id && (
                    <div className="mt-1 p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                      <p className="font-bold text-slate-800">Assigned Users:</p>
                      {assignedUsers.length === 0 ? (
                        <p className="text-slate-500">No users currently assigned.</p>
                      ) : (
                        assignedUsers.map((u) => (
                          <div key={u.id} className="flex items-center justify-between text-[11px]">
                            <span className="font-medium text-slate-800">{u.name}</span>
                            <span className="text-slate-500">{u.email}</span>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: GRANULAR 12-ACTION PERMISSION MATRIX                           */}
      {/* ===================================================================== */}
      {activeSubTab === 'matrix' && selectedRole && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-slate-50">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Granular 12-Action Permission Matrix
              </h3>
              <p className="text-xs text-slate-500">
                Changes apply instantaneously across navigation, routes, and mutations (deny-by-default).
              </p>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs font-bold text-slate-600">Select Role:</label>
              <select
                value={selectedRole.id}
                onChange={(e) => setSelectedRoleId(e.target.value)}
                className="px-3 py-2 text-xs font-bold border border-slate-300 rounded-xl bg-white"
              >
                {rbacRoles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({r.department}) {r.isActive ? '' : '[INACTIVE]'}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-100 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-3 py-3 font-bold min-w-[220px]">Module & Submodules</th>
                  {ALL_PERMISSION_ACTIONS.map((action) => (
                    <th
                      key={action}
                      className="px-2 py-3 text-center font-bold"
                      title={PERMISSION_ACTION_META[action].description}
                    >
                      {PERMISSION_ACTION_META[action].shortLabel}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {RBAC_MODULES.map((mod) => {
                  const granted = selectedRole.permissions[mod.id] || [];
                  const isDeptIsolated =
                    selectedRole.id !== 'super_admin' &&
                    !selectedRole.allowedDepartments.includes(mod.department);
                  return (
                    <tr key={mod.id} className={isDeptIsolated ? 'bg-slate-50/70' : 'hover:bg-slate-50'}>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-slate-900">{mod.name}</span>
                          {isDeptIsolated && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-600 text-[9px] font-bold uppercase">
                              Dept Isolated
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] text-slate-500 mt-0.5">
                          {mod.submodules.join(' • ')}
                        </p>
                      </td>
                      {ALL_PERMISSION_ACTIONS.map((action) => {
                        const checked =
                          selectedRole.id === 'super_admin' || granted.includes(action);
                        return (
                          <td key={action} className="px-2 py-2.5 text-center">
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={!canEditRole || selectedRole.id === 'super_admin'}
                              onChange={() => handleTogglePermission(selectedRole, mod.id, action)}
                              className="w-4 h-4 rounded accent-slate-900 cursor-pointer disabled:opacity-50"
                            />
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 4: USERS, MULTI-ROLE, DEPARTMENT/BRANCH SCOPES & TEMPORARY GRANTS */}
      {/* ===================================================================== */}
      {activeSubTab === 'users_grants' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: User Directory */}
          <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="p-3 border-b border-slate-200">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Filter staff or managers..."
                  className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-xl"
                />
              </div>
            </div>
            <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
              {filteredUsers.map((u) => {
                const active = selectedUser?.id === u.id;
                const activeTempCount = (u.temporaryGrants || []).filter(
                  (g) => !g.revokedAt && new Date(g.expiresAt).getTime() > Date.now()
                ).length;
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => setSelectedUserId(u.id)}
                    className={`w-full text-left px-4 py-3 text-xs transition-colors cursor-pointer ${
                      active ? 'bg-slate-900 text-white' : 'hover:bg-slate-50 text-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold truncate">{u.name}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded font-mono text-[10px] ${
                          active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {u.role}
                      </span>
                    </div>
                    <p className={`text-[11px] truncate mt-0.5 ${active ? 'text-slate-300' : 'text-slate-500'}`}>
                      {u.email}
                    </p>
                    {(u.additionalRoles?.length || activeTempCount > 0) ? (
                      <div className="flex items-center gap-2 mt-1 text-[10px]">
                        {u.additionalRoles && u.additionalRoles.length > 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 font-bold">
                            +{u.additionalRoles.length} extra role
                          </span>
                        )}
                        {activeTempCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-bold">
                            {activeTempCount} temp grant
                          </span>
                        )}
                      </div>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Multi-Role, Scope & Temporary Grants Editor */}
          {selectedUser && (
            <div className="lg:col-span-8 space-y-5">
              {/* Multi-Role & Scope Card */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      {selectedUser.name} — Multi-Role & Location Scope
                    </h3>
                    <p className="text-xs text-slate-500">
                      {selectedUser.email} • Primary Role: <span className="font-mono font-bold">{selectedUser.role}</span>
                    </p>
                  </div>
                </div>

                {/* Additional Roles Multi-Select */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-2">
                    Authorized Additional Roles (Multi-Role Assignment)
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {rbacRoles
                      .filter((r) => r.isActive && r.id !== selectedUser.role && r.id !== 'super_admin')
                      .map((r) => {
                        const assigned = (selectedUser.additionalRoles || []).includes(r.id);
                        return (
                          <button
                            key={r.id}
                            type="button"
                            disabled={!canAssignRbac}
                            onClick={() => {
                              const current = selectedUser.additionalRoles || [];
                              const next = assigned
                                ? current.filter((x) => x !== r.id)
                                : [...current, r.id];
                              void confirmAction({
                                action: `${assigned ? 'remove' : 'assign'} additional role "${r.name}" ${assigned ? 'from' : 'to'} ${selectedUser.name}`,
                                module: 'rbac_security',
                                targetId: selectedUser.id,
                                variant: assigned ? 'danger' : 'default',
                                onConfirm: () => {
                                  const res = updateUserRbacAssignment(selectedUser.id, {
                                    additionalRoles: next,
                                  });
                                  showFeedback(res.success ? 'success' : 'error', res.message);
                                  return res;
                                },
                              });
                            }}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors ${
                              assigned
                                ? 'bg-indigo-600 text-white border-indigo-600'
                                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            {assigned ? '✓ ' : '+ '}
                            {r.name}
                          </button>
                        );
                      })}
                  </div>
                </div>

                {/* Outlet & Warehouse Restriction */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1">
                      <Building2 className="w-3.5 h-3.5" />
                      Restrict by Branch / Outlet (empty = primary/global)
                    </label>
                    <div className="space-y-1 max-h-36 overflow-y-auto border border-slate-200 rounded-xl p-2">
                      {outlets.map((o) => {
                        const checked = (selectedUser.allowedOutletIds || []).includes(o.id);
                        return (
                          <label key={o.id} className="flex items-center gap-2 text-xs cursor-pointer">
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={!canAssignRbac}
                              onChange={() => {
                                const current = selectedUser.allowedOutletIds || [];
                                const next = checked
                                  ? current.filter((x) => x !== o.id)
                                  : [...current, o.id];
                                void confirmAction({
                                  action: `${checked ? 'remove' : 'add'} outlet scope "${o.name}" for ${selectedUser.name}`,
                                  module: 'rbac_security',
                                  targetId: selectedUser.id,
                                  onConfirm: () => {
                                    const res = updateUserRbacAssignment(selectedUser.id, {
                                      allowedOutletIds: next,
                                    });
                                    showFeedback(res.success ? 'success' : 'error', res.message);
                                    return res;
                                  },
                                });
                              }}
                              className="rounded accent-slate-900"
                            />
                            <span className="truncate">{o.name}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1">
                      <Lock className="w-3.5 h-3.5" />
                      Restrict by Warehouse (WMS Scope)
                    </label>
                    <div className="space-y-1 max-h-36 overflow-y-auto border border-slate-200 rounded-xl p-2">
                      {wmsWarehouses.map((w) => {
                        const checked = (selectedUser.allowedWarehouseIds || []).includes(w.id);
                        return (
                          <label key={w.id} className="flex items-center gap-2 text-xs cursor-pointer">
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={!canAssignRbac}
                              onChange={() => {
                                const current = selectedUser.allowedWarehouseIds || [];
                                const next = checked
                                  ? current.filter((x) => x !== w.id)
                                  : [...current, w.id];
                                void confirmAction({
                                  action: `${checked ? 'remove' : 'add'} warehouse scope "${w.name}" for ${selectedUser.name}`,
                                  module: 'rbac_security',
                                  targetId: selectedUser.id,
                                  onConfirm: () => {
                                    const res = updateUserRbacAssignment(selectedUser.id, {
                                      allowedWarehouseIds: next,
                                    });
                                    showFeedback(res.success ? 'success' : 'error', res.message);
                                    return res;
                                  },
                                });
                              }}
                              className="rounded accent-slate-900"
                            />
                            <span className="truncate">{w.name}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {/* Temporary Time-Bound Permission Grant Card */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-amber-600" />
                  <h3 className="text-sm font-bold text-slate-900">
                    Temporary Time-Bound Permissions (Auto-Expiring & Instant Revocation)
                  </h3>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Module</label>
                    <select
                      value={tempModule}
                      onChange={(e) => setTempModule(e.target.value as RbacModuleId)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white"
                    >
                      {RBAC_MODULES.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} ({m.department})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Duration (Hours)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={720}
                      value={tempHours}
                      onChange={(e) => setTempHours(Math.max(1, Number(e.target.value) || 1))}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Cross-Department Override
                    </label>
                    <select
                      value={tempDeptOverride}
                      onChange={(e) => setTempDeptOverride(e.target.value as RbacDepartment | '')}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white"
                    >
                      <option value="">None (Same Dept Only)</option>
                      {ALL_DEPARTMENTS.map((d) => (
                        <option key={d.id} value={d.id}>
                          Allow {d.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Actions to Grant Temporarily
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {ALL_PERMISSION_ACTIONS.map((act) => {
                      const active = tempActions.includes(act);
                      return (
                        <button
                          key={act}
                          type="button"
                          onClick={() =>
                            setTempActions((prev) =>
                              prev.includes(act) ? prev.filter((a) => a !== act) : [...prev, act]
                            )
                          }
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                            active
                              ? 'bg-amber-500 text-white border-amber-500'
                              : 'bg-slate-50 text-slate-700 border-slate-200'
                          }`}
                        >
                          {PERMISSION_ACTION_META[act].label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={tempReason}
                    onChange={(e) => setTempReason(e.target.value)}
                    placeholder="Audit justification (e.g., Month-end GST reconciliation cover)"
                    className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-xl"
                  />
                  <button
                    type="button"
                    disabled={!canAssignRbac}
                    onClick={() => {
                      const expiresAt = new Date(Date.now() + tempHours * 3600 * 1000).toISOString();
                      void confirmAction({
                        action: `grant temporary "${tempModule}" permissions (${tempActions.join(', ')}) to ${selectedUser.name} for ${tempHours}h`,
                        module: 'rbac_security',
                        targetId: selectedUser.id,
                        onConfirm: () => {
                          const res = grantTemporaryPermission(selectedUser.id, {
                            module: tempModule,
                            actions: tempActions,
                            expiresAt,
                            reason: tempReason || 'Temporary operational delegation',
                            departmentOverride: tempDeptOverride || undefined,
                          });
                          showFeedback(res.success ? 'success' : 'error', res.message);
                          if (res.success) setTempReason('');
                          return res;
                        },
                      });
                    }}
                    className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer shrink-0"
                  >
                    Grant Temporary Access
                  </button>
                </div>

                {/* Existing Temporary Grants List */}
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  {(selectedUser.temporaryGrants || []).length === 0 ? (
                    <p className="text-xs text-slate-500">
                      No temporary grants issued for {selectedUser.name}.
                    </p>
                  ) : (
                    (selectedUser.temporaryGrants || []).map((g) => {
                      const expired = new Date(g.expiresAt).getTime() <= Date.now();
                      const revoked = Boolean(g.revokedAt);
                      return (
                        <div
                          key={g.id}
                          className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3 text-xs"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-slate-900">{g.module}</span>
                              <span className="font-mono text-[11px] text-indigo-700">
                                [{g.actions.join(', ')}]
                              </span>
                              {revoked ? (
                                <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-bold">
                                  REVOKED
                                </span>
                              ) : expired ? (
                                <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] font-bold">
                                  EXPIRED
                                </span>
                              ) : (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                                  ACTIVE
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              Expires: {new Date(g.expiresAt).toLocaleString('en-IN')} • Reason:{' '}
                              {g.reason}
                            </p>
                          </div>
                          {!revoked && !expired && canManageRbac && (
                            <button
                              type="button"
                              onClick={() => {
                                void confirmAction({
                                  action: `revoke temporary "${g.module}" permission grant for ${selectedUser.name}`,
                                  module: 'rbac_security',
                                  targetId: g.id,
                                  variant: 'danger',
                                  onConfirm: () => {
                                    const res = revokeTemporaryPermission(selectedUser.id, g.id);
                                    showFeedback(res.success ? 'success' : 'error', res.message);
                                    return res;
                                  },
                                });
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3 h-3" />
                              Revoke Now
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 5: IMMUTABLE CENTRALIZED AUDIT LOGS                               */}
      {/* ===================================================================== */}
      {activeSubTab === 'audit_logs' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-slate-50">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-slate-700" />
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Immutable Access & Security Audit Log
                </h3>
                <p className="text-xs text-slate-500">
                  Append-only, hash-chained trail. Modification and deletion are strictly disabled.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="Search user, action, module..."
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-xl bg-white"
              />
              <select
                value={auditStatusFilter}
                onChange={(e) => setAuditStatusFilter(e.target.value as any)}
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-xl bg-white font-semibold"
              >
                <option value="all">All Status</option>
                <option value="success">Success Only</option>
                <option value="denied">Denied / Blocked Only</option>
              </select>
              <button
                type="button"
                onClick={handleExportAuditLogsCsv}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-3 py-2.5 font-bold">Timestamp</th>
                  <th className="px-3 py-2.5 font-bold">User & Role</th>
                  <th className="px-3 py-2.5 font-bold">Event / Action</th>
                  <th className="px-3 py-2.5 font-bold">Module & Ref</th>
                  <th className="px-3 py-2.5 font-bold">Status</th>
                  <th className="px-3 py-2.5 font-bold">Detail & Integrity Hash</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAuditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      No matching audit records found.
                    </td>
                  </tr>
                ) : (
                  filteredAuditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50">
                      <td className="px-3 py-2.5 whitespace-nowrap text-slate-600">
                        {new Date(log.timestamp).toLocaleString('en-IN')}
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="font-bold text-slate-900">{log.userName}</p>
                        <p className="text-[10px] font-mono text-slate-500">
                          {log.role} • {log.ipAddress}
                        </p>
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="font-mono font-semibold text-slate-800">{log.action}</p>
                        <p className="text-[10px] text-slate-500">{log.eventType}</p>
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 font-mono text-[10px] font-bold text-slate-700">
                          {log.module}
                        </span>
                        {log.recordRef && (
                          <p className="text-[10px] text-slate-500 mt-0.5 truncate max-w-[160px]">
                            {log.recordRef}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-bold uppercase text-[10px] ${
                            log.status === 'denied'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {log.status === 'denied' && <AlertTriangle className="w-3 h-3" />}
                          {log.status}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 max-w-md">
                        <p className="text-slate-700">{log.detail}</p>
                        <p className="text-[10px] font-mono text-slate-400 mt-0.5">
                          Hash: {log.integrityHash}
                        </p>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 6: DEVICE DETECTION, REGISTRATION & MULTI-DEVICE MANAGEMENT       */}
      {/* ===================================================================== */}
      {activeSubTab === 'device_management' && <DeviceManagementManager />}

      {/* ===================================================================== */}
      {/* TAB 7: OPERATIONAL ACTION CONSENT AUDIT LOG                           */}
      {/* ===================================================================== */}
      {activeSubTab === 'action_consent_audit' && <OperationalConsentAuditLogPanel />}
    </div>
  );
};
