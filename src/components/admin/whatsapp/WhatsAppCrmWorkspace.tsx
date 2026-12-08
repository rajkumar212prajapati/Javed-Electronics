import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  ClipboardList,
  FileBarChart2,
  FileText,
  Inbox,
  Megaphone,
  Settings,
  Users,
  Workflow,
} from 'lucide-react';
import { useStore } from '../../../context/StoreContext';
import { ServerAdminSessionUnlockCard } from '../ServerAdminSessionUnlockCard';
import { WhatsAppDashboardView } from './WhatsAppDashboardView';
import { WhatsAppInboxView } from './WhatsAppInboxView';
import { WhatsAppContactsSegmentsView } from './WhatsAppContactsSegmentsView';
import { WhatsAppCampaignsTemplatesView } from './WhatsAppCampaignsTemplatesView';
import { WhatsAppAutomationsTasksView } from './WhatsAppAutomationsTasksView';
import { WhatsAppReportsSettingsView } from './WhatsAppReportsSettingsView';
import {
  fetchSuppressionList,
  fetchWhatsAppAgents,
  fetchWhatsAppAnalytics,
  fetchWhatsAppAuditLogs,
  fetchWhatsAppAutomationLogs,
  fetchWhatsAppAutomations,
  fetchWhatsAppCampaigns,
  fetchWhatsAppContacts,
  fetchWhatsAppConversations,
  fetchWhatsAppIntegration,
  fetchWhatsAppSegments,
  fetchWhatsAppTasks,
  fetchWhatsAppTemplates,
  isWhatsAppSessionReady,
  subscribeWhatsAppEvents,
} from '../../../services/whatsappCrmService';
import type {
  WhatsAppAgentRecord,
  WhatsAppAuditLogRecord,
  WhatsAppAutomationLogRecord,
  WhatsAppAutomationRecord,
  WhatsAppCampaignRecord,
  WhatsAppContactRecord,
  WhatsAppConversationListItem,
  WhatsAppDashboardAnalytics,
  WhatsAppIntegrationPublicView,
  WhatsAppSegmentRecord,
  WhatsAppSuppressionRecord,
  WhatsAppTaskRecord,
  WhatsAppTemplateRecord,
} from '../../../types/whatsappCrm';

type CrmTabId =
  | 'dashboard'
  | 'inbox'
  | 'contacts'
  | 'campaigns'
  | 'templates'
  | 'automations'
  | 'tasks'
  | 'reports'
  | 'settings';

