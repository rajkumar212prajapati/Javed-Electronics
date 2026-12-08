import React, { useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Filter,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import type {
  WhatsAppContactRecord,
  WhatsAppSegmentFilterRules,
  WhatsAppSegmentRecord,
  WhatsAppSuppressionRecord,
} from '../../../types/whatsappCrm';
import {
  addSuppressionNumber,
  createWhatsAppContact,
  createWhatsAppSegment,
  importWhatsAppContactsBatch,
  openConversationForContact,
  previewWhatsAppSegment,
  recordWhatsAppContactOptIn,
  removeSuppressionNumber,
  syncStorefrontToWhatsApp,
} from '../../../services/whatsappCrmService';
import type { Order, UserAccount } from '../../../types';

interface Props {
  contacts: WhatsAppContactRecord[];
  segments: WhatsAppSegmentRecord[];
  suppressionList: WhatsAppSuppressionRecord[];
  storefrontUsers: UserAccount[];
  storefrontOrders: Order[];
  canCreate: boolean;
  canEdit: boolean;
  canManage: boolean;
  canImport: boolean;
  onRefreshAll: () => Promise<void>;
  onOpenInboxConversation: (conversationId: string) => void;
}

export const WhatsAppContactsSegmentsView: React.FC<Props> = ({
  contacts,
  segments,
  suppressionList,
  storefrontUsers,
  storefrontOrders,
  canCreate,
  canEdit,
  canManage,
  canImport,
  onRefreshAll,
  onOpenInboxConversation,
}) => {
  const [subTab, setSubTab] = useState<'contacts' | 'segments' | 'suppression'>('contacts');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [consentFilter, setConsentFilter] = useState('all');
  const [selectedSegmentId, setSelectedSegmentId] = useState<string>('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Add Contact Drawer/Form
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newTags, setNewTags] = useState('');
  const [newConsent, setNewConsent] = useState<'opted_in' | 'not_opted_in'>('opted_in');

  // Import CSV/Text Modal
  const [showImport, setShowImport] = useState(false);
  const [csvText, setCsvText] = useState('');

  // Custom Segment Form
  const [segName, setSegName] = useState('');
  const [segDesc, setSegDesc] = useState('');
  const [segCategory, setSegCategory] = useState('');
  const [segMinOrders, setSegMinOrders] = useState('');
  const [segMinSpend, setSegMinSpend] = useState('');
  const [segInactiveDays, setSegInactiveDays] = useState('');
  const [segOptInOnly, setSegOptInOnly] = useState(true);
  const [segPreviewCount, setSegPreviewCount] = useState<number | null>(null);

  // Manual Suppression Form
  const [supPhone, setSupPhone] = useState('');
  const [supReason, setSupReason] = useState('');

  const filteredContacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contacts.filter((c) => {
      if (categoryFilter !== 'all' && c.customerCategory !== categoryFilter) return false;
      if (consentFilter !== 'all' && c.consentStatus !== consentFilter) return false;
      if (q) {
        const hit =
          c.name.toLowerCase().includes(q) ||
          c.phoneE164.includes(q.replace(/\D/g, '') || q) ||
          (c.email || '').toLowerCase().includes(q) ||
          c.tags.some((t) => t.toLowerCase().includes(q));
        if (!hit) return false;
      }
      return true;
    });
  }, [contacts, search, categoryFilter, consentFilter]);

  const handleSyncStorefront = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await syncStorefrontToWhatsApp({
        customers: storefrontUsers
          .filter((u) => u.role === 'customer' || Boolean(u.phone))
          .map((u) => ({
            id: u.id,
            name: u.name,
            phone: u.phone,
            email: u.email,
            whatsappOptIn: false,
          })),
        orders: storefrontOrders.map((o) => ({
          id: o.id,
          customerId: o.userId,
          customerName: o.customer?.name,
          customerPhone: o.customer?.phone,
          total: o.finalTotal,
          status: o.orderStatus,
          createdAt: o.createdAt,
        })),
      });
      await onRefreshAll();
      setFeedback({
        type: 'ok',
        text: `Synced ${res.syncedCount} storefront contacts and linked ${res.linkedOrdersCount} orders without duplicates.`,
      });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Sync failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateContact = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      await createWhatsAppContact({
        name: newName,
        phone: newPhone,
        email: newEmail || undefined,
        tags: newTags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        consentStatus: newConsent,
      });
      setNewName('');
      setNewPhone('');
      setNewEmail('');
      setNewTags('');
      setShowAddForm(false);
      await onRefreshAll();
      setFeedback({ type: 'ok', text: 'WhatsApp contact saved.' });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Failed to save contact.' });
    } finally {
      setBusy(false);
    }
  };

  const handleCsvFileUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      setCsvText(String(reader.result || ''));
    };
    reader.readAsText(file);
  };

  const handleImportSubmit = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const lines = csvText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      const rows = lines
        .filter((l, idx) => !(idx === 0 && l.toLowerCase().includes('phone')))
        .map((line) => {
          const parts = line.split(',').map((p) => p.trim().replace(/^"|"$/g, ''));
          return {
            name: parts[0] || '',
            phone: parts[1] || parts[0] || '',
            email: parts[2] || '',
            tags: parts[3] ? parts[3].split('|').map((t) => t.trim()) : [],
            optIn: (parts[4] || '').toLowerCase() === 'yes' || (parts[4] || '').toLowerCase() === 'true',
          };
        });
      const res = await importWhatsAppContactsBatch(rows);
      await onRefreshAll();
      setShowImport(false);
      setCsvText('');
      setFeedback({
        type: 'ok',
        text: `Imported ${res.imported} contacts (${res.skipped} skipped).`,
      });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Import failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleOptIn = async (c: WhatsAppContactRecord) => {
    setBusy(true);
    setFeedback(null);
    try {
      const next = c.consentStatus === 'opted_in' ? 'opted_out' : 'opted_in';
      await recordWhatsAppContactOptIn(c.id, next, 'admin_crm_toggle');
      await onRefreshAll();
      setFeedback({
        type: 'ok',
        text: `Updated consent for ${c.name} to ${next.replace('_', ' ')}.`,
      });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Consent update failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleOpenChat = async (contactId: string) => {
    setBusy(true);
    try {
      const conv = await openConversationForContact(contactId);
      onOpenInboxConversation(conv.id);
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Could not open conversation.' });
    } finally {
      setBusy(false);
    }
  };

  const buildCustomRules = (): WhatsAppSegmentFilterRules => {
    const rules: WhatsAppSegmentFilterRules = {};
    if (segCategory) rules.customerCategories = [segCategory as any];
    if (segMinOrders) rules.minOrders = Number(segMinOrders);
    if (segMinSpend) rules.minPurchaseValue = Number(segMinSpend);
    if (segInactiveDays) rules.inactiveDays = Number(segInactiveDays);
    if (segOptInOnly) rules.consentStatuses = ['opted_in'];
    return rules;
  };

  const handlePreviewSegment = async () => {
    try {
      const res = await previewWhatsAppSegment(buildCustomRules());
      setSegPreviewCount(res.count);
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Preview failed.' });
    }
  };

  const handleCreateSegment = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      await createWhatsAppSegment({
        name: segName,
        description: segDesc,
        filterRules: buildCustomRules(),
      });
      setSegName('');
      setSegDesc('');
      setSegPreviewCount(null);
      await onRefreshAll();
      setFeedback({ type: 'ok', text: 'Custom segment saved.' });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Failed to create segment.' });
    } finally {
      setBusy(false);
    }
  };

  const handleAddSuppression = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      await addSuppressionNumber(supPhone, supReason || 'Manual opt-out suppression');
      setSupPhone('');
      setSupReason('');
      await onRefreshAll();
      setFeedback({ type: 'ok', text: 'Phone added to suppression list.' });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Failed to suppress phone.' });
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveSuppression = async (phoneE164: string) => {
    setBusy(true);
    try {
      await removeSuppressionNumber(phoneE164);
      await onRefreshAll();
      setFeedback({ type: 'ok', text: `Removed +${phoneE164} from suppression list.` });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Remove failed.' });
    } finally {
      setBusy(false);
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

      {/* Sub-navigation & Primary Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 self-start">
          {[
            { id: 'contacts', label: `Contacts (${contacts.length})` },
            { id: 'segments', label: `Segments (${segments.length})` },
            { id: 'suppression', label: `Suppression (${suppressionList.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id as any)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                subTab === t.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canImport && (
            <button
              type="button"
              disabled={busy}
              onClick={handleSyncStorefront}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
              Sync Storefront Customers & Orders
            </button>
          )}
          {canImport && (
            <button
              type="button"
              onClick={() => setShowImport((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Upload className="h-3.5 w-3.5" />
              Import CSV
            </button>
          )}
          {canCreate && (
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
            >
              <UserPlus className="h-3.5 w-3.5" />
              Add Contact
            </button>
          )}
        </div>
      </div>

      {/* Add Contact Inline Form */}
      {showAddForm && (
        <form
          onSubmit={handleCreateContact}
          className="rounded-xl border border-slate-200 bg-white p-4 grid grid-cols-1 md:grid-cols-5 gap-3"
        >
          <input
            type="text"
            required
            placeholder="Customer full name"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
          />
          <input
            type="tel"
            required
            placeholder="WhatsApp phone (e.g. 9839012345)"
            value={newPhone}
            onChange={(e) => setNewPhone(e.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
          />
          <input
            type="email"
            placeholder="Email (optional)"
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
          />
          <input
            type="text"
            placeholder="Tags (comma separated)"
            value={newTags}
            onChange={(e) => setNewTags(e.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
          />
          <div className="flex items-center gap-2">
            <select
              value={newConsent}
              onChange={(e) => setNewConsent(e.target.value as any)}
              className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs flex-1"
            >
              <option value="opted_in">Opted In</option>
              <option value="not_opted_in">Not Opted In</option>
            </select>
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-slate-900 text-white px-3 py-2 text-xs font-medium hover:bg-slate-800"
            >
              Save
            </button>
          </div>
        </form>
      )}

      {/* CSV Import Panel */}
      {showImport && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-semibold text-slate-900">Import WhatsApp Contacts (CSV)</h4>
              <p className="text-xs text-slate-500">
                Columns: <code>name,phone,email,tags(| separated),opt_in(yes/no)</code>. Automatic phone deduplication applies.
              </p>
            </div>
            <label className="cursor-pointer rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100">
              Choose CSV File
              <input
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => e.target.files?.[0] && handleCsvFileUpload(e.target.files[0])}
              />
            </label>
          </div>
          <textarea
            rows={4}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            placeholder="Aarav Sharma,9839011122,aarav@example.com,VIP|Audio,yes"
            className="w-full rounded-lg border border-slate-200 p-2.5 text-xs font-mono"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowImport(false)}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-600"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy || !csvText.trim()}
              onClick={handleImportSubmit}
              className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              Import Contacts
            </button>
          </div>
        </div>
      )}

      {/* CONTACTS TABLE */}
      {subTab === 'contacts' && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="p-3.5 border-b border-slate-200 flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name, WhatsApp number, email, or tag..."
                className="w-full rounded-lg border border-slate-200 pl-8 pr-3 py-1.5 text-xs"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="all">All Categories</option>
              <option value="vip">VIP</option>
              <option value="returning">Returning</option>
              <option value="new">New</option>
              <option value="inactive">Inactive</option>
              <option value="lead">Lead</option>
            </select>
            <select
              value={consentFilter}
              onChange={(e) => setConsentFilter(e.target.value)}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="all">All Consent States</option>
              <option value="opted_in">Opted In</option>
              <option value="not_opted_in">Not Opted In</option>
              <option value="opted_out">Opted Out</option>
              <option value="suppressed">Suppressed</option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Customer</th>
                  <th className="px-4 py-2.5 font-medium">WhatsApp Phone</th>
                  <th className="px-4 py-2.5 font-medium">Category</th>
                  <th className="px-4 py-2.5 font-medium">Consent</th>
                  <th className="px-4 py-2.5 font-medium text-right">Orders</th>
                  <th className="px-4 py-2.5 font-medium text-right">Lifetime Spend</th>
                  <th className="px-4 py-2.5 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {filteredContacts.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                      No WhatsApp contacts found. Click "Sync Storefront Customers & Orders" or add a contact.
                    </td>
                  </tr>
                ) : (
                  filteredContacts.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5">
                        <p className="font-medium text-slate-900">{c.name}</p>
                        <p className="text-[11px] text-slate-500">
                          {c.email || c.source}
                          {c.tags.length > 0 ? ` · ${c.tags.join(', ')}` : ''}
                        </p>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-slate-700">
                        +{c.phoneE164}
                      </td>
                      <td className="px-4 py-2.5 capitalize">{c.customerCategory}</td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`font-medium ${
                            c.consentStatus === 'opted_in'
                              ? 'text-emerald-700'
                              : c.consentStatus === 'suppressed' || c.consentStatus === 'opted_out'
                                ? 'text-rose-700'
                                : 'text-slate-500'
                          }`}
                        >
                          {c.consentStatus.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{c.totalOrders}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums font-medium">
                        ₹{Math.round(c.totalPurchaseValue).toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex items-center gap-2">
                          {canEdit && c.consentStatus !== 'suppressed' && (
                            <button
                              type="button"
                              onClick={() => handleToggleOptIn(c)}
                              className="text-[11px] font-medium text-slate-600 hover:text-slate-900"
                            >
                              {c.consentStatus === 'opted_in' ? 'Opt Out' : 'Mark Opt-In'}
                            </button>
                          )}
                          {canCreate && (
                            <button
                              type="button"
                              onClick={() => handleOpenChat(c.id)}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-800 hover:bg-slate-100"
                            >
                              <MessageSquare className="h-3 w-3" />
                              Chat
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* DYNAMIC SEGMENTS */}
      {subTab === 'segments' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {segments.map((seg) => (
              <div
                key={seg.id}
                onClick={() => setSelectedSegmentId(seg.id)}
                className={`rounded-xl border bg-white p-4 cursor-pointer transition-colors ${
                  selectedSegmentId === seg.id
                    ? 'border-emerald-600'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{seg.name}</p>
                    <p className="text-xs text-slate-500 mt-0.5">{seg.description}</p>
                  </div>
                  <span className="text-lg font-semibold text-slate-900 tabular-nums">
                    {seg.matchedCount ?? 0}
                  </span>
                </div>
                <p className="mt-2 text-[11px] text-slate-400">
                  {seg.isSystem ? 'Built-in dynamic segment' : 'Custom segment'} · Live database rules
                </p>
              </div>
            ))}
          </div>

          <form
            onSubmit={handleCreateSegment}
            className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 h-fit"
          >
            <div className="flex items-center gap-2">
              <Filter className="h-4 w-4 text-slate-600" />
              <h4 className="text-sm font-semibold text-slate-900">Create Custom Segment</h4>
            </div>
            <input
              type="text"
              required
              placeholder="Segment name (e.g. Nalasopara VIP Audio)"
              value={segName}
              onChange={(e) => setSegName(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <input
              type="text"
              placeholder="Description"
              value={segDesc}
              onChange={(e) => setSegDesc(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <select
              value={segCategory}
              onChange={(e) => setSegCategory(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
            >
              <option value="">Any Customer Category</option>
              <option value="vip">VIP</option>
              <option value="returning">Returning</option>
              <option value="new">New</option>
              <option value="inactive">Inactive</option>
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min={0}
                placeholder="Min orders"
                value={segMinOrders}
                onChange={(e) => setSegMinOrders(e.target.value)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
              <input
                type="number"
                min={0}
                placeholder="Min spend (₹)"
                value={segMinSpend}
                onChange={(e) => setSegMinSpend(e.target.value)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <input
              type="number"
              min={0}
              placeholder="No purchase in last N days"
              value={segInactiveDays}
              onChange={(e) => setSegInactiveDays(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={segOptInOnly}
                onChange={(e) => setSegOptInOnly(e.target.checked)}
              />
              Require WhatsApp marketing opt-in
            </label>

            {segPreviewCount !== null && (
              <p className="text-xs font-medium text-emerald-700">
                Matches {segPreviewCount} live contact(s)
              </p>
            )}

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handlePreviewSegment}
                className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Preview Count
              </button>
              {canCreate && (
                <button
                  type="submit"
                  disabled={busy}
                  className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800"
                >
                  <Plus className="h-3.5 w-3.5" /> Save
                </button>
              )}
            </div>
          </form>
        </div>
      )}

      {/* SUPPRESSION LIST (STOP / UNSUBSCRIBE) */}
      {subTab === 'suppression' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-start gap-2.5 mb-3">
              <ShieldAlert className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <h4 className="text-sm font-semibold text-slate-900">
                  Opt-Out & Suppression Enforcement List
                </h4>
                <p className="text-xs text-slate-500">
                  Customers who reply STOP, UNSUBSCRIBE, or OPT OUT are added automatically and strictly blocked from marketing campaigns and outbound messages.
                </p>
              </div>
            </div>
            {canManage && (
              <form onSubmit={handleAddSuppression} className="flex flex-wrap gap-2">
                <input
                  type="tel"
                  required
                  placeholder="Phone number to suppress"
                  value={supPhone}
                  onChange={(e) => setSupPhone(e.target.value)}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs flex-1 min-w-[180px]"
                />
                <input
                  type="text"
                  placeholder="Reason (optional)"
                  value={supReason}
                  onChange={(e) => setSupReason(e.target.value)}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs flex-1 min-w-[200px]"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-700"
                >
                  <Ban className="h-3.5 w-3.5" /> Suppress Number
                </button>
              </form>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Phone (E.164)</th>
                  <th className="px-4 py-2.5 font-medium">Source</th>
                  <th className="px-4 py-2.5 font-medium">Reason</th>
                  <th className="px-4 py-2.5 font-medium">Added</th>
                  <th className="px-4 py-2.5 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {suppressionList.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 inline mr-1.5" />
                      No suppressed phone numbers.
                    </td>
                  </tr>
                ) : (
                  suppressionList.map((row) => (
                    <tr key={row.id}>
                      <td className="px-4 py-2.5 font-mono">+{row.phoneE164}</td>
                      <td className="px-4 py-2.5 capitalize">{row.source.replace(/_/g, ' ')}</td>
                      <td className="px-4 py-2.5">{row.reason}</td>
                      <td className="px-4 py-2.5 tabular-nums text-slate-500">
                        {new Date(row.createdAt).toLocaleString()}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => handleRemoveSuppression(row.phoneE164)}
                            className="text-xs font-medium text-rose-700 hover:underline"
                          >
                            Remove
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
