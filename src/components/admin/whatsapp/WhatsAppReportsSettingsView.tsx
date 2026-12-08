import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import type {
  WhatsAppAgentRecord,
  WhatsAppAuditLogRecord,
  WhatsAppIntegrationPublicView,
} from '../../../types/whatsappCrm';
import {
  exportWhatsAppReport,
  saveWhatsAppIntegration,
  testWhatsAppMetaConnection,
  upsertWhatsAppAgent,
} from '../../../services/whatsappCrmService';

interface Props {
  initialSection?: 'reports' | 'settings';
  integration: WhatsAppIntegrationPublicView | null;
  agents: WhatsAppAgentRecord[];
  auditLogs: WhatsAppAuditLogRecord[];
  canExport: boolean;
  canConfigure: boolean;
  canManageAgents: boolean;
  onRefreshAll: () => Promise<void>;
}

const REPORT_TYPES = [
  {
    id: 'agent_performance',
    label: 'Agent Performance Report',
    desc: 'Assigned conversations, resolutions, messages sent, open/completed tasks per agent.',
  },
  {
    id: 'campaign_performance',
    label: 'Campaign Performance Report',
    desc: 'Sent, delivered, read, failed rates, and attributed order revenue per campaign.',
  },
  {
    id: 'customer_engagement',
    label: 'Customer Engagement & Opt-In Report',
    desc: 'Normalized WhatsApp contacts, categories, consent statuses, orders, and spend.',
  },
  {
    id: 'message_delivery',
    label: 'Message Delivery Ledger',
    desc: 'Complete inbound and outbound WhatsApp message timeline with Meta message IDs.',
  },
  {
    id: 'failed_messages',
    label: 'Failed Messages & Meta Error Diagnostics',
    desc: 'Undelivered outbound messages with Meta Cloud API error codes and messages.',
  },
] as const;

