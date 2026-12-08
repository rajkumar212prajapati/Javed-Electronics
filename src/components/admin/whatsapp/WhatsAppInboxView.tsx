import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCheck,
  Clock,
  FileText,
  Image as ImageIcon,
  Lock,
  MessageSquare,
  Package,
  Paperclip,
  Plus,
  Search,
  Send,
  Sparkles,
  StickyNote,
  Tag,
  UserCheck,
} from 'lucide-react';
import type {
  WhatsAppAgentRecord,
  WhatsAppAiAssistResult,
  WhatsAppConversationListItem,
  WhatsAppMessageRecord,
  WhatsAppTaskRecord,
  WhatsAppTemplateRecord,
} from '../../../types/whatsappCrm';
import {
  addConversationInternalNote,
  assignWhatsAppConversation,
  createWhatsAppTask,
  fetchConversationDetail,
  requestWhatsAppAiAssistance,
  sendConversationMessage,
  updateConversationMetadata,
} from '../../../services/whatsappCrmService';
import type { Order, Product } from '../../../types';

interface Props {
  conversations: WhatsAppConversationListItem[];
  selectedConversationId: string | null;
  onSelectConversation: (id: string | null) => void;
  viewFilter: 'my' | 'unassigned' | 'all';
  onChangeViewFilter: (v: 'my' | 'unassigned' | 'all') => void;
  agents: WhatsAppAgentRecord[];
  templates: WhatsAppTemplateRecord[];
  storefrontOrders: Order[];
  storefrontProducts: Product[];
  canSend: boolean;
  canEdit: boolean;
  canAssign: boolean;
  hasFinancePermission: boolean;
  onRefreshConversations: () => Promise<void>;
}

