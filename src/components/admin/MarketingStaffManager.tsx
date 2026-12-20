import React, { useMemo, useState } from 'react';
import { useStore } from '../../context/StoreContext';
import { useActionConfirmation } from '../../context/ActionConfirmationContext';
import { MarketingPortalPermissions, UserAccount } from '../../types';
import {
  Users,
  UserPlus,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Lock,
  Mail,
  Phone,
  Copy,
  Check,
  Eye,
  EyeOff,
  Trash2,
  RefreshCw,
  Search,
  Sparkles,
  Flame,
  LayoutTemplate,
  Globe,
  Palette,
  Gift,
  Percent,
  KeyRound,
  X,
  AlertCircle,
  Power,
  Headphones,
} from 'lucide-react';

const MARKETING_MODULES: {
  key: keyof MarketingPortalPermissions;
  label: string;
  shortLabel: string;
  icon: React.ReactNode;
}[] = [
  {
    key: 'mahaSaleSlotsAndDeals',
    label: 'MahaSale Slots & Deals',
    shortLabel: 'MahaSale Slots',
    icon: <Flame className="w-3.5 h-3.5 text-rose-500" />,
  },
  {
    key: 'saleAndFestiveCampaigns',
    label: 'Sale & Festive Campaigns',
    shortLabel: 'Festive Campaigns',
    icon: <Sparkles className="w-3.5 h-3.5 text-amber-500" />,
  },
  {
    key: 'promotionSaleAndJeAssured',
    label: 'Promotion Sale & JE Assured',
    shortLabel: 'Promo & JE Assured',
    icon: <ShieldCheck className="w-3.5 h-3.5 text-pink-500" />,
  },
  {
    key: 'homepageBuilder',
    label: 'Homepage Builder CMS',
    shortLabel: 'Homepage Builder',
    icon: <LayoutTemplate className="w-3.5 h-3.5 text-indigo-500" />,
  },
  {
    key: 'seoAndMarketing',
    label: 'SEO & Marketing Hub',
    shortLabel: 'SEO & Marketing',
    icon: <Globe className="w-3.5 h-3.5 text-sky-500" />,
  },
  {
    key: 'brandingAndTheme',
    label: 'Branding & Theme Engine',
    shortLabel: 'Branding & Theme',
    icon: <Palette className="w-3.5 h-3.5 text-violet-500" />,
  },
  {
    key: 'cashbackAndCoupons',
    label: 'Cashback, Coupons & Referrals',
    shortLabel: 'Cashback & Coupons',
    icon: <Gift className="w-3.5 h-3.5 text-emerald-500" />,
  },
  {
    key: 'bulkDiscounts',
    label: 'Promotion & Bulk Discounts',
    shortLabel: 'Bulk Discounts',
    icon: <Percent className="w-3.5 h-3.5 text-orange-500" />,
  },
  {
    key: 'chatbotAndExecutiveChat',
    label: 'AI Chatbot & Executive Chat',
    shortLabel: 'Chatbot & Live Chat',
    icon: <Headphones className="w-3.5 h-3.5 text-indigo-600" />,
  },
];

const DEFAULT_FULL_PERMISSIONS: MarketingPortalPermissions = {
  mahaSaleSlotsAndDeals: true,
  saleAndFestiveCampaigns: true,
  promotionSaleAndJeAssured: true,
  homepageBuilder: true,
  seoAndMarketing: true,
  brandingAndTheme: true,
  cashbackAndCoupons: true,
  bulkDiscounts: true,
  chatbotAndExecutiveChat: true,
};

