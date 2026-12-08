import React from 'react';
import { ShieldAlert, ArrowLeft, Lock, LogOut } from 'lucide-react';

interface AccessDeniedViewProps {
  title?: string;
  reason?: string;
  requiredPermission?: string;
  targetResource?: string;
  userRole?: string;
  userName?: string;
  onGoBack?: () => void;
  onLogout?: () => void;
  compact?: boolean;
}

export const AccessDeniedView: React.FC<AccessDeniedViewProps> = ({
  title = 'Access Denied',
  reason = 'Your current role or department does not have explicit permission to access this module or perform this action.',
  requiredPermission,
  targetResource,
  userRole,
  userName,
  onGoBack,
  onLogout,
  compact = false,
}) => {
  return (
    <div
      className={`${
        compact ? 'min-h-[420px] py-10 px-4' : 'min-h-[75vh] py-16 px-4'
      } flex items-center justify-center bg-slate-50`}
    >
      <div className="max-w-lg w-full bg-white border border-rose-200 rounded-2xl shadow-lg overflow-hidden">
        <div className="bg-rose-600 px-6 py-5 flex items-center gap-3.5 text-white">
          <div className="w-11 h-11 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-6 h-6 text-white" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-rose-100">
              Role & Access Control Enforcement
            </p>
            <h2 className="text-xl font-bold leading-tight">{title}</h2>
          </div>
        </div>

        <div className="p-6 space-y-5">
          <p className="text-sm text-slate-700 leading-relaxed">{reason}</p>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2 text-xs">
            {userName && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 font-medium">Signed-In Account</span>
                <span className="font-semibold text-slate-900">{userName}</span>
              </div>
            )}
            {userRole && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 font-medium">Assigned Role</span>
                <span className="font-mono font-semibold text-slate-800 bg-slate-200/70 px-2 py-0.5 rounded">
                  {userRole}
                </span>
              </div>
            )}
            {targetResource && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 font-medium">Blocked Resource</span>
                <span className="font-mono text-rose-700 font-semibold">{targetResource}</span>
              </div>
            )}
            {requiredPermission && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 font-medium">Required Permission</span>
                <span className="font-mono text-rose-700 font-semibold">{requiredPermission}</span>
              </div>
            )}
          </div>

          <div className="flex items-start gap-2.5 text-xs text-slate-500 bg-amber-50 border border-amber-200 rounded-xl p-3">
            <Lock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>
              This attempt has been recorded in the immutable access audit log. If you require
              temporary or permanent access, contact your Super Admin.
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
            {onGoBack && (
              <button
                type="button"
                onClick={onGoBack}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                Return to Authorized Workspace
              </button>
            )}
            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 hover:bg-slate-100 text-slate-700 text-sm font-semibold transition-colors"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
