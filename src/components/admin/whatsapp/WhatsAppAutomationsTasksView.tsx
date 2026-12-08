import React, { useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Plus,
  Power,
  Trash2,
  Workflow,
  Zap,
} from 'lucide-react';
import type {
  WhatsAppAgentRecord,
  WhatsAppAutomationAction,
  WhatsAppAutomationActionType,
  WhatsAppAutomationCondition,
  WhatsAppAutomationLogRecord,
  WhatsAppAutomationRecord,
  WhatsAppAutomationTrigger,
  WhatsAppContactRecord,
  WhatsAppTaskRecord,
  WhatsAppTemplateRecord,
} from '../../../types/whatsappCrm';
import {
  createWhatsAppAutomation,
  createWhatsAppTask,
  deleteWhatsAppAutomation,
  updateWhatsAppAutomation,
  updateWhatsAppTask,
} from '../../../services/whatsappCrmService';

interface Props {
  initialSection?: 'automations' | 'tasks';
  automations: WhatsAppAutomationRecord[];
  automationLogs: WhatsAppAutomationLogRecord[];
  tasks: WhatsAppTaskRecord[];
  agents: WhatsAppAgentRecord[];
  templates: WhatsAppTemplateRecord[];
  contacts: WhatsAppContactRecord[];
  canManageAutomations: boolean;
  canDeleteAutomations: boolean;
  canCreateTask: boolean;
  canEditTask: boolean;
  onRefreshAll: () => Promise<void>;
}

const TRIGGER_OPTIONS: Array<{ value: WhatsAppAutomationTrigger; label: string }> = [
  { value: 'customer_registered', label: 'Customer Registered' },
  { value: 'order_placed', label: 'Order Placed' },
  { value: 'payment_succeeded', label: 'Payment Succeeded' },
  { value: 'payment_failed', label: 'Payment Failed' },
  { value: 'order_packed', label: 'Order Packed' },
  { value: 'order_dispatched', label: 'Order Dispatched' },
  { value: 'order_delivered', label: 'Order Delivered' },
  { value: 'order_cancelled', label: 'Order Cancelled' },
  { value: 'inbound_message', label: 'Inbound Customer WhatsApp Message' },
  { value: 'customer_inactive', label: 'Customer Inactive (Re-engagement)' },
];

