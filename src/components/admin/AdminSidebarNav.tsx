import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Boxes,
  Building2,
  ChevronDown,
  ChevronRight,
  Flame,
  FolderTree,
  Globe,
  Headphones,
  History,
  KeyRound,
  Layers,
  LayoutDashboard,
  Lock,
  LogOut,
  MapPin,
  Megaphone,
  Menu,
  MessageSquare,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Percent,
  Pin,
  PinOff,
  Plus,
  Receipt,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Store,
  Tag,
  Truck,
  User,
  Users,
  X,
} from 'lucide-react';
import { Order, Outlet, Product } from '../../types';
import { formatINR } from '../../utils/currency';
import { dispatchOperationalMpinAction } from '../../services/operationalSessionService';
import { dispatchOperationalProfileAction } from '../../services/employeeOnboardingApi';

export interface AuthorizedTabMeta {
  id: string;
  label: string;
  group: string;
}

interface MiniMenuDef {
  id: string;
  label: string;
  keywords: string[];
}

interface SubMenuDef {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  directTabId?: string;
  miniMenus?: MiniMenuDef[];
}

interface MainMenuDef {
  id: string;
  label: string;
  subMenus: SubMenuDef[];
}

interface ResolvedMiniMenu {
  id: string;
  label: string;
  countText?: string;
  keywords: string[];
}

interface ResolvedSubMenu {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  directTabId?: string;
  countText?: string;
  miniMenus: ResolvedMiniMenu[];
}

interface ResolvedMainMenu {
  id: string;
  label: string;
  subMenus: ResolvedSubMenu[];
}

/**
 * Master 3-level hierarchy: Main Menu -> Sub Menu (dropdown) -> Mini Menu (dropdown)
 * Filtered dynamically against RBAC-authorized tabs for the active user/role.
 */
