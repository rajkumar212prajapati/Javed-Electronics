import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  CheckCheck,
  Clock,
  MessageSquare,
  RefreshCw,
  Send,
  TrendingUp,
  Users,
} from 'lucide-react';
import type {
  WhatsAppDashboardAnalytics,
  WhatsAppIntegrationPublicView,
} from '../../../types/whatsappCrm';

interface Props {
  analytics: WhatsAppDashboardAnalytics | null;
  integration: WhatsAppIntegrationPublicView | null;
  loading: boolean;
  datePreset: string;
  customFrom: string;
  customTo: string;
  onChangeDatePreset: (preset: string) => void;
  onChangeCustomRange: (from: string, to: string) => void;
  onRefresh: () => void;
  onNavigateTab: (tab: string) => void;
}

const DATE_PRESETS = [
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: '7d', label: 'Last 7 Days' },
  { id: '30d', label: 'Last 30 Days' },
  { id: 'custom', label: 'Custom Range' },
];

export const WhatsAppDashboardView: React.FC<Props> = ({
  analytics,
  integration,
  loading,
  datePreset,
  customFrom,
  customTo,
  onChangeDatePreset,
  onChangeCustomRange,
  onRefresh,
  onNavigateTab,
}) => {
  const [chartMetric, setChartMetric] = useState<'all' | 'delivery' | 'failed'>('all');

  const kpis = analytics?.kpis;
  const maxTrendValue = useMemo(() => {
    const rows = analytics?.dailyTrend || [];
    let maxVal = 1;
    for (const r of rows) {
      maxVal = Math.max(maxVal, r.sent, r.received, r.delivered, r.read, r.failed);
    }
    return maxVal;
  }, [analytics]);

  const kpiCards = [
    {
      label: 'Total WhatsApp Contacts',
      value: kpis ? kpis.totalContacts.toLocaleString('en-IN') : '—',
      sub: kpis ? `${kpis.optedInContacts} opted in · ${kpis.suppressedContacts} suppressed` : 'Loading...',
      icon: Users,
    },
    {
      label: 'Total Conversations',
      value: kpis ? kpis.totalConversations.toLocaleString('en-IN') : '—',
      sub: kpis ? `${kpis.activeConversations} active · ${kpis.resolvedConversations} resolved` : '',
      icon: MessageSquare,
    },
    {
      label: 'Active Conversations',
      value: kpis ? kpis.activeConversations.toLocaleString('en-IN') : '—',
      sub: kpis ? `${kpis.unreadMessages} unread · ${kpis.pendingCustomerReplies} pending reply` : '',
      icon: Clock,
    },
    {
      label: 'Unread Messages',
      value: kpis ? kpis.unreadMessages.toLocaleString('en-IN') : '—',
      sub: kpis ? `${kpis.pendingCustomerReplies} waiting on agent` : '',
      icon: MessageSquare,
    },
    {
      label: 'Pending Customer Replies',
      value: kpis ? kpis.pendingCustomerReplies.toLocaleString('en-IN') : '—',
      sub: 'Open threads awaiting response',
      icon: Clock,
    },
    {
      label: 'Resolved Conversations',
      value: kpis ? kpis.resolvedConversations.toLocaleString('en-IN') : '—',
      sub: 'Closed or marked resolved',
      icon: CheckCheck,
    },
    {
      label: 'Messages Sent',
      value: kpis ? kpis.totalMessagesSent.toLocaleString('en-IN') : '—',
      sub: kpis ? `${kpis.totalMessagesReceived} received in range` : '',
      icon: Send,
    },
    {
      label: 'Messages Received',
      value: kpis ? kpis.totalMessagesReceived.toLocaleString('en-IN') : '—',
      sub: 'Inbound Meta webhook events',
      icon: MessageSquare,
    },
    {
      label: 'Campaign Delivery Rate',
      value: kpis ? `${kpis.campaignDeliveryRate}%` : '—',
      sub: 'Confirmed delivered via Meta webhook',
      icon: TrendingUp,
    },
    {
      label: 'Message Read Rate',
      value: kpis ? `${kpis.readRate}%` : '—',
      sub: 'Confirmed read receipts',
      icon: CheckCheck,
    },
    {
      label: 'Failed Messages',
      value: kpis ? kpis.failedMessages.toLocaleString('en-IN') : '—',
      sub: 'Meta API or undeliverable failures',
      icon: AlertTriangle,
      tone: kpis && kpis.failedMessages > 0 ? 'danger' : 'default',
    },
    {
      label: 'Customer Conversion Rate',
      value: kpis ? `${kpis.customerConversionRate}%` : '—',
      sub: kpis ? `₹${Math.round(kpis.attributedRevenue).toLocaleString('en-IN')} campaign revenue` : '',
      icon: BarChart3,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Meta Connection Status Notice (Honest, Zero Fake Connections) */}
      {integration && integration.connectionStatus !== 'connected' && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-sm text-amber-900">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">
                WhatsApp Business Cloud API: {integration.connectionStatus === 'error' ? 'Connection Error' : 'Not Connected'}
              </p>
              <p className="text-xs text-amber-800 mt-0.5">
                {integration.lastError ||
                  'Configure your official Meta Phone Number ID, WABA ID, Permanent Access Token, App Secret, and Webhook Verify Token to send live WhatsApp messages.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('settings')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-900 text-white text-xs font-medium hover:bg-amber-800 transition-colors shrink-0 self-start sm:self-center"
          >
            Configure Meta API
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Header & Date Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 tracking-tight">
            WhatsApp CRM Overview
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Real-time messaging throughput, campaign conversion, and agent response performance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex flex-wrap rounded-lg border border-slate-200 bg-white p-0.5">
            {DATE_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onChangeDatePreset(p.id)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  datePreset === p.id
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {datePreset === 'custom' && (
            <div className="flex items-center gap-1.5 text-xs">
              <input
                type="date"
                value={customFrom}
                onChange={(e) => onChangeCustomRange(e.target.value, customTo)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800"
              />
              <span className="text-slate-400">to</span>
              <input
                type="date"
                value={customTo}
                onChange={(e) => onChangeCustomRange(customFrom, e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800"
              />
            </div>
          )}

          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* 12-Metric KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col justify-between"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500">{card.label}</span>
                <Icon
                  className={`h-4 w-4 ${
                    card.tone === 'danger' ? 'text-rose-600' : 'text-slate-400'
                  }`}
                />
              </div>
              <div
                className={`mt-2 text-2xl font-semibold tracking-tight tabular-nums ${
                  card.tone === 'danger' ? 'text-rose-700' : 'text-slate-900'
                }`}
              >
                {card.value}
              </div>
              <p className="mt-1 text-[11px] text-slate-500 truncate">{card.sub}</p>
            </div>
          );
        })}
      </div>

      {/* Graphical Message Trend + Agent Performance */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="xl:col-span-2 rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Daily Message Volume & Delivery Funnel
              </h3>
              <p className="text-xs text-slate-500">
                Sent, received, delivered, read, and failed WhatsApp events by day
              </p>
            </div>
            <div className="inline-flex rounded-lg border border-slate-200 p-0.5 text-xs">
              {[
                { id: 'all', label: 'Sent vs Received' },
                { id: 'delivery', label: 'Delivered & Read' },
                { id: 'failed', label: 'Failures' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setChartMetric(m.id as any)}
                  className={`px-2.5 py-1 rounded-md font-medium ${
                    chartMetric === m.id
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {!analytics || analytics.dailyTrend.length === 0 ? (
            <div className="h-52 flex flex-col items-center justify-center text-center border border-dashed border-slate-200 rounded-lg bg-slate-50/50 px-4">
              <BarChart3 className="h-7 w-7 text-slate-300 mb-2" />
              <p className="text-sm font-medium text-slate-700">No message traffic in this period</p>
              <p className="text-xs text-slate-500 mt-0.5 max-w-sm">
                Once real WhatsApp messages are sent or received via Meta Cloud API webhooks, daily analytics appear here automatically.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="h-52 flex items-end gap-2 pt-4 overflow-x-auto pb-2">
                {analytics.dailyTrend.map((day) => {
                  const primary =
                    chartMetric === 'all'
                      ? day.sent
                      : chartMetric === 'delivery'
                        ? day.delivered
                        : day.failed;
                  const secondary =
                    chartMetric === 'all'
                      ? day.received
                      : chartMetric === 'delivery'
                        ? day.read
                        : 0;
                  const h1 = Math.max(4, Math.round((primary / maxTrendValue) * 160));
                  const h2 = Math.max(
                    secondary > 0 ? 4 : 0,
                    Math.round((secondary / maxTrendValue) * 160)
                  );
                  return (
                    <div
                      key={day.date}
                      className="flex flex-col items-center min-w-[44px] flex-1 gap-1.5"
                    >
                      <div className="flex items-end gap-1 h-40">
                        <div
                          title={`${day.date}: ${primary}`}
                          style={{ height: `${h1}px` }}
                          className={`w-3.5 rounded-t ${
                            chartMetric === 'failed' ? 'bg-rose-500' : 'bg-emerald-600'
                          }`}
                        />
                        {chartMetric !== 'failed' && (
                          <div
                            title={`${day.date}: ${secondary}`}
                            style={{ height: `${h2}px` }}
                            className="w-3.5 rounded-t bg-slate-800"
                          />
                        )}
                      </div>
                      <span className="text-[10px] text-slate-500 tabular-nums">
                        {day.date.slice(5)}
                      </span>
                    </div>
                  );
                })}
              </div>
              <div className="flex items-center gap-4 text-xs text-slate-600 pt-1 border-t border-slate-100">
                {chartMetric === 'all' && (
                  <>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600" /> Outbound Sent
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-slate-800" /> Inbound Received
                    </span>
                  </>
                )}
                {chartMetric === 'delivery' && (
                  <>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600" /> Delivered
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-slate-800" /> Read
                    </span>
                  </>
                )}
                {chartMetric === 'failed' && (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-rose-500" /> Failed Deliveries
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Agent Performance Leaderboard */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Agent Performance</h3>
              <p className="text-xs text-slate-500">Assigned chats, resolutions, and tasks</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('reports')}
              className="text-xs font-medium text-emerald-700 hover:text-emerald-800"
            >
              Export
            </button>
          </div>
          {!analytics || analytics.agentPerformance.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8 text-xs text-slate-500">
              No CRM agents registered yet. Add team agents in Settings or assign chats in the Inbox.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {analytics.agentPerformance.map((agent) => (
                <div key={agent.agentId} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{agent.agentName}</p>
                    <p className="text-[11px] text-slate-500">
                      {agent.crmRole.replace('_', ' ')} · {agent.messagesSent} sent · {agent.openTasks} open tasks
                    </p>
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <p className="text-sm font-semibold text-slate-900">
                      {agent.resolvedConversations}/{agent.assignedConversations}
                    </p>
                    <p className="text-[10px] text-slate-500">resolved</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Campaign Performance Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Recent Campaign Performance</h3>
            <p className="text-xs text-slate-500">
              Delivery, read, failure rates, and attributed order revenue
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('campaigns')}
            className="text-xs font-medium text-emerald-700 hover:text-emerald-800"
          >
            Manage Campaigns
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-2.5 font-medium">Campaign</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium text-right">Recipients</th>
                <th className="px-4 py-2.5 font-medium text-right">Sent</th>
                <th className="px-4 py-2.5 font-medium text-right">Delivery Rate</th>
                <th className="px-4 py-2.5 font-medium text-right">Read Rate</th>
                <th className="px-4 py-2.5 font-medium text-right">Failed</th>
                <th className="px-4 py-2.5 font-medium text-right">Revenue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {!analytics || analytics.campaignSummary.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                    No WhatsApp campaigns created yet.
                  </td>
                </tr>
              ) : (
                analytics.campaignSummary.slice(0, 8).map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 font-medium text-slate-900">{c.name}</td>
                    <td className="px-4 py-2.5 capitalize text-slate-600">
                      {c.status.replace('_', ' ')}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{c.totalRecipients}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{c.sentCount}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-emerald-700 font-medium">
                      {c.deliveryRate}%
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{c.readRate}%</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-rose-700">
                      {c.failedCount}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums font-medium">
                      ₹{Math.round(c.attributedRevenue).toLocaleString('en-IN')}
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
