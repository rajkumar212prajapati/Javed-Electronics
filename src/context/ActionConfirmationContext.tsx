import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { useStore } from './StoreContext';
import { recordOperationalConsentAudit } from '../services/actionConsentService';
import type {
  ActionConfirmationVariant,
  ActionConsentAuditRecord,
  ConfirmActionOptions,
  ConfirmActionResult,
} from '../types/actionConfirmation';

interface PendingConfirmationState {
  options: ConfirmActionOptions<any>;
  normalizedAction: string;
  resolvedVariant: ActionConfirmationVariant;
  resolve: (result: ConfirmActionResult<any>) => void;
}

interface ConsentToast {
  id: string;
  kind: 'success' | 'error';
  message: string;
  actionName: string;
}

interface ActionConfirmationContextValue {
  confirmAction: <T = unknown>(options: ConfirmActionOptions<T>) => Promise<ConfirmActionResult<T>>;
  isConfirmationOpen: boolean;
  isProcessingAction: boolean;
  recentConsentAudits: ActionConsentAuditRecord[];
}

const DESTRUCTIVE_ACTION_PATTERN =
  /\b(delete|remove|cancel|reject|revoke|wipe|reset|purge|block|suspend|terminate|sanction|deactivate|disable|clear|force|end\s+early|rollback|decline|deq|void|restore\s+backup|drop)\b/i;

function normalizeActionPhrase(raw: string): string {
  return String(raw || 'perform this action')
    .trim()
    .replace(/\.+$/, '')
    .replace(/^you are going to\s+/i, '');
}

function inferVariant(action: string, explicit?: ActionConfirmationVariant): ActionConfirmationVariant {
  if (explicit) return explicit;
  return DESTRUCTIVE_ACTION_PATTERN.test(action) ? 'danger' : 'default';
}