export const WhatsAppReportsSettingsView: React.FC<Props> = ({
  initialSection = 'settings',
  integration,
  agents,
  auditLogs,
  canExport,
  canConfigure,
  canManageAgents,
  onRefreshAll,
}) => {
  const [section, setSection] = useState<'reports' | 'settings'>(initialSection);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  // Report export state
  const [reportPreset, setReportPreset] = useState('30d');

  // Meta Integration Settings form state
  const [businessAccountName, setBusinessAccountName] = useState(
    integration?.businessAccountName || 'Javed Electronics'
  );
  const [wabaId, setWabaId] = useState(integration?.wabaId || '');
  const [phoneNumberId, setPhoneNumberId] = useState(integration?.phoneNumberId || '');
  const [displayPhoneNumber, setDisplayPhoneNumber] = useState(
    integration?.displayPhoneNumber || ''
  );
  const [apiVersion, setApiVersion] = useState(integration?.apiVersion || 'v21.0');
  const [accessToken, setAccessToken] = useState('');
  const [appSecret, setAppSecret] = useState('');
  const [webhookVerifyToken, setWebhookVerifyToken] = useState('');
  const [webhookUrl, setWebhookUrl] = useState(integration?.webhookUrl || '');

  // Agent roster form
  const [agentUserId, setAgentUserId] = useState('');
  const [agentName, setAgentName] = useState('');
  const [agentEmail, setAgentEmail] = useState('');
  const [agentRole, setAgentRole] = useState<'crm_manager' | 'crm_agent' | 'crm_viewer'>(
    'crm_agent'
  );

  const handleExport = async (
    reportType: (typeof REPORT_TYPES)[number]['id'],
    format: 'xlsx' | 'csv'
  ) => {
    setBusy(true);
    setFeedback(null);
    try {
      const { filename, blob } = await exportWhatsAppReport({
        reportType,
        format,
        preset: reportPreset,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setFeedback({ type: 'ok', text: `Downloaded ${filename}.` });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Report export failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveIntegration = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      await saveWhatsAppIntegration({
        businessAccountName,
        wabaId,
        phoneNumberId,
        displayPhoneNumber,
        apiVersion,
        accessToken: accessToken.trim() || undefined,
        appSecret: appSecret.trim() || undefined,
        webhookVerifyToken: webhookVerifyToken.trim() || undefined,
        webhookUrl: webhookUrl.trim() || undefined,
      });
      setAccessToken('');
      setAppSecret('');
      setWebhookVerifyToken('');
      await onRefreshAll();
      setFeedback({
        type: 'ok',
        text: 'Meta WhatsApp Cloud API configuration saved securely on the server. Click "Test Meta Connection" to verify live connectivity.',
      });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Could not save integration settings.' });
    } finally {
      setBusy(false);
    }
  };

  const handleTestConnection = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await testWhatsAppMetaConnection();
      await onRefreshAll();
      if (res.ok) {
        setFeedback({ type: 'ok', text: res.message || 'Connected to Meta WhatsApp Cloud API.' });
      } else {
        setFeedback({
          type: 'err',
          text: res.error || 'Meta WhatsApp Cloud API connection test failed.',
        });
      }
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Connection test failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleAddAgent = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      await upsertWhatsAppAgent({
        userId: agentUserId.trim() || `agent_${Date.now()}`,
        name: agentName.trim(),
        email: agentEmail.trim() || undefined,
        crmRole: agentRole,
        isOnline: true,
      });
      setAgentUserId('');
      setAgentName('');
      setAgentEmail('');
      await onRefreshAll();
      setFeedback({ type: 'ok', text: 'CRM agent saved to roster.' });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Failed to save agent.' });
    } finally {
      setBusy(false);
    }
  };

  const copyWebhookUrl = async () => {
    const val = integration?.webhookUrl || `${window.location.origin}/api/whatsapp/webhook`;
    try {
      await navigator.clipboard.writeText(val);
      setCopiedWebhook(true);
      setTimeout(() => setCopiedWebhook(false), 2000);
    } catch {
      // Clipboard blocked in sandbox
    }
  };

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

      <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
        <button
          type="button"
          onClick={() => setSection('reports')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md ${
            section === 'reports' ? 'bg-slate-900 text-white' : 'text-slate-600'
          }`}
        >
          Reports & Audit Logs
        </button>
        <button
          type="button"
          onClick={() => setSection('settings')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md ${
            section === 'settings' ? 'bg-slate-900 text-white' : 'text-slate-600'
          }`}
        >
          Meta Cloud API & Team Agents
        </button>
      </div>

      {/* REPORTS & AUDIT LOGS */}
      {section === 'reports' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Exportable CRM Performance Reports (XLSX & CSV)
                </h3>
                <p className="text-xs text-slate-500">
                  Generated server-side using live WhatsApp CRM records. Every export is recorded in the audit log.
                </p>
              </div>
              <select
                value={reportPreset}
                onChange={(e) => setReportPreset(e.target.value)}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs bg-white"
              >
                <option value="today">Today</option>
                <option value="yesterday">Yesterday</option>
                <option value="7d">Last 7 Days</option>
                <option value="30d">Last 30 Days</option>
              </select>
            </div>

            <div className="divide-y divide-slate-100">
              {REPORT_TYPES.map((rep) => (
                <div
                  key={rep.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-xs font-semibold text-slate-900">{rep.label}</p>
                    <p className="text-[11px] text-slate-500">{rep.desc}</p>
                  </div>
                  {canExport && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleExport(rep.id, 'xlsx')}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                      >
                        <Download className="h-3.5 w-3.5" /> XLSX
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleExport(rep.id, 'csv')}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        <Download className="h-3.5 w-3.5" /> CSV
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Append-only Audit Logs */}
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-slate-500" />
                <h4 className="text-xs font-semibold text-slate-900">
                  WhatsApp CRM Security & Compliance Audit Log (Append-Only)
                </h4>
              </div>
              <span className="text-[11px] text-slate-500">{auditLogs.length} entries</span>
            </div>
            <div className="overflow-x-auto max-h-72">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-2 font-medium">Timestamp</th>
                    <th className="px-4 py-2 font-medium">Actor</th>
                    <th className="px-4 py-2 font-medium">Action</th>
                    <th className="px-4 py-2 font-medium">Resource</th>
                    <th className="px-4 py-2 font-medium">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {auditLogs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                        No audit events recorded yet.
                      </td>
                    </tr>
                  ) : (
                    auditLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="px-4 py-2 tabular-nums text-slate-500">
                          {new Date(log.createdAt).toLocaleString()}
                        </td>
                        <td className="px-4 py-2 font-medium text-slate-900">
                          {log.actorName} ({log.actorRole})
                        </td>
                        <td className="px-4 py-2 font-mono text-[11px]">{log.action}</td>
                        <td className="px-4 py-2 text-slate-600">{log.resourceType}</td>
                        <td className="px-4 py-2 text-slate-500 truncate max-w-xs">
                          {JSON.stringify(log.metadata)}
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

      {/* META CLOUD API SETTINGS & AGENT ROSTER */}
      {section === 'settings' && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
          <div className="xl:col-span-2 space-y-5">
            {/* Explicit Honest Connection Status Card */}
            <div
              className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                integration?.connectionStatus === 'connected'
                  ? 'border-emerald-200 bg-emerald-50/70'
                  : integration?.connectionStatus === 'error'
                    ? 'border-rose-200 bg-rose-50/70'
                    : 'border-amber-200 bg-amber-50/70'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {integration?.connectionStatus === 'connected' ? (
                  <CheckCircle2 className="h-5 w-5 text-emerald-700 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
                )}
                <div className="text-xs">
                  <p className="font-semibold text-slate-900">
                    Official Meta Cloud API Status:{' '}
                    {integration?.connectionStatus === 'connected'
                      ? 'Connected'
                      : integration?.connectionStatus === 'error'
                        ? 'Connection Error'
                        : 'Not Connected'}
                  </p>
                  <p className="text-slate-600 mt-0.5">
                    {integration?.connectionStatus === 'connected'
                      ? `Verified Business Number: ${integration.displayPhoneNumber || integration.phoneNumberId} · Last verified ${integration.lastHealthCheckAt ? new Date(integration.lastHealthCheckAt).toLocaleString() : ''}`
                      : integration?.lastError ||
                        'Credentials are missing or unverified. No simulated WhatsApp delivery is enabled.'}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Secrets stored securely on backend · Access Token:{' '}
                    <strong>{integration?.hasAccessToken ? 'Configured' : 'Missing'}</strong> · App
                    Secret: <strong>{integration?.hasAppSecret ? 'Configured' : 'Missing'}</strong>{' '}
                    · Verify Token:{' '}
                    <strong>
                      {integration?.hasWebhookVerifyToken ? 'Configured' : 'Missing'}
                    </strong>
                  </p>
                </div>
              </div>
              {canConfigure && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleTestConnection}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800 shrink-0 self-start sm:self-center"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
                  Test Meta Connection
                </button>
              )}
            </div>

            {/* Configuration Form */}
            <form
              onSubmit={handleSaveIntegration}
              className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 text-xs"
            >
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-slate-600" />
                <h3 className="text-sm font-semibold text-slate-900">
                  Meta WhatsApp Business Platform Cloud API Configuration
                </h3>
              </div>
              <p className="text-slate-500">
                Secrets are encrypted at rest with AES-256-GCM on the server (or loaded from server{' '}
                <code>.env</code> variables) and never exposed in frontend code. Leave secret inputs blank to keep existing values.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Business Account Name
                  </label>
                  <input
                    type="text"
                    disabled={!canConfigure}
                    value={businessAccountName}
                    onChange={(e) => setBusinessAccountName(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Graph API Version
                  </label>
                  <input
                    type="text"
                    disabled={!canConfigure}
                    value={apiVersion}
                    onChange={(e) => setApiVersion(e.target.value)}
                    placeholder="v21.0"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    WhatsApp Business Account ID (WABA ID)
                  </label>
                  <input
                    type="text"
                    disabled={!canConfigure}
                    value={wabaId}
                    onChange={(e) => setWabaId(e.target.value)}
                    placeholder="e.g. 102938475610293"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Phone Number ID
                  </label>
                  <input
                    type="text"
                    disabled={!canConfigure}
                    value={phoneNumberId}
                    onChange={(e) => setPhoneNumberId(e.target.value)}
                    placeholder="e.g. 112233445566778"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Display Phone Number
                  </label>
                  <input
                    type="text"
                    disabled={!canConfigure}
                    value={displayPhoneNumber}
                    onChange={(e) => setDisplayPhoneNumber(e.target.value)}
                    placeholder="+91 98390 12345"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Webhook Callback URL (Configure in Meta App)
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      disabled={!canConfigure}
                      value={
                        webhookUrl ||
                        integration?.webhookUrl ||
                        `${window.location.origin}/api/whatsapp/webhook`
                      }
                      onChange={(e) => setWebhookUrl(e.target.value)}
                      className="flex-1 rounded-lg border border-slate-200 px-3 py-2 font-mono text-[11px]"
                    />
                    <button
                      type="button"
                      onClick={copyWebhookUrl}
                      className="rounded-lg border border-slate-200 px-2.5 text-slate-700 hover:bg-slate-50"
                      title="Copy Webhook URL"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {copiedWebhook && (
                    <span className="text-[10px] text-emerald-700">Copied to clipboard</span>
                  )}
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Permanent System User Access Token (Write-Only)
                  </label>
                  <input
                    type="password"
                    disabled={!canConfigure}
                    value={accessToken}
                    onChange={(e) => setAccessToken(e.target.value)}
                    placeholder={
                      integration?.hasAccessToken
                        ? '•••••••• (configured — enter new token to rotate)'
                        : 'EAAG...'
                    }
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Meta App Secret (HMAC-SHA256 Webhook Verification)
                  </label>
                  <input
                    type="password"
                    disabled={!canConfigure}
                    value={appSecret}
                    onChange={(e) => setAppSecret(e.target.value)}
                    placeholder={
                      integration?.hasAppSecret ? '•••••••• (configured)' : 'Meta App Secret'
                    }
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Webhook Verify Token
                  </label>
                  <input
                    type="password"
                    disabled={!canConfigure}
                    value={webhookVerifyToken}
                    onChange={(e) => setWebhookVerifyToken(e.target.value)}
                    placeholder={
                      integration?.hasWebhookVerifyToken
                        ? '•••••••• (configured)'
                        : 'Custom random secret string'
                    }
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono"
                  />
                </div>
              </div>

              {canConfigure && (
                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-lg bg-emerald-600 px-4 py-2 font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    Save Meta API Settings
                  </button>
                </div>
              )}
            </form>

            {/* Agent Roster Management */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 text-xs">
              <div className="flex items-center gap-2">
                <UserPlus className="h-4 w-4 text-slate-600" />
                <h3 className="text-sm font-semibold text-slate-900">
                  WhatsApp CRM Team Agents ({agents.length})
                </h3>
              </div>

              {canManageAgents && (
                <form onSubmit={handleAddAgent} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <input
                    type="text"
                    required
                    placeholder="Agent Full Name"
                    value={agentName}
                    onChange={(e) => setAgentName(e.target.value)}
                    className="rounded-lg border border-slate-200 px-3 py-1.5"
                  />
                  <input
                    type="text"
                    placeholder="Staff User ID (optional)"
                    value={agentUserId}
                    onChange={(e) => setAgentUserId(e.target.value)}
                    className="rounded-lg border border-slate-200 px-3 py-1.5"
                  />
                  <select
                    value={agentRole}
                    onChange={(e) => setAgentRole(e.target.value as any)}
                    className="rounded-lg border border-slate-200 px-2.5 py-1.5 bg-white"
                  >
                    <option value="crm_agent">CRM Agent</option>
                    <option value="crm_manager">CRM Manager</option>
                    <option value="crm_viewer">CRM Viewer (Read-Only)</option>
                  </select>
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-lg bg-slate-900 text-white px-3 py-1.5 font-medium"
                  >
                    Add Agent
                  </button>
                </form>
              )}

              <div className="divide-y divide-slate-100">
                {agents.length === 0 ? (
                  <p className="text-slate-500 py-3">
                    No CRM agents registered yet. Add your support & sales staff to enable inbox assignment.
                  </p>
                ) : (
                  agents.map((a) => (
                    <div key={a.id} className="py-2 flex items-center justify-between">
                      <div>
                        <p className="font-medium text-slate-900">{a.name}</p>
                        <p className="text-[11px] text-slate-500">
                          {a.userId} · {a.crmRole.replace('_', ' ')}
                        </p>
                      </div>
                      <span className="text-[11px] text-emerald-700 font-medium">
                        {a.isAvailable ? 'Active' : 'Offline'}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Meta Developer Setup Guide */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 text-xs h-fit">
            <h3 className="text-sm font-semibold text-slate-900">
              Meta WhatsApp Cloud API Setup Checklist
            </h3>
            <ol className="list-decimal list-inside space-y-2 text-slate-600 leading-relaxed">
              <li>
                Open <strong>Meta for Developers</strong> and create a Business App with the{' '}
                <strong>WhatsApp</strong> product enabled.
              </li>
              <li>
                Create a <strong>System User</strong> in Meta Business Settings, assign your WhatsApp Business Account (WABA), and generate a{' '}
                <strong>Permanent Access Token</strong> with{' '}
                <code>whatsapp_business_messaging</code> and{' '}
                <code>whatsapp_business_management</code> permissions.
              </li>
              <li>
                Copy your <strong>WABA ID</strong>, <strong>Phone Number ID</strong>, and{' '}
                <strong>App Secret</strong> into server environment variables or the secure form on the left.
              </li>
              <li>
                In Meta App &rarr; WhatsApp &rarr; Configuration, set the Webhook Callback URL to{' '}
                <code className="break-all">/api/whatsapp/webhook</code> and enter your matching{' '}
                <strong>Verify Token</strong>.
              </li>
              <li>
                Subscribe the webhook to the <strong>messages</strong> field to receive real-time customer replies, delivery confirmations, read receipts, and failure diagnostics.
              </li>
              <li>
                Create and approve your Utility/Marketing message templates in Meta WhatsApp Manager, then click{' '}
                <strong>Sync Approved Templates from Meta</strong>.
              </li>
            </ol>
          </div>
        </div>
      )}
    </div>
  );
};