function normalizeDigits(phone?: string): string {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export const WhatsAppInboxView: React.FC<Props> = ({
  conversations,
  selectedConversationId,
  onSelectConversation,
  viewFilter,
  onChangeViewFilter,
  agents,
  templates,
  storefrontOrders,
  storefrontProducts,
  canSend,
  canEdit,
  canAssign,
  hasFinancePermission,
  onRefreshConversations,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [activeConversation, setActiveConversation] = useState<WhatsAppConversationListItem | null>(
    null
  );
  const [messages, setMessages] = useState<WhatsAppMessageRecord[]>([]);
  const [convTasks, setConvTasks] = useState<WhatsAppTaskRecord[]>([]);
  const [loadingThread, setLoadingThread] = useState(false);

  // Composer state
  const [composerMode, setComposerMode] = useState<'text' | 'template' | 'media' | 'note'>('text');
  const [draftText, setDraftText] = useState('');
  const [isAiDraft, setIsAiDraft] = useState(false);
  const [mediaType, setMediaType] = useState<'image' | 'video' | 'document' | 'audio'>('image');
  const [mediaUrl, setMediaUrl] = useState('');
  const [mediaCaption, setMediaCaption] = useState('');
  const [mediaFilename, setMediaFilename] = useState('');
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [templateVarsText, setTemplateVarsText] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  // AI Assistant state
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<WhatsAppAiAssistResult | null>(null);

  // Quick Task & Tag state
  const [newTagInput, setNewTagInput] = useState('');
  const [showQuickTask, setShowQuickTask] = useState(false);
  const [quickTaskTitle, setQuickTaskTitle] = useState('');
  const [quickTaskType, setQuickTaskType] = useState<
    'follow_up' | 'sales' | 'callback' | 'complaint' | 'support_case'
  >('follow_up');
  const [mobileShowProfile, setMobileShowProfile] = useState(false);

  const approvedTemplates = useMemo(
    () => templates.filter((t) => t.metaStatus === 'APPROVED'),
    [templates]
  );

  const filteredConversations = useMemo(() => {
    const q = search.trim().toLowerCase();
    return conversations.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (q) {
        return (
          c.contact.name.toLowerCase().includes(q) ||
          c.contact.phoneE164.includes(q.replace(/\D/g, '') || q) ||
          c.lastMessagePreview.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [conversations, search, statusFilter]);

  const loadThread = async (convId: string) => {
    setLoadingThread(true);
    setErrorMsg(null);
    try {
      const detail = await fetchConversationDetail(convId, true);
      setActiveConversation(detail.conversation);
      setMessages(detail.messages);
      setConvTasks(detail.tasks);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to load conversation.');
    } finally {
      setLoadingThread(false);
    }
  };

  useEffect(() => {
    setAiResult(null);
    setErrorMsg(null);
    setNoticeMsg(null);
    if (selectedConversationId) {
      void loadThread(selectedConversationId);
    } else {
      setActiveConversation(null);
      setMessages([]);
      setConvTasks([]);
    }
  }, [selectedConversationId]);

  const linkedOrders = useMemo(() => {
    if (!activeConversation) return [];
    const targetPhone = activeConversation.contact.phoneE164;
    return storefrontOrders
      .filter((o) => {
        const orderPhone = normalizeDigits(o.customer?.phone);
        return (
          (orderPhone && orderPhone === targetPhone) ||
          (activeConversation.contact.customerUserId &&
            o.userId === activeConversation.contact.customerUserId)
        );
      })
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }, [activeConversation, storefrontOrders]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConversation) return;
    setSending(true);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      if (composerMode === 'note') {
        const note = await addConversationInternalNote(activeConversation.id, draftText);
        setMessages((prev) => [...prev, note]);
        setDraftText('');
        setNoticeMsg('Internal note saved (not sent to customer).');
      } else if (composerMode === 'template') {
        const vars = templateVarsText
          .split('|')
          .map((v) => v.trim())
          .filter(Boolean);
        const msg = await sendConversationMessage(activeConversation.id, {
          messageType: 'template',
          templateId: selectedTemplateId,
          templateVariables: vars,
        });
        setMessages((prev) => [...prev, msg]);
        setTemplateVarsText('');
        await onRefreshConversations();
      } else if (composerMode === 'media') {
        const msg = await sendConversationMessage(activeConversation.id, {
          messageType: mediaType,
          mediaUrl,
          mediaCaption: mediaCaption || undefined,
          mediaFilename: mediaFilename || undefined,
        });
        setMessages((prev) => [...prev, msg]);
        setMediaUrl('');
        setMediaCaption('');
        setMediaFilename('');
        await onRefreshConversations();
      } else {
        const msg = await sendConversationMessage(activeConversation.id, {
          messageType: 'text',
          body: draftText,
          isAiAssisted: isAiDraft,
        });
        setMessages((prev) => [...prev, msg]);
        setDraftText('');
        setIsAiDraft(false);
        await onRefreshConversations();
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Message send failed.');
      await loadThread(activeConversation.id);
    } finally {
      setSending(false);
    }
  };

  const handleRunAiAssist = async () => {
    if (!activeConversation) return;
    setAiLoading(true);
    setErrorMsg(null);
    try {
      const assistance = await requestWhatsAppAiAssistance({
        conversationId: activeConversation.id,
        customerOrders: linkedOrders.slice(0, 6).map((o) => ({
          id: o.id,
          status: o.orderStatus,
          paymentMethod: o.paymentMethod,
          paymentStatus: o.paymentStatus,
          total: o.finalTotal,
        })),
        catalogProducts: storefrontProducts
          .filter((p) => (p.stock?.onHand || 0) - (p.stock?.reserved || 0) > 0)
          .slice(0, 12)
          .map((p) => ({
            name: p.name,
            brand: p.brand,
            price: p.dealPrice ?? p.regularPrice,
            stock: Math.max(0, (p.stock?.onHand || 0) - (p.stock?.reserved || 0)),
          })),
      });
      setAiResult(assistance);
      await loadThread(activeConversation.id);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gemini AI assistance unavailable.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleStatusChange = async (status: 'open' | 'pending_reply' | 'resolved' | 'closed') => {
    if (!activeConversation) return;
    try {
      const updated = await updateConversationMetadata(activeConversation.id, { status });
      setActiveConversation(updated);
      await onRefreshConversations();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Status update failed.');
    }
  };

  const handlePriorityChange = async (priority: 'low' | 'normal' | 'high' | 'urgent') => {
    if (!activeConversation) return;
    try {
      const updated = await updateConversationMetadata(activeConversation.id, { priority });
      setActiveConversation(updated);
      await onRefreshConversations();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Priority update failed.');
    }
  };

  const handleAssignAgent = async (toAgentId: string) => {
    if (!activeConversation) return;
    try {
      const updated = await assignWhatsAppConversation(
        activeConversation.id,
        toAgentId || null,
        'Assigned from Team Inbox'
      );
      setActiveConversation(updated);
      await onRefreshConversations();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Assignment failed.');
    }
  };

  const handleAddTag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConversation || !newTagInput.trim()) return;
    const nextTags = Array.from(new Set([...activeConversation.tags, newTagInput.trim()]));
    try {
      const updated = await updateConversationMetadata(activeConversation.id, { tags: nextTags });
      setActiveConversation(updated);
      setNewTagInput('');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to add tag.');
    }
  };

  const handleCreateQuickTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConversation || !quickTaskTitle.trim()) return;
    try {
      const created = await createWhatsAppTask({
        title: quickTaskTitle.trim(),
        taskType: quickTaskType,
        priority: activeConversation.priority,
        contactId: activeConversation.contactId,
        conversationId: activeConversation.id,
        orderId: linkedOrders[0]?.id || null,
        assignedAgentId: activeConversation.assignedAgentId,
      });
      setConvTasks((prev) => [created, ...prev]);
      setQuickTaskTitle('');
      setShowQuickTask(false);
      setNoticeMsg('Follow-up task created.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not create task.');
    }
  };

  const insertOrderUpdateIntoComposer = (order: Order) => {
    const code = order.deliveryCode;
    const tracking = code ? ` Delivery Code: ${code}.` : '';
    setComposerMode('text');
    setDraftText(
      `Hi ${activeConversation?.contact.name || 'Customer'}, here is your update for Javed Electronics Order ${order.id}: Status is currently "${order.orderStatus}" (Total: ₹${order.finalTotal.toLocaleString('en-IN')}, Payment: ${order.paymentStatus || order.paymentMethod}).${tracking} Let us know if you need any assistance.`
    );
    setMobileShowProfile(false);
  };

  const renderMessageStatusIcon = (m: WhatsAppMessageRecord) => {
    if (m.direction !== 'outbound') return null;
    if (m.status === 'failed') {
      return (
        <span title={m.errorMessage || 'Failed'}>
          <AlertCircle className="h-3.5 w-3.5 text-rose-500" />
        </span>
      );
    }
    if (m.status === 'read') {
      return (
        <span title="Read">
          <CheckCheck className="h-3.5 w-3.5 text-sky-500" />
        </span>
      );
    }
    if (m.status === 'delivered') {
      return (
        <span title="Delivered">
          <CheckCheck className="h-3.5 w-3.5 text-slate-400" />
        </span>
      );
    }
    return (
      <span title={m.status}>
        <Check className="h-3.5 w-3.5 text-slate-400" />
      </span>
    );
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[640px] max-h-[78vh]">
      {/* LEFT PANEL: CONVERSATION LIST */}
      <div
        className={`lg:col-span-3 border-r border-slate-200 flex flex-col min-h-0 ${
          selectedConversationId ? 'hidden lg:flex' : 'flex'
        }`}
      >
        <div className="p-3 border-b border-slate-200 space-y-2.5">
          <div className="grid grid-cols-3 rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-medium">
            {[
              { id: 'my', label: 'My Chats' },
              { id: 'unassigned', label: 'Unassigned' },
              { id: 'all', label: 'All' },
            ].map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => onChangeViewFilter(v.id as any)}
                className={`py-1 rounded-md transition-colors ${
                  viewFilter === v.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customer or phone..."
              className="w-full rounded-lg border border-slate-200 pl-8 pr-2.5 py-1.5 text-xs"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs bg-white"
          >
            <option value="all">All Statuses</option>
            <option value="open">Open</option>
            <option value="pending_reply">Pending Reply</option>
            <option value="resolved">Resolved</option>
            <option value="closed">Closed</option>
          </select>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {filteredConversations.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              <MessageSquare className="h-6 w-6 text-slate-300 mx-auto mb-2" />
              No conversations match this filter.
            </div>
          ) : (
            filteredConversations.map((c) => {
              const active = c.id === selectedConversationId;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onSelectConversation(c.id)}
                  className={`w-full text-left px-3.5 py-3 transition-colors ${
                    active ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 truncate">
                      {c.contact.name}
                    </span>
                    <span className="text-[10px] text-slate-400 shrink-0 tabular-nums">
                      {c.lastMessageAt
                        ? new Date(c.lastMessageAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : ''}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 truncate mt-0.5">
                    {c.lastMessagePreview || `+${c.contact.phoneE164}`}
                  </p>
                  <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-500">
                    <span className="truncate">
                      {c.status.replace('_', ' ')} ·{' '}
                      {c.isWindowOpen ? '24h open' : 'Template only'}
                    </span>
                    {c.unreadCount > 0 && (
                      <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-emerald-600 text-white font-semibold tabular-nums">
                        {c.unreadCount}
                      </span>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* CENTER PANEL: MESSAGE THREAD + GEMINI COPILOT + COMPOSER */}
      <div
        className={`lg:col-span-6 flex flex-col min-h-0 bg-slate-50/60 ${
          selectedConversationId && !mobileShowProfile ? 'flex' : 'hidden lg:flex'
        }`}
      >
        {!activeConversation ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
            <MessageSquare className="h-9 w-9 text-slate-300 mb-2" />
            <p className="text-sm font-semibold text-slate-800">Select a WhatsApp conversation</p>
            <p className="text-xs text-slate-500 mt-1 max-w-sm">
              Choose an incoming customer thread on the left or open a chat from the Contacts tab.
            </p>
          </div>
        ) : (
          <>
            {/* Thread Header */}
            <div className="px-4 py-3 bg-white border-b border-slate-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => onSelectConversation(null)}
                  className="lg:hidden p-1 rounded-md text-slate-600 hover:bg-slate-100"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 truncate">
                    {activeConversation.contact.name}
                  </p>
                  <p className="text-[11px] text-slate-500 truncate">
                    +{activeConversation.contact.phoneE164} ·{' '}
                    {activeConversation.isWindowOpen ? (
                      <span className="text-emerald-700 font-medium">
                        24h Service Window Open
                      </span>
                    ) : (
                      <span className="text-amber-700 font-medium">
                        24h Window Closed (Approved Template Required)
                      </span>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleRunAiAssist}
                  disabled={aiLoading}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
                  {aiLoading ? 'Analyzing...' : 'Gemini Copilot'}
                </button>
                <button
                  type="button"
                  onClick={() => setMobileShowProfile(true)}
                  className="lg:hidden rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700"
                >
                  Profile
                </button>
              </div>
            </div>

            {/* Inline Notices / Errors */}
            {errorMsg && (
              <div className="px-4 py-2 bg-rose-50 border-b border-rose-200 text-xs text-rose-800 flex items-center justify-between gap-2">
                <span>{errorMsg}</span>
                <button type="button" onClick={() => setErrorMsg(null)} className="font-semibold">
                  Dismiss
                </button>
              </div>
            )}
            {noticeMsg && (
              <div className="px-4 py-2 bg-emerald-50 border-b border-emerald-200 text-xs text-emerald-900 flex items-center justify-between gap-2">
                <span>{noticeMsg}</span>
                <button type="button" onClick={() => setNoticeMsg(null)} className="font-semibold">
                  Dismiss
                </button>
              </div>
            )}

            {/* Gemini AI Human-in-the-Loop Copilot Panel */}
            {aiResult && (
              <div className="px-4 py-3 bg-white border-b border-slate-200 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-semibold text-slate-900">
                    <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
                    Gemini Copilot Analysis · Drafts Require Agent Review
                  </div>
                  <button
                    type="button"
                    onClick={() => setAiResult(null)}
                    className="text-slate-400 hover:text-slate-700"
                  >
                    Hide
                  </button>
                </div>

                <p className="text-slate-700">{aiResult.summary}</p>
                <p className="text-[11px] text-slate-500">
                  Intent: <span className="font-medium text-slate-800">{aiResult.intent}</span> ·
                  Sentiment:{' '}
                  <span
                    className={`font-medium capitalize ${
                      aiResult.sentiment === 'angry' || aiResult.sentiment === 'frustrated'
                        ? 'text-rose-700'
                        : 'text-emerald-700'
                    }`}
                  >
                    {aiResult.sentiment}
                  </span>
                  {aiResult.isComplaint ? ' · Complaint Flagged' : ''}
                  {aiResult.hasPurchaseInterest ? ' · High Purchase Interest' : ''}
                </p>

                {aiResult.suggestedReplies.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-medium text-slate-500">
                      Click a draft to load into composer (never auto-sent):
                    </p>
                    <div className="grid grid-cols-1 gap-1.5">
                      {aiResult.suggestedReplies.map((r: string | { tone?: string; text: string }, idx) => {
                        const replyText = typeof r === 'string' ? r : r.text;
                        const replyTone = typeof r === 'string' ? `Option ${idx + 1}` : r.tone || `Option ${idx + 1}`;
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              setComposerMode('text');
                              setDraftText(replyText);
                              setIsAiDraft(true);
                            }}
                            className="text-left rounded-lg border border-slate-200 bg-slate-50 hover:bg-emerald-50 hover:border-emerald-200 px-3 py-2 transition-colors"
                          >
                            <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                              {replyTone}
                            </span>
                            <p className="text-xs text-slate-800 mt-0.5">{replyText}</p>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {aiResult.recommendedProducts.length > 0 && (
                  <div className="text-[11px] text-slate-600">
                    <span className="font-medium text-slate-800">Recommended Products: </span>
                    {aiResult.recommendedProducts
                      .map((p) => `${p.name} (${p.reason})`)
                      .join(' · ')}
                  </div>
                )}
              </div>
            )}

            {/* Message Feed */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {loadingThread ? (
                <p className="text-xs text-slate-500 text-center py-8">Loading thread...</p>
              ) : messages.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-8">
                  No messages yet. Send an approved Meta template to initiate outreach.
                </p>
              ) : (
                messages.map((m) => {
                  if (m.direction === 'internal') {
                    return (
                      <div
                        key={m.id}
                        className="mx-auto max-w-[90%] rounded-lg border border-amber-200 bg-amber-50/90 px-3 py-2 text-xs text-amber-950"
                      >
                        <div className="flex items-center gap-1.5 text-[10px] font-semibold text-amber-800 mb-0.5">
                          <StickyNote className="h-3 w-3" />
                          Internal Team Note · {m.senderName || 'Agent'} ·{' '}
                          {new Date(m.createdAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </div>
                        <p className="whitespace-pre-wrap">{m.body}</p>
                      </div>
                    );
                  }
                  const isOutbound = m.direction === 'outbound';
                  return (
                    <div
                      key={m.id}
                      className={`flex ${isOutbound ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[82%] rounded-xl px-3.5 py-2.5 text-xs border ${
                          isOutbound
                            ? 'bg-emerald-50 border-emerald-200 text-slate-900'
                            : 'bg-white border-slate-200 text-slate-900'
                        }`}
                      >
                        {m.templateName && (
                          <p className="text-[10px] font-semibold text-emerald-800 mb-1">
                            Template: {m.templateName}
                          </p>
                        )}
                        {m.messageType !== 'text' && m.messageType !== 'template' && (
                          <p className="text-[10px] font-medium text-slate-500 mb-1 uppercase">
                            [{m.messageType}] {m.mediaFilename || ''}
                          </p>
                        )}
                        <p className="whitespace-pre-wrap leading-relaxed">{m.body}</p>
                        {m.status === 'failed' && m.errorMessage && (
                          <p className="mt-1.5 text-[11px] text-rose-700 font-medium">
                            Delivery Failed: {m.errorMessage}
                          </p>
                        )}
                        <div className="mt-1 flex items-center justify-end gap-1.5 text-[10px] text-slate-500 tabular-nums">
                          {m.isAiAssisted && <span>AI-assisted ·</span>}
                          <span>
                            {new Date(m.createdAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                          {renderMessageStatusIcon(m)}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Composer */}
            {canSend && (
              <form
                onSubmit={handleSend}
                className="p-3 bg-white border-t border-slate-200 space-y-2.5"
              >
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  {[
                    { id: 'text', label: 'Reply', icon: MessageSquare },
                    { id: 'template', label: 'Template', icon: FileText },
                    { id: 'media', label: 'Media', icon: Paperclip },
                    { id: 'note', label: 'Internal Note', icon: StickyNote },
                  ].map((mode) => {
                    const Icon = mode.icon;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => setComposerMode(mode.id as any)}
                        className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition-colors ${
                          composerMode === mode.id
                            ? 'bg-slate-900 text-white'
                            : 'text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        <Icon className="h-3 w-3" />
                        {mode.label}
                      </button>
                    );
                  })}
                </div>

                {composerMode === 'template' ? (
                  <div className="space-y-2">
                    <select
                      required
                      value={selectedTemplateId}
                      onChange={(e) => setSelectedTemplateId(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
                    >
                      <option value="">
                        {approvedTemplates.length === 0
                          ? 'No Meta-APPROVED templates synced yet'
                          : 'Select Meta-APPROVED template...'}
                      </option>
                      {approvedTemplates.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} ({t.category} · {t.language})
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={templateVarsText}
                      onChange={(e) => setTemplateVarsText(e.target.value)}
                      placeholder="Template variables separated by | (e.g. Aarav | JE-2026-00104 | Dispatched)"
                      className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
                    />
                  </div>
                ) : composerMode === 'media' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <select
                      value={mediaType}
                      onChange={(e) => setMediaType(e.target.value as any)}
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs bg-white"
                    >
                      <option value="image">Image</option>
                      <option value="document">Document / Invoice PDF</option>
                      <option value="video">Video</option>
                      <option value="audio">Audio</option>
                    </select>
                    <input
                      type="url"
                      required
                      value={mediaUrl}
                      onChange={(e) => setMediaUrl(e.target.value)}
                      placeholder="Public HTTPS media URL"
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      value={mediaCaption}
                      onChange={(e) => setMediaCaption(e.target.value)}
                      placeholder="Caption (optional)"
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      value={mediaFilename}
                      onChange={(e) => setMediaFilename(e.target.value)}
                      placeholder="Filename (for documents)"
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                    />
                  </div>
                ) : (
                  <textarea
                    rows={2}
                    required
                    value={draftText}
                    onChange={(e) => setDraftText(e.target.value)}
                    placeholder={
                      composerMode === 'note'
                        ? 'Write an internal note visible only to Javed Electronics CRM staff...'
                        : activeConversation.isWindowOpen
                          ? 'Type your WhatsApp reply...'
                          : '24h service window expired — switch to Template tab to re-engage customer'
                    }
                    className={`w-full rounded-lg border px-3 py-2 text-xs resize-none ${
                      composerMode === 'note'
                        ? 'border-amber-300 bg-amber-50/50'
                        : 'border-slate-200 bg-white'
                    }`}
                  />
                )}

                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-slate-400">
                    {composerMode === 'note'
                      ? 'Internal note only'
                      : composerMode === 'template'
                        ? 'Sends via Meta Cloud API template endpoint'
                        : 'Sends via official Meta Cloud API'}
                  </span>
                  <button
                    type="submit"
                    disabled={sending}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <Send className="h-3.5 w-3.5" />
                    {sending ? 'Sending...' : composerMode === 'note' ? 'Save Note' : 'Send'}
                  </button>
                </div>
              </form>
            )}
          </>
        )}
      </div>

      {/* RIGHT PANEL: CUSTOMER PROFILE, ASSIGNMENT & LINKED ORDERS */}
      <div
        className={`lg:col-span-3 border-l border-slate-200 bg-white flex flex-col min-h-0 overflow-y-auto ${
          selectedConversationId && mobileShowProfile ? 'flex' : 'hidden lg:flex'
        }`}
      >
        {!activeConversation ? (
          <div className="p-6 text-center text-xs text-slate-400">
            Customer profile and live Javed Electronics orders appear here.
          </div>
        ) : (
          <div className="p-4 space-y-5 text-xs">
            <div className="flex items-center justify-between lg:hidden pb-2 border-b border-slate-100">
              <span className="font-semibold text-slate-900">Customer Profile</span>
              <button
                type="button"
                onClick={() => setMobileShowProfile(false)}
                className="text-emerald-700 font-medium"
              >
                Back to Chat
              </button>
            </div>

            {/* Customer Summary */}
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-900">
                {activeConversation.contact.name}
              </p>
              <p className="font-mono text-[11px] text-slate-500">
                +{activeConversation.contact.phoneE164}
              </p>
              <p className="text-[11px] text-slate-500 capitalize">
                {activeConversation.contact.customerCategory} · Consent:{' '}
                <span className="font-medium text-slate-800">
                  {activeConversation.contact.consentStatus.replace(/_/g, ' ')}
                </span>
              </p>
              <p className="text-[11px] text-slate-500 tabular-nums">
                {activeConversation.contact.totalOrders} orders · ₹
                {Math.round(activeConversation.contact.totalPurchaseValue).toLocaleString('en-IN')}{' '}
                lifetime spend
              </p>
            </div>

            {/* Conversation Controls */}
            <div className="space-y-2.5 pt-3 border-t border-slate-100">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Conversation Status
                </label>
                <select
                  disabled={!canEdit}
                  value={activeConversation.status}
                  onChange={(e) => handleStatusChange(e.target.value as any)}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs bg-white disabled:opacity-60"
                >
                  <option value="open">Open</option>
                  <option value="pending_reply">Pending Customer Reply</option>
                  <option value="resolved">Resolved</option>
                  <option value="closed">Closed</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Priority Level
                </label>
                <select
                  disabled={!canEdit}
                  value={activeConversation.priority}
                  onChange={(e) => handlePriorityChange(e.target.value as any)}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs bg-white disabled:opacity-60"
                >
                  <option value="low">Low</option>
                  <option value="normal">Normal</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Assigned Agent
                </label>
                <select
                  disabled={!canAssign}
                  value={activeConversation.assignedAgentId || ''}
                  onChange={(e) => handleAssignAgent(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs bg-white disabled:opacity-60"
                >
                  <option value="">Unassigned</option>
                  {agents.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.crmRole.replace('_', ' ')})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Tags */}
            <div className="space-y-2 pt-3 border-t border-slate-100">
              <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                <Tag className="h-3.5 w-3.5 text-slate-400" />
                Tags
              </div>
              <p className="text-[11px] text-slate-600">
                {activeConversation.tags.length > 0
                  ? activeConversation.tags.join(' · ')
                  : 'No tags assigned'}
              </p>
              {canEdit && (
                <form onSubmit={handleAddTag} className="flex gap-1.5">
                  <input
                    type="text"
                    value={newTagInput}
                    onChange={(e) => setNewTagInput(e.target.value)}
                    placeholder="Add tag..."
                    className="flex-1 rounded-lg border border-slate-200 px-2 py-1 text-xs"
                  />
                  <button
                    type="submit"
                    className="rounded-lg border border-slate-200 px-2 py-1 text-xs font-medium hover:bg-slate-50"
                  >
                    Add
                  </button>
                </form>
              )}
            </div>

            {/* Linked Storefront Orders */}
            <div className="space-y-2 pt-3 border-t border-slate-100">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                  <Package className="h-3.5 w-3.5 text-slate-400" />
                  Linked Orders ({linkedOrders.length})
                </span>
              </div>
              {!hasFinancePermission && (
                <p className="text-[11px] text-slate-500 flex items-start gap-1">
                  <Lock className="h-3 w-3 shrink-0 mt-0.5 text-slate-400" />
                  Payment modification & refunds restricted to Finance role.
                </p>
              )}
              {linkedOrders.length === 0 ? (
                <p className="text-[11px] text-slate-500">
                  No storefront orders matched to +{activeConversation.contact.phoneE164}.
                </p>
              ) : (
                <div className="space-y-2">
                  {linkedOrders.slice(0, 5).map((o) => (
                    <div
                      key={o.id}
                      className="rounded-lg border border-slate-200 p-2.5 space-y-1 bg-slate-50/60"
                    >
                      <div className="flex items-center justify-between font-medium text-slate-900">
                        <span className="truncate">{o.id}</span>
                        <span className="tabular-nums">
                          ₹{o.finalTotal.toLocaleString('en-IN')}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600">
                        {o.orderStatus} · {o.paymentMethod} ({o.paymentStatus || 'Pending'})
                      </p>
                      {canSend && (
                        <button
                          type="button"
                          onClick={() => insertOrderUpdateIntoComposer(o)}
                          className="text-[11px] font-medium text-emerald-700 hover:underline"
                        >
                          Insert status update into reply
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Quick CRM Follow-Up Task */}
            <div className="space-y-2 pt-3 border-t border-slate-100">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-800">
                  Tasks ({convTasks.length})
                </span>
                {canSend && (
                  <button
                    type="button"
                    onClick={() => setShowQuickTask((v) => !v)}
                    className="inline-flex items-center gap-0.5 text-[11px] font-medium text-emerald-700"
                  >
                    <Plus className="h-3 w-3" /> New Task
                  </button>
                )}
              </div>

              {showQuickTask && (
                <form onSubmit={handleCreateQuickTask} className="space-y-1.5">
                  <input
                    type="text"
                    required
                    value={quickTaskTitle}
                    onChange={(e) => setQuickTaskTitle(e.target.value)}
                    placeholder="Follow-up or support case title"
                    className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                  />
                  <div className="flex gap-1.5">
                    <select
                      value={quickTaskType}
                      onChange={(e) => setQuickTaskType(e.target.value as any)}
                      className="flex-1 rounded-lg border border-slate-200 px-2 py-1 text-xs bg-white"
                    >
                      <option value="follow_up">Follow-up</option>
                      <option value="callback">Callback</option>
                      <option value="sales">Sales Lead</option>
                      <option value="complaint">Complaint</option>
                      <option value="support_case">Support Case</option>
                    </select>
                    <button
                      type="submit"
                      className="rounded-lg bg-slate-900 text-white px-2.5 py-1 text-xs font-medium"
                    >
                      Save
                    </button>
                  </div>
                </form>
              )}

              {convTasks.slice(0, 4).map((t) => (
                <div key={t.id} className="rounded-lg border border-slate-200 p-2 text-[11px]">
                  <p className="font-medium text-slate-800">{t.title}</p>
                  <p className="text-slate-500 capitalize">
                    {t.taskType.replace('_', ' ')} · {t.status.replace('_', ' ')}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