const MASTER_MENU_HIERARCHY: MainMenuDef[] = [
  {
    id: 'command_orders',
    label: 'Command & Orders',
    subMenus: [
      {
        id: 'sub_overview',
        label: 'Overview',
        icon: LayoutDashboard,
        directTabId: 'overview',
      },
      {
        id: 'sub_orders_returns',
        label: 'Orders & returns',
        icon: Package,
        miniMenus: [
          { id: 'orders', label: 'All orders', keywords: ['orders', 'sales', 'invoices', 'customer', 'dispatch'] },
          {
            id: 'store_order_view_panel',
            label: 'Order View Panel (Read-Only)',
            keywords: ['order panel', 'view only', 'read only', 'store order', 'search order', 'picker', 'rider', 'timestamp'],
          },
          { id: 'returns_refunds', label: 'Returns & refunds', keywords: ['returns', 'refunds', 'rto', 'exchange'] },
        ],
      },
      {
        id: 'sub_store_counter',
        label: 'Store counter & services',
        icon: Store,
        miniMenus: [
          { id: 'pos', label: 'POS checkout', keywords: ['pos', 'register', 'billing', 'walk-in', 'counter'] },
          { id: 'counter_management', label: 'Counter management', keywords: ['counter', 'pickup', 'desk'] },
          { id: 'service_store_hub', label: 'Service store & desk', keywords: ['service', 'repair', 'technician', 'tickets', 'quotation'] },
        ],
      },
    ],
  },
  {
    id: 'catalogue_pricing',
    label: 'Catalogue & Pricing',
    subMenus: [
      {
        id: 'sub_products_costing',
        label: 'Products & costing',
        icon: Tag,
        miniMenus: [
          { id: 'products', label: 'Products', keywords: ['products', 'sku', 'ean', 'catalogue', 'items'] },
          { id: 'cost_manage_engine', label: 'Cost & P&L engine', keywords: ['cost', 'pnl', 'margin', 'profit', 'pricing'] },
          { id: 'sku_bundles_suggestions', label: 'SKU bundles & combos', keywords: ['bundle', 'combo', 'relisting'] },
        ],
      },
      {
        id: 'sub_categories_commissions',
        label: 'Categories & commissions',
        icon: FolderTree,
        miniMenus: [
          {
            id: 'categories_master',
            label: 'Categories & formats',
            keywords: ['categories', 'taxonomy', 'department', 'format', 'attributes', 'listing', 'approval'],
          },
          { id: 'service_categories_master', label: 'Service commissions', keywords: ['service', 'commission', 'rates'] },
        ],
      },
      {
        id: 'sub_studio_approvals',
        label: 'Studio & approvals',
        icon: Sparkles,
        miniMenus: [
          { id: 'ai_assistant', label: 'Catalogue uploader', keywords: ['uploader', 'bulk', 'assistant', 'studio'] },
          { id: 'approvals_queue', label: 'Approvals queue', keywords: ['approval', 'pending', 'moderation', 'review'] },
        ],
      },
    ],
  },
  {
    id: 'warehouse_logistics',
    label: 'Warehouse & Logistics',
    subMenus: [
      {
        id: 'sub_fulfillment_wms',
        label: 'Fulfillment & WMS',
        icon: Activity,
        miniMenus: [
          { id: 'wms_coco', label: 'FullfilmentOS (WMS)', keywords: ['wms', 'pick', 'pack', 'bin', 'dark store', 'coco'] },
          { id: 'multistore_fulfilment', label: 'Multi-store & relay', keywords: ['multistore', 'split', 'relay', 'consolidation', 'fulfilment'] },
          { id: 'audio_notifications', label: 'Order audio alerts', keywords: ['audio', 'sound', 'notification', 'alert', 'chime'] },
          { id: 'sop_sla', label: 'SOP & SLA matrix', keywords: ['sop', 'sla', 'delivery', 'breach', 'matrix'] },
        ],
      },
      {
        id: 'sub_inventory_barcodes',
        label: 'Inventory & barcodes',
        icon: Layers,
        miniMenus: [
          { id: 'inventory', label: 'Inventory & stock', keywords: ['inventory', 'stock', 'quantity', 'adjust'] },
          { id: 'stock_transfers', label: 'Stock transfers', keywords: ['transfer', 'movement', 'inter-store'] },
          { id: 'barcodes', label: 'Barcodes & GTIN', keywords: ['barcode', 'gtin', 'ean', 'label', 'scanner'] },
        ],
      },
      {
        id: 'sub_supply_hubs',
        label: 'Supply chain & hubs',
        icon: Boxes,
        miniMenus: [
          { id: 'supply_chain', label: 'HubOS (FBA & B2B)', keywords: ['hub', 'fba', 'b2b', 'dealer', 'supply', 'mother'] },
          { id: 'outlets', label: 'Outlets & branches', keywords: ['outlets', 'branches', 'stores', 'locations'] },
        ],
      },
      {
        id: 'sub_shipping_geofencing',
        label: 'Shipping & geofencing',
        icon: Truck,
        miniMenus: [
          { id: 'express_delivery', label: 'Express delivery', keywords: ['shiprocket', 'courier', 'express', 'awb'] },
          { id: 'delivery', label: 'Boundaries & pincodes', keywords: ['pincode', 'zone', 'radius', 'geofence', 'map'] },
          { id: 'volumetric_calc', label: 'Volumetric calculator', keywords: ['volumetric', 'weight', 'dimensions', 'shipping'] },
        ],
      },
    ],
  },
  {
    id: 'marketing_storefront',
    label: 'Marketing & Storefront',
    subMenus: [
      {
        id: 'sub_sales_promotions',
        label: 'Sales & promotions',
        icon: Flame,
        miniMenus: [
          { id: 'hero_banners_playlists', label: 'Hero banners & playlists', keywords: ['hero', 'banner', 'slider', 'playlist', 'product list', 'upload'] },
          { id: 'maha_sale_campaigns', label: 'Maha sale slots', keywords: ['maha', 'sale', 'deals', 'flash'] },
          { id: 'promotional_pages', label: 'Promotion sale', keywords: ['promo', 'banners', 'je assured', 'video'] },
          { id: 'campaigns', label: 'Festive campaigns', keywords: ['festive', 'campaign', 'diwali', 'holiday'] },
        ],
      },
      {
        id: 'sub_discounts_offers',
        label: 'Discounts & offers',
        icon: Percent,
        miniMenus: [
          { id: 'bulk_discounts', label: 'Bulk discounts', keywords: ['bulk', 'tier', 'wholesale', 'discount'] },
          { id: 'coupons_referrals', label: 'Coupons & referrals', keywords: ['coupon', 'cashback', 'referral', 'je cash'] },
        ],
      },
      {
        id: 'sub_growth_affiliate',
        label: 'Growth & affiliate',
        icon: Megaphone,
        miniMenus: [
          { id: 'influencer_affiliate', label: 'Influencer & affiliate', keywords: ['influencer', 'affiliate', 'referral', 'commission', 'payout', 'creator', 'links', 'leaderboard'] },
          { id: 'seo_marketing', label: 'SEO & crawler', keywords: ['seo', 'backlink', 'sitemap', 'meta'] },
        ],
      },
      {
        id: 'sub_storefront_app',
        label: 'Storefront & app',
        icon: Globe,
        miniMenus: [
          { id: 'homepage_builder', label: 'Homepage builder', keywords: ['homepage', 'cms', 'layout', 'sections'] },
          { id: 'branding', label: 'Branding & theme', keywords: ['brand', 'logo', 'theme', 'colors'] },
          { id: 'pwa_twa_app', label: 'Play Store app (PWA)', keywords: ['pwa', 'twa', 'android', 'play store', 'app'] },
        ],
      },
    ],
  },
  {
    id: 'crm_support',
    label: 'CRM & Support',
    subMenus: [
      {
        id: 'sub_whatsapp_crm',
        label: 'WhatsApp CRM',
        icon: MessageSquare,
        directTabId: 'whatsapp_crm',
      },
      {
        id: 'sub_chat_ai_support',
        label: 'Chat & AI support',
        icon: Headphones,
        directTabId: 'studio_live_chat',
      },
      {
        id: 'sub_team_permissions',
        label: 'StudioOS team permissions',
        icon: KeyRound,
        directTabId: 'marketing_staff',
      },
    ],
  },
  {
    id: 'finance_expansion',
    label: 'Finance & Expansion',
    subMenus: [
      {
        id: 'sub_accounting_payments',
        label: 'Accounting & payments',
        icon: Receipt,
        miniMenus: [
          { id: 'payouts', label: 'Payouts & ledger', keywords: ['payout', 'ledger', 'settlement', 'd+7'] },
          { id: 'gst_taxation', label: 'GST & taxations', keywords: ['gst', 'tax', 'hsn', 'invoice'] },
          { id: 'payment_gateways', label: 'Payment gateways', keywords: ['payment', 'upi', 'razorpay', 'gateway'] },
        ],
      },
      {
        id: 'sub_expansion_franchise',
        label: 'Expansion & franchise',
        icon: Building2,
        miniMenus: [
          { id: 'business_expansion', label: 'Dark store planning', keywords: ['dark store', 'expansion', 'investment', 'capex', 'roi', 'fofo', 'foco', 'coco'] },
          {
            id: 'franchise',
            label: 'Franchise & ownership',
            keywords: ['franchise', 'agreement', 'contract', 'ownership', 'coco', 'fofo', 'foco', 'model'],
          },
        ],
      },
    ],
  },
  {
    id: 'hr_people',
    label: 'HR & People',
    subMenus: [
      {
        id: 'sub_hr_onboarding',
        label: 'HR onboarding & KYC',
        icon: Users,
        directTabId: 'hr_onboarding_transfers',
      },
      {
        id: 'sub_store_logins',
        label: 'User & staff logins',
        icon: KeyRound,
        directTabId: 'store_logins',
      },
    ],
  },
  {
    id: 'security_system',
    label: 'Security & System',
    subMenus: [
      {
        id: 'sub_access_risk',
        label: 'Access & risk',
        icon: ShieldCheck,
        miniMenus: [
          { id: 'rbac_security', label: 'Role & access RBAC', keywords: ['rbac', 'roles', 'permissions', 'security'] },
          { id: 'authenticator_qr', label: 'Authenticator QR (2FA)', keywords: ['2fa', 'totp', 'authenticator', 'qr'] },
          { id: 'fraud_shield', label: 'Fraud shield & risk', keywords: ['fraud', 'risk', 'incidents', 'block'] },
        ],
      },
      {
        id: 'sub_store_system',
        label: 'Store & system setup',
        icon: Settings,
        miniMenus: [
          { id: 'my_store', label: 'My store profile', keywords: ['store', 'profile', 'details', 'hours'] },
          { id: 'domain_routing', label: 'Domain routing', keywords: ['domain', 'subdomain', 'dns', 'vercel', 'hostname', 'custom domain', 'ssl'] },
          { id: 'settings', label: 'Settings & legal (DPDP)', keywords: ['settings', 'legal', 'privacy', 'dpdp', 'compliance', 'policy'] },
          { id: 'backup_restore', label: 'Backup & reset', keywords: ['backup', 'restore', 'reset', 'database'] },
        ],
      },
    ],
  },
];

function extractCountSuffix(label: string): { cleanLabel: string; countText?: string } {
  const safeLabel = String(label || '');
  const match = safeLabel.match(/\(([^()]+)\)\s*$/);
  if (!match) return { cleanLabel: safeLabel };
  const inner = match[1].trim();
  // Keep meaningful parenthetical acronyms like (P&L), (WMS), (DPDP), (PWA / TWA), (D+7), (Shiprocket)
  if (!/^\d+%?$/.test(inner)) {
    return { cleanLabel: safeLabel };
  }
  return {
    cleanLabel: safeLabel.replace(/\s*\([^()]+\)\s*$/, '').trim(),
    countText: inner,
  };
}

export interface AdminSidebarNavProps {
  brandName: string;
  portalSubtitle: string;
  userId?: string;
  userName: string;
  avatarUrl?: string;
  userRoleLabel: string;
  authorizedMenuTabs: AuthorizedTabMeta[];
  activeTab: string;
  onSelectTab: (tabId: string) => void;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  quickSearchProducts: Product[];
  quickSearchOrders: Order[];
  onSelectProductResult: (product: Product) => void;
  onSelectOrderResult: (order: Order) => void;
  canSwitchStore: boolean;
  outlets: Outlet[];
  activeOutletId: string;
  activeOutletName: string;
  onSwitchOutlet: (outletId: string) => void;
  onOpenStorefront: () => void;
  onOpenWmsStation?: () => void;
  onSwitchAccount: () => void;
  onLogout: () => void;
  onQuickCreateProduct?: () => void;
  children: React.ReactNode;
}