export const WhatsAppAutomationsTasksView: React.FC<Props> = ({
  initialSection = 'automations',
  automations,
  automationLogs,
  tasks,
  agents,
  templates,
  contacts,
  canManageAutomations,
  canDeleteAutomations,
  canCreateTask,
  canEditTask,
  onRefreshAll,
}) => {
  const [section, setSection] = useState<'automations' | 'tasks'>(initialSection);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Automation form state
  const [showAutoForm, setShowAutoForm] = useState(false);
  const [autoName, setAutoName] = useState('');
  const [autoDesc, setAutoDesc] = useState('');
  const [autoTrigger, setAutoTrigger] = useState<WhatsAppAutomationTrigger>('order_placed');
  const [condLogic, setCondLogic] = useState<'AND' | 'OR'>('AND');
  const [condField, setCondField] = useState<'' | WhatsAppAutomationCondition['field']>('');
  const [condOp, setCondOp] = useState<WhatsAppAutomationCondition['operator']>('gte');
  const [condVal, setCondVal] = useState('');
  const [actionType, setActionType] = useState<WhatsAppAutomationActionType>('add_tag');
  const [actionValue, setActionValue] = useState('');

  // Task form state
  const [showTaskForm, setShowTaskForm] = useState(false);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskType, setTaskType] = useState<
    'follow_up' | 'sales' | 'callback' | 'complaint' | 'support_case'
  >('follow_up');
  const [taskPriority, setTaskPriority] = useState<'low' | 'normal' | 'high' | 'urgent'>('normal');
  const [taskContactId, setTaskContactId] = useState('');
  const [taskAgentId, setTaskAgentId] = useState('');
  const [taskDueAt, setTaskDueAt] = useState('');
  const [taskStatusFilter, setTaskStatusFilter] = useState('all');

  const approvedTemplates = templates.filter((t) => t.metaStatus === 'APPROVED');

  const handleCreateAutomation = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const action: WhatsAppAutomationAction = { type: actionType };
      if (actionType === 'send_template') action.templateId = actionValue;
      else if (actionType === 'assign_agent') action.agentId = actionValue;
      else if (actionType === 'add_tag') action.tag = actionValue || 'automated';
      else if (actionType === 'create_task') action.taskTitle = actionValue || 'Automated Follow-Up';
      else if (actionType === 'update_contact_category') action.contactCategory = (actionValue || 'returning') as any;
      else action.noteText = actionValue || 'Triggered by WhatsApp CRM workflow';

      await createWhatsAppAutomation({
        name: autoName,
        description: autoDesc,
        triggerEvent: autoTrigger,
        conditionLogic: condLogic,
        conditions:
          condField && condVal.trim()
            ? [{ field: condField, operator: condOp, value: condVal.trim() }]
            : [],
        actions: [action],
        isEnabled: true,
      });

      setAutoName('');
      setAutoDesc('');
      setCondField('');
      setCondVal('');
      setActionValue('');
      setShowAutoForm(false);
      await onRefreshAll();
      setFeedback({ type: 'ok', text: 'Automation workflow created and enabled.' });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Failed to create workflow.' });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleAutomation = async (wf: WhatsAppAutomationRecord) => {
    setBusy(true);
    try {
      await updateWhatsAppAutomation(wf.id, { isEnabled: !wf.isEnabled });
      await onRefreshAll();
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Toggle failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAutomation = async (id: string) => {
    setBusy(true);
    try {
      await deleteWhatsAppAutomation(id);
      await onRefreshAll();
      setFeedback({ type: 'ok', text: 'Automation workflow deleted.' });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Delete failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      await createWhatsAppTask({
        title: taskTitle,
        description: taskDesc,
        taskType,
        priority: taskPriority,
        contactId: taskContactId || null,
        assignedAgentId: taskAgentId || null,
        dueAt: taskDueAt ? new Date(taskDueAt).toISOString() : null,
      });
      setTaskTitle('');
      setTaskDesc('');
      setTaskDueAt('');
      setShowTaskForm(false);
      await onRefreshAll();
      setFeedback({ type: 'ok', text: 'CRM task created.' });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Could not create task.' });
    } finally {
      setBusy(false);
    }
  };

  const handleTaskStatus = async (
    taskId: string,
    status: 'open' | 'in_progress' | 'completed' | 'cancelled'
  ) => {
    setBusy(true);
    try {
      await updateWhatsAppTask(taskId, { status });
      await onRefreshAll();
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Status update failed.' });
    } finally {
      setBusy(false);
    }
  };

  const filteredTasks = tasks.filter(
    (t) => taskStatusFilter === 'all' || t.status === taskStatusFilter
  );

  return (
    <div className="space-y-5">
      {feedback && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs flex items-center justify-between ${
            feedback.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="font-semibold">
            Dismiss
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
          <button
            type="button"
            onClick={() => setSection('automations')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md ${
              section === 'automations' ? 'bg-slate-900 text-white' : 'text-slate-600'
            }`}
          >
            Automations ({automations.length})
          </button>
          <button
            type="button"
            onClick={() => setSection('tasks')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md ${
              section === 'tasks' ? 'bg-slate-900 text-white' : 'text-slate-600'
            }`}
          >
            CRM Tasks & Follow-Ups ({tasks.length})
          </button>
        </div>

        {section === 'automations' && canManageAutomations && (
          <button
            type="button"
            onClick={() => setShowAutoForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
          >
            <Plus className="h-3.5 w-3.5" /> New Workflow
          </button>
        )}

        {section === 'tasks' && canCreateTask && (
          <button
            type="button"
            onClick={() => setShowTaskForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
          >
            <Plus className="h-3.5 w-3.5" /> New Task
          </button>
        )}
      </div>

      {/* AUTOMATION WORKFLOWS */}
      {section === 'automations' && (
        <div className="space-y-4">
          {showAutoForm && (
            <form
              onSubmit={handleCreateAutomation}
              className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 text-xs"
            >
              <h3 className="text-sm font-semibold text-slate-900">Build Automation Workflow</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  required
                  placeholder="Workflow Name (e.g. High-Value Order VIP Tag)"
                  value={autoName}
                  onChange={(e) => setAutoName(e.target.value)}
                  className="rounded-lg border border-slate-200 px-3 py-2"
                />
                <select
                  value={autoTrigger}
                  onChange={(e) => setAutoTrigger(e.target.value as WhatsAppAutomationTrigger)}
                  className="rounded-lg border border-slate-200 px-3 py-2 bg-white"
                >
                  {TRIGGER_OPTIONS.map((t) => (
                    <option key={t.value} value={t.value}>
                      Trigger: {t.label}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="Description (optional)"
                  value={autoDesc}
                  onChange={(e) => setAutoDesc(e.target.value)}
                  className="rounded-lg border border-slate-200 px-3 py-2"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5 pt-1">
                <select
                  value={condLogic}
                  onChange={(e) => setCondLogic(e.target.value as 'AND' | 'OR')}
                  className="rounded-lg border border-slate-200 px-3 py-2 bg-white"
                >
                  <option value="AND">Match ALL (AND)</option>
                  <option value="OR">Match ANY (OR)</option>
                </select>
                <select
                  value={condField}
                  onChange={(e) => setCondField(e.target.value as any)}
                  className="rounded-lg border border-slate-200 px-3 py-2 bg-white"
                >
                  <option value="">No condition (always run)</option>
                  <option value="order_total">Order Value (INR)</option>
                  <option value="payment_method">Payment Method</option>
                  <option value="order_status">Order Status</option>
                  <option value="message_text">Inbound Message Text</option>
                  <option value="customer_category">Customer Category</option>
                </select>
                <select
                  value={condOp}
                  onChange={(e) => setCondOp(e.target.value as any)}
                  className="rounded-lg border border-slate-200 px-3 py-2 bg-white"
                >
                  <option value="gte">&gt;= (At least)</option>
                  <option value="gt">&gt; (Greater than)</option>
                  <option value="eq">Equals</option>
                  <option value="contains">Contains</option>
                  <option value="lt">&lt; (Less than)</option>
                </select>
                <input
                  type="text"
                  placeholder="Condition value (e.g. 5000)"
                  value={condVal}
                  onChange={(e) => setCondVal(e.target.value)}
                  className="rounded-lg border border-slate-200 px-3 py-2"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1">
                <select
                  value={actionType}
                  onChange={(e) => setActionType(e.target.value as any)}
                  className="rounded-lg border border-slate-200 px-3 py-2 bg-white"
                >
                  <option value="send_template">Action: Send Meta-Approved Template</option>
                  <option value="add_tag">Action: Add Customer/Chat Tag</option>
                  <option value="assign_agent">Action: Assign Conversation to Agent</option>
                  <option value="create_task">Action: Create Follow-Up CRM Task</option>
                  <option value="update_contact_category">Action: Update Customer Category</option>
                  <option value="internal_note">Action: Add Internal Team Note</option>
                  <option value="notify_admin">Action: Notify Admin / Audit Log</option>
                </select>

                {actionType === 'send_template' ? (
                  <select
                    required
                    value={actionValue}
                    onChange={(e) => setActionValue(e.target.value)}
                    className="rounded-lg border border-slate-200 px-3 py-2 bg-white"
                  >
                    <option value="">Select Approved Template...</option>
                    {approvedTemplates.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.category})
                      </option>
                    ))}
                  </select>
                ) : actionType === 'assign_agent' ? (
                  <select
                    required
                    value={actionValue}
                    onChange={(e) => setActionValue(e.target.value)}
                    className="rounded-lg border border-slate-200 px-3 py-2 bg-white"
                  >
                    <option value="">Select Agent...</option>
                    {agents.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    required
                    value={actionValue}
                    onChange={(e) => setActionValue(e.target.value)}
                    placeholder="Action parameter (tag name, task title, category, or note)"
                    className="rounded-lg border border-slate-200 px-3 py-2"
                  />
                )}
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowAutoForm(false)}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-slate-900 px-4 py-1.5 font-medium text-white hover:bg-slate-800"
                >
                  Save Workflow
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            {automations.length === 0 ? (
              <div className="col-span-full rounded-xl border border-dashed border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
                <Workflow className="h-7 w-7 text-slate-300 mx-auto mb-2" />
                No automation workflows configured yet.
              </div>
            ) : (
              automations.map((wf) => (
                <div
                  key={wf.id}
                  className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{wf.name}</p>
                      <p className="text-xs text-slate-500">
                        Trigger: <span className="font-medium text-slate-700">{wf.triggerEvent.replace(/_/g, ' ')}</span> ·{' '}
                        {wf.executionCount} run(s)
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {canManageAutomations && (
                        <button
                          type="button"
                          onClick={() => handleToggleAutomation(wf)}
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium ${
                            wf.isEnabled
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : 'border-slate-200 bg-slate-50 text-slate-600'
                          }`}
                        >
                          <Power className="h-3 w-3" />
                          {wf.isEnabled ? 'Enabled' : 'Paused'}
                        </button>
                      )}
                      {canDeleteAutomations && (
                        <button
                          type="button"
                          onClick={() => handleDeleteAutomation(wf.id)}
                          className="p-1 text-rose-600 hover:text-rose-800"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-600">
                    Conditions ({wf.conditionLogic}):{' '}
                    {wf.conditions.length === 0
                      ? 'Always match'
                      : wf.conditions.map((c) => `${c.field} ${c.operator} ${c.value}`).join(` ${wf.conditionLogic} `)}
                  </p>
                  <p className="text-[11px] text-slate-600">
                    Actions: {wf.actions.map((a) => a.type.replace(/_/g, ' ')).join(' -> ')}
                  </p>
                </div>
              ))
            )}
          </div>

          {/* Execution Logs */}
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center gap-2">
              <Zap className="h-4 w-4 text-slate-500" />
              <h4 className="text-xs font-semibold text-slate-900">
                Recent Automation Execution Logs
              </h4>
            </div>
            <div className="overflow-x-auto max-h-64">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-2 font-medium">Timestamp</th>
                    <th className="px-4 py-2 font-medium">Workflow</th>
                    <th className="px-4 py-2 font-medium">Trigger</th>
                    <th className="px-4 py-2 font-medium">Status</th>
                    <th className="px-4 py-2 font-medium">Executed Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {automationLogs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                        No automation executions recorded yet.
                      </td>
                    </tr>
                  ) : (
                    automationLogs.slice(0, 30).map((log) => (
                      <tr key={log.id}>
                        <td className="px-4 py-2 tabular-nums text-slate-500">
                          {new Date(log.createdAt).toLocaleString()}
                        </td>
                        <td className="px-4 py-2 font-medium text-slate-900">
                          {log.automationName}
                        </td>
                        <td className="px-4 py-2">{log.triggerEvent.replace(/_/g, ' ')}</td>
                        <td className="px-4 py-2 capitalize">{log.status}</td>
                        <td className="px-4 py-2 text-slate-600">
                          {log.actionsSummary.join(' · ') || log.errorMessage || '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* CRM TASKS & FOLLOW-UPS */}
      {section === 'tasks' && (
        <div className="space-y-4">
          {showTaskForm && (
            <form
              onSubmit={handleCreateTask}
              className="rounded-xl border border-slate-200 bg-white p-4 grid grid-cols-1 md:grid-cols-3 gap-3 text-xs"
            >
              <input
                type="text"
                required
                placeholder="Task title (e.g. Call back regarding TV wall-mount)"
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                className="rounded-lg border border-slate-200 px-3 py-2"
              />
              <select
                value={taskType}
                onChange={(e) => setTaskType(e.target.value as any)}
                className="rounded-lg border border-slate-200 px-3 py-2 bg-white"
              >
                <option value="follow_up">Follow-up Reminder</option>
                <option value="sales">Sales Task</option>
                <option value="callback">Customer Callback</option>
                <option value="complaint">Complaint Ticket</option>
                <option value="support_case">Support Case</option>
              </select>
              <select
                value={taskPriority}
                onChange={(e) => setTaskPriority(e.target.value as any)}
                className="rounded-lg border border-slate-200 px-3 py-2 bg-white"
              >
                <option value="low">Low Priority</option>
                <option value="normal">Normal Priority</option>
                <option value="high">High Priority</option>
                <option value="urgent">Urgent Priority</option>
              </select>
              <select
                value={taskContactId}
                onChange={(e) => setTaskContactId(e.target.value)}
                className="rounded-lg border border-slate-200 px-3 py-2 bg-white"
              >
                <option value="">Link Contact (optional)</option>
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} (+{c.phoneE164})
                  </option>
                ))}
              </select>
              <select
                value={taskAgentId}
                onChange={(e) => setTaskAgentId(e.target.value)}
                className="rounded-lg border border-slate-200 px-3 py-2 bg-white"
              >
                <option value="">Assign Agent (optional)</option>
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
              <input
                type="datetime-local"
                value={taskDueAt}
                onChange={(e) => setTaskDueAt(e.target.value)}
                className="rounded-lg border border-slate-200 px-3 py-2"
              />
              <input
                type="text"
                placeholder="Notes / context (optional)"
                value={taskDesc}
                onChange={(e) => setTaskDesc(e.target.value)}
                className="md:col-span-2 rounded-lg border border-slate-200 px-3 py-2"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowTaskForm(false)}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-slate-900 text-white px-4 py-2 font-medium"
                >
                  Save Task
                </button>
              </div>
            </form>
          )}

          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="p-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ClipboardList className="h-4 w-4 text-slate-500" />
                <span className="text-xs font-semibold text-slate-900">CRM Task Queue</span>
              </div>
              <select
                value={taskStatusFilter}
                onChange={(e) => setTaskStatusFilter(e.target.value)}
                className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs bg-white"
              >
                <option value="all">All Statuses</option>
                <option value="open">Open</option>
                <option value="in_progress">In Progress</option>
                <option value="completed">Completed</option>
              </select>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Task</th>
                    <th className="px-4 py-2.5 font-medium">Type</th>
                    <th className="px-4 py-2.5 font-medium">Priority</th>
                    <th className="px-4 py-2.5 font-medium">Due</th>
                    <th className="px-4 py-2.5 font-medium">Status</th>
                    <th className="px-4 py-2.5 font-medium text-right">Update</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTasks.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                        No CRM tasks in this view.
                      </td>
                    </tr>
                  ) : (
                    filteredTasks.map((t) => (
                      <tr key={t.id}>
                        <td className="px-4 py-2.5">
                          <p className="font-medium text-slate-900">{t.title}</p>
                          {t.description && (
                            <p className="text-[11px] text-slate-500">{t.description}</p>
                          )}
                        </td>
                        <td className="px-4 py-2.5 capitalize">
                          {t.taskType.replace('_', ' ')}
                        </td>
                        <td className="px-4 py-2.5 capitalize">{t.priority}</td>
                        <td className="px-4 py-2.5 tabular-nums text-slate-500">
                          {t.dueAt ? new Date(t.dueAt).toLocaleString() : '—'}
                        </td>
                        <td className="px-4 py-2.5 capitalize font-medium">
                          {t.status.replace('_', ' ')}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          {canEditTask && t.status !== 'completed' ? (
                            <button
                              type="button"
                              onClick={() => handleTaskStatus(t.id, 'completed')}
                              className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-medium text-emerald-800 hover:bg-emerald-100"
                            >
                              <CheckCircle2 className="h-3 w-3" /> Complete
                            </button>
                          ) : (
                            <span className="text-slate-400">Done</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
