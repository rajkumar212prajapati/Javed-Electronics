import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Globe,
  Plus,
  Copy,
  Check,
  Trash2,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
  AlertTriangle,
  Power,
  Eye,
  Pencil,
  X,
} from 'lucide-react';
import { useDomainRouting } from '../../context/DomainRoutingContext';
import { useActionConfirmation } from '../../context/ActionConfirmationContext';
import {
  fetchAdminDomainConfig,
  removeCustomDomainMapping,
  saveCustomDomainMapping,
  updateDomainMapping,
  type VercelDnsBlueprint,
} from '../../services/domainRoutingService';
import { ServerAdminSessionUnlockCard } from './ServerAdminSessionUnlockCard';
import {
  PRIMARY_ROOT_DOMAIN,
  VERCEL_APEX_IP,
  VERCEL_CNAME_TARGET,
} from '../../config/domains';
import type { DomainMappingRecord, DomainModuleId } from '../../types/domainRouting';

const MODULE_OPTIONS: Array<{ id: DomainModuleId; label: string }> = [
  { id: 'storefront', label: 'Customer Storefront' },
  { id: 'admin', label: 'Admin Dashboard' },
  { id: 'warehouse', label: 'Warehouse Management System (WMS)' },
  { id: 'store', label: 'Store Operations & POS' },
  { id: 'rider', label: 'Delivery Rider Application' },
  { id: 'ops', label: 'Operations Dashboard' },
  { id: 'finance', label: 'Finance Dashboard' },
];

