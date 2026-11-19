import React, { useMemo, useState } from 'react';
import { useStore } from '../../context/StoreContext';
import { CustomerExecutiveChatSession } from '../../types';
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
} from 'lucide-react';

export const StudioLiveChatManager: React.FC = () => {
  const {
    customerChatSessions,
    currentUser,
    acceptCustomerChatAsExecutive,
    sendExecutiveChatReply,
    resolveCustomerChatSession,
  } = useStore();

  const [statusFilter, setStatusFilter] = useState<'all' | 'waiting_for_executive' | 'executive_connected' | 'resolved'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(
    customerChatSessions[0]?.id || null
  );
  const [replyText, setReplyText] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  const showNotice = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  const waitingCount = customerChatSessions.filter((s) => s.status === 'waiting_for_executive').length;
  const activeCount = customerChatSessions.filter((s) => s.status === 'executive_connected').length;
  const resolvedCount = customerChatSessions.filter((s) => s.status === 'resolved').length;

  const filteredSessions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return customerChatSessions.filter((s) => {
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (!q) return true;
      return (
        s.id.toLowerCase().includes(q) ||
        s.customerName.toLowerCase().includes(q) ||
        s.customerPhone.toLowerCase().includes(q) ||
        s.topic.toLowerCase().includes(q) ||
        s.messages.some((m) => m.text.toLowerCase().includes(q))
      );
    });
  }, [customerChatSessions, statusFilter, searchQuery]);

  const activeSession: CustomerExecutiveChatSession | undefined =
    customerChatSessions.find((s) => s.id === selectedSessionId) || filteredSessions[0];

  const handleClaimChat = (session: CustomerExecutiveChatSession) => {
    const res = acceptCustomerChatAsExecutive(session.id, currentUser.id, currentUser.name);
    setSelectedSessionId(session.id);
    showNotice(res.message);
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
    const res = resolveCustomerChatSession(session.id, currentUser.name);
    showNotice(res.message);
  };

  const getTopicBadge = (topic: CustomerExecutiveChatSession['topic']) => {
    switch (topic) {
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
      {/* StudioOS Executive Live Chat Banner */}
      <div className="bg-linear-to-r from-slate-900 via-indigo-950 to-purple-950 text-white rounded-3xl p-5 sm:p-6 shadow-xl">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-md bg-emerald-400 text-emerald-950 text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
                <Headphones className="w-3.5 h-3.5" />
                <span>StudioOS Live Desk</span>
              </span>
              <span className="text-xs text-indigo-200">
                Real-Time Chatbot Handoff for Refunds, Replacements &amp; Product Inquiries
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight mt-1.5">
              Customer Executive Live Chat Desk
            </h2>
            <p className="text-xs text-slate-300 mt-1 max-w-2xl">
              Respond directly to customers escalated by Javed Support AI for refunds, replacements, or product inquiries right inside StudioOS.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2.5 shrink-0 text-center text-xs">
            <div className="bg-amber-500/20 border border-amber-400/30 rounded-xl px-3 py-2">
              <div className="text-lg font-black text-amber-300 font-mono">{waitingCount}</div>
              <div className="text-[10px] font-bold text-amber-100 uppercase">Waiting</div>
            </div>
            <div className="bg-emerald-500/20 border border-emerald-400/30 rounded-xl px-3 py-2">
              <div className="text-lg font-black text-emerald-300 font-mono">{activeCount}</div>
              <div className="text-[10px] font-bold text-emerald-100 uppercase">Active</div>
            </div>
            <div className="bg-white/10 border border-white/15 rounded-xl px-3 py-2">
              <div className="text-lg font-black text-white font-mono">{resolvedCount}</div>
              <div className="text-[10px] font-bold text-slate-200 uppercase">Resolved</div>
            </div>
          </div>
        </div>
      </div>

      {toast && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Two-Column Split Chat Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[540px]">
        {/* Left Queue Sidebar */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-xs flex flex-col overflow-hidden">
          <div className="p-3.5 border-b border-slate-100 space-y-2.5 bg-slate-50/70">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search customer, topic, chat ID, phone..."
                className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="flex items-center gap-1 overflow-x-auto scrollbar-none text-[11px]">
              {[
                { id: 'all', label: `All (${customerChatSessions.length})` },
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

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 max-h-[470px]">
            {filteredSessions.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 space-y-2">
                <MessageSquare className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="font-bold text-slate-700">No escalated customer chats match</p>
                <p>When a customer asks the storefront AI bot about a refund, replacement, or product inquiry, it will queue right here.</p>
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

                    <p className="text-[11px] text-slate-500 truncate mt-1">
                      {lastMsg ? `${lastMsg.senderName}: ${lastMsg.text}` : 'No messages yet'}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Live Chat Window */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-xs flex flex-col overflow-hidden">
          {!activeSession ? (
            <div className="flex-1 flex flex-col items-center justify-center p-10 text-center text-slate-400">
              <Headphones className="w-10 h-10 mb-2 text-slate-300" />
              <p className="text-sm font-bold text-slate-600">Select a customer chat ticket</p>
              <p className="text-xs mt-1">Accept a waiting ticket to start chatting in real time.</p>
            </div>
          ) : (
            <>
              {/* Active Chat Header */}
              <div className="p-4 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-black text-slate-900">{activeSession.customerName}</h3>
                    <span className="font-mono text-[11px] text-slate-500">{activeSession.customerPhone}</span>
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

              {/* Conversation Messages */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/50 max-h-[360px]">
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
                      {idx === 0 ? 'Refund Check' : idx === 1 ? 'Replacement Assist' : 'Product Inquiry'}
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