function formatModuleLabel(module?: string): string {
  if (!module) return '';
  return module
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function extractExecutionOutcome(result: unknown): {
  succeeded: boolean;
  message?: string;
} {
  if (result && typeof result === 'object') {
    const obj = result as Record<string, unknown>;
    if (obj.success === false) {
      return {
        succeeded: false,
        message: typeof obj.message === 'string' && obj.message.trim()
          ? obj.message.trim()
          : typeof obj.error === 'string' && obj.error.trim()
            ? obj.error.trim()
            : 'Operation could not be completed.',
      };
    }
    if (obj.ok === false) {
      return {
        succeeded: false,
        message: typeof obj.error === 'string' && obj.error.trim()
          ? obj.error.trim()
          : typeof obj.message === 'string' && obj.message.trim()
            ? obj.message.trim()
            : 'Operation failed.',
      };
    }
    if (typeof obj.message === 'string' && obj.message.trim()) {
      return { succeeded: true, message: obj.message.trim() };
    }
  }
  return { succeeded: true };
}

// Re-entrancy guard prevents duplicate nested confirmation modals when an already-confirmed
// handler invokes another helper that also calls confirmAction.
let activeConfirmedExecutionDepth = 0;

export function isInsideConfirmedAction(): boolean {
  return activeConfirmedExecutionDepth > 0;
}

const ActionConfirmationContext = createContext<ActionConfirmationContextValue | null>(null);

export const ActionConfirmationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    currentUser,
    currentRole,
    isAuthenticated,
    checkPermission,
    logRbacAudit,
  } = useStore();

  const [pending, setPending] = useState<PendingConfirmationState | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [acknowledgementChecked, setAcknowledgementChecked] = useState(false);
  const [toasts, setToasts] = useState<ConsentToast[]>([]);
  const [recentConsentAudits, setRecentConsentAudits] = useState<ActionConsentAuditRecord[]>([]);

  const inFlightRef = useRef(false);
  const pendingRef = useRef<PendingConfirmationState | null>(null);
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);
  const confirmBtnRef = useRef<HTMLButtonElement | null>(null);

  pendingRef.current = pending;

  const pushToast = useCallback((kind: 'success' | 'error', message: string, actionName: string) => {
    const id = `consent-toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { id, kind, message, actionName }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const persistConfirmedAudit = useCallback(
    async (params: {
      module: string;
      actionName: string;
      targetRecordId: string | null;
      succeeded: boolean;
      errorMessage?: string;
    }) => {
      const status = params.succeeded ? 'success' : 'failed';

      // Mirror immediately into local RBAC audit trail so security console updates live
      try {
        logRbacAudit({
          eventType: params.succeeded ? 'data_edit' : 'unauthorized_access',
          action: `confirmed:${params.actionName.slice(0, 72)}`,
          module: 'rbac_security',
          recordRef: params.targetRecordId || params.module,
          status: params.succeeded ? 'success' : 'error',
          detail: `[${params.module}] Confirmed "${params.actionName}" -> ${status}${params.errorMessage ? ` (${params.errorMessage})` : ''}`,
        });
      } catch {
        // Non-blocking
      }

      const serverRecord = await recordOperationalConsentAudit({
        module: params.module,
        actionName: params.actionName,
        targetRecordId: params.targetRecordId,
        apiExecutionStatus: status,
        errorMessage: params.errorMessage,
      });

      const localEntry: ActionConsentAuditRecord = serverRecord || {
        id: `consent-local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        userId: currentUser?.id || 'operational-user',
        userName: currentUser?.name || 'Operational User',
        role: currentRole || 'staff',
        module: params.module,
        actionName: params.actionName,
        targetRecordId: params.targetRecordId,
        confirmationStatus: 'confirmed',
        timestamp: new Date().toISOString(),
        apiExecutionStatus: status,
        ...(params.errorMessage ? { errorMessage: params.errorMessage } : {}),
        ipAddress: 'client-session',
        deviceInfo: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 120) : 'browser',
        integrityHash: 'local-pending-sync',
        authSource: 'device_session',
      };

      setRecentConsentAudits((prev) => [localEntry, ...prev].slice(0, 200));
    },
    [currentRole, currentUser?.id, currentUser?.name, logRbacAudit]
  );

  const executeConfirmedAction = useCallback(
    async <T,>(
      options: ConfirmActionOptions<T>,
      normalizedAction: string
    ): Promise<ConfirmActionResult<T>> => {
      const moduleName = String(options.module || 'operational_portal');
      const targetRecordId =
        options.targetId !== undefined && options.targetId !== null && String(options.targetId).trim() !== ''
          ? String(options.targetId).trim()
          : null;

      // 1. Validate user authentication & optional RBAC permission before running mutation
      if (!isAuthenticated && currentRole === 'customer') {
        const errMsg = 'Authentication required. Please sign in to perform operational actions.';
        void persistConfirmedAudit({
          module: moduleName,
          actionName: normalizedAction,
          targetRecordId,
          succeeded: false,
          errorMessage: errMsg,
        });
        pushToast('error', errMsg, normalizedAction);
        return { confirmed: true, succeeded: false, error: errMsg };
      }

      if (options.requiredPermission) {
        const decision = checkPermission(
          options.requiredPermission.module,
          options.requiredPermission.action
        );
        if (!decision.allowed) {
          const errMsg = decision.reason || 'You do not have permission to perform this action.';
          void persistConfirmedAudit({
            module: moduleName,
            actionName: normalizedAction,
            targetRecordId,
            succeeded: false,
            errorMessage: errMsg,
          });
          pushToast('error', errMsg, normalizedAction);
          return { confirmed: true, succeeded: false, error: errMsg };
        }
      }

      // 2. Execute mutation inside re-entrancy scope so nested calls do not open duplicate popups
      activeConfirmedExecutionDepth += 1;
      try {
        const data = await Promise.resolve(options.onConfirm());
        const outcome = extractExecutionOutcome(data);

        if (!outcome.succeeded) {
          const errMsg = outcome.message || options.errorMessage || 'Action could not be completed.';
          void persistConfirmedAudit({
            module: moduleName,
            actionName: normalizedAction,
            targetRecordId,
            succeeded: false,
            errorMessage: errMsg,
          });
          pushToast('error', errMsg, normalizedAction);
          return { confirmed: true, succeeded: false, data, error: errMsg };
        }

        void persistConfirmedAudit({
          module: moduleName,
          actionName: normalizedAction,
          targetRecordId,
          succeeded: true,
        });

        if (!options.silentSuccess) {
          const successMsg =
            options.successMessage ||
            outcome.message ||
            `Confirmed: ${normalizedAction}.`;
          pushToast('success', successMsg, normalizedAction);
        }

        return { confirmed: true, succeeded: true, data };
      } catch (err) {
        const errMsg =
          (err instanceof Error && err.message) ||
          options.errorMessage ||
          'Action failed due to an unexpected error.';
        void persistConfirmedAudit({
          module: moduleName,
          actionName: normalizedAction,
          targetRecordId,
          succeeded: false,
          errorMessage: errMsg,
        });
        pushToast('error', errMsg, normalizedAction);
        return { confirmed: true, succeeded: false, error: errMsg };
      } finally {
        activeConfirmedExecutionDepth = Math.max(0, activeConfirmedExecutionDepth - 1);
      }
    },
    [checkPermission, currentRole, isAuthenticated, persistConfirmedAudit, pushToast]
  );

  const confirmAction = useCallback(
    <T = unknown,>(options: ConfirmActionOptions<T>): Promise<ConfirmActionResult<T>> => {
      const normalizedAction = normalizeActionPhrase(options.action);

      // Prevent duplicate confirmation popups if already running inside a confirmed action
      if (activeConfirmedExecutionDepth > 0) {
        return executeConfirmedAction(options, normalizedAction);
      }

      // Prevent duplicate overlapping popups while another confirmation is already open or in-flight
      if (pendingRef.current || inFlightRef.current) {
        return Promise.resolve({ confirmed: false, succeeded: false });
      }

      const resolvedVariant = inferVariant(normalizedAction, options.variant);

      return new Promise<ConfirmActionResult<T>>((resolve) => {
        setPending({
          options,
          normalizedAction,
          resolvedVariant,
          resolve,
        });
      });
    },
    [executeConfirmedAction]
  );

  const handleCancel = useCallback(() => {
    if (inFlightRef.current) return;
    const current = pendingRef.current;
    if (!current) return;
    setPending(null);
    setAcknowledgementChecked(false);
    try {
      current.options.onCancel?.();
    } catch {
      // Ignore cancel callback errors
    }
    current.resolve({ confirmed: false, succeeded: false });
  }, []);

  const handleConfirm = useCallback(async () => {
    if (inFlightRef.current) return;
    const current = pendingRef.current;
    if (!current) return;
    if (current.options.acknowledgementText && !acknowledgementChecked) return;

    inFlightRef.current = true;
    setIsProcessing(true);

    try {
      const result = await executeConfirmedAction(current.options, current.normalizedAction);
      setPending(null);
      setAcknowledgementChecked(false);
      current.resolve(result);
    } finally {
      inFlightRef.current = false;
      setIsProcessing(false);
    }
  }, [executeConfirmedAction, acknowledgementChecked]);

  // Escape key cancels immediately when modal is open and idle
  useEffect(() => {
    if (!pending) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        handleCancel();
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [pending, handleCancel]);

  // Reset acknowledgement & move keyboard focus safely into modal when opened
  useEffect(() => {
    if (!pending) return;
    setAcknowledgementChecked(false);
    const timer = window.setTimeout(() => {
      if (pending.resolvedVariant === 'danger' || pending.options.acknowledgementText) {
        cancelBtnRef.current?.focus();
      } else {
        confirmBtnRef.current?.focus();
      }
    }, 10);
    return () => window.clearTimeout(timer);
  }, [pending]);

  const contextValue = useMemo<ActionConfirmationContextValue>(
    () => ({
      confirmAction,
      isConfirmationOpen: Boolean(pending),
      isProcessingAction: isProcessing,
      recentConsentAudits,
    }),
    [confirmAction, pending, isProcessing, recentConsentAudits]
  );

  const isDanger = pending?.resolvedVariant === 'danger';
  const moduleLabel = formatModuleLabel(pending?.options.module);
  const targetRef =
    pending?.options.targetId !== undefined &&
    pending?.options.targetId !== null &&
    String(pending.options.targetId).trim() !== ''
      ? String(pending.options.targetId).trim()
      : null;

  return (
    <ActionConfirmationContext.Provider value={contextValue}>
      {children}

      {/* Centralized Universal User Action Confirmation Modal */}
      {pending && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-4 animate-in fade-in duration-150"
          role="dialog"
          aria-modal="true"
          aria-labelledby="action-confirmation-title"
          aria-describedby="action-confirmation-message"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !isProcessing) {
              handleCancel();
            }
          }}
        >
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
            {/* Header */}
            <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-3">
              <div className="flex items-center gap-3">
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                    isDanger
                      ? 'bg-rose-50 text-rose-600 border border-rose-200'
                      : 'bg-slate-900 text-white'
                  }`}
                >
                  {isDanger ? (
                    <AlertTriangle className="h-5 w-5" />
                  ) : (
                    <ShieldCheck className="h-5 w-5" />
                  )}
                </div>
                <div>
                  <h2
                    id="action-confirmation-title"
                    className="text-base font-bold text-slate-900 leading-tight"
                  >
                    Confirmation Required
                  </h2>
                  {(moduleLabel || targetRef) && (
                    <p className="text-[11px] font-medium text-slate-500 mt-0.5">
                      {[moduleLabel, targetRef ? `Ref: ${targetRef}` : ''].filter(Boolean).join(' · ')}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={handleCancel}
                disabled={isProcessing}
                aria-label="Cancel and close confirmation dialog"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40 cursor-pointer transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body */}
            <div id="action-confirmation-message" className="px-5 py-3 space-y-3">
              <p className="text-sm font-semibold text-slate-900 leading-relaxed">
                You are going to {pending.normalizedAction}.
              </p>
              <p className="text-sm text-slate-600">
                Are you sure you want to proceed?
              </p>
              {pending.options.acknowledgementText && (
                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50 border border-amber-300 cursor-pointer text-xs text-amber-950 font-semibold leading-snug">
                  <input
                    type="checkbox"
                    checked={acknowledgementChecked}
                    onChange={(e) => setAcknowledgementChecked(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-emerald-600 shrink-0 cursor-pointer"
                  />
                  <span>{pending.options.acknowledgementText}</span>
                </label>
              )}
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 px-5 py-4 bg-slate-50 border-t border-slate-100">
              <button
                ref={cancelBtnRef}
                type="button"
                onClick={handleCancel}
                disabled={isProcessing}
                className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold tracking-wide disabled:opacity-50 cursor-pointer transition-colors"
              >
                NO – Cancel
              </button>
              <button
                ref={confirmBtnRef}
                type="button"
                onClick={handleConfirm}
                disabled={isProcessing || (Boolean(pending.options.acknowledgementText) && !acknowledgementChecked)}
                className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-white text-xs font-bold tracking-wide shadow-sm disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors ${
                  isDanger
                    ? 'bg-rose-600 hover:bg-rose-700 focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-1'
                    : 'bg-emerald-600 hover:bg-emerald-700 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-1'
                }`}
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Processing...
                  </>
                ) : (
                  'YES – Confirm & Proceed'
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Non-blocking Operational Feedback Toasts */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed bottom-5 right-5 z-[130] flex flex-col gap-2 max-w-sm w-[calc(100vw-2.5rem)] pointer-events-none"
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`pointer-events-auto flex items-start gap-2.5 rounded-xl border px-3.5 py-3 shadow-lg bg-white ${
                toast.kind === 'success'
                  ? 'border-emerald-200'
                  : 'border-rose-200'
              }`}
            >
              {toast.kind === 'success' ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <XCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
              )}
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-slate-900 leading-snug break-words">
                  {toast.message}
                </p>
              </div>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Dismiss notification"
                className="text-slate-400 hover:text-slate-700 p-0.5 rounded cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </ActionConfirmationContext.Provider>
  );
};

export function useActionConfirmation(): ActionConfirmationContextValue {
  const ctx = useContext(ActionConfirmationContext);
  if (!ctx) {
    throw new Error('useActionConfirmation must be used within an ActionConfirmationProvider.');
  }
  return ctx;
}

export { ShieldAlert };