export const DomainRoutingManager: React.FC = () => {
  const {
    domainContext,
    mappings: publicMappings,
    environment,
    primaryRootDomain,
    cookieDomain,
    simulateDomain,
    refreshDomainConfig,
  } = useDomainRouting();
  const { confirmAction } = useActionConfirmation();

  const [activeSubTab, setActiveSubTab] = useState<'mappings' | 'custom' | 'dns'>('mappings');
  const [serverMappings, setServerMappings] = useState<DomainMappingRecord[]>(publicMappings);
  const [dnsBlueprint, setDnsBlueprint] = useState<VercelDnsBlueprint | null>(null);
  const [loading, setLoading] = useState(false);
  const [needsServerUnlock, setNeedsServerUnlock] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Add Custom Domain Form State
  const [newHostname, setNewHostname] = useState('');
  const [newModules, setNewModules] = useState<DomainModuleId[]>(['store']);
  const [newLabel, setNewLabel] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newAliases, setNewAliases] = useState('');
  const [saving, setSaving] = useState(false);

  // Edit Domain Mapping Modal State
  const [editingDomain, setEditingDomain] = useState<DomainMappingRecord | null>(null);
  const [editHostname, setEditHostname] = useState('');
  const [editModules, setEditModules] = useState<DomainModuleId[]>(['storefront']);
  const [editLabel, setEditLabel] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editAliases, setEditAliases] = useState('');
  const [editDnsRecordType, setEditDnsRecordType] = useState<'A' | 'CNAME' | 'TXT'>('CNAME');
  const [editDnsTarget, setEditDnsTarget] = useState('');
  const [editVerificationStatus, setEditVerificationStatus] =
    useState<DomainMappingRecord['verificationStatus']>('verified');
  const [editIsActive, setEditIsActive] = useState(true);
  const [editSslEnabled, setEditSslEnabled] = useState(true);
  const [editSaving, setEditSaving] = useState(false);

  const toggleModuleInList = (
    list: DomainModuleId[],
    modId: DomainModuleId
  ): DomainModuleId[] => {
    if (list.includes(modId)) {
      if (list.length <= 1) return list; // Always keep at least one module selected
      return list.filter((m) => m !== modId);
    }
    return [...list, modId];
  };

  const setPrimaryModuleInList = (
    list: DomainModuleId[],
    primary: DomainModuleId
  ): DomainModuleId[] => {
    return [primary, ...list.filter((m) => m !== primary)];
  };

  const getModuleLabel = (modId: DomainModuleId) =>
    MODULE_OPTIONS.find((opt) => opt.id === modId)?.label || modId;

  const getRecordModules = (record: DomainMappingRecord): DomainModuleId[] => {
    const ordered: DomainModuleId[] = [];
    if (record.module) ordered.push(record.module);
    if (Array.isArray(record.modules)) {
      for (const mod of record.modules) {
        if (mod && !ordered.includes(mod)) ordered.push(mod);
      }
    }
    return ordered;
  };

  const unlockRetryCountRef = useRef(0);

  const loadAdminConfig = useCallback(async (fromUnlock = false) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await fetchAdminDomainConfig();
      setServerMappings(data.config.mappings);
      setDnsBlueprint(data.dnsBlueprint);
      setNeedsServerUnlock(false);
      unlockRetryCountRef.current = 0;
    } catch (err: any) {
      const status = Number(err?.status || 0);
      const msg = String(err?.message || '');
      if (status === 403) {
        setNeedsServerUnlock(false);
        setErrorMsg(msg || 'Your current server session does not have permission to view domain settings.');
      } else if (status === 401 || (!status && msg.toLowerCase().includes('authentication'))) {
        if (fromUnlock && unlockRetryCountRef.current >= 2) {
          setNeedsServerUnlock(false);
          setErrorMsg(msg || 'Server admin session could not be verified. Please refresh and sign in again.');
        } else {
          if (fromUnlock) unlockRetryCountRef.current += 1;
          setNeedsServerUnlock(true);
        }
      } else {
        setErrorMsg(msg || 'Failed to load server domain routing configuration.');
      }
      setServerMappings(publicMappings);
    } finally {
      setLoading(false);
    }
  }, [publicMappings]);

  useEffect(() => {
    void loadAdminConfig();
  }, [loadAdminConfig]);

  const handleCopy = (key: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  const handleAddCustomDomain = (e: React.FormEvent) => {
    e.preventDefault();
    if (newModules.length === 0) {
      setErrorMsg('Select at least one target module.');
      return;
    }
    const primaryModule = newModules[0];
    void confirmAction({
      action: `map custom domain "${newHostname.trim()}" to module(s): ${newModules.join(', ')}`,
      module: 'system_settings',
      targetId: newHostname.trim() || 'custom_domain',
      onConfirm: async () => {
        setErrorMsg(null);
        setSuccessMsg(null);
        setSaving(true);
        try {
          const aliasesList = newAliases
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
          const res = await saveCustomDomainMapping({
            hostname: newHostname.trim(),
            module: primaryModule,
            modules: newModules,
            label: newLabel.trim() || undefined,
            description: newDescription.trim() || undefined,
            aliases: aliasesList,
          });
          setSuccessMsg(`Mapped "${res.record.hostname}" to ${res.record.label}.`);
          setNewHostname('');
          setNewModules(['store']);
          setNewLabel('');
          setNewDescription('');
          setNewAliases('');
          setDnsBlueprint(res.dnsBlueprint);
          await loadAdminConfig();
          await refreshDomainConfig();
          setActiveSubTab('mappings');
          return { success: true, message: `Mapped "${res.record.hostname}".` };
        } catch (err: any) {
          setErrorMsg(err?.message || 'Unable to save custom domain.');
          throw err;
        } finally {
          setSaving(false);
        }
      },
    });
  };

  const handleToggleActive = (record: DomainMappingRecord) => {
    void confirmAction({
      action: `${record.isActive ? 'disable' : 'activate'} domain routing for "${record.hostname}"`,
      module: 'system_settings',
      targetId: record.id,
      variant: record.isActive ? 'danger' : 'default',
      onConfirm: async () => {
        setErrorMsg(null);
        setSuccessMsg(null);
        try {
          await updateDomainMapping(record.id, { isActive: !record.isActive });
          setSuccessMsg(
            `${record.hostname} is now ${!record.isActive ? 'active' : 'disabled'}.`
          );
          await loadAdminConfig();
          await refreshDomainConfig();
          return { success: true, message: `Updated domain ${record.hostname}.` };
        } catch (err: any) {
          setErrorMsg(err?.message || 'Unable to toggle domain status.');
          throw err;
        }
      },
    });
  };

  const handleDeleteCustom = (record: DomainMappingRecord) => {
    void confirmAction({
      action: `remove custom domain mapping "${record.hostname}"`,
      module: 'system_settings',
      targetId: record.id,
      variant: 'danger',
      onConfirm: async () => {
        setErrorMsg(null);
        setSuccessMsg(null);
        try {
          await removeCustomDomainMapping(record.id);
          setSuccessMsg(`Removed custom domain "${record.hostname}".`);
          await loadAdminConfig();
          await refreshDomainConfig();
          return { success: true, message: `Removed domain ${record.hostname}.` };
        } catch (err: any) {
          setErrorMsg(err?.message || 'Unable to delete custom domain.');
          throw err;
        }
      },
    });
  };

  const openEditModal = (record: DomainMappingRecord) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (needsServerUnlock) {
      setErrorMsg('Unlock the Server Admin Session above before editing domain mappings.');
      return;
    }
    setEditingDomain(record);
    setEditHostname(record.hostname);
    setEditModules(getRecordModules(record));
    setEditLabel(record.label);
    setEditDescription(record.description);
    setEditAliases((record.aliases || []).join(', '));
    setEditDnsRecordType(record.dnsRecordType || 'CNAME');
    setEditDnsTarget(record.dnsTarget || VERCEL_CNAME_TARGET);
    setEditVerificationStatus(record.verificationStatus || 'verified');
    setEditIsActive(record.isActive);
    setEditSslEnabled(record.sslEnabled !== false);
  };

  const handleSaveEditDomain = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDomain) return;
    const target = editingDomain;
    const cleanHostname = editHostname.trim();
    if (!cleanHostname) {
      setErrorMsg('Hostname is required.');
      return;
    }
    if (editModules.length === 0) {
      setErrorMsg('Select at least one target module.');
      return;
    }
    const primaryModule = editModules[0];
    const aliasesList = editAliases
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    void confirmAction({
      action: `update domain mapping "${target.hostname}"${
        cleanHostname.toLowerCase() !== target.hostname.toLowerCase()
          ? ` → "${cleanHostname}"`
          : ''
      } (modules: ${editModules.join(', ')})`,
      module: 'system_settings',
      targetId: target.id,
      variant: target.isSystemDefault ? 'danger' : 'default',
      onConfirm: async () => {
        setErrorMsg(null);
        setSuccessMsg(null);
        setEditSaving(true);
        try {
          const updated = await updateDomainMapping(target.id, {
            hostname: cleanHostname,
            module: primaryModule,
            modules: editModules,
            label: editLabel.trim() || undefined,
            description: editDescription.trim(),
            aliases: aliasesList,
            dnsRecordType: editDnsRecordType,
            dnsTarget: editDnsTarget.trim() || VERCEL_CNAME_TARGET,
            verificationStatus: editVerificationStatus,
            isActive: editIsActive,
            sslEnabled: editSslEnabled,
          });
          setEditingDomain(null);
          setSuccessMsg(`Updated domain mapping "${updated.hostname}" (${updated.label}).`);
          await loadAdminConfig();
          await refreshDomainConfig();
          return { success: true, message: `Updated domain "${updated.hostname}".` };
        } catch (err: any) {
          setErrorMsg(err?.message || 'Unable to update domain mapping.');
          throw err;
        } finally {
          setEditSaving(false);
        }
      },
    });
  };

  const fallbackRecords = [
    {
      type: 'A',
      host: '@',
      fqdn: primaryRootDomain || PRIMARY_ROOT_DOMAIN,
      value: VERCEL_APEX_IP,
      ttl: 'Auto / 300',
      purpose: `Apex redirect to www.${primaryRootDomain || PRIMARY_ROOT_DOMAIN}`,
    },
    ...serverMappings.map((m) => {
      const mods = getRecordModules(m);
      return {
        type: m.dnsRecordType,
        host: m.hostname.endsWith(`.${primaryRootDomain}`)
          ? m.hostname.slice(0, -(primaryRootDomain.length + 1))
          : m.hostname,
        fqdn: m.hostname,
        value: m.dnsTarget || VERCEL_CNAME_TARGET,
        ttl: 'Auto / 300',
        purpose: `${m.label} (${mods.join(', ')})`,
      };
    }),
  ];

  const dnsRecords = dnsBlueprint?.records || fallbackRecords;

  const renderModuleMultiSelect = (
    selected: DomainModuleId[],
    onChange: (next: DomainModuleId[]) => void
  ) => {
    const primary = selected[0];
    return (
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <label className="block text-xs font-medium text-slate-700">
            Target Modules *
          </label>
          <span className="text-[11px] font-medium text-[#0F7652]">
            {selected.length} selected
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {MODULE_OPTIONS.map((opt) => {
            const isChecked = selected.includes(opt.id);
            const isPrimary = primary === opt.id;
            const disableUncheck = isChecked && selected.length <= 1;
            return (
              <label
                key={opt.id}
                className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs transition-colors ${
                  isChecked
                    ? 'border-[#0F7652]/50 bg-[#0F7652]/5 text-slate-900'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                } ${disableUncheck ? 'cursor-not-allowed' : 'cursor-pointer'}`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <input
                    type="checkbox"
                    checked={isChecked}
                    disabled={disableUncheck}
                    onChange={() => onChange(toggleModuleInList(selected, opt.id))}
                    className="accent-[#0F7652] w-3.5 h-3.5 shrink-0"
                  />
                  <span className="truncate font-medium">{opt.label}</span>
                </span>
                {isPrimary && (
                  <span className="text-[10px] font-semibold text-[#0F7652] shrink-0">
                    Primary
                  </span>
                )}
              </label>
            );
          })}
        </div>

        {selected.length > 1 && (
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <label className="text-[11px] text-slate-600 font-medium">
              Primary / Default Module:
            </label>
            <select
              value={primary}
              onChange={(e) =>
                onChange(setPrimaryModuleInList(selected, e.target.value as DomainModuleId))
              }
              className="px-2.5 py-1 text-[11px] border border-slate-200 rounded-md bg-white focus:outline-none focus:border-[#0F7652]"
            >
              {selected.map((modId) => (
                <option key={modId} value={modId}>
                  {getModuleLabel(modId)}
                </option>
              ))}
            </select>
          </div>
        )}

        <p className="text-[11px] text-slate-500">
          Select one or more modules to serve from this hostname. Including Customer Storefront
          keeps public browsing open while authorized staff can access the selected operational
          portals.
        </p>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
            <span>Multi-Domain Architecture</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-slate-700">{domainContext.effectiveHostname}</span>
            <span aria-hidden="true">·</span>
            <span className="capitalize">{environment}</span>
            {cookieDomain && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-slate-700">Cookie: {cookieDomain}</span>
              </>
            )}
          </div>
          <h2 className="text-lg font-semibold text-slate-900">
            Domain Routing &amp; Subdomain Access Control
          </h2>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadAdminConfig()}
            disabled={loading}
            className="px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('custom')}
            className="px-3.5 py-2 rounded-lg bg-[#0F7652] hover:bg-[#0c6143] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Custom Domain</span>
          </button>
        </div>
      </div>

      {needsServerUnlock && (
        <ServerAdminSessionUnlockCard
          title="Domain Routing"
          onUnlocked={() => {
            setNeedsServerUnlock(false);
            void loadAdminConfig(true);
          }}
        />
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-lg border border-rose-200 bg-rose-50 text-xs text-rose-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-3.5 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-800 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Summary Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Registered Domains</div>
          <div className="text-2xl font-semibold text-slate-900 tabular-nums mt-1">
            {serverMappings.length}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            {serverMappings.filter((m) => m.isActive).length} active
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Custom Domains</div>
          <div className="text-2xl font-semibold text-slate-900 tabular-nums mt-1">
            {serverMappings.filter((m) => m.isCustomDomain).length}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Partner &amp; white-label hosts</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Active Resolution Mode</div>
          <div className="text-base font-semibold text-[#0F7652] mt-1.5 capitalize">
            {domainContext.resolutionStatus.replace(/_/g, ' ')}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5 font-mono truncate">
            {domainContext.effectiveHostname}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Unknown Host Policy</div>
          <div className="text-base font-semibold text-slate-900 mt-1.5">Strict HTTP 404</div>
          <div className="text-[11px] text-slate-400 mt-0.5">Blocks unregistered domains</div>
        </div>
      </div>

      {/* Sub-Navigation Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
        {[
          { id: 'mappings', label: 'Domain Mappings & Simulator' },
          { id: 'custom', label: 'Add Custom Domain' },
          { id: 'dns', label: 'Vercel DNS & SSL Records' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveSubTab(tab.id as any)}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              activeSubTab === tab.id
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: DOMAIN MAPPINGS TABLE + DEV SIMULATOR */}
      {activeSubTab === 'mappings' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Configured Hostname-to-Module Map
              </h3>
              <p className="text-xs text-slate-500">
                Each subdomain enforces dedicated RBAC module authorization on both frontend and backend APIs.
              </p>
            </div>
            <button
              type="button"
              onClick={() => simulateDomain('unknown-host.invalid')}
              className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Test Unknown Domain 404</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Hostname</th>
                  <th className="py-2.5 px-4 font-medium">Target Module</th>
                  <th className="py-2.5 px-4 font-medium">Auth &amp; RBAC</th>
                  <th className="py-2.5 px-4 font-medium">Status</th>
                  <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {serverMappings.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="font-mono font-medium text-slate-900 flex items-center gap-1.5">
                        <Globe className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>{m.hostname}</span>
                      </div>
                      {m.aliases && m.aliases.length > 0 && (
                        <div className="text-[11px] text-slate-400 font-mono mt-0.5">
                          Alias: {m.aliases.join(', ')}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{m.label}</div>
                      <div className="text-[11px] text-slate-500 truncate max-w-xs">
                        {m.description}
                      </div>
                      {getRecordModules(m).length > 1 && (
                        <div className="text-[11px] text-[#0F7652] font-medium mt-0.5 truncate max-w-xs">
                          Modules: {getRecordModules(m).map(getModuleLabel).join(', ')}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      <div>{m.requiresAuth ? 'Operational RBAC Required' : 'Public Storefront'}</div>
                      <div className="text-[11px] text-slate-400">
                        {m.requiredRbacModules.length > 0
                          ? m.requiredRbacModules.slice(0, 3).join(', ')
                          : 'Open access'}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`font-medium ${
                          m.isActive ? 'text-[#0F7652]' : 'text-slate-400'
                        }`}
                      >
                        {m.isActive ? 'Active' : 'Disabled'}
                      </span>
                      <div className="text-[11px] text-slate-400">
                        {m.isSystemDefault ? 'Core' : 'Custom'} · {m.dnsRecordType}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                      <button
                        type="button"
                        onClick={() => openEditModal(m)}
                        className="px-2.5 py-1 rounded-md border border-[#0F7652]/30 bg-[#0F7652]/5 hover:bg-[#0F7652]/10 text-[#0F7652] font-medium inline-flex items-center gap-1 cursor-pointer"
                        title={
                          needsServerUnlock
                            ? 'Unlock server admin session above to edit'
                            : 'Edit domain mapping'
                        }
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => simulateDomain(m.hostname)}
                        className="px-2.5 py-1 rounded-md border border-slate-200 hover:bg-slate-100 text-slate-700 font-medium inline-flex items-center gap-1 cursor-pointer"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>Preview</span>
                      </button>
                      {!needsServerUnlock && (
                        <button
                          type="button"
                          onClick={() => void handleToggleActive(m)}
                          className="px-2.5 py-1 rounded-md border border-slate-200 hover:bg-slate-100 text-slate-700 font-medium inline-flex items-center gap-1 cursor-pointer"
                          title={m.isActive ? 'Disable domain' : 'Enable domain'}
                        >
                          <Power className="w-3 h-3" />
                          <span>{m.isActive ? 'Disable' : 'Enable'}</span>
                        </button>
                      )}
                      {m.isCustomDomain && !needsServerUnlock && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteCustom(m)}
                          className="px-2 py-1 rounded-md border border-rose-200 hover:bg-rose-50 text-rose-700 font-medium inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: ADD CUSTOM DOMAIN */}
      {activeSubTab === 'custom' && (
        <form
          onSubmit={handleAddCustomDomain}
          className="bg-white border border-slate-200 rounded-xl p-6 max-w-2xl space-y-4"
        >
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Register Custom Domain</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Attach a franchise, white-label storefront, or regional operations domain to any
              module. Add the corresponding CNAME/A record in Vercel after saving.
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Custom Hostname
            </label>
            <input
              type="text"
              required
              value={newHostname}
              onChange={(e) => setNewHostname(e.target.value)}
              placeholder="e.g. b2b.jemart.co.in"
              className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F7652]"
            />
          </div>

          {renderModuleMultiSelect(newModules, setNewModules)}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Display Label
              </label>
              <input
                type="text"
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                placeholder="e.g. B2B Store Operations"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F7652]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Optional Alias Hostnames (comma-separated)
              </label>
              <input
                type="text"
                value={newAliases}
                onChange={(e) => setNewAliases(e.target.value)}
                placeholder="e.g. portal.partner.in"
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F7652]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
            <input
              type="text"
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              placeholder="Purpose of this custom domain..."
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F7652]"
            />
          </div>

          <div className="pt-2 flex items-center gap-3">
            <button
              type="submit"
              disabled={saving || needsServerUnlock}
              className="px-4 py-2 rounded-lg bg-[#0F7652] hover:bg-[#0c6143] disabled:opacity-50 text-white text-xs font-medium cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Custom Domain'}
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('mappings')}
              className="px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* TAB 3: VERCEL DNS & SSL RECORDS */}
      {activeSubTab === 'dns' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Required DNS Records for Vercel Deployment
              </h3>
              <p className="text-xs text-slate-500">
                Add all 7 subdomains (plus apex A record) to the same Vercel project. TLS/SSL
                certificates provision automatically via Let&apos;s Encrypt once DNS propagates.
              </p>
            </div>
            <span className="text-xs font-mono text-slate-500">
              TLS 1.3 · Auto-Renew
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Type</th>
                  <th className="py-2.5 px-4 font-medium">Host / Name</th>
                  <th className="py-2.5 px-4 font-medium">FQDN</th>
                  <th className="py-2.5 px-4 font-medium">Target Value</th>
                  <th className="py-2.5 px-4 font-medium">TTL</th>
                  <th className="py-2.5 px-4 font-medium">Module Purpose</th>
                  <th className="py-2.5 px-4 font-medium text-right">Copy</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {dnsRecords.map((rec) => (
                  <tr key={`${rec.type}-${rec.fqdn}`} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-mono font-semibold text-slate-900">
                      {rec.type}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-slate-800">{rec.host}</td>
                    <td className="py-2.5 px-4 font-mono text-slate-700">{rec.fqdn}</td>
                    <td className="py-2.5 px-4 font-mono text-[#0F7652]">{rec.value}</td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500">
                      {rec.ttl}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600">{rec.purpose}</td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleCopy(rec.fqdn, `${rec.type} ${rec.host} -> ${rec.value}`)}
                        className="px-2 py-1 rounded border border-slate-200 hover:bg-slate-100 text-slate-600 inline-flex items-center gap-1 cursor-pointer"
                      >
                        {copiedKey === rec.fqdn ? (
                          <Check className="w-3 h-3 text-[#0F7652]" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Edit Domain Mapping Modal */}
      {editingDomain && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-xl max-h-[90vh] overflow-y-auto">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Edit {editingDomain.isSystemDefault ? 'Core' : 'Custom'} Domain Mapping
                </h3>
                <p className="text-[11px] text-slate-500 font-mono mt-0.5">
                  ID: {editingDomain.id}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingDomain(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                aria-label="Close edit domain dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditDomain} className="p-5 space-y-4">
              {errorMsg && (
                <div className="p-3 rounded-lg border border-rose-200 bg-rose-50 text-[11.5px] text-rose-800 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}
              {editingDomain.isSystemDefault && (
                <div className="p-3 rounded-lg border border-amber-200 bg-amber-50 text-[11.5px] text-amber-900">
                  You are editing a core domain. Make sure the new hostname is also added in your
                  DNS provider and Vercel project settings to avoid routing downtime.
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Hostname *
                </label>
                <input
                  type="text"
                  required
                  value={editHostname}
                  onChange={(e) => setEditHostname(e.target.value)}
                  placeholder="e.g. admin.jemart.co.in"
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F7652]"
                />
              </div>

              {renderModuleMultiSelect(editModules, setEditModules)}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Display Label
                  </label>
                  <input
                    type="text"
                    value={editLabel}
                    onChange={(e) => setEditLabel(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F7652]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Aliases (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={editAliases}
                    onChange={(e) => setEditAliases(e.target.value)}
                    placeholder="e.g. www.jemart.co.in"
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F7652]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
                <input
                  type="text"
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F7652]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    DNS Record Type
                  </label>
                  <select
                    value={editDnsRecordType}
                    onChange={(e) => setEditDnsRecordType(e.target.value as 'A' | 'CNAME' | 'TXT')}
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-[#0F7652]"
                  >
                    <option value="CNAME">CNAME</option>
                    <option value="A">A</option>
                    <option value="TXT">TXT</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    DNS Target Value
                  </label>
                  <input
                    type="text"
                    value={editDnsTarget}
                    onChange={(e) => setEditDnsTarget(e.target.value)}
                    placeholder={VERCEL_CNAME_TARGET}
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F7652]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center pt-1">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Verification Status
                  </label>
                  <select
                    value={editVerificationStatus}
                    onChange={(e) =>
                      setEditVerificationStatus(
                        e.target.value as DomainMappingRecord['verificationStatus']
                      )
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-[#0F7652]"
                  >
                    <option value="verified">Verified</option>
                    <option value="pending_dns">Pending DNS</option>
                    <option value="failed">Failed</option>
                  </select>
                </div>

                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer pt-5">
                  <input
                    type="checkbox"
                    checked={editIsActive}
                    onChange={(e) => setEditIsActive(e.target.checked)}
                    className="accent-[#0F7652] w-4 h-4"
                  />
                  <span>Domain Active</span>
                </label>

                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer pt-5">
                  <input
                    type="checkbox"
                    checked={editSslEnabled}
                    onChange={(e) => setEditSslEnabled(e.target.checked)}
                    className="accent-[#0F7652] w-4 h-4"
                  />
                  <span>SSL / TLS Enabled</span>
                </label>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditingDomain(null)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editSaving}
                  className="px-4 py-2 rounded-lg bg-[#0F7652] hover:bg-[#0c6143] disabled:opacity-50 text-white text-xs font-medium cursor-pointer"
                >
                  {editSaving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