const MAX_PINNED_MODULES = 10;
const MAX_RECENT_MODULES = 8;

function readStoredModuleIds(storageKey: string): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const clean: string[] = [];
    for (const item of parsed) {
      if (typeof item === 'string' && item.trim() && !seen.has(item)) {
        seen.add(item);
        clean.push(item);
      }
    }
    return clean;
  } catch {
    return [];
  }
}

function writeStoredModuleIds(storageKey: string, ids: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(ids));
  } catch {
    // Ignore storage quota or private-browsing errors
  }
}

export const AdminSidebarNav: React.FC<AdminSidebarNavProps> = ({
  brandName,
  portalSubtitle,
  userId,
  userName,
  avatarUrl,
  userRoleLabel,
  authorizedMenuTabs,
  activeTab,
  onSelectTab,
  searchQuery,
  onSearchChange,
  quickSearchProducts,
  quickSearchOrders,
  onSelectProductResult,
  onSelectOrderResult,
  canSwitchStore,
  outlets,
  activeOutletId,
  activeOutletName,
  onSwitchOutlet,
  onOpenStorefront,
  onOpenWmsStation,
  onSwitchAccount,
  onLogout,
  onQuickCreateProduct,
  children,
}) => {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarSearch, setSidebarSearch] = useState('');
  const [topSearchFocused, setTopSearchFocused] = useState(false);
  const [newMenuOpen, setNewMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [avatarLoadError, setAvatarLoadError] = useState(false);

  useEffect(() => {
    setAvatarLoadError(false);
  }, [avatarUrl]);

  const topSearchInputRef = useRef<HTMLInputElement>(null);
  const topSearchContainerRef = useRef<HTMLDivElement>(null);
  const newMenuRef = useRef<HTMLDivElement>(null);
  const accountMenuRef = useRef<HTMLDivElement>(null);

  // Map of authorized tab IDs for O(1) lookup
  const safeAuthorizedTabs = Array.isArray(authorizedMenuTabs) ? authorizedMenuTabs : [];
  const authorizedMap = useMemo(() => {
    const map = new Map<string, AuthorizedTabMeta>();
    for (const tab of safeAuthorizedTabs) {
      if (tab?.id) map.set(tab.id, tab);
    }
    return map;
  }, [safeAuthorizedTabs]);

  // Build resolved 3-level tree restricted to authorized tabs
  const menuTree = useMemo<ResolvedMainMenu[]>(() => {
    const usedIds = new Set<string>();
    const resolved: ResolvedMainMenu[] = [];

    for (const main of MASTER_MENU_HIERARCHY) {
      const resolvedSubs: ResolvedSubMenu[] = [];

      for (const sub of main.subMenus) {
        if (sub.directTabId) {
          const authTab = authorizedMap.get(sub.directTabId);
          if (authTab) {
            usedIds.add(sub.directTabId);
            const { cleanLabel, countText } = extractCountSuffix(authTab.label);
            resolvedSubs.push({
              id: sub.id,
              label: cleanLabel || sub.label,
              icon: sub.icon,
              directTabId: sub.directTabId,
              countText,
              miniMenus: [],
            });
          }
        } else if (sub.miniMenus && sub.miniMenus.length > 0) {
          const resolvedMinis: ResolvedMiniMenu[] = [];
          for (const mini of sub.miniMenus) {
            const authTab = authorizedMap.get(mini.id);
            if (authTab) {
              usedIds.add(mini.id);
              const { cleanLabel, countText } = extractCountSuffix(authTab.label);
              resolvedMinis.push({
                id: mini.id,
                label: mini.label || cleanLabel,
                countText,
                keywords: [...mini.keywords, cleanLabel.toLowerCase(), authTab.id.toLowerCase()],
              });
            }
          }
          if (resolvedMinis.length > 0) {
            resolvedSubs.push({
              id: sub.id,
              label: sub.label,
              icon: sub.icon,
              miniMenus: resolvedMinis,
            });
          }
        }
      }

      if (resolvedSubs.length > 0) {
        resolved.push({
          id: main.id,
          label: main.label,
          subMenus: resolvedSubs,
        });
      }
    }

    // Safety net: include any authorized tab not mapped in MASTER_MENU_HIERARCHY
    const unmappedTabs = safeAuthorizedTabs.filter((t) => t?.id && !usedIds.has(t.id));
    if (unmappedTabs.length > 0) {
      resolved.push({
        id: 'other_modules',
        label: 'More modules',
        subMenus: [
          {
            id: 'sub_other_modules',
            label: 'Additional tools',
            icon: Layers,
            miniMenus: unmappedTabs.map((t) => {
              const { cleanLabel, countText } = extractCountSuffix(t.label);
              return {
                id: t.id,
                label: cleanLabel,
                countText,
                keywords: [cleanLabel.toLowerCase(), t.id.toLowerCase()],
              };
            }),
          },
        ],
      });
    }

    return resolved;
  }, [authorizedMap, safeAuthorizedTabs]);

  // Locate active path (Main -> Sub -> Mini) for auto-expansion and breadcrumbs
  const activePath = useMemo(() => {
    for (const main of menuTree) {
      for (const sub of main.subMenus) {
        if (sub.directTabId === activeTab) {
          return { main, sub, mini: null as ResolvedMiniMenu | null };
        }
        const foundMini = sub.miniMenus.find((m) => m.id === activeTab);
        if (foundMini) {
          return { main, sub, mini: foundMini };
        }
      }
    }
    return null;
  }, [menuTree, activeTab]);

  // Flat lookup map of all authorized modules for Pinned & Recent bar
  const moduleLookup = useMemo(() => {
    const map = new Map<
      string,
      { id: string; label: string; category: string; icon: React.ComponentType<{ className?: string }> }
    >();
    for (const main of menuTree) {
      for (const sub of main.subMenus) {
        if (sub.directTabId) {
          map.set(sub.directTabId, {
            id: sub.directTabId,
            label: sub.label,
            category: main.label,
            icon: sub.icon,
          });
        } else {
          for (const mini of sub.miniMenus) {
            map.set(mini.id, {
              id: mini.id,
              label: mini.label,
              category: main.label,
              icon: sub.icon,
            });
          }
        }
      }
    }
    return map;
  }, [menuTree]);

  // User-scoped localStorage keys for pinned favorites & recently used modules
  const storageScope = useMemo(() => {
    const base = (userId || userRoleLabel || userName || 'admin').toLowerCase().trim();
    return base.replace(/[^a-z0-9_-]/g, '_') || 'admin';
  }, [userId, userRoleLabel, userName]);

  const pinnedStorageKey = `je_admin_pinned_modules_v1_${storageScope}`;
  const recentStorageKey = `je_admin_recent_modules_v1_${storageScope}`;

  const [pinnedIds, setPinnedIds] = useState<string[]>(() =>
    readStoredModuleIds(`je_admin_pinned_modules_v1_${storageScope}`)
  );
  const [recentIds, setRecentIds] = useState<string[]>(() =>
    readStoredModuleIds(`je_admin_recent_modules_v1_${storageScope}`)
  );
  const prevScopeRef = useRef(storageScope);

  // Reload stored pins & history when switching user/role
  useEffect(() => {
    if (prevScopeRef.current !== storageScope) {
      prevScopeRef.current = storageScope;
      setPinnedIds(readStoredModuleIds(pinnedStorageKey));
      setRecentIds(readStoredModuleIds(recentStorageKey));
    }
  }, [storageScope, pinnedStorageKey, recentStorageKey]);

  // Automatically record activeTab into recently used module history
  useEffect(() => {
    if (!activeTab || !authorizedMap.has(activeTab)) return;
    setRecentIds((prev) => {
      if (prev[0] === activeTab) return prev;
      const next = [activeTab, ...prev.filter((id) => id !== activeTab)].slice(0, MAX_RECENT_MODULES);
      writeStoredModuleIds(recentStorageKey, next);
      return next;
    });
  }, [activeTab, authorizedMap, recentStorageKey]);

  const togglePinModule = (tabId: string) => {
    if (!tabId || !authorizedMap.has(tabId)) return;
    setPinnedIds((prev) => {
      const exists = prev.includes(tabId);
      const next = exists
        ? prev.filter((id) => id !== tabId)
        : [tabId, ...prev].slice(0, MAX_PINNED_MODULES);
      writeStoredModuleIds(pinnedStorageKey, next);
      return next;
    });
  };

  const clearRecentModules = () => {
    const keepCurrent = activeTab && authorizedMap.has(activeTab) ? [activeTab] : [];
    setRecentIds(keepCurrent);
    writeStoredModuleIds(recentStorageKey, keepCurrent);
  };

  // RBAC-filtered pinned & recent items for display
  const pinnedModules = useMemo(
    () =>
      pinnedIds
        .filter((id) => authorizedMap.has(id) && moduleLookup.has(id))
        .map((id) => moduleLookup.get(id)!),
    [pinnedIds, authorizedMap, moduleLookup]
  );

  const pinnedIdSet = useMemo(() => new Set(pinnedModules.map((m) => m.id)), [pinnedModules]);

  const recentModules = useMemo(
    () =>
      recentIds
        .filter((id) => !pinnedIdSet.has(id) && authorizedMap.has(id) && moduleLookup.has(id))
        .map((id) => moduleLookup.get(id)!),
    [recentIds, pinnedIdSet, authorizedMap, moduleLookup]
  );

  const isActiveModulePinned = Boolean(activeTab && pinnedIdSet.has(activeTab));
  const hasClearableHistory = recentModules.some((m) => m.id !== activeTab);

  // Expanded state for Level 1 (Main Menu dropdowns) and Level 2 (Sub Menu dropdowns)
  const [openMainIds, setOpenMainIds] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    for (const m of MASTER_MENU_HIERARCHY) {
      initial[m.id] = true;
    }
    return initial;
  });
  const [openSubIds, setOpenSubIds] = useState<Record<string, boolean>>({});

  // Auto-open the active Main Menu and Sub Menu ONLY when activeTab or resolved IDs change
  const activeMainId = activePath?.main.id || '';
  const activeSubId = activePath?.mini ? activePath.sub.id : '';
  useEffect(() => {
    if (activeMainId) {
      setOpenMainIds((prev) => (prev[activeMainId] ? prev : { ...prev, [activeMainId]: true }));
    }
    if (activeSubId) {
      setOpenSubIds((prev) => (prev[activeSubId] ? prev : { ...prev, [activeSubId]: true }));
    }
  }, [activeTab, activeMainId, activeSubId]);

  // Keyboard shortcut Ctrl+K / Cmd+K for top global search bar
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const key = typeof e.key === 'string' ? e.key.toLowerCase() : '';
      if ((e.ctrlKey || e.metaKey) && key === 'k') {
        e.preventDefault();
        topSearchInputRef.current?.focus();
        setTopSearchFocused(true);
      } else if (key === 'escape') {
        setTopSearchFocused(false);
        setNewMenuOpen(false);
        setAccountMenuOpen(false);
        setMobileOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Outside click dismissal for popovers
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (topSearchContainerRef.current && !topSearchContainerRef.current.contains(target)) {
        setTopSearchFocused(false);
      }
      if (newMenuRef.current && !newMenuRef.current.contains(target)) {
        setNewMenuOpen(false);
      }
      if (accountMenuRef.current && !accountMenuRef.current.contains(target)) {
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Combined search query for menu filtering (either sidebar search or top bar search)
  const effectiveMenuQuery = (sidebarSearch.trim() || searchQuery.trim()).toLowerCase();

  const filteredMenuTree = useMemo<ResolvedMainMenu[]>(() => {
    if (!effectiveMenuQuery) return menuTree;

    const result: ResolvedMainMenu[] = [];
    for (const main of menuTree) {
      const mainMatches = main.label.toLowerCase().includes(effectiveMenuQuery);
      const matchingSubs: ResolvedSubMenu[] = [];

      for (const sub of main.subMenus) {
        const subMatches = sub.label.toLowerCase().includes(effectiveMenuQuery);
        if (sub.directTabId) {
          if (mainMatches || subMatches || sub.directTabId.toLowerCase().includes(effectiveMenuQuery)) {
            matchingSubs.push(sub);
          }
        } else {
          const matchingMinis = sub.miniMenus.filter(
            (m) =>
              mainMatches ||
              subMatches ||
              m.label.toLowerCase().includes(effectiveMenuQuery) ||
              m.keywords.some((k) => k.includes(effectiveMenuQuery))
          );
          if (matchingMinis.length > 0) {
            matchingSubs.push({
              ...sub,
              miniMenus: matchingMinis,
            });
          }
        }
      }

      if (matchingSubs.length > 0) {
        result.push({
          ...main,
          subMenus: matchingSubs,
        });
      }
    }
    return result;
  }, [menuTree, effectiveMenuQuery]);

  // Matching menu items for the Top Bar search dropdown
  const topSearchMenuMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const matches: { id: string; label: string; breadcrumb: string }[] = [];
    for (const main of menuTree) {
      for (const sub of main.subMenus) {
        if (sub.directTabId) {
          if (
            sub.label.toLowerCase().includes(q) ||
            main.label.toLowerCase().includes(q) ||
            sub.directTabId.toLowerCase().includes(q)
          ) {
            matches.push({ id: sub.directTabId, label: sub.label, breadcrumb: main.label });
          }
        } else {
          for (const mini of sub.miniMenus) {
            if (
              mini.label.toLowerCase().includes(q) ||
              sub.label.toLowerCase().includes(q) ||
              mini.keywords.some((k) => k.includes(q))
            ) {
              matches.push({
                id: mini.id,
                label: mini.label,
                breadcrumb: `${main.label} › ${sub.label}`,
              });
            }
          }
        }
      }
    }
    return matches.slice(0, 6);
  }, [menuTree, searchQuery]);

  const toggleMainMenu = (mainId: string) => {
    setOpenMainIds((prev) => ({ ...prev, [mainId]: !prev[mainId] }));
  };

  const toggleSubMenu = (subId: string) => {
    setOpenSubIds((prev) => ({ ...prev, [subId]: !prev[subId] }));
  };

  const handleExpandAll = () => {
    const nextMain: Record<string, boolean> = {};
    const nextSub: Record<string, boolean> = {};
    for (const main of menuTree) {
      nextMain[main.id] = true;
      for (const sub of main.subMenus) {
        if (!sub.directTabId) nextSub[sub.id] = true;
      }
    }
    setOpenMainIds(nextMain);
    setOpenSubIds(nextSub);
  };

  const handleCollapseAll = () => {
    const nextMain: Record<string, boolean> = {};
    for (const main of menuTree) {
      nextMain[main.id] = false;
    }
    setOpenMainIds(nextMain);
    setOpenSubIds({});
  };

  const handleSelectLeaf = (tabId: string) => {
    onSelectTab(tabId);
    setMobileOpen(false);
    setTopSearchFocused(false);
  };

  const brandInitial = (brandName || 'J').trim().charAt(0).toUpperCase() || 'J';
  const userInitials = useMemo(() => {
    const parts = (userName || 'AP').trim().split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return (parts[0] || 'AP').slice(0, 2).toUpperCase();
  }, [userName]);

  // Quick "+ New" actions strictly filtered by what this user is authorized to open
  const quickNewActions = useMemo(() => {
    const actions: { id: string; label: string; onClick: () => void }[] = [];
    if (authorizedMap.has('products')) {
      actions.push({
        id: 'new_product',
        label: 'New product',
        onClick: () => {
          handleSelectLeaf('products');
          if (onQuickCreateProduct) onQuickCreateProduct();
        },
      });
    }
    if (authorizedMap.has('pos')) {
      actions.push({
        id: 'new_pos',
        label: 'POS checkout',
        onClick: () => handleSelectLeaf('pos'),
      });
    }
    if (authorizedMap.has('business_expansion')) {
      actions.push({
        id: 'new_dark_store',
        label: 'Dark store plan',
        onClick: () => handleSelectLeaf('business_expansion'),
      });
    }
    if (authorizedMap.has('ai_assistant')) {
      actions.push({
        id: 'new_catalogue_upload',
        label: 'Upload catalogue',
        onClick: () => handleSelectLeaf('ai_assistant'),
      });
    }
    if (authorizedMap.has('stock_transfers')) {
      actions.push({
        id: 'new_transfer',
        label: 'Stock transfer',
        onClick: () => handleSelectLeaf('stock_transfers'),
      });
    }
    if (authorizedMap.has('whatsapp_crm')) {
      actions.push({
        id: 'new_wa_campaign',
        label: 'WhatsApp campaign',
        onClick: () => handleSelectLeaf('whatsapp_crm'),
      });
    }
    return actions;
  }, [authorizedMap, onQuickCreateProduct]);

  const renderSidebarBody = (isMobileDrawer: boolean) => {
    const collapsed = !isMobileDrawer && sidebarCollapsed;

    return (
      <div className="flex flex-col h-full bg-[#0E1714] text-[#C5D1CC] select-none">
        {/* Brand Header */}
        <div
          className={`h-14 flex items-center justify-between border-b border-white/[0.07] shrink-0 ${
            collapsed ? 'px-3 justify-center' : 'px-4'
          }`}
        >
          <button
            type="button"
            onClick={() => {
              if (authorizedMap.has('overview')) {
                handleSelectLeaf('overview');
              } else if (authorizedMenuTabs[0]) {
                handleSelectLeaf(authorizedMenuTabs[0].id);
              }
            }}
            className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer focus-visible:outline-none"
          >
            <div className="w-8 h-8 rounded-lg bg-[#0F7652] text-white flex items-center justify-center font-semibold text-sm shrink-0">
              {brandInitial}
            </div>
            {!collapsed && (
              <div className="min-w-0 leading-tight">
                <div className="text-[13.5px] font-semibold text-white truncate tracking-[-0.01em]">
                  {brandName}
                </div>
                <div className="text-[11px] text-[#7D928A] truncate">
                  {portalSubtitle}
                </div>
              </div>
            )}
          </button>

          {isMobileDrawer && (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation"
              className="p-1.5 rounded-md text-[#8DA098] hover:text-white hover:bg-white/[0.06] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Sidebar Menu Search Bar (expanded state) */}
        {!collapsed && (
          <div className="px-3 pt-3 pb-2 shrink-0">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#758A82] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={sidebarSearch}
                onChange={(e) => setSidebarSearch(e.target.value)}
                placeholder="Search menu..."
                aria-label="Filter navigation menu"
                className="w-full h-8 pl-8 pr-7 rounded-md bg-white/[0.05] border border-white/[0.08] text-xs text-white placeholder:text-[#758A82] focus:outline-none focus:border-[#1E6B50] focus:bg-white/[0.07] transition-colors"
              />
              {sidebarSearch && (
                <button
                  type="button"
                  onClick={() => setSidebarSearch('')}
                  aria-label="Clear menu filter"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[#758A82] hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            {!effectiveMenuQuery && menuTree.length > 0 && (
              <div className="mt-2 flex items-center justify-between px-0.5 text-[10.5px] text-[#758A82]">
                <span className="tabular-nums">
                  {menuTree.length} {menuTree.length === 1 ? 'category' : 'categories'}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExpandAll}
                    className="hover:text-[#D5E1DC] transition-colors cursor-pointer"
                  >
                    Expand all
                  </button>
                  <span className="opacity-30">|</span>
                  <button
                    type="button"
                    onClick={handleCollapseAll}
                    className="hover:text-[#D5E1DC] transition-colors cursor-pointer"
                  >
                    Collapse all
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* 3-Level Dropdown Navigation List */}
        <nav
          aria-label="Admin navigation"
          className={`flex-1 overflow-y-auto py-2 space-y-2 ${collapsed ? 'px-2' : 'px-2.5'}`}
        >
          {filteredMenuTree.length === 0 ? (
            !collapsed && (
              <div className="px-3 py-6 text-center text-xs text-[#7D928A]">
                No menu matches "{sidebarSearch || searchQuery}".
              </div>
            )
          ) : (
            filteredMenuTree.map((main, mainIndex) => {
              const isSearching = Boolean(effectiveMenuQuery);
              const isMainOpen = isSearching || Boolean(openMainIds[main.id]);
              const mainHasActive = activePath?.main.id === main.id;
              const categoryModuleCount = main.subMenus.reduce(
                (total, sub) => total + (sub.directTabId ? 1 : sub.miniMenus.length),
                0
              );

              return (
                <div
                  key={main.id}
                  className={`space-y-0.5 ${mainIndex > 0 ? 'pt-2.5 border-t border-white/[0.07]' : ''}`}
                >
                  {/* Level 1: Main Menu Category Header */}
                  {!collapsed ? (
                    <button
                      type="button"
                      onClick={() => toggleMainMenu(main.id)}
                      aria-expanded={isMainOpen}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md text-[11px] font-semibold uppercase tracking-[0.06em] transition-colors cursor-pointer ${
                        mainHasActive ? 'text-[#C8DBD3]' : 'text-[#73877F] hover:text-[#AEBDB7]'
                      }`}
                    >
                      <span className="truncate">{main.label}</span>
                      <span className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded bg-white/[0.05] text-[#8DA39B]">
                          {categoryModuleCount}
                        </span>
                        {isMainOpen ? (
                          <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-70" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-70" />
                        )}
                      </span>
                    </button>
                  ) : (
                    <div className="h-px bg-white/[0.07] my-2 mx-1" />
                  )}

                  {/* Level 2: Sub Menus under Main Menu */}
                  {(collapsed || isMainOpen) && (
                    <div className="space-y-0.5">
                      {main.subMenus.map((sub) => {
                        const SubIcon = sub.icon;
                        const isDirect = Boolean(sub.directTabId);
                        const isDirectActive = isDirect && sub.directTabId === activeTab;
                        const subHasActiveMini = !isDirect && sub.miniMenus.some((m) => m.id === activeTab);
                        const isSubOpen = isSearching || Boolean(openSubIds[sub.id]);

                        if (isDirect && sub.directTabId) {
                          return (
                            <button
                              key={sub.id}
                              type="button"
                              title={collapsed ? sub.label : undefined}
                              onClick={() => handleSelectLeaf(sub.directTabId!)}
                              className={`w-full flex items-center justify-between rounded-md text-[13px] transition-colors cursor-pointer ${
                                collapsed ? 'px-0 py-2 justify-center' : 'px-2.5 py-2'
                              } ${
                                isDirectActive
                                  ? 'bg-[#16362B] text-white font-medium'
                                  : 'text-[#B8C5BF] hover:bg-white/[0.04] hover:text-white'
                              }`}
                            >
                              <span className="flex items-center gap-2.5 min-w-0">
                                <SubIcon
                                  className={`w-4 h-4 shrink-0 ${
                                    isDirectActive ? 'text-white' : 'text-[#899E96]'
                                  }`}
                                />
                                {!collapsed && <span className="truncate">{sub.label}</span>}
                              </span>
                              {!collapsed && sub.countText && (
                                <span className="text-[11px] font-mono tabular-nums text-[#859A92] shrink-0">
                                  {sub.countText}
                                </span>
                              )}
                            </button>
                          );
                        }

                        return (
                          <div key={sub.id} className="space-y-0.5">
                            {/* Level 2 Sub Menu Dropdown Trigger */}
                            <button
                              type="button"
                              title={collapsed ? sub.label : undefined}
                              aria-expanded={isSubOpen}
                              onClick={() => {
                                if (collapsed) {
                                  setSidebarCollapsed(false);
                                  setOpenMainIds((prev) => ({ ...prev, [main.id]: true }));
                                  setOpenSubIds((prev) => ({ ...prev, [sub.id]: true }));
                                } else {
                                  toggleSubMenu(sub.id);
                                }
                              }}
                              className={`w-full flex items-center justify-between rounded-md text-[13px] transition-colors cursor-pointer ${
                                collapsed ? 'px-0 py-2 justify-center' : 'px-2.5 py-2'
                              } ${
                                subHasActiveMini
                                  ? 'text-white font-medium hover:bg-white/[0.04]'
                                  : 'text-[#B8C5BF] hover:bg-white/[0.04] hover:text-white'
                              }`}
                            >
                              <span className="flex items-center gap-2.5 min-w-0">
                                <SubIcon
                                  className={`w-4 h-4 shrink-0 ${
                                    subHasActiveMini ? 'text-white' : 'text-[#899E96]'
                                  }`}
                                />
                                {!collapsed && <span className="truncate">{sub.label}</span>}
                              </span>
                              {!collapsed && (
                                <span className="flex items-center gap-1.5 shrink-0">
                                  {isSubOpen ? (
                                    <ChevronDown className="w-3.5 h-3.5 text-[#7B9088]" />
                                  ) : (
                                    <ChevronRight className="w-3.5 h-3.5 text-[#7B9088]" />
                                  )}
                                </span>
                              )}
                            </button>

                            {/* Level 3: Mini Menus under Sub Menu Dropdown */}
                            {!collapsed && isSubOpen && sub.miniMenus.length > 0 && (
                              <div className="ml-[18px] pl-3 border-l border-white/[0.09] space-y-0.5 py-0.5">
                                {sub.miniMenus.map((mini) => {
                                  const isMiniActive = mini.id === activeTab;
                                  return (
                                    <button
                                      key={mini.id}
                                      type="button"
                                      onClick={() => handleSelectLeaf(mini.id)}
                                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md text-[12.5px] transition-colors cursor-pointer text-left ${
                                        isMiniActive
                                          ? 'bg-[#16362B] text-white font-medium'
                                          : 'text-[#9CB0A8] hover:bg-white/[0.04] hover:text-white'
                                      }`}
                                    >
                                      <span className="truncate">{mini.label}</span>
                                      {mini.countText && (
                                        <span
                                          className={`text-[11px] font-mono tabular-nums shrink-0 ${
                                            isMiniActive ? 'text-[#A7D8C5]' : 'text-[#6F857D]'
                                          }`}
                                        >
                                          {mini.countText}
                                        </span>
                                      )}
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </nav>

        {/* Bottom Collapse Menu Control */}
        {!isMobileDrawer && (
          <div className="border-t border-white/[0.07] p-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md text-[12.5px] text-[#98ABA3] hover:text-white hover:bg-white/[0.04] transition-colors cursor-pointer ${
                collapsed ? 'justify-center px-0' : ''
              }`}
              title={collapsed ? 'Expand menu' : 'Collapse menu'}
            >
              {collapsed ? (
                <PanelLeftOpen className="w-4 h-4 shrink-0" />
              ) : (
                <>
                  <PanelLeftClose className="w-4 h-4 shrink-0" />
                  <span className="truncate">Collapse menu</span>
                </>
              )}
            </button>
          </div>
        )}
      </div>
    );
  };

  const hasTopSearchResults =
    searchQuery.trim().length > 0 &&
    (topSearchMenuMatches.length > 0 || quickSearchProducts.length > 0 || quickSearchOrders.length > 0);

  return (
    <div className="flex min-h-screen w-full max-w-full bg-[#F7F8F9] text-slate-900">
      {/* Desktop Sticky Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 sticky top-0 h-screen border-r border-slate-200/60 transition-[width] duration-200 z-30 no-print ${
          sidebarCollapsed ? 'w-[64px]' : 'w-[252px]'
        }`}
      >
        {renderSidebarBody(false)}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-[272px] max-w-[85vw] h-full z-10 shadow-xl">
            {renderSidebarBody(true)}
          </aside>
        </div>
      )}

      {/* Right Workspace Column */}
      <div className="flex-1 flex flex-col min-w-0 w-full">
        {/* Clean Minimal Top Bar (matching reference screenshot) */}
        <header className="sticky top-0 z-30 h-14 bg-white border-b border-slate-200/80 px-3 sm:px-5 flex items-center justify-between gap-3 no-print">
          {/* Left: Menu Trigger + Global Search Bar */}
          <div className="flex items-center gap-2.5 flex-1 min-w-0 max-w-xl">
            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                  setMobileOpen(true);
                } else {
                  setSidebarCollapsed((c) => !c);
                }
              }}
              aria-label="Toggle navigation sidebar"
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>

            <div ref={topSearchContainerRef} className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={topSearchInputRef}
                type="text"
                value={searchQuery}
                onFocus={() => setTopSearchFocused(true)}
                onChange={(e) => {
                  onSearchChange(e.target.value);
                  setTopSearchFocused(true);
                }}
                placeholder="Search menus, orders, products..."
                className="w-full h-9 pl-9 pr-16 rounded-lg bg-[#F7F8F9] hover:bg-slate-50 focus:bg-white border border-slate-200/90 text-xs sm:text-[13px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-400 transition-colors"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              ) : (
                <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono text-slate-400 bg-white border border-slate-200 rounded absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
                  Ctrl K
                </kbd>
              )}

              {/* Instant Search Results Popover */}
              {topSearchFocused && searchQuery.trim().length > 0 && (
                <div className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden z-50 max-h-[70vh] overflow-y-auto">
                  {!hasTopSearchResults ? (
                    <div className="px-4 py-5 text-xs text-slate-500 text-center">
                      No matching menus, products, or orders for "{searchQuery}".
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {topSearchMenuMatches.length > 0 && (
                        <div className="p-2">
                          <div className="px-2 py-1 text-[11px] font-medium text-slate-400">
                            Navigation
                          </div>
                          {topSearchMenuMatches.map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => {
                                handleSelectLeaf(item.id);
                                onSearchChange('');
                              }}
                              className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs text-slate-800 hover:bg-slate-50 cursor-pointer text-left"
                            >
                              <span className="font-medium truncate">{item.label}</span>
                              <span className="text-[11px] text-slate-400 shrink-0 truncate max-w-[180px]">
                                {item.breadcrumb}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}

                      {quickSearchProducts.length > 0 && (
                        <div className="p-2">
                          <div className="px-2 py-1 text-[11px] font-medium text-slate-400">
                            Products
                          </div>
                          {quickSearchProducts.map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => {
                                onSelectProductResult(p);
                                setTopSearchFocused(false);
                              }}
                              className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs text-slate-800 hover:bg-slate-50 cursor-pointer text-left"
                            >
                              <span className="truncate font-medium">{p.name}</span>
                              <span className="font-mono tabular-nums text-slate-600 shrink-0">
                                {formatINR(p.dealPrice || p.regularPrice)}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}

                      {quickSearchOrders.length > 0 && (
                        <div className="p-2">
                          <div className="px-2 py-1 text-[11px] font-medium text-slate-400">
                            Orders
                          </div>
                          {quickSearchOrders.map((o) => (
                            <button
                              key={o.id}
                              type="button"
                              onClick={() => {
                                onSelectOrderResult(o);
                                setTopSearchFocused(false);
                              }}
                              className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs text-slate-800 hover:bg-slate-50 cursor-pointer text-left"
                            >
                              <span className="font-mono font-medium">{o.id}</span>
                              <span className="text-slate-500 truncate flex-1 text-left ml-2">
                                {o.customer?.name || 'Walk-in Customer'}
                              </span>
                              <span className="font-mono tabular-nums text-slate-600 shrink-0">
                                {formatINR(o.finalTotal || 0)}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right: Location Switcher + "+ New" Action + Account Dropdown */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Location / Store Selector */}
            {canSwitchStore ? (
              <div className="relative hidden md:flex items-center h-9 rounded-lg border border-slate-200/90 bg-white hover:bg-slate-50 transition-colors">
                <MapPin className="w-3.5 h-3.5 text-slate-500 ml-2.5 shrink-0 pointer-events-none" />
                <select
                  aria-label="Select Active Location"
                  value={activeOutletId}
                  onChange={(e) => onSwitchOutlet(e.target.value)}
                  className="appearance-none bg-transparent pl-2 pr-7 h-full text-xs font-medium text-slate-700 focus:outline-none cursor-pointer max-w-[180px] truncate"
                >
                  {outlets.map((o) => (
                    <option key={o.id} value={o.id} className="bg-white text-slate-900">
                      {o.name} ({o.code})
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 pointer-events-none" />
              </div>
            ) : (
              <div className="hidden md:flex items-center gap-1.5 h-9 px-2.5 rounded-lg border border-slate-200/80 bg-white text-xs text-slate-600 max-w-[180px]">
                <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="truncate">{activeOutletName}</span>
              </div>
            )}

            {/* Primary "+ New" Dropdown */}
            {quickNewActions.length > 0 && (
              <div ref={newMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setNewMenuOpen((o) => !o)}
                  className="h-9 px-3 rounded-lg bg-[#0F7652] hover:bg-[#0D6546] text-white text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New</span>
                  <ChevronDown className="w-3.5 h-3.5 opacity-80" />
                </button>
                {newMenuOpen && (
                  <div className="absolute right-0 top-full mt-1.5 w-48 bg-white border border-slate-200 rounded-xl shadow-lg py-1.5 z-50">
                    {quickNewActions.map((act) => (
                      <button
                        key={act.id}
                        type="button"
                        onClick={() => {
                          setNewMenuOpen(false);
                          act.onClick();
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-950 transition-colors cursor-pointer"
                      >
                        {act.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Account Menu Dropdown */}
            <div ref={accountMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setAccountMenuOpen((o) => !o)}
                className="h-9 pl-1.5 pr-2.5 rounded-lg border border-slate-200/90 bg-white hover:bg-slate-50 flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {avatarUrl && !avatarLoadError ? (
                  <img
                    src={avatarUrl}
                    alt={userName}
                    onError={() => setAvatarLoadError(true)}
                    className="w-6 h-6 rounded-full object-cover border border-slate-200 shrink-0"
                  />
                ) : (
                  <span className="w-6 h-6 rounded-full bg-[#E6EFEA] text-[#0F5A3F] flex items-center justify-center text-[11px] font-semibold shrink-0">
                    {userInitials}
                  </span>
                )}
                <span className="hidden sm:inline text-xs font-medium text-slate-700 max-w-[120px] truncate">
                  {portalSubtitle}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </button>

              {accountMenuOpen && (
                <div className="absolute right-0 top-full mt-1.5 w-56 bg-white border border-slate-200 rounded-xl shadow-lg py-1.5 z-50">
                  <div className="px-3.5 py-2 border-b border-slate-100">
                    <div className="text-xs font-semibold text-slate-900 truncate">{userName}</div>
                    <div className="text-[11px] text-slate-500 truncate">{userRoleLabel}</div>
                  </div>

                  {/* Mobile Location Picker inside dropdown for small screens */}
                  {canSwitchStore && (
                    <div className="md:hidden px-3.5 py-2 border-b border-slate-100">
                      <label className="block text-[11px] text-slate-500 mb-1">Active location</label>
                      <select
                        value={activeOutletId}
                        onChange={(e) => onSwitchOutlet(e.target.value)}
                        className="w-full px-2 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-800"
                      >
                        {outlets.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.name} ({o.code})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      onOpenStorefront();
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                  >
                    <Store className="w-3.5 h-3.5 text-slate-400" />
                    <span>View storefront</span>
                  </button>

                  {onOpenWmsStation && (
                    <button
                      type="button"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        onOpenWmsStation();
                      }}
                      className="w-full px-3.5 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                    >
                      <Boxes className="w-3.5 h-3.5 text-slate-400" />
                      <span>Open FullfilmentOS</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      dispatchOperationalProfileAction('profile');
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                  >
                    <User className="w-3.5 h-3.5 text-slate-400" />
                    <span>My profile &amp; photo</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      dispatchOperationalProfileAction('password');
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-slate-400" />
                    <span>Change password</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      dispatchOperationalProfileAction('mpin');
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-slate-400" />
                    <span>M-PIN &amp; session lock</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      dispatchOperationalMpinAction('lock');
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                  >
                    <Lock className="w-3.5 h-3.5 text-slate-400" />
                    <span>Lock dashboard now</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      onSwitchAccount();
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-slate-400" />
                    <span>Switch account</span>
                  </button>

                  <div className="my-1 border-t border-slate-100" />

                  <button
                    type="button"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      onLogout();
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs text-rose-700 hover:bg-rose-50/60 flex items-center gap-2 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign out</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Content Area with Clean Breadcrumb */}
        <div className="flex-1 w-full max-w-[1440px] mx-auto px-3 sm:px-6 py-4 sm:py-5 min-w-0 box-border">
          {activePath && (
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5 no-print">
              <nav
                aria-label="Breadcrumb"
                className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 min-w-0"
              >
                <span>{portalSubtitle}</span>
                <ChevronRight className="w-3 h-3 text-slate-300 shrink-0" />
                <span>{activePath.main.label}</span>
                <ChevronRight className="w-3 h-3 text-slate-300 shrink-0" />
                <span className={activePath.mini ? 'text-slate-500' : 'text-slate-900 font-medium'}>
                  {activePath.sub.label}
                </span>
                {activePath.mini && (
                  <>
                    <ChevronRight className="w-3 h-3 text-slate-300 shrink-0" />
                    <span className="text-slate-900 font-medium">{activePath.mini.label}</span>
                  </>
                )}
              </nav>

              {authorizedMap.has(activeTab) && (
                <button
                  type="button"
                  onClick={() => togglePinModule(activeTab)}
                  aria-pressed={isActiveModulePinned}
                  title={isActiveModulePinned ? 'Unpin this module from favorites' : 'Pin this module as favorite'}
                  className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md border text-[11.5px] font-medium transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                    isActiveModulePinned
                      ? 'bg-[#E6EFEA] border-[#0F7652]/35 text-[#0F5A3F] hover:bg-[#DAE7E0]'
                      : 'bg-white border-slate-200/90 text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  {isActiveModulePinned ? (
                    <>
                      <PinOff className="w-3.5 h-3.5 shrink-0" />
                      <span>Pinned</span>
                    </>
                  ) : (
                    <>
                      <Pin className="w-3.5 h-3.5 shrink-0" />
                      <span>Pin module</span>
                    </>
                  )}
                </button>
              )}
            </div>
          )}

          {/* Pinned Favorites & Recently Used Module History Bar */}
          {(pinnedModules.length > 0 || recentModules.length > 0) && (
            <div
              aria-label="Pinned and recently used modules"
              className="mb-3.5 px-3 py-2 rounded-lg bg-white border border-slate-200/90 flex flex-wrap items-center gap-x-4 gap-y-2 no-print"
            >
              {pinnedModules.length > 0 && (
                <div className="flex items-center gap-1.5 min-w-0 max-w-full overflow-x-auto">
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 mr-0.5 shrink-0">
                    <Pin className="w-3 h-3 text-[#0F7652]" />
                    <span>Pinned</span>
                  </span>
                  {pinnedModules.map((mod) => {
                    const ModIcon = mod.icon;
                    const isCurrent = mod.id === activeTab;
                    return (
                      <div
                        key={mod.id}
                        className={`inline-flex items-center rounded-md border transition-colors shrink-0 ${
                          isCurrent
                            ? 'bg-[#E6EFEA] border-[#0F7652]/40 text-[#0F5A3F]'
                            : 'bg-slate-50/80 border-slate-200/90 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectLeaf(mod.id)}
                          title={`${mod.category} › ${mod.label}`}
                          className="inline-flex items-center gap-1.5 pl-2 pr-1.5 py-1 text-[11.5px] font-medium whitespace-nowrap cursor-pointer"
                        >
                          <ModIcon className="w-3 h-3 shrink-0 opacity-75" />
                          <span>{mod.label}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => togglePinModule(mod.id)}
                          aria-label={`Unpin ${mod.label}`}
                          title={`Unpin ${mod.label}`}
                          className="pr-1.5 pl-0.5 py-1 text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {pinnedModules.length > 0 && recentModules.length > 0 && (
                <div className="hidden sm:block h-4 w-px bg-slate-200 shrink-0" />
              )}

              {recentModules.length > 0 && (
                <div className="flex items-center gap-1.5 min-w-0 max-w-full flex-1 overflow-x-auto">
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 mr-0.5 shrink-0">
                    <History className="w-3 h-3 text-slate-400" />
                    <span>Recent</span>
                  </span>
                  {recentModules.map((mod) => {
                    const ModIcon = mod.icon;
                    const isCurrent = mod.id === activeTab;
                    return (
                      <div
                        key={mod.id}
                        className={`inline-flex items-center rounded-md border transition-colors shrink-0 ${
                          isCurrent
                            ? 'bg-slate-900 border-slate-900 text-white'
                            : 'bg-white border-slate-200/90 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectLeaf(mod.id)}
                          title={`${mod.category} › ${mod.label}`}
                          className="inline-flex items-center gap-1.5 pl-2 pr-1.5 py-1 text-[11.5px] font-medium whitespace-nowrap cursor-pointer"
                        >
                          <ModIcon className="w-3 h-3 shrink-0 opacity-70" />
                          <span>{mod.label}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => togglePinModule(mod.id)}
                          aria-label={`Pin ${mod.label} as favorite`}
                          title={`Pin ${mod.label} as favorite`}
                          className={`pr-1.5 pl-0.5 py-1 transition-colors cursor-pointer ${
                            isCurrent
                              ? 'text-slate-300 hover:text-white'
                              : 'text-slate-400 hover:text-[#0F7652]'
                          }`}
                        >
                          <Pin className="w-3 h-3" />
                        </button>
                      </div>
                    );
                  })}

                  {hasClearableHistory && (
                    <button
                      type="button"
                      onClick={clearRecentModules}
                      title="Clear recent module history"
                      className="ml-auto pl-2 text-[11px] font-medium text-slate-400 hover:text-slate-700 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Clear
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {children}
        </div>
      </div>
    </div>
  );
};
