import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Eye,
  FileText,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Send,
  Trash2,
  XCircle,
} from 'lucide-react';
import type {
  WhatsAppCampaignRecipientRecord,
  WhatsAppCampaignRecord,
  WhatsAppContactRecord,
  WhatsAppSegmentRecord,
  WhatsAppTemplateRecord,
} from '../../../types/whatsappCrm';
import {
  cancelWhatsAppCampaign,
  createWhatsAppCampaign,
  createWhatsAppTemplateDraft,
  deleteWhatsAppTemplate,
  fetchWhatsAppCampaignDetail,
  pauseWhatsAppCampaign,
  sendWhatsAppCampaignNow,
  sendWhatsAppCampaignTest,
  syncWhatsAppTemplatesFromMeta,
} from '../../../services/whatsappCrmService';

interface Props {
  initialSection?: 'campaigns' | 'templates';
  campaigns: WhatsAppCampaignRecord[];
  templates: WhatsAppTemplateRecord[];
  segments: WhatsAppSegmentRecord[];
  contacts: WhatsAppContactRecord[];
  canCreate: boolean;
  canPublish: boolean;
  canManage: boolean;
  canDelete: boolean;
  onRefreshAll: () => Promise<void>;
}

export const WhatsAppCampaignsTemplatesView: React.FC<Props> = ({
  initialSection = 'campaigns',
  campaigns,
  templates,
  segments,
  contacts,
  canCreate,
  canPublish,
  canManage,
  canDelete,
  onRefreshAll,
}) => {
  const [section, setSection] = useState<'campaigns' | 'templates'>(initialSection);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Campaign creation state
  const [showCampForm, setShowCampForm] = useState(false);
  const [campName, setCampName] = useState('');
  const [campDesc, setCampDesc] = useState('');
  const [campTemplateId, setCampTemplateId] = useState('');
  const [campTargetMode, setCampTargetMode] = useState<'segment' | 'contacts' | 'uploaded_list'>(
    'segment'
  );
  const [campSegmentId, setCampSegmentId] = useState('');
  const [campContactIds, setCampContactIds] = useState<string[]>([]);
  const [campUploadedText, setCampUploadedText] = useState('');
  const [campVar1, setCampVar1] = useState('{{customer_name}}');
  const [campVar2, setCampVar2] = useState('');
  const [campScheduledAt, setCampScheduledAt] = useState('');
  const [campRateLimit, setCampRateLimit] = useState('40');

  // Campaign drilldown & test send
  const [selectedCampDetail, setSelectedCampDetail] = useState<{
    campaign: WhatsAppCampaignRecord;
    recipients: WhatsAppCampaignRecipientRecord[];
  } | null>(null);
  const [testPhone, setTestPhone] = useState('');

  // Template creation state
  const [showTplForm, setShowTplForm] = useState(false);
  const [tplName, setTplName] = useState('');
  const [tplCategory, setTplCategory] = useState<'MARKETING' | 'UTILITY' | 'AUTHENTICATION'>(
    'UTILITY'
  );
  const [tplLanguage, setTplLanguage] = useState('en');
  const [tplHeaderText, setTplHeaderText] = useState('');
  const [tplBodyText, setTplBodyText] = useState(
    'Hi {{1}}, your Javed Electronics order {{2}} update is ready.'
  );
  const [tplFooterText, setTplFooterText] = useState('Reply STOP to opt out');
  const [tplButtonLabel, setTplButtonLabel] = useState('');
  const [tplButtonUrl, setTplButtonUrl] = useState('');

  const approvedTemplates = useMemo(
    () => templates.filter((t) => t.metaStatus === 'APPROVED'),
    [templates]
  );

  const selectedTemplateObj = useMemo(
    () => templates.find((t) => t.id === campTemplateId) || null,
    [templates, campTemplateId]
  );

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const variableMapping: Record<string, string> = {};
      if (campVar1.trim()) variableMapping['1'] = campVar1.trim();
      if (campVar2.trim()) variableMapping['2'] = campVar2.trim();

      const uploadedPhones =
        campTargetMode === 'uploaded_list'
          ? campUploadedText
              .split(/\r?\n/)
              .map((l) => l.trim())
              .filter(Boolean)
              .map((line) => {
                const [p1, p2] = line.split(',').map((s) => s.trim());
                return p2 ? { name: p1, phone: p2 } : { phone: p1 };
              })
          : undefined;

      await createWhatsAppCampaign({
        name: campName,
        description: campDesc,
        templateId: campTemplateId,
        targetMode: campTargetMode,
        segmentId: campTargetMode === 'segment' ? campSegmentId : null,
        targetContactIds: campTargetMode === 'contacts' ? campContactIds : undefined,
        uploadedPhones,
        variableMapping,
        scheduledAt: campScheduledAt ? new Date(campScheduledAt).toISOString() : null,
        rateLimitPerMinute: Number(campRateLimit) || 40,
      });

      setCampName('');
      setCampDesc('');
      setCampScheduledAt('');
      setShowCampForm(false);
      await onRefreshAll();
      setFeedback({ type: 'ok', text: 'Campaign saved. Review and launch when ready.' });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Failed to create campaign.' });
    } finally {
      setBusy(false);
    }
  };

  const handleLaunchCampaign = async (id: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await sendWhatsAppCampaignNow(id);
      await onRefreshAll();
      setSelectedCampDetail(res);
      setFeedback({
        type: 'ok',
        text: `Campaign processed: ${res.campaign.sentCount} sent, ${res.campaign.failedCount} failed, ${res.campaign.skippedOptOutCount} skipped (opt-out/suppressed).`,
      });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Campaign send failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handlePauseCampaign = async (id: string) => {
    setBusy(true);
    try {
      await pauseWhatsAppCampaign(id);
      await onRefreshAll();
      setFeedback({ type: 'ok', text: 'Campaign paused.' });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Pause failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleCancelCampaign = async (id: string) => {
    setBusy(true);
    try {
      await cancelWhatsAppCampaign(id);
      await onRefreshAll();
      setFeedback({ type: 'ok', text: 'Campaign cancelled.' });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Cancel failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleInspectCampaign = async (id: string) => {
    setBusy(true);
    try {
      const detail = await fetchWhatsAppCampaignDetail(id);
      setSelectedCampDetail(detail);
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Could not load recipients.' });
    } finally {
      setBusy(false);
    }
  };

  const handleTestSend = async (campaignId: string) => {
    if (!testPhone.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      await sendWhatsAppCampaignTest(campaignId, testPhone.trim());
      setFeedback({ type: 'ok', text: `Test template message sent to ${testPhone}.` });
      setTestPhone('');
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Test send failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSyncMetaTemplates = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await syncWhatsAppTemplatesFromMeta();
      await onRefreshAll();
      setFeedback({
        type: 'ok',
        text: `Synced ${res.syncedCount} templates from Meta (${res.approvedCount} APPROVED).`,
      });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Meta template sync failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateTemplateDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const buttons = tplButtonLabel.trim()
        ? [
            tplButtonUrl.trim()
              ? { type: 'URL' as const, text: tplButtonLabel.trim(), url: tplButtonUrl.trim() }
              : { type: 'QUICK_REPLY' as const, text: tplButtonLabel.trim() },
          ]
        : [];
      await createWhatsAppTemplateDraft({
        name: tplName,
        language: tplLanguage,
        category: tplCategory,
        headerType: tplHeaderText.trim() ? 'TEXT' : 'NONE',
        headerText: tplHeaderText.trim() || undefined,
        bodyText: tplBodyText,
        footerText: tplFooterText.trim() || undefined,
        buttons,
      });
      setTplName('');
      setTplHeaderText('');
      setShowTplForm(false);
      await onRefreshAll();
      setFeedback({
        type: 'ok',
        text: 'Template saved as local DRAFT. Submit in Meta WhatsApp Manager and click "Sync from Meta" once APPROVED.',
      });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Could not save template draft.' });
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteTemplate = async (id: string) => {
    setBusy(true);
    try {
      await deleteWhatsAppTemplate(id);
      await onRefreshAll();
      setFeedback({ type: 'ok', text: 'Template deleted.' });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Delete failed.' });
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

      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
          <button
            type="button"
            onClick={() => setSection('campaigns')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md ${
              section === 'campaigns' ? 'bg-slate-900 text-white' : 'text-slate-600'
            }`}
          >
            Campaigns ({campaigns.length})
          </button>
          <button
            type="button"
            onClick={() => setSection('templates')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md ${
              section === 'templates' ? 'bg-slate-900 text-white' : 'text-slate-600'
            }`}
          >
            Templates ({templates.length} · {approvedTemplates.length} Approved)
          </button>
        </div>

        <div className="flex items-center gap-2">
          {section === 'templates' && canManage && (
            <button
              type="button"
              disabled={busy}
              onClick={handleSyncMetaTemplates}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
              Sync Approved Templates from Meta
            </button>
          )}
          {section === 'campaigns' && canCreate && (
            <button
              type="button"
              onClick={() => setShowCampForm((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
            >
              <Plus className="h-3.5 w-3.5" /> New Campaign
            </button>
          )}
          {section === 'templates' && canCreate && (
            <button
              type="button"
              onClick={() => setShowTplForm((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
            >
              <Plus className="h-3.5 w-3.5" /> Create Template Draft
            </button>
          )}
        </div>
      </div>

      {/* CAMPAIGNS SECTION */}
      {section === 'campaigns' && (
        <div className="space-y-4">
          {showCampForm && (
            <form
              onSubmit={handleCreateCampaign}
              className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">
                  Create WhatsApp Broadcast Campaign
                </h3>
                <span className="text-[11px] text-slate-500">
                  Opt-in consent & STOP suppression strictly enforced
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <input
                  type="text"
                  required
                  placeholder="Campaign Name (e.g. Weekend Audio Upgrade Offer)"
                  value={campName}
                  onChange={(e) => setCampName(e.target.value)}
                  className="rounded-lg border border-slate-200 px-3 py-2"
                />
                <select
                  required
                  value={campTemplateId}
                  onChange={(e) => setCampTemplateId(e.target.value)}
                  className="rounded-lg border border-slate-200 px-3 py-2 bg-white"
                >
                  <option value="">Select Template (Meta-APPROVED required to send)...</option>
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} [{t.metaStatus}] · {t.category}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="Campaign Description (optional)"
                  value={campDesc}
                  onChange={(e) => setCampDesc(e.target.value)}
                  className="rounded-lg border border-slate-200 px-3 py-2"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={campTargetMode}
                    onChange={(e) => setCampTargetMode(e.target.value as any)}
                    className="rounded-lg border border-slate-200 px-3 py-2 bg-white"
                  >
                    <option value="segment">Target Dynamic Segment</option>
                    <option value="contacts">Select Individual Contacts</option>
                    <option value="uploaded_list">Uploaded Phone List</option>
                  </select>
                  <input
                    type="number"
                    min={1}
                    max={1000}
                    value={campRateLimit}
                    onChange={(e) => setCampRateLimit(e.target.value)}
                    placeholder="Rate/min (default 40)"
                    className="rounded-lg border border-slate-200 px-3 py-2"
                  />
                </div>
              </div>

              {campTargetMode === 'segment' && (
                <select
                  required
                  value={campSegmentId}
                  onChange={(e) => setCampSegmentId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
                >
                  <option value="">Choose Target Segment...</option>
                  {segments.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.matchedCount ?? 0} contacts)
                    </option>
                  ))}
                </select>
              )}

              {campTargetMode === 'contacts' && (
                <div className="max-h-36 overflow-y-auto rounded-lg border border-slate-200 p-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                  {contacts.map((c) => {
                    const checked = campContactIds.includes(c.id);
                    return (
                      <label key={c.id} className="flex items-center gap-2 px-2 py-1 hover:bg-slate-50 rounded">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setCampContactIds((prev) =>
                              checked ? prev.filter((id) => id !== c.id) : [...prev, c.id]
                            )
                          }
                        />
                        <span className="truncate">
                          {c.name} (+{c.phoneE164})
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}

              {campTargetMode === 'uploaded_list' && (
                <textarea
                  rows={3}
                  value={campUploadedText}
                  onChange={(e) => setCampUploadedText(e.target.value)}
                  placeholder="One per line: Customer Name, 9839012345"
                  className="w-full rounded-lg border border-slate-200 p-2.5 text-xs font-mono"
                />
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <input
                  type="text"
                  value={campVar1}
                  onChange={(e) => setCampVar1(e.target.value)}
                  placeholder="Variable {{1}} (e.g. {{customer_name}})"
                  className="rounded-lg border border-slate-200 px-3 py-2"
                />
                <input
                  type="text"
                  value={campVar2}
                  onChange={(e) => setCampVar2(e.target.value)}
                  placeholder="Variable {{2}} (optional)"
                  className="rounded-lg border border-slate-200 px-3 py-2"
                />
                <input
                  type="datetime-local"
                  value={campScheduledAt}
                  onChange={(e) => setCampScheduledAt(e.target.value)}
                  className="rounded-lg border border-slate-200 px-3 py-2"
                />
              </div>

              {selectedTemplateObj && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                  <p className="font-semibold text-slate-800 mb-1">
                    Message Preview · {selectedTemplateObj.name} ({selectedTemplateObj.metaStatus})
                  </p>
                  <p className="text-slate-700 whitespace-pre-wrap">
                    {selectedTemplateObj.bodyText
                      .replace('{{1}}', campVar1 || '{{1}}')
                      .replace('{{2}}', campVar2 || '{{2}}')}
                  </p>
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCampForm(false)}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
                >
                  {campScheduledAt ? 'Schedule Campaign' : 'Save Draft Campaign'}
                </button>
              </div>
            </form>
          )}

          {/* Campaigns Table */}
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Campaign</th>
                    <th className="px-4 py-2.5 font-medium">Template</th>
                    <th className="px-4 py-2.5 font-medium">Status</th>
                    <th className="px-4 py-2.5 font-medium text-right">Targets</th>
                    <th className="px-4 py-2.5 font-medium text-right">Sent / Del / Read</th>
                    <th className="px-4 py-2.5 font-medium text-right">Failed / Skipped</th>
                    <th className="px-4 py-2.5 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {campaigns.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                        No WhatsApp campaigns yet. Create one using a Meta-approved template.
                      </td>
                    </tr>
                  ) : (
                    campaigns.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5">
                          <p className="font-medium text-slate-900">{c.name}</p>
                          <p className="text-[11px] text-slate-500">
                            {c.scheduledAt
                              ? `Scheduled ${new Date(c.scheduledAt).toLocaleString()}`
                              : `Rate ${c.rateLimitPerMinute}/min`}
                          </p>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[11px]">{c.templateName}</td>
                        <td className="px-4 py-2.5 capitalize font-medium">
                          {c.status.replace('_', ' ')}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums">
                          {c.totalRecipients}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums">
                          {c.sentCount} / {c.deliveredCount} / {c.readCount}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums">
                          <span className="text-rose-700">{c.failedCount}</span> /{' '}
                          <span className="text-amber-700">{c.skippedOptOutCount}</span>
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleInspectCampaign(c.id)}
                              title="Inspect Recipients"
                              className="p-1 rounded border border-slate-200 hover:bg-slate-100 text-slate-700"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                            {canPublish &&
                              (c.status === 'draft' ||
                                c.status === 'scheduled' ||
                                c.status === 'paused') && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleLaunchCampaign(c.id)}
                                  title="Send Now"
                                  className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2 py-1 text-[11px] font-medium text-white hover:bg-emerald-700"
                                >
                                  <Play className="h-3 w-3" /> Send
                                </button>
                              )}
                            {canManage &&
                              (c.status === 'scheduled' || c.status === 'processing') && (
                                <button
                                  type="button"
                                  onClick={() => handlePauseCampaign(c.id)}
                                  title="Pause"
                                  className="p-1 rounded border border-slate-200 hover:bg-slate-100 text-amber-700"
                                >
                                  <Pause className="h-3.5 w-3.5" />
                                </button>
                              )}
                            {canManage &&
                              c.status !== 'completed' &&
                              c.status !== 'cancelled' && (
                                <button
                                  type="button"
                                  onClick={() => handleCancelCampaign(c.id)}
                                  title="Cancel"
                                  className="p-1 rounded border border-slate-200 hover:bg-slate-100 text-rose-700"
                                >
                                  <XCircle className="h-3.5 w-3.5" />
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

          {/* Campaign Drilldown & Test Send */}
          {selectedCampDetail && (
            <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-semibold text-slate-900">
                    Campaign Detail: {selectedCampDetail.campaign.name}
                  </h4>
                  <p className="text-xs text-slate-500">
                    {selectedCampDetail.recipients.length} queued/processed recipients
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {canPublish && (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="tel"
                        value={testPhone}
                        onChange={(e) => setTestPhone(e.target.value)}
                        placeholder="Test phone (e.g. 9839012345)"
                        className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs"
                      />
                      <button
                        type="button"
                        disabled={busy || !testPhone.trim()}
                        onClick={() => handleTestSend(selectedCampDetail.campaign.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50"
                      >
                        <Send className="h-3 w-3" /> Test Send
                      </button>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedCampDetail(null)}
                    className="text-xs text-slate-500 hover:text-slate-900"
                  >
                    Close
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto max-h-60">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-2 font-medium">Contact</th>
                      <th className="px-3 py-2 font-medium">Phone</th>
                      <th className="px-3 py-2 font-medium">Status</th>
                      <th className="px-3 py-2 font-medium">Retries</th>
                      <th className="px-3 py-2 font-medium">Error / Note</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {selectedCampDetail.recipients.map((r) => (
                      <tr key={r.id}>
                        <td className="px-3 py-2 font-medium text-slate-900">{r.contactName}</td>
                        <td className="px-3 py-2 font-mono">+{r.phoneE164}</td>
                        <td className="px-3 py-2 capitalize">{r.status.replace(/_/g, ' ')}</td>
                        <td className="px-3 py-2 tabular-nums">
                          {r.retryCount}/{r.maxRetries}
                        </td>
                        <td className="px-3 py-2 text-slate-500">{r.errorMessage || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TEMPLATES SECTION */}
      {section === 'templates' && (
        <div className="space-y-4">
          {showTplForm && (
            <form
              onSubmit={handleCreateTemplateDraft}
              className="rounded-xl border border-slate-200 bg-white p-5 grid grid-cols-1 lg:grid-cols-3 gap-5"
            >
              <div className="lg:col-span-2 space-y-3 text-xs">
                <h3 className="text-sm font-semibold text-slate-900">
                  Create WhatsApp Template Draft
                </h3>
                <p className="text-slate-500">
                  Local drafts are saved with status <strong>DRAFT</strong> and cannot be broadcast until approved in Meta WhatsApp Manager and synced via <strong>Sync Approved Templates from Meta</strong>.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    required
                    placeholder="template_name_snake_case"
                    value={tplName}
                    onChange={(e) => setTplName(e.target.value)}
                    className="rounded-lg border border-slate-200 px-3 py-2 font-mono"
                  />
                  <select
                    value={tplCategory}
                    onChange={(e) => setTplCategory(e.target.value as any)}
                    className="rounded-lg border border-slate-200 px-3 py-2 bg-white"
                  >
                    <option value="UTILITY">UTILITY</option>
                    <option value="MARKETING">MARKETING</option>
                    <option value="AUTHENTICATION">AUTHENTICATION</option>
                  </select>
                  <input
                    type="text"
                    value={tplLanguage}
                    onChange={(e) => setTplLanguage(e.target.value)}
                    placeholder="Language (e.g. en)"
                    className="rounded-lg border border-slate-200 px-3 py-2"
                  />
                </div>

                <input
                  type="text"
                  placeholder="Optional Text Header"
                  value={tplHeaderText}
                  onChange={(e) => setTplHeaderText(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                />

                <textarea
                  rows={4}
                  required
                  value={tplBodyText}
                  onChange={(e) => setTplBodyText(e.target.value)}
                  placeholder="Body text with variables {{1}}, {{2}}..."
                  className="w-full rounded-lg border border-slate-200 p-3"
                />

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    placeholder="Footer text (optional)"
                    value={tplFooterText}
                    onChange={(e) => setTplFooterText(e.target.value)}
                    className="rounded-lg border border-slate-200 px-3 py-2"
                  />
                  <input
                    type="text"
                    placeholder="Button label (optional)"
                    value={tplButtonLabel}
                    onChange={(e) => setTplButtonLabel(e.target.value)}
                    className="rounded-lg border border-slate-200 px-3 py-2"
                  />
                  <input
                    type="url"
                    placeholder="Button URL (leave blank for Quick Reply)"
                    value={tplButtonUrl}
                    onChange={(e) => setTplButtonUrl(e.target.value)}
                    className="rounded-lg border border-slate-200 px-3 py-2"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowTplForm(false)}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-slate-600"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-lg bg-slate-900 px-4 py-1.5 font-medium text-white hover:bg-slate-800"
                  >
                    Save Draft Template
                  </button>
                </div>
              </div>

              {/* Live WhatsApp Phone Preview */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex flex-col justify-between">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-3">
                    Live WhatsApp Preview
                  </p>
                  <div className="rounded-xl border border-emerald-200 bg-white p-3.5 shadow-xs space-y-2 text-xs">
                    {tplHeaderText && (
                      <p className="font-semibold text-slate-900">{tplHeaderText}</p>
                    )}
                    <p className="text-slate-800 whitespace-pre-wrap leading-relaxed">
                      {tplBodyText || 'Message body preview...'}
                    </p>
                    {tplFooterText && (
                      <p className="text-[11px] text-slate-400">{tplFooterText}</p>
                    )}
                    {tplButtonLabel && (
                      <div className="pt-2 border-t border-slate-100 text-center font-medium text-emerald-700">
                        {tplButtonLabel}
                      </div>
                    )}
                  </div>
                </div>
                <p className="text-[11px] text-slate-400 mt-4">
                  Category: {tplCategory} · Status: DRAFT
                </p>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {templates.length === 0 ? (
              <div className="col-span-full rounded-xl border border-dashed border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
                <FileText className="h-7 w-7 text-slate-300 mx-auto mb-2" />
                No templates stored yet. Click <strong>Sync Approved Templates from Meta</strong> or draft a new template.
              </div>
            ) : (
              templates.map((t) => (
                <div
                  key={t.id}
                  className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-mono font-semibold text-slate-900 break-all">
                        {t.name}
                      </p>
                      <span
                        className={`text-[11px] font-semibold shrink-0 ${
                          t.metaStatus === 'APPROVED'
                            ? 'text-emerald-700'
                            : t.metaStatus === 'REJECTED'
                              ? 'text-rose-700'
                              : 'text-amber-700'
                        }`}
                      >
                        {t.metaStatus}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      {t.category} · {t.language} · {t.variables.length} var(s)
                    </p>
                    <p className="text-xs text-slate-700 whitespace-pre-wrap bg-slate-50 rounded-lg p-2.5 border border-slate-100">
                      {t.bodyText}
                    </p>
                    {t.rejectionReason && (
                      <p className="text-[11px] text-rose-700 flex items-start gap-1">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                        Meta Rejection: {t.rejectionReason}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400 pt-2 border-t border-slate-100">
                    <span>
                      {t.lastSyncedAt
                        ? `Synced ${new Date(t.lastSyncedAt).toLocaleDateString()}`
                        : 'Local draft'}
                    </span>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => handleDeleteTemplate(t.id)}
                        className="text-rose-600 hover:text-rose-800 inline-flex items-center gap-1"
                      >
                        <Trash2 className="h-3 w-3" /> Delete
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
