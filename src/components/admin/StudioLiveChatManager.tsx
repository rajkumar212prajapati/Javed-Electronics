import React, { useMemo, useState, useEffect } from 'react';
import { useStore } from '../../context/StoreContext';
import { useActionConfirmation } from '../../context/ActionConfirmationContext';
import { CustomerExecutiveChatSession } from '../../types';
import { formatINR } from '../../utils/currency';
import {
  generateAbandonedCartWhatsAppMessage,
  getWhatsAppClickToChatUrl,
} from '../../utils/whatsapp';
import {
  Headphones,
  MessageSquare,
  Send,
  CheckCircle2,
  Clock,
  UserCheck,
  Search,
  RefreshCw,
  RotateCcw,
  PackageSearch,
  AlertCircle,
  User,
  Bot,
  Sparkles,
  ShoppingCart,
  Copy,
  Check,
  MessageCircle,
  ExternalLink,
  Timer,
  Zap,
} from 'lucide-react';

export const StudioLiveChatManager: React.FC = () => {
  const {
    customerChatSessions,
    currentUser,
    settings,
    brandingSettings,
    cart,
    cartSubtotal,
    abandonedCartTracker,
    acceptCustomerChatAsExecutive,
    sendExecutiveChatReply,
    resolveCustomerChatSession,
    markSessionWhatsappFollowupSent,
    triggerAbandonedCartBotNudgeNow,
    triggerAbandonedCartEscalationNow,
  } = useStore();
  const { confirmAction } = useActionConfirmation();

  const [statusFilter, setStatusFilter] = useState<
    'all' | 'abandoned_cart' | 'waiting_for_executive' | 'executive_connected' | 'resolved'
  >('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(
    customerChatSessions[0]?.id || null
  );
  const [replyText, setReplyText] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const [whatsappMessageDraft, setWhatsappMessageDraft] = useState('');
  const [copiedWaMsg, setCopiedWaMsg] = useState(false);

  const showNotice = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const waitingCount = customerChatSessions.filter((s) => s.status === 'waiting_for_executive').length;
  const activeCount = customerChatSessions.filter((s) => s.status === 'executive_connected').length;
  const resolvedCount = customerChatSessions.filter((s) => s.status === 'resolved').length;
  const abandonedCartCount = customerChatSessions.filter((s) => s.topic === 'abandoned_cart').length;

  const filteredSessions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return customerChatSessions.filter((s) => {
      if (statusFilter === 'abandoned_cart') {
        if (s.topic !== 'abandoned_cart') return false;
      } else if (statusFilter !== 'all' && s.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        s.id.toLowerCase().includes(q) ||
        s.customerName.toLowerCase().includes(q) ||
        s.customerPhone.toLowerCase().includes(q) ||
        (s.customerWhatsappNumber || '').toLowerCase().includes(q) ||
        s.topic.toLowerCase().includes(q) ||
        s.messages.some((m) => m.text.toLowerCase().includes(q)) ||
        (s.abandonedCartItems || []).some(
          (it) =>
            it.productName.toLowerCase().includes(q) || it.sku.toLowerCase().includes(q)
        )
      );
    });
  }, [customerChatSessions, statusFilter, searchQuery]);

  const activeSession: CustomerExecutiveChatSession | undefined =
    customerChatSessions.find((s) => s.id === selectedSessionId) || filteredSessions[0];

  // Sync pre-made WhatsApp message whenever active session changes
  useEffect(() => {
    if (!activeSession) {
      setWhatsappMessageDraft('');
      return;
    }
    if (activeSession.premadeWhatsappMessage) {
      setWhatsappMessageDraft(activeSession.premadeWhatsappMessage);
      return;
    }
    if (activeSession.abandonedCartItems && activeSession.abandonedCartItems.length > 0) {
      setWhatsappMessageDraft(
        generateAbandonedCartWhatsAppMessage({
          customerName: activeSession.customerName,
          storeName: brandingSettings.brandName || settings.storeName,
          items: activeSession.abandonedCartItems,
          cartTotal: activeSession.abandonedCartTotal || 0,
          supportPhone: settings.phone,
        })
      );
      return;
    }
    setWhatsappMessageDraft(
      `Hi ${activeSession.customerName} 👋,\n\nThis is ${currentUser.name || 'Customer Care Executive'} from *${brandingSettings.brandName || settings.storeName}*. Following up on your recent support chat (${activeSession.id}). How can I help you today?`
    );
  }, [activeSession?.id, brandingSettings.brandName, settings.storeName, settings.phone, currentUser.name]);

  const targetCustomerWhatsapp =
    activeSession?.customerWhatsappNumber || activeSession?.customerPhone || '';

  const whatsappDirectUrl = useMemo(() => {
    if (!targetCustomerWhatsapp || !whatsappMessageDraft.trim()) return '#';
    return getWhatsAppClickToChatUrl(targetCustomerWhatsapp, whatsappMessageDraft.trim());
  }, [targetCustomerWhatsapp, whatsappMessageDraft]);

  const handleCopyPremadeWhatsapp = async () => {
    if (!whatsappMessageDraft.trim()) return;
    try {
      await navigator.clipboard.writeText(whatsappMessageDraft.trim());
      setCopiedWaMsg(true);
      showNotice('Pre-made WhatsApp message copied to clipboard!');
      setTimeout(() => setCopiedWaMsg(false), 2500);
    } catch {
      showNotice('Could not access clipboard automatically—please select and copy the message box.');
    }
  };

  const handleClaimChat = (session: CustomerExecutiveChatSession) => {
    void confirmAction({
      action: `claim live support chat session with ${session.customerName}`,
      module: 'crm_support',
      targetId: session.id,
      onConfirm: () => {
        const res = acceptCustomerChatAsExecutive(session.id, currentUser.id, currentUser.name);
        setSelectedSessionId(session.id);
        showNotice(res.message);
        return res;
      },
    });
  };

  const handleSendReply = (e?: React.FormEvent, preset?: string) => {
    if (e) e.preventDefault();
    if (!activeSession) return;
    const text = (preset ?? replyText).trim();
    if (!text) return;
    const res = sendExecutiveChatReply(activeSession.id, text, currentUser.name);
    if (res.success && !preset) {
      setReplyText('');
    }
  };

  const handleResolve = (session: CustomerExecutiveChatSession) => {
    void confirmAction({
      action: `mark support chat session with ${session.customerName} as resolved`,
      module: 'crm_support',
      targetId: session.id,
      onConfirm: () => {
        const res = resolveCustomerChatSession(session.id, currentUser.name);
        showNotice(res.message);
        return res;
      },
    });
  };

  const getTopicBadge = (topic: CustomerExecutiveChatSession['topic']) => {
    switch (topic) {
      case 'abandoned_cart':
        return {
          label: 'Abandoned Cart (1h + 5m)',
          cls: 'bg-orange-100 text-orange-900 border-orange-300',
          icon: <ShoppingCart className="w-3 h-3" />,
        };
      case 'refund':
        return {
          label: 'Refund Support',
          cls: 'bg-rose-100 text-rose-800 border-rose-200',
          icon: <RotateCcw className="w-3 h-3" />,
        };
      case 'replacement':
        return {
          label: 'Replacement / Exchange',
          cls: 'bg-amber-100 text-amber-800 border-amber-200',
          icon: <RefreshCw className="w-3 h-3" />,
        };
      case 'product_inquiry':
        return {
          label: 'Product Inquiry',
          cls: 'bg-indigo-100 text-indigo-800 border-indigo-200',
          icon: <PackageSearch className="w-3 h-3" />,
        };
      default:
        return {
          label: 'General Support',
          cls: 'bg-slate-100 text-slate-700 border-slate-200',
          icon: <MessageSquare className="w-3 h-3" />,
        };
    }
  };

  return (
    <div className="space-y-5">
      {/* StudioOS Executive Live Chat Header */}
      <div className="bg-white text-slate-900 rounded-xl p-4 sm:p-5 border border-slate-200/90">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-slate-500 flex-wrap">
              <span className="text-[#0F7652] font-medium">StudioOS Live Desk</span>
              <span aria-hidden="true">·</span>
              <span>Real-Time Chatbot Handoff &amp; Abandoned Cart WhatsApp Recovery</span>
            </div>
            <h2 className="text-lg sm:text-xl font-semibold tracking-tight text-slate-900 mt-1">
              Customer Executive Live Chat &amp; Cart Recovery Desk
            </h2>
            <p className="text-xs text-slate-500 mt-1 max-w-2xl">
              Automatically receives customers who leave SKUs in cart for 1 hr and don&apos;t reply to the chatbot within 5 mins. Copy the pre-made WhatsApp message or click Send on WhatsApp to follow up directly.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 shrink-0 text-xs">
            <div className="bg-slate-50/80 border border-slate-200/80 rounded-lg px-3 py-2">
              <div className="text-[11px] font-medium text-slate-500">Cart Recov.</div>
              <div className="text-lg font-semibold text-slate-900 tabular-nums">{abandonedCartCount}</div>
            </div>
            <div className="bg-slate-50/80 border border-slate-200/80 rounded-lg px-3 py-2">
              <div className="text-[11px] font-medium text-slate-500">Waiting</div>
              <div className="text-lg font-semibold text-slate-900 tabular-nums">{waitingCount}</div>
            </div>
            <div className="bg-slate-50/80 border border-slate-200/80 rounded-lg px-3 py-2">
              <div className="text-[11px] font-medium text-slate-500">Active</div>
              <div className="text-lg font-semibold text-[#0F7652] tabular-nums">{activeCount}</div>
            </div>
            <div className="bg-slate-50/80 border border-slate-200/80 rounded-lg px-3 py-2">
              <div className="text-[11px] font-medium text-slate-500">Resolved</div>
              <div className="text-lg font-semibold text-slate-900 tabular-nums">{resolvedCount}</div>
            </div>
          </div>
        </div>
      </div>

      {/* Live Abandoned Cart 1-Hr -> 5-Min Auto-Escalation Monitor & Instant Test Controls */}
      <div className="bg-white border border-slate-200/90 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-slate-50 border border-slate-200/80 text-slate-600 flex items-center justify-center shrink-0">
            <Timer className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="font-semibold text-slate-900 flex items-center gap-2 flex-wrap">
              <span>Abandoned Cart Automation Rule (1 Hr Chatbot → 5 Min Executive Escalation)</span>
              {cart.length > 0 && (
                <span className="text-[11px] font-medium text-[#0F7652]">
                  {cart.length} SKU{cart.length > 1 ? 's' : ''} in Active Cart ({formatINR(cartSubtotal)})
                </span>
              )}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {cart.length === 0
                ? 'Active storefront cart is empty. Add any SKU to cart on the storefront to trigger the live 1-hour tracker, or inspect the pre-loaded abandoned cart ticket below.'
                : abandonedCartTracker.escalatedToExecutiveAt
                ? `Escalated to Executive Ticket ${abandonedCartTracker.escalatedSessionId} after 5 min no-response.`
                : abandonedCartTracker.botReminderSentAt
                ? abandonedCartTracker.customerRespondedAfterBot
                  ? 'Chatbot reminder sent and customer replied (auto-escalation cancelled).'
                  : '1-hr Chatbot reminder sent! Auto-escalating to Chat Executive if customer does not respond in 5 minutes.'
                : `Cart tracked since ${
                    abandonedCartTracker.cartUpdatedAt
                      ? new Date(abandonedCartTracker.cartUpdatedAt).toLocaleTimeString('en-IN')
                      : 'just now'
                  }. Chatbot reminder fires automatically after 60 minutes without checkout.`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={cart.length === 0}
            onClick={() => {
              const res = triggerAbandonedCartBotNudgeNow();
              showNotice(res.message);
            }}
            className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 disabled:opacity-45 border border-slate-200 text-slate-700 font-medium text-xs flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Zap className="w-3.5 h-3.5 text-slate-500" />
            <span>Trigger 1-Hr Bot Nudge Now</span>
          </button>
          <button
            type="button"
            disabled={cart.length === 0}
            onClick={() => {
              const res = triggerAbandonedCartEscalationNow();
              showNotice(res.message);
              if (res.sessionId) {
                setSelectedSessionId(res.sessionId);
                setStatusFilter('abandoned_cart');
              }
            }}
            className="px-3 py-1.5 rounded-lg bg-[#0F7652] hover:bg-[#0D6546] disabled:opacity-45 text-white font-medium text-xs flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Headphones className="w-3.5 h-3.5" />
            <span>Trigger 5-Min Escalation Now</span>
          </button>
        </div>
      </div>

      {toast && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Two-Column Split Chat Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[580px]">
        {/* Left Queue Sidebar */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-xs flex flex-col overflow-hidden">
          <div className="p-3.5 border-b border-slate-100 space-y-2.5 bg-slate-50/70">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search customer, SKU, WhatsApp, chat ID..."
                className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="flex items-center gap-1 overflow-x-auto scrollbar-none text-[11px]">
              {[
                { id: 'all', label: `All (${customerChatSessions.length})` },
                { id: 'abandoned_cart', label: `Abandoned Cart (${abandonedCartCount})` },
                { id: 'waiting_for_executive', label: `Waiting (${waitingCount})` },
                { id: 'executive_connected', label: `Connected (${activeCount})` },
                { id: 'resolved', label: `Resolved (${resolvedCount})` },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id as any)}
                  className={`px-2.5 py-1 rounded-lg font-bold whitespace-nowrap cursor-pointer transition ${
                    statusFilter === tab.id
                      ? 'bg-slate-900 text-white'
                      : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 max-h-[520px]">
            {filteredSessions.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 space-y-2">
                <MessageSquare className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="font-bold text-slate-700">No escalated customer chats match</p>
                <p>
                  Abandoned carts (1 hr + 5 min no reply) and support escalations will queue automatically right here.
                </p>
              </div>
            ) : (
              filteredSessions.map((sess) => {
                const topic = getTopicBadge(sess.topic);
                const lastMsg = sess.messages[sess.messages.length - 1];
                const isSelected = activeSession?.id === sess.id;
                return (
                  <button
                    key={sess.id}
                    type="button"
                    onClick={() => setSelectedSessionId(sess.id)}
                    className={`w-full text-left p-3.5 transition cursor-pointer hover:bg-indigo-50/40 ${
                      isSelected ? 'bg-indigo-50/80 border-l-4 border-l-indigo-600' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] font-bold text-slate-500">{sess.id}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase border ${
                          sess.status === 'waiting_for_executive'
                            ? 'bg-amber-100 text-amber-800 border-amber-300'
                            : sess.status === 'executive_connected'
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                            : 'bg-slate-100 text-slate-600 border-slate-300'
                        }`}
                      >
                        {sess.status === 'waiting_for_executive'
                          ? 'Waiting Queue'
                          : sess.status === 'executive_connected'
                          ? 'Executive Live'
                          : 'Resolved'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 mt-1">
                      <span className="text-xs font-extrabold text-slate-900 truncate">
                        {sess.customerName}
                      </span>
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${topic.cls}`}>
                        {topic.icon}
                        <span>{topic.label}</span>
                      </span>
                    </div>

                    {sess.abandonedCartItems && sess.abandonedCartItems.length > 0 && (
                      <div className="mt-1 text-[10px] font-bold text-orange-800 bg-orange-50 border border-orange-200/80 px-2 py-0.5 rounded-md inline-flex items-center gap-1">
                        <ShoppingCart className="w-3 h-3 shrink-0" />
                        <span>
                          {sess.abandonedCartItems.length} SKU(s) · {formatINR(sess.abandonedCartTotal || 0)}
                        </span>
                      </div>
                    )}

                    <p className="text-[11px] text-slate-500 truncate mt-1">
                      {lastMsg ? `${lastMsg.senderName}: ${lastMsg.text}` : 'No messages yet'}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Live Chat Window + Executive WhatsApp Outreach Panel */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-xs flex flex-col overflow-hidden">
          {!activeSession ? (
            <div className="flex-1 flex flex-col items-center justify-center p-10 text-center text-slate-400">
              <Headphones className="w-10 h-10 mb-2 text-slate-300" />
              <p className="text-sm font-bold text-slate-600">Select a customer chat ticket</p>
              <p className="text-xs mt-1">Accept a waiting ticket or send a pre-made WhatsApp message.</p>
            </div>
          ) : (
            <>
              {/* Active Chat Header */}
              <div className="p-4 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-black text-slate-900">{activeSession.customerName}</h3>
                    <span className="font-mono text-[11px] text-slate-600">{activeSession.customerPhone}</span>
                    {activeSession.customerWhatsappNumber && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-bold font-mono">
                        <MessageCircle className="w-3 h-3" />
                        <span>WA: {activeSession.customerWhatsappNumber}</span>
                      </span>
                    )}
                    {(() => {
                      const t = getTopicBadge(activeSession.topic);
                      return (
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${t.cls}`}>
                          {t.icon}
                          <span>{t.label}</span>
                        </span>
                      );
                    })()}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Ticket {activeSession.id}
                    {activeSession.assignedExecutiveName && (
                      <> · Executive: <strong className="text-indigo-700">{activeSession.assignedExecutiveName}</strong></>
                    )}
                    {activeSession.whatsappFollowupSentAt && (
                      <>
                        {' '}· <strong className="text-emerald-700">WhatsApp Sent at {new Date(activeSession.whatsappFollowupSentAt).toLocaleTimeString('en-IN')}</strong>
                      </>
                    )}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {activeSession.status === 'waiting_for_executive' && (
                    <button
                      type="button"
                      onClick={() => handleClaimChat(activeSession)}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-xs"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>Connect &amp; Chat</span>
                    </button>
                  )}

                  {activeSession.status !== 'resolved' && (
                    <button
                      type="button"
                      onClick={() => handleResolve(activeSession)}
                      className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Mark Resolved</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Pre-made WhatsApp Message Copy & Direct Customer WhatsApp Redirect Box */}
              <div className="p-3.5 bg-emerald-50/80 border-b border-emerald-200 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-extrabold text-emerald-950">
                    <MessageCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>
                      {activeSession.topic === 'abandoned_cart'
                        ? 'Pre-Made Abandoned Cart WhatsApp Message'
                        : 'Pre-Made Customer WhatsApp Follow-Up'}
                    </span>
                  </div>
                  <span className="text-[10px] font-mono font-bold text-emerald-800 bg-white px-2 py-0.5 rounded border border-emerald-200">
                    Target WhatsApp: {targetCustomerWhatsapp || 'Not provided'}
                  </span>
                </div>

                {/* Abandoned Cart SKU Chips (if present) */}
                {activeSession.abandonedCartItems && activeSession.abandonedCartItems.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {activeSession.abandonedCartItems.map((it) => (
                      <span
                        key={`${it.productId}_${it.sku}`}
                        className="px-2 py-0.5 rounded-md bg-white border border-orange-200 text-[10px] font-bold text-slate-800"
                      >
                        {it.productName} <span className="font-mono text-orange-700">({it.sku})</span> × {it.quantity} — {formatINR(it.unitPrice * it.quantity)}
                      </span>
                    ))}
                  </div>
                )}

                <textarea
                  rows={4}
                  value={whatsappMessageDraft}
                  onChange={(e) => setWhatsappMessageDraft(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-white border border-emerald-300 text-[11px] text-slate-800 leading-relaxed focus:outline-none focus:ring-2 focus:ring-emerald-500 font-sans"
                />

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={handleCopyPremadeWhatsapp}
                    className="px-3.5 py-2 rounded-xl bg-white hover:bg-emerald-100 border border-emerald-300 text-emerald-900 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition shadow-2xs"
                  >
                    {copiedWaMsg ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 text-emerald-700" />
                    )}
                    <span>{copiedWaMsg ? 'Copied Message!' : 'Copy Pre-Made Message'}</span>
                  </button>

                  {targetCustomerWhatsapp ? (
                    <a
                      href={whatsappDirectUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => {
                        markSessionWhatsappFollowupSent(activeSession.id);
                        showNotice(
                          `Redirecting to ${activeSession.customerName}'s WhatsApp (${targetCustomerWhatsapp}) with pre-made message!`
                        );
                      }}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm transition cursor-pointer"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>Open Customer WhatsApp &amp; Send</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  ) : (
                    <span className="text-[11px] font-bold text-rose-700">
                      Customer did not provide a WhatsApp/Phone number.
                    </span>
                  )}
                </div>
              </div>

              {/* Conversation Messages */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/50 max-h-[290px]">
                {activeSession.messages.map((msg) => {
                  const isExecutive = msg.sender === 'executive';
                  const isSystem = msg.sender === 'system';
                  if (isSystem) {
                    return (
                      <div key={msg.id} className="text-center">
                        <span className="inline-block px-3 py-1 rounded-full bg-slate-200/80 text-slate-700 text-[10px] font-bold">
                          {msg.text} · {msg.timestamp}
                        </span>
                      </div>
                    );
                  }
                  return (
                    <div
                      key={msg.id}
                      className={`flex gap-2.5 ${isExecutive ? 'flex-row-reverse' : 'flex-row'}`}
                    >
                      <div
                        className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                          isExecutive
                            ? 'bg-indigo-600 text-white'
                            : msg.sender === 'bot'
                            ? 'bg-amber-100 text-amber-800 border border-amber-200'
                            : 'bg-white text-slate-700 border border-slate-200'
                        }`}
                      >
                        {isExecutive ? (
                          <Headphones className="w-3.5 h-3.5" />
                        ) : msg.sender === 'bot' ? (
                          <Bot className="w-3.5 h-3.5" />
                        ) : (
                          <User className="w-3.5 h-3.5" />
                        )}
                      </div>

                      <div className={`max-w-[78%] space-y-1 ${isExecutive ? 'text-right' : 'text-left'}`}>
                        <div className="text-[10px] font-bold text-slate-500 px-1">
                          {msg.senderName} · {msg.timestamp}
                        </div>
                        <div
                          className={`p-3 rounded-2xl text-xs leading-relaxed shadow-2xs ${
                            isExecutive
                              ? 'bg-indigo-600 text-white rounded-tr-none'
                              : msg.sender === 'bot'
                              ? 'bg-amber-50 text-amber-950 border border-amber-200 rounded-tl-none'
                              : 'bg-white text-slate-800 border border-slate-200 rounded-tl-none'
                          }`}
                        >
                          {msg.text}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Quick Executive Macros + Reply Form */}
              <div className="p-3.5 border-t border-slate-200 bg-white space-y-2.5">
                <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none text-[11px]">
                  <span className="text-[10px] font-bold text-slate-400 uppercase shrink-0 flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-indigo-500" />
                    Quick Replies:
                  </span>
                  {[
                    'Hi! I saw the items waiting in your cart. Let me know if you need help with payment, delivery slot, or store pickup!',
                    'Hello! I am checking your refund status right now and will update you in 2 minutes.',
                    'Your replacement pickup request is verified. Please share unboxing photo/serial number if available.',
                    'This SKU is available in stock with JE Assured warranty. Happy to share exact specs or bulk offer!',
                  ].map((macro, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleSendReply(undefined, macro)}
                      className="shrink-0 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 border border-slate-200 font-semibold text-slate-700 transition cursor-pointer"
                    >
                      {idx === 0
                        ? 'Cart Recovery Help'
                        : idx === 1
                        ? 'Refund Check'
                        : idx === 2
                        ? 'Replacement Assist'
                        : 'Product Inquiry'}
                    </button>
                  ))}
                </div>

                <form onSubmit={handleSendReply} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder={`Reply to ${activeSession.customerName} as Customer Executive...`}
                    className="flex-1 px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <button
                    type="submit"
                    disabled={!replyText.trim()}
                    className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Send Reply</span>
                  </button>
                </form>

                {activeSession.status === 'resolved' && (
                  <p className="text-[11px] text-amber-700 flex items-center gap-1 font-semibold">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>This ticket is resolved. Replying will reopen it cleanly.</span>
                  </p>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