export const MarketingStaffManager: React.FC = () => {
  const {
    accounts,
    currentRole,
    createStoreStaffAccount,
    updateStoreStaffAccount,
    deleteStoreStaffAccount,
    toggleMarketingStaffAccess,
    updateMarketingStaffPermissions,
  } = useStore();
  const { confirmAction } = useActionConfirmation();

  const canManageTeam = currentRole === 'super_admin' || currentRole === 'marketing_manager';

  const [searchQuery, setSearchQuery] = useState('');
  const [accessFilter, setAccessFilter] = useState<'all' | 'enabled' | 'disabled'>('all');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Create Staff Modal State
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPhone, setStaffPhone] = useState('+91 ');
  const [staffPassword, setStaffPassword] = useState('staff123');
  const [staffAccessEnabled, setStaffAccessEnabled] = useState(true);
  const [staffDesignation, setStaffDesignation] = useState<'growth_operator' | 'customer_executive'>('growth_operator');
  const [staffPermissions, setStaffPermissions] = useState<MarketingPortalPermissions>({
    ...DEFAULT_FULL_PERMISSIONS,
  });

  // Card action states
  const [visiblePasswords, setVisiblePasswords] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingPasswordId, setEditingPasswordId] = useState<string | null>(null);
  const [newPasswordInput, setNewPasswordInput] = useState('');

  const showToast = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
    setTimeout(() => setFeedback(null), 4000);
  };

  const portalManagers = useMemo(
    () => accounts.filter((a) => a.role === 'marketing_manager'),
    [accounts]
  );

  const marketingStaffList = useMemo(
    () => accounts.filter((a) => a.role === 'marketing_staff'),
    [accounts]
  );

  const filteredStaff = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return marketingStaffList.filter((acc) => {
      const isEnabled = acc.isActive && acc.accountStatus !== 'suspended' && acc.accountStatus !== 'terminated';
      if (accessFilter === 'enabled' && !isEnabled) return false;
      if (accessFilter === 'disabled' && isEnabled) return false;
      if (!q) return true;
      return (
        acc.name.toLowerCase().includes(q) ||
        acc.email.toLowerCase().includes(q) ||
        acc.phone.toLowerCase().includes(q)
      );
    });
  }, [marketingStaffList, searchQuery, accessFilter]);

  const enabledCount = marketingStaffList.filter(
    (a) => a.isActive && a.accountStatus !== 'suspended' && a.accountStatus !== 'terminated'
  ).length;
  const disabledCount = marketingStaffList.length - enabledCount;

  const generatePassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789@#';
    let out = '';
    for (let i = 0; i < 8; i++) {
      out += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setStaffPassword(out);
  };

  const handleCreateStaff = (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    if (!canManageTeam) {
      setCreateError('Only Super Admin or StudioOS Main User can create portal staff & executives.');
      return;
    }
    if (!staffName.trim() || !staffEmail.trim() || !staffPassword.trim()) {
      setCreateError('Please enter staff name, email, and password.');
      return;
    }

    void confirmAction({
      action: `create StudioOS staff account "${staffName.trim()}"`,
      module: 'employee_hr',
      targetId: staffEmail.trim(),
      onConfirm: () => {
        const res = createStoreStaffAccount({
          name: staffName.trim(),
          email: staffEmail.trim(),
          phone: staffPhone.trim() || '+91 98390 00000',
          password: staffPassword.trim(),
          role: 'marketing_staff',
          staffDesignation,
          marketingPermissions: staffPermissions,
          isActive: staffAccessEnabled,
        });

        if (!res.success) {
          setCreateError(res.message);
          return res;
        }

        showToast('success', res.message);
        setShowCreateModal(false);
        setStaffName('');
        setStaffEmail('');
        setStaffPhone('+91 ');
        setStaffPassword('staff123');
        setStaffDesignation('growth_operator');
        setStaffAccessEnabled(true);
        setStaffPermissions({ ...DEFAULT_FULL_PERMISSIONS });
        return res;
      },
    });
  };

  const handleToggleStaffAccountAccess = (acc: UserAccount) => {
    const currentlyEnabled =
      acc.isActive && acc.accountStatus !== 'suspended' && acc.accountStatus !== 'terminated';
    void confirmAction({
      action: `${currentlyEnabled ? 'disable' : 'enable'} StudioOS login access for ${acc.name}`,
      module: 'employee_hr',
      targetId: acc.id,
      variant: currentlyEnabled ? 'danger' : 'default',
      onConfirm: () => {
        const res = toggleMarketingStaffAccess(acc.id, !currentlyEnabled);
        showToast(res.success ? 'success' : 'error', res.message);
        return res;
      },
    });
  };

  const handleToggleModulePermission = (
    acc: UserAccount,
    moduleKey: keyof MarketingPortalPermissions
  ) => {
    const currentPerms: MarketingPortalPermissions = acc.marketingPermissions || {
      ...DEFAULT_FULL_PERMISSIONS,
    };
    const nextVal = !currentPerms[moduleKey];
    const moduleLabel = MARKETING_MODULES.find((m) => m.key === moduleKey)?.shortLabel || moduleKey;
    void confirmAction({
      action: `${nextVal ? 'grant' : 'revoke'} "${moduleLabel}" module permission for ${acc.name}`,
      module: 'employee_hr',
      targetId: acc.id,
      variant: nextVal ? 'default' : 'danger',
      onConfirm: () => {
        const updated: MarketingPortalPermissions = {
          ...currentPerms,
          [moduleKey]: nextVal,
        };
        const res = updateMarketingStaffPermissions(acc.id, updated);
        showToast(res.success ? 'success' : 'error', res.message);
        return res;
      },
    });
  };

  const handleSetAllModules = (acc: UserAccount, value: boolean) => {
    void confirmAction({
      action: `${value ? 'grant all StudioOS module permissions' : 'revoke all StudioOS module permissions'} for ${acc.name}`,
      module: 'employee_hr',
      targetId: acc.id,
      variant: value ? 'default' : 'danger',
      onConfirm: () => {
        const updated: MarketingPortalPermissions = {
          mahaSaleSlotsAndDeals: value,
          saleAndFestiveCampaigns: value,
          promotionSaleAndJeAssured: value,
          homepageBuilder: value,
          seoAndMarketing: value,
          brandingAndTheme: value,
          cashbackAndCoupons: value,
          bulkDiscounts: value,
          chatbotAndExecutiveChat: value,
        };
        const res = updateMarketingStaffPermissions(acc.id, updated);
        showToast(res.success ? 'success' : 'error', res.message);
        return res;
      },
    });
  };

  const handleCopyCredentials = (acc: UserAccount) => {
    const text = `JE StudioOS Portal Login:
Name: ${acc.name}
Role: ${
      acc.role === 'marketing_manager'
        ? 'StudioOS Main User'
        : acc.staffDesignation === 'customer_executive'
        ? 'Customer Executive (StudioOS Live Chat)'
        : 'StudioOS Staff'
    }
Email / Login ID: ${acc.email}
Password: ${acc.password || 'Contact StudioOS Main User'}
URL: ${window.location.origin}`;
    navigator.clipboard.writeText(text);
    setCopiedId(acc.id);
    showToast('success', `Copied credentials for ${acc.name}`);
    setTimeout(() => setCopiedId(null), 2500);
  };

  const handleSavePassword = (id: string) => {
    if (!newPasswordInput.trim()) return;
    const targetAcc = accounts.find((a) => a.id === id);
    void confirmAction({
      action: `update password for ${targetAcc?.name || 'StudioOS staff'}`,
      module: 'employee_hr',
      targetId: id,
      onConfirm: () => {
        const res = updateStoreStaffAccount(id, { password: newPasswordInput.trim() });
        setEditingPasswordId(null);
        setNewPasswordInput('');
        showToast(res.success ? 'success' : 'error', res.message);
        return res;
      },
    });
  };

  const handleDeleteStaff = (acc: UserAccount) => {
    void confirmAction({
      action: `remove StudioOS staff account "${acc.name}"`,
      module: 'employee_hr',
      targetId: acc.id,
      variant: 'danger',
      onConfirm: () => {
        const res = deleteStoreStaffAccount(acc.id);
        showToast(res.success ? 'success' : 'error', `${acc.name}: ${res.message}`);
        return res;
      },
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white text-slate-900 rounded-xl p-4 sm:p-5 border border-slate-200/90">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-slate-500 flex-wrap">
              <span>StudioOS Staff &amp; Executive Governance</span>
              <span aria-hidden="true">·</span>
              <span>Enable / Disable Login &amp; Per-Module Operational Access</span>
            </div>
            <h2 className="text-lg sm:text-xl font-semibold tracking-tight text-slate-900 mt-1">
              StudioOS Staff &amp; Customer Executives
            </h2>
            <p className="text-xs text-slate-500 mt-1 max-w-2xl">
              Create Customer Executives for live AI Chatbot handoffs, plus operators for MahaSale slots, Festive Campaigns, Homepage Builder, SEO, Branding, Bulk Discounts, Coupons &amp; Referrals.
            </p>
          </div>

          {canManageTeam && (
            <button
              type="button"
              onClick={() => {
                setCreateError(null);
                setShowCreateModal(true);
              }}
              className="px-3.5 py-2 bg-[#0F7652] hover:bg-[#0D6546] text-white rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 cursor-pointer shrink-0 self-start md:self-center"
            >
              <UserPlus className="w-4 h-4" />
              <span>Create StudioOS Staff / Executive</span>
            </button>
          )}
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 mt-4 pt-4 border-t border-slate-100 text-xs">
          <div className="bg-slate-50/80 p-3 rounded-lg border border-slate-200/80">
            <span className="text-[11px] text-slate-500 font-medium block">Portal Head(s)</span>
            <div className="text-lg font-semibold text-slate-900 tabular-nums mt-0.5">{portalManagers.length}</div>
            <span className="text-[11px] text-slate-500">Created by Admin</span>
          </div>

          <div className="bg-slate-50/80 p-3 rounded-lg border border-slate-200/80">
            <span className="text-[11px] text-slate-500 font-medium block">Total Staff Accounts</span>
            <div className="text-lg font-semibold text-slate-900 tabular-nums mt-0.5">{marketingStaffList.length}</div>
            <span className="text-[11px] text-slate-500">Assigned operators</span>
          </div>

          <div className="bg-slate-50/80 p-3 rounded-lg border border-slate-200/80">
            <span className="text-[11px] text-slate-500 font-medium block">Access Enabled</span>
            <div className="text-lg font-semibold text-[#0F7652] tabular-nums mt-0.5">{enabledCount}</div>
            <span className="text-[11px] text-slate-500">Active portal logins</span>
          </div>

          <div className="bg-slate-50/80 p-3 rounded-lg border border-slate-200/80">
            <span className="text-[11px] text-slate-500 font-medium block">Access Disabled</span>
            <div className="text-lg font-semibold text-rose-700 tabular-nums mt-0.5">{disabledCount}</div>
            <span className="text-[11px] text-slate-500">Login blocked immediately</span>
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-bold flex items-center justify-between gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Portal Heads Section (Created by Super Admin) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-3">
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-indigo-600" />
              <span>StudioOS Main Users ({portalManagers.length})</span>
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              StudioOS Main Users created by Super Admin have unrestricted access to all growth modules, AI Chatbot Training, and Customer Executive governance.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {portalManagers.map((mgr) => (
            <div
              key={mgr.id}
              className="p-3.5 rounded-xl bg-indigo-50/50 border border-indigo-200 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-black uppercase">
                    StudioOS Main User
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                      mgr.isActive
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                        : 'bg-rose-100 text-rose-800 border border-rose-200'
                    }`}
                  >
                    {mgr.isActive ? 'Active' : 'Disabled'}
                  </span>
                </div>
                <h4 className="text-sm font-bold text-slate-900 mt-1 truncate">{mgr.name}</h4>
                <p className="text-[11px] font-mono text-slate-600 truncate">{mgr.email}</p>
                <p className="text-[11px] text-slate-500">{mgr.phone}</p>
              </div>
              <button
                type="button"
                onClick={() => handleCopyCredentials(mgr)}
                className="px-2.5 py-1.5 bg-white hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
              >
                {copiedId === mgr.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedId === mgr.id ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Staff Search & Access Status Filter */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search marketing staff by name, email or phone..."
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div className="flex items-center gap-1.5 text-xs">
          {(['all', 'enabled', 'disabled'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setAccessFilter(status)}
              className={`px-3 py-1.5 rounded-lg font-bold capitalize cursor-pointer transition ${
                accessFilter === status
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {status === 'all'
                ? `All (${marketingStaffList.length})`
                : status === 'enabled'
                ? `Enabled (${enabledCount})`
                : `Disabled (${disabledCount})`}
            </button>
          ))}
        </div>
      </div>

      {/* Staff Cards Grid */}
      {filteredStaff.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
          <Users className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-700">No marketing staff accounts found</p>
          <p className="text-xs text-slate-500">
            Click &ldquo;Create Marketing Staff&rdquo; above to add campaign, SEO, branding, or MahaSale operators.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredStaff.map((staff) => {
            const isEnabled =
              staff.isActive &&
              staff.accountStatus !== 'suspended' &&
              staff.accountStatus !== 'terminated';
            const perms = staff.marketingPermissions || DEFAULT_FULL_PERMISSIONS;
            const activeModulesCount = MARKETING_MODULES.filter((m) => perms[m.key]).length;
            const isPasswordVisible = visiblePasswords[staff.id];

            return (
              <div
                key={staff.id}
                className={`bg-white rounded-2xl border p-4 sm:p-5 space-y-4 shadow-xs transition ${
                  isEnabled
                    ? 'border-slate-200'
                    : 'border-rose-300 bg-rose-50/25'
                }`}
              >
                {/* Card Top: Identity + Master Enable/Disable Switch */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`px-2 py-0.5 rounded-full border text-[10px] font-black uppercase ${
                          staff.staffDesignation === 'customer_executive'
                            ? 'bg-indigo-100 text-indigo-800 border-indigo-200'
                            : 'bg-purple-100 text-purple-800 border-purple-200'
                        }`}
                      >
                        {staff.staffDesignation === 'customer_executive'
                          ? 'Customer Executive'
                          : 'StudioOS Staff'}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase flex items-center gap-1 ${
                          isEnabled
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                            : 'bg-rose-100 text-rose-800 border border-rose-200'
                        }`}
                      >
                        {isEnabled ? (
                          <>
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Access Enabled</span>
                          </>
                        ) : (
                          <>
                            <XCircle className="w-3 h-3" />
                            <span>Access Disabled</span>
                          </>
                        )}
                      </span>
                    </div>

                    <h3 className="text-base font-extrabold text-slate-900 mt-1.5 truncate">
                      {staff.name}
                    </h3>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600 mt-0.5">
                      <span className="flex items-center gap-1 font-mono">
                        <Mail className="w-3 h-3 text-slate-400" />
                        {staff.email}
                      </span>
                      <span className="flex items-center gap-1 font-mono">
                        <Phone className="w-3 h-3 text-slate-400" />
                        {staff.phone}
                      </span>
                    </div>
                  </div>

                  {canManageTeam && (
                    <button
                      type="button"
                      onClick={() => handleToggleStaffAccountAccess(staff)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer shrink-0 border ${
                        isEnabled
                          ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200'
                          : 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-600 shadow-xs'
                      }`}
                    >
                      <Power className="w-3.5 h-3.5" />
                      <span>{isEnabled ? 'Disable Access' : 'Enable Access'}</span>
                    </button>
                  )}
                </div>

                {/* Credentials & Password Bar */}
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <Lock className="w-3.5 h-3.5 text-slate-400" />
                    <span className="text-slate-500 font-semibold">Password:</span>
                    <span className="font-mono font-bold text-slate-900">
                      {isPasswordVisible ? staff.password || '—' : '••••••••'}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setVisiblePasswords((prev) => ({ ...prev, [staff.id]: !prev[staff.id] }))
                      }
                      className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                      title={isPasswordVisible ? 'Hide Password' : 'Show Password'}
                    >
                      {isPasswordVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleCopyCredentials(staff)}
                      className="px-2 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-[11px] font-bold text-slate-700 flex items-center gap-1 cursor-pointer"
                    >
                      {copiedId === staff.id ? (
                        <Check className="w-3 h-3 text-emerald-600" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>{copiedId === staff.id ? 'Copied' : 'Copy Login'}</span>
                    </button>

                    {canManageTeam && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPasswordId(editingPasswordId === staff.id ? null : staff.id);
                          setNewPasswordInput(staff.password || '');
                        }}
                        className="px-2 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-[11px] font-bold text-slate-700 flex items-center gap-1 cursor-pointer"
                      >
                        <KeyRound className="w-3 h-3" />
                        <span>Reset</span>
                      </button>
                    )}
                  </div>
                </div>

                {editingPasswordId === staff.id && (
                  <div className="flex items-center gap-2 bg-indigo-50/70 p-2 rounded-xl border border-indigo-200">
                    <input
                      type="text"
                      value={newPasswordInput}
                      onChange={(e) => setNewPasswordInput(e.target.value)}
                      placeholder="New password"
                      className="flex-1 px-2.5 py-1.5 bg-white border border-indigo-200 rounded-lg text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => handleSavePassword(staff.id)}
                      className="px-3 py-1.5 bg-indigo-600 text-white rounded-lg text-xs font-bold cursor-pointer"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingPasswordId(null)}
                      className="px-2 py-1.5 text-slate-500 text-xs font-bold cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                )}

                {/* Per-Module Access Toggles */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                      Operation Permissions ({activeModulesCount}/{MARKETING_MODULES.length} Enabled)
                    </span>
                    {canManageTeam && (
                      <div className="flex items-center gap-2 text-[11px]">
                        <button
                          type="button"
                          onClick={() => handleSetAllModules(staff, true)}
                          className="font-bold text-indigo-600 hover:underline cursor-pointer"
                        >
                          Enable All
                        </button>
                        <span className="text-slate-300">·</span>
                        <button
                          type="button"
                          onClick={() => handleSetAllModules(staff, false)}
                          className="font-bold text-rose-600 hover:underline cursor-pointer"
                        >
                          Disable All
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    {MARKETING_MODULES.map((mod) => {
                      const allowed = perms[mod.key];
                      return (
                        <button
                          key={mod.key}
                          type="button"
                          disabled={!canManageTeam}
                          onClick={() => handleToggleModulePermission(staff, mod.key)}
                          className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold flex items-center justify-between gap-1.5 transition text-left cursor-pointer ${
                            allowed
                              ? 'bg-emerald-50/80 border-emerald-200 text-emerald-900 hover:bg-emerald-100/80'
                              : 'bg-slate-50 border-slate-200 text-slate-400 hover:bg-slate-100'
                          }`}
                        >
                          <span className="flex items-center gap-1.5 min-w-0 truncate">
                            {mod.icon}
                            <span className="truncate">{mod.shortLabel}</span>
                          </span>
                          <span
                            className={`text-[9px] font-black uppercase px-1.5 py-0.2 rounded shrink-0 ${
                              allowed
                                ? 'bg-emerald-600 text-white'
                                : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {allowed ? 'ON' : 'OFF'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Footer Row: Created By + Delete Staff */}
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span className="truncate">Created by {staff.createdBy || 'Portal Head'}</span>

                  {canManageTeam && (
                    <button
                      type="button"
                      onClick={() => handleDeleteStaff(staff)}
                      className="text-rose-600 hover:text-rose-700 font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove Staff</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* CREATE MARKETING STAFF MODAL */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] flex flex-col shadow-2xl border border-slate-200">
            <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50 rounded-t-2xl">
              <div>
                <h3 className="text-base sm:text-lg font-extrabold text-slate-900 flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-rose-600" />
                  <span>Create StudioOS Staff / Customer Executive</span>
                </h3>
                <p className="text-xs text-slate-500">
                  Set role type, credentials, login status, and permitted StudioOS modules
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateStaff} className="overflow-y-auto p-4 sm:p-5 space-y-4 text-xs">
              {createError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-bold flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{createError}</span>
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 mb-1">Staff Designation *</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setStaffDesignation('growth_operator');
                      setStaffPermissions({ ...DEFAULT_FULL_PERMISSIONS });
                    }}
                    className={`p-2.5 rounded-xl border text-left font-bold cursor-pointer transition ${
                      staffDesignation === 'growth_operator'
                        ? 'bg-purple-50 border-purple-400 text-purple-900'
                        : 'bg-slate-50 border-slate-200 text-slate-600'
                    }`}
                  >
                    <div>StudioOS Operations Staff</div>
                    <div className="text-[10px] font-normal text-slate-500">Campaigns, SEO, Deals &amp; Coupons</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStaffDesignation('customer_executive');
                      setStaffPermissions({
                        mahaSaleSlotsAndDeals: false,
                        saleAndFestiveCampaigns: false,
                        promotionSaleAndJeAssured: false,
                        homepageBuilder: false,
                        seoAndMarketing: false,
                        brandingAndTheme: false,
                        cashbackAndCoupons: false,
                        bulkDiscounts: false,
                        chatbotAndExecutiveChat: true,
                      });
                    }}
                    className={`p-2.5 rounded-xl border text-left font-bold cursor-pointer transition ${
                      staffDesignation === 'customer_executive'
                        ? 'bg-indigo-50 border-indigo-400 text-indigo-900'
                        : 'bg-slate-50 border-slate-200 text-slate-600'
                    }`}
                  >
                    <div>Customer Executive</div>
                    <div className="text-[10px] font-normal text-slate-500">Live Refund, Replacement &amp; Product Chat</div>
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={staffName}
                  onChange={(e) => setStaffName(e.target.value)}
                  placeholder={
                    staffDesignation === 'customer_executive'
                      ? 'e.g. Riya Sharma (Customer Executive)'
                      : 'e.g. Ananya Verma (SEO & Deals Executive)'
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Login Email *</label>
                  <input
                    type="email"
                    required
                    value={staffEmail}
                    onChange={(e) => setStaffEmail(e.target.value)}
                    placeholder="ananya@javed-electronics.in"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Mobile Phone *</label>
                  <input
                    type="text"
                    required
                    value={staffPhone}
                    onChange={(e) => setStaffPhone(e.target.value)}
                    placeholder="+91 98390 12399"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-bold text-slate-700">Initial Login Password *</label>
                  <button
                    type="button"
                    onClick={generatePassword}
                    className="text-[11px] font-bold text-indigo-600 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Generate</span>
                  </button>
                </div>
                <input
                  type="text"
                  required
                  value={staffPassword}
                  onChange={(e) => setStaffPassword(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl font-mono font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {/* Account Enable/Disable Toggle */}
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                <div>
                  <span className="font-bold text-slate-900 block">Portal Login Access Status</span>
                  <span className="text-[11px] text-slate-500">
                    Disabled staff cannot sign in until enabled by Portal Head or Admin
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setStaffAccessEnabled((v) => !v)}
                  className={`px-3 py-1.5 rounded-lg font-extrabold transition cursor-pointer shrink-0 ${
                    staffAccessEnabled
                      ? 'bg-emerald-600 text-white'
                      : 'bg-rose-600 text-white'
                  }`}
                >
                  {staffAccessEnabled ? 'ENABLED' : 'DISABLED'}
                </button>
              </div>

              {/* Module Permissions Grid */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-slate-800">Allowed Marketing Operations</label>
                  <div className="flex items-center gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setStaffPermissions({ ...DEFAULT_FULL_PERMISSIONS })}
                      className="font-bold text-indigo-600 hover:underline cursor-pointer"
                    >
                      Select All
                    </button>
                    <span className="text-slate-300">|</span>
                    <button
                      type="button"
                      onClick={() =>
                        setStaffPermissions({
                          mahaSaleSlotsAndDeals: false,
                          saleAndFestiveCampaigns: false,
                          promotionSaleAndJeAssured: false,
                          homepageBuilder: false,
                          seoAndMarketing: false,
                          brandingAndTheme: false,
                          cashbackAndCoupons: false,
                          bulkDiscounts: false,
                          chatbotAndExecutiveChat: false,
                        })
                      }
                      className="font-bold text-rose-600 hover:underline cursor-pointer"
                    >
                      Clear All
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {MARKETING_MODULES.map((mod) => {
                    const checked = staffPermissions[mod.key];
                    return (
                      <label
                        key={mod.key}
                        className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 cursor-pointer transition ${
                          checked
                            ? 'bg-emerald-50/70 border-emerald-300 text-slate-900'
                            : 'bg-slate-50 border-slate-200 text-slate-500'
                        }`}
                      >
                        <span className="flex items-center gap-1.5 font-bold">
                          {mod.icon}
                          <span>{mod.label}</span>
                        </span>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setStaffPermissions((prev) => ({
                              ...prev,
                              [mod.key]: e.target.checked,
                            }))
                          }
                          className="w-4 h-4 accent-emerald-600 rounded"
                        />
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold shadow-xs cursor-pointer"
                >
                  Create Staff Account
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