export const WhatsAppCrmWorkspace: React.FC = () => {
  const { accounts, orders, products, checkPermission } = useStore();

  const [activeTab, setActiveTab] = useState<CrmTabId>('dashboard');
  const [sessionReady, setSessionReady] = useState<boolean>(isWhatsAppSessionReady());
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Date filters for Dashboard
  const [datePreset, setDatePreset] = useState('30d');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');

  // Inbox filters & selection
  const [inboxView, setInboxView] = useState<'my' | 'unassigned' | 'all'>('all');
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null);

  // Server state
  const [integration, setIntegration] = useState<WhatsAppIntegrationPublicView | null>(null);
  const [analytics, setAnalytics] = useState<WhatsAppDashboardAnalytics | null>(null);
  const [conversations, setConversations] = useState<WhatsAppConversationListItem[]>([]);
  const [contacts, setContacts] = useState<WhatsAppContactRecord[]>([]);
  const [segments, setSegments] = useState<WhatsAppSegmentRecord[]>([]);
  const [suppressionList, setSuppressionList] = useState<WhatsAppSuppressionRecord[]>([]);
  const [templates, setTemplates] = useState<WhatsAppTemplateRecord[]>([]);
  const [campaigns, setCampaigns] = useState<WhatsAppCampaignRecord[]>([]);
  const [automations, setAutomations] = useState<WhatsAppAutomationRecord[]>([]);
  const [automationLogs, setAutomationLogs] = useState<WhatsAppAutomationLogRecord[]>([]);
  const [tasks, setTasks] = useState<WhatsAppTaskRecord[]>([]);
  const [agents, setAgents] = useState<WhatsAppAgentRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<WhatsAppAuditLogRecord[]>([]);

  // RBAC capabilities
  const canCreate = checkPermission('whatsapp_crm', 'create').allowed;
  const canEdit = checkPermission('whatsapp_crm', 'edit').allowed;
  const canAssign = checkPermission('whatsapp_crm', 'assign').allowed;
  const canPublish = checkPermission('whatsapp_crm', 'publish').allowed;
  const canManage = checkPermission('whatsapp_crm', 'manage').allowed;
  const canDelete = checkPermission('whatsapp_crm', 'delete').allowed;
  const canImport = checkPermission('whatsapp_crm', 'import').allowed;
  const canExport = checkPermission('whatsapp_crm', 'export').allowed;
  const canConfigure = checkPermission('whatsapp_crm', 'configure').allowed;
  const hasFinancePermission = checkPermission('finance', 'approve').allowed;

  const refreshAll = useCallback(async () => {
    if (!isWhatsAppSessionReady()) {
      setSessionReady(false);
      return;
    }
    setSessionReady(true);
    setLoading(true);
    setLoadError(null);
    try {
      const [
        intg,
        dash,
        convs,
        ctcs,
        segs,
        supp,
        tpls,
        camps,
        autos,
        aLogs,
        tks,
        agts,
        audits,
      ] = await Promise.all([
        fetchWhatsAppIntegration(),
        fetchWhatsAppAnalytics({
          preset: datePreset,
          from: datePreset === 'custom' ? customFrom : undefined,
          to: datePreset === 'custom' ? customTo : undefined,
        }),
        fetchWhatsAppConversations({ view: inboxView }),
        fetchWhatsAppContacts(),
        fetchWhatsAppSegments(),
        fetchSuppressionList(),
        fetchWhatsAppTemplates(),
        fetchWhatsAppCampaigns(),
        fetchWhatsAppAutomations(),
        fetchWhatsAppAutomationLogs(80),
        fetchWhatsAppTasks(),
        fetchWhatsAppAgents(),
        fetchWhatsAppAuditLogs(100),
      ]);
      setIntegration(intg);
      setAnalytics(dash);
      setConversations(convs);
      setContacts(ctcs);
      setSegments(segs);
      setSuppressionList(supp);
      setTemplates(tpls);
      setCampaigns(camps);
      setAutomations(autos);
      setAutomationLogs(aLogs);
      setTasks(tks);
      setAgents(agts);
      setAuditLogs(audits);
    } catch (err: any) {
      if (err?.status === 401) {
        setSessionReady(false);
      }
      setLoadError(err?.message || 'Unable to load WhatsApp CRM data.');
    } finally {
      setLoading(false);
    }
  }, [datePreset, customFrom, customTo, inboxView]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  // Real-time SSE listener for incoming Meta webhook messages & delivery status updates
  useEffect(() => {
    if (!sessionReady) return;
    const unsubscribe = subscribeWhatsAppEvents((eventType) => {
      if (
        eventType === 'message_received' ||
        eventType === 'message_sent' ||
        eventType === 'message_status' ||
        eventType === 'conversation_updated' ||
        eventType === 'campaign_updated'
      ) {
        void refreshAll();
      }
    });
    return unsubscribe;
  }, [sessionReady, refreshAll]);

  const unreadCount = conversations.reduce((sum, c) => sum + c.unreadCount, 0);

  const navItems: Array<{ id: CrmTabId; label: string; icon: React.ComponentType<any>; badge?: number }> = [
    { id: 'dashboard', label: 'Dashboard', icon: BarChart3 },
    { id: 'inbox', label: 'Team Inbox', icon: Inbox, badge: unreadCount > 0 ? unreadCount : undefined },
    { id: 'contacts', label: 'Contacts & Segments', icon: Users },
    { id: 'campaigns', label: 'Campaigns', icon: Megaphone },
    { id: 'templates', label: 'Templates', icon: FileText },
    { id: 'automations', label: 'Automations', icon: Workflow },
    { id: 'tasks', label: 'Tasks', icon: ClipboardList },
    { id: 'reports', label: 'Reports', icon: FileBarChart2 },
    { id: 'settings', label: 'Meta API Settings', icon: Settings },
  ];

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
            WhatsApp Business CRM
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Official Meta Cloud API · Team Inbox · Segments · Campaigns · Automations · Gemini Copilot
          </p>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <span className="text-slate-500">
            API Status:{' '}
            <strong
              className={
                integration?.connectionStatus === 'connected'
                  ? 'text-emerald-700'
                  : integration?.connectionStatus === 'error'
                    ? 'text-rose-700'
                    : 'text-amber-700'
              }
            >
              {integration?.connectionStatus === 'connected'
                ? 'Connected'
                : integration?.connectionStatus === 'error'
                  ? 'Error'
                  : 'Not Connected'}
            </strong>
          </span>
        </div>
      </div>

      {/* Inline Server Session Unlock Card when Bearer token isn't active */}
      {!sessionReady && (
        <ServerAdminSessionUnlockCard
          title="Unlock WhatsApp Business CRM Session"
          description="WhatsApp Cloud API settings, team inbox, campaigns, and customer consent records require an active server admin Bearer session."
          onUnlocked={() => {
            setSessionReady(true);
            void refreshAll();
          }}
        />
      )}

      {loadError && sessionReady && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800 flex items-center justify-between">
          <span>{loadError}</span>
          <button type="button" onClick={() => void refreshAll()} className="font-semibold">
            Retry
          </button>
        </div>
      )}

      {/* Horizontal CRM Navigation Bar */}
      <div className="flex items-center gap-1 overflow-x-auto pb-1 border-b border-slate-200">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 whitespace-nowrap transition-colors ${
                active
                  ? 'border-emerald-600 text-slate-900'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
              {item.badge !== undefined && (
                <span className="ml-0.5 inline-flex items-center justify-center min-w-[16px] h-4 px-1 rounded-full bg-emerald-600 text-[10px] font-semibold text-white tabular-nums">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Active View */}
      {sessionReady && (
        <div>
          {activeTab === 'dashboard' && (
            <WhatsAppDashboardView
              analytics={analytics}
              integration={integration}
              loading={loading}
              datePreset={datePreset}
              customFrom={customFrom}
              customTo={customTo}
              onChangeDatePreset={setDatePreset}
              onChangeCustomRange={(f, t) => {
                setCustomFrom(f);
                setCustomTo(t);
              }}
              onRefresh={() => void refreshAll()}
              onNavigateTab={(tab) => setActiveTab(tab as CrmTabId)}
            />
          )}

          {activeTab === 'inbox' && (
            <WhatsAppInboxView
              conversations={conversations}
              selectedConversationId={selectedConversationId}
              onSelectConversation={setSelectedConversationId}
              viewFilter={inboxView}
              onChangeViewFilter={setInboxView}
              agents={agents}
              templates={templates}
              storefrontOrders={orders}
              storefrontProducts={products}
              canSend={canCreate}
              canEdit={canEdit}
              canAssign={canAssign}
              hasFinancePermission={hasFinancePermission}
              onRefreshConversations={refreshAll}
            />
          )}

          {activeTab === 'contacts' && (
            <WhatsAppContactsSegmentsView
              contacts={contacts}
              segments={segments}
              suppressionList={suppressionList}
              storefrontUsers={accounts}
              storefrontOrders={orders}
              canCreate={canCreate}
              canEdit={canEdit}
              canManage={canManage}
              canImport={canImport}
              onRefreshAll={refreshAll}
              onOpenInboxConversation={(convId) => {
                setSelectedConversationId(convId);
                setActiveTab('inbox');
              }}
            />
          )}

          {(activeTab === 'campaigns' || activeTab === 'templates') && (
            <WhatsAppCampaignsTemplatesView
              key={activeTab}
              initialSection={activeTab === 'templates' ? 'templates' : 'campaigns'}
              campaigns={campaigns}
              templates={templates}
              segments={segments}
              contacts={contacts}
              canCreate={canCreate}
              canPublish={canPublish}
              canManage={canManage}
              canDelete={canDelete}
              onRefreshAll={refreshAll}
            />
          )}

          {(activeTab === 'automations' || activeTab === 'tasks') && (
            <WhatsAppAutomationsTasksView
              key={activeTab}
              initialSection={activeTab === 'tasks' ? 'tasks' : 'automations'}
              automations={automations}
              automationLogs={automationLogs}
              tasks={tasks}
              agents={agents}
              templates={templates}
              contacts={contacts}
              canManageAutomations={canManage}
              canDeleteAutomations={canDelete}
              canCreateTask={canCreate}
              canEditTask={canEdit}
              onRefreshAll={refreshAll}
            />
          )}

          {(activeTab === 'reports' || activeTab === 'settings') && (
            <WhatsAppReportsSettingsView
              key={activeTab}
              initialSection={activeTab === 'reports' ? 'reports' : 'settings'}
              integration={integration}
              agents={agents}
              auditLogs={auditLogs}
              canExport={canExport}
              canConfigure={canConfigure}
              canManageAgents={canManage}
              onRefreshAll={refreshAll}
            />
          )}
        </div>
      )}
    </div>
  );
};
