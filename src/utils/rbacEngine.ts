import { ALL_PERMISSION_ACTIONS } from '../types/rbac.ts';
import type {
  PermissionAction,
  RbacAuditLogEntry,
  RbacDepartment,
  RbacDecision,
  RbacModuleDefinition,
  RbacModuleId,
  RbacPermissionConflict,
  RbacResourceScope,
  RbacRoleDefinition,
  RbacSecurityHealthReport,
  RbacSubject,
  RbacTemporaryGrant,
  RolePermissionMatrix,
} from '../types/rbac.ts';

const ALL_ACTIONS: PermissionAction[] = [...ALL_PERMISSION_ACTIONS];

export const RBAC_MODULES: RbacModuleDefinition[] = [
  {
    id: 'admin_overview',
    name: 'Executive Overview & Analytics',
    department: 'executive',
    submodules: ['KPI Summary', 'Store Revenue Analytics', 'SOP & SLA Matrix', 'Cost Manage P&L'],
    description: 'High-level business KPIs, SLA tracking, and P&L dashboards.',
    rlsProtected: true,
    apiProtected: true,
    isolationRequired: true,
  },
  {
    id: 'orders',
    name: 'Orders & Fulfillment',
    department: 'store',
    submodules: ['Order Queue', 'Order Detail', 'Counter Pickup 8-Digit Verify', 'Order Cancellation'],
    description: 'Customer order lifecycle, store acceptance, packing, and pickup counters.',
    rlsProtected: true,
    apiProtected: true,
    isolationRequired: true,
  },
  {
    id: 'returns_refunds',
    name: 'Returns, Exchanges & Refunds',
    department: 'store',
    submodules: ['Return Requests', 'QC Inspection', 'Refund Approval'],
    description: 'Return claims, replacement dispatch, and refund settlement verification.',
    rlsProtected: true,
    apiProtected: true,
    isolationRequired: true,
  },
  {
    id: 'pos',
    name: 'POS Counter Billing Terminal',
    department: 'store',
    submodules: ['Counter Billing', 'Quotations', 'Held Tickets', 'Shift Cash Drawer'],
    description: 'In-store POS billing locked to assigned store outlet and shift.',
    rlsProtected: true,
    apiProtected: true,
    isolationRequired: true,
  },
  {
    id: 'catalogue',
    name: 'Product Catalogue & Pricing',
    department: 'catalogue',
    submodules: ['Master Products', 'AI Product Assistant', 'Approvals Queue', 'Categories', 'SKU Bundles', 'Volumetric Calc'],
    description: 'Product catalog creation, bulk XLSX import/export, and listing approvals.',
    rlsProtected: true,
    apiProtected: true,
    isolationRequired: true,
  },
  {
    id: 'inventory',
    name: 'Store Inventory & Stock Transfers',
    department: 'store',
    submodules: ['Branch Stock Levels', 'Inter-Store Transfers', 'Barcodes & GTIN'],
    description: 'Branch-isolated stock adjustments and inter-branch transfer vouchers.',
    rlsProtected: true,
    apiProtected: true,
    isolationRequired: true,
  },
  {
    id: 'warehouse_wms',
    name: 'Warehouse FullfilmentOS & HubOS',
    department: 'warehouse',
    submodules: ['Bins & Aisles', 'Picklists', 'Inbound GRN', 'Putaway Tasks', 'Packer Onboarding', 'Mother Hub FBA'],
    description: 'Warehouse bin operations, packer management, and Mother Hub logistics.',
    rlsProtected: true,
    apiProtected: true,
    isolationRequired: true,
  },
  {
    id: 'dispatch',
    name: 'Dispatch Control & Courier Fleet',
    department: 'dispatch',
    submodules: ['Order Dispatch Queue', 'Rider Fleet & Duty', 'Shiprocket Express AWB', 'RTO & Exceptions Desk'],
    description: 'Rider assignment, express carrier AWB creation, and RTO review.',
    rlsProtected: true,
    apiProtected: true,
    isolationRequired: true,
  },
  {
    id: 'rider_portal',
    name: 'Delivery Partner Portal & COD Wallet',
    department: 'delivery',
    submodules: ['Assigned Deliveries', 'POD Capture', 'COD Cash (₹100) Deposit', 'Dynamic QR COD Payment', 'Earnings'],
    description: 'Self-isolated delivery partner deliveries and personal COD remittance.',
    rlsProtected: true,
    apiProtected: true,
    isolationRequired: true,
  },
  {
    id: 'finance',
    name: 'Finance, COD Reconciliation & Payouts',
    department: 'finance',
    submodules: ['Live Dynamic QR COD Popup', 'Rider Remittance Approval', 'Store Payouts', 'Marketplace Ledger', 'Franchise Settlements'],
    description: 'Cash & UPI COD reconciliation, seller payouts, and treasury settlements.',
    rlsProtected: true,
    apiProtected: true,
    isolationRequired: true,
  },
  {
    id: 'gst_taxation',
    name: 'GST, HSN & Statutory Taxation',
    department: 'finance',
    submodules: ['GSTR-1/GSTR-3B Reports', 'B2B ITC Invoices', 'HSN Summaries', 'Tax Exports'],
    description: 'Tax compliance ledgers, GST rate summaries, and statutory exports.',
    rlsProtected: true,
    apiProtected: true,
    isolationRequired: true,
  },
  {
    id: 'marketing_studio',
    name: 'StudioOS, Campaigns & SEO',
    department: 'marketing',
    submodules: ['MahaSale Deals', 'Festival Campaigns', 'Promotional Pages', 'Homepage Builder', 'SEO & Crawler', 'Coupons', 'Bulk Discounts', 'Executive Live Chat', 'Chatbot Training'],
    description: 'Growth campaigns, storefront visual builder, coupons, SEO, and customer chat.',
    rlsProtected: true,
    apiProtected: true,
    isolationRequired: true,
  },
  {
    id: 'outlets',
    name: 'Outlets, Branches & Delivery Zones',
    department: 'executive',
    submodules: ['Store Branches', 'Polygon Delivery Zones', 'Franchise Contracts', 'Ownership Models'],
    description: 'Store lifecycle, franchise agreements, and serviceable polygon boundaries.',
    rlsProtected: true,
    apiProtected: true,
    isolationRequired: true,
  },
  {
    id: 'service_store',
    name: 'Service Store & Field Technicians',
    department: 'service',
    submodules: ['Service Listings', 'Service Bookings', 'Quotations', 'Service-Man Jobs', 'Commission Categories'],
    description: 'On-demand electronics repair, installation services, and technician dispatch.',
    rlsProtected: true,
    apiProtected: true,
    isolationRequired: true,
  },
  {
    id: 'vendor_portal',
    name: 'Vendor & B2B Supplier Portal',
    department: 'vendor',
    submodules: ['Supplier Purchase Orders', 'B2B Invoicing', 'Supply Settlements', 'Inbound Shipments'],
    description: 'External vendor and B2B dealer supply operations isolated from internal admin.',
    rlsProtected: true,
    apiProtected: true,
    isolationRequired: true,
  },
  {
    id: 'hr_staff',
    name: 'HR, Shifts & Staff Onboarding',
    department: 'hr',
    submodules: ['Staff Roster', 'Shift Attendance', 'Onboarding Requests'],
    description: 'Human resources attendance and onboarding isolated from financial administration.',
    rlsProtected: true,
    apiProtected: true,
    isolationRequired: true,
  },
  {
    id: 'users_governance',
    name: 'User Accounts, Approvals & Sanctions',
    department: 'executive',
    submodules: ['Staff Login Issuance', 'Pending Admin Approvals', 'Account Sanctions', '2FA QR Registry'],
    description: 'Super Admin approval gate, password governance, and account sanctions.',
    rlsProtected: true,
    apiProtected: true,
    isolationRequired: true,
  },
  {
    id: 'rbac_security',
    name: 'Centralized Role & Access Security',
    department: 'executive',
    submodules: ['Role Manager', '12-Action Permission Matrix', 'Temporary Grants', 'Audit Logs', 'Security Health Control'],
    description: 'Centralized RBAC administration, department isolation, and immutable security logs.',
    rlsProtected: true,
    apiProtected: true,
    isolationRequired: true,
  },
  {
    id: 'fraud_risk',
    name: 'Fraud Shield & Risk Monitoring',
    department: 'executive',
    submodules: ['Fraud Incidents', 'Customer Risk Segments (A-D)', 'Surge Protection'],
    description: 'Anti-fraud rules, high-risk buyer segmentation, and anomaly alerts.',
    rlsProtected: true,
    apiProtected: true,
    isolationRequired: true,
  },
  {
    id: 'legal_compliance',
    name: 'Legal CMS, Policies & User Consent Tracking',
    department: 'executive',
    submodules: [
      'Manage Legal Documents',
      'Immutable Version Control',
      'User Consent Tracker',
      'XLSX Consent Exports',
      'DPDP Retention & Cleanup',
    ],
    description: 'Manage Terms, Privacy & Policy versions, track user consent evidence, export XLSX reports, and configure retention.',
    rlsProtected: true,
    apiProtected: true,
    isolationRequired: true,
  },
  {
    id: 'whatsapp_crm',
    name: 'WhatsApp Business CRM & Cloud API',
    department: 'marketing',
    submodules: [
      'CRM Dashboard & Analytics',
      'Team Inbox',
      'Customer Contacts & Segments',
      'Campaign Manager',
      'Meta Template Manager',
      'Automation Workflows',
      'CRM Tasks & Follow-Ups',
      'AI WhatsApp Assistant',
      'Meta Cloud API Settings',
    ],
    description: 'Official Meta WhatsApp Business Cloud API CRM: team inbox, contacts, opt-ins, approved templates, campaigns, automations, and analytics.',
    rlsProtected: true,
    apiProtected: true,
    isolationRequired: true,
  },
  {
    id: 'business_expansion',
    name: 'Dark Store Expansion, Investment & Franchise Planning',
    department: 'executive',
    submodules: [
      'Master Investment Dashboard',
      'Store Creation & Ownership Models',
      'Space & Area Planning',
      'Fixed Asset Planner & Register',
      'CAPEX & Vendor Payment Schedules',
      'Minimum Inventory & Opening Stock',
      'Manpower & Shift Sizing',
      'Working Capital & Franchise Proposals',
      '15-Stage Launch Workflow & Reports',
    ],
    description: 'Plan, budget, compare COCO/FOFO/FOCO models, approve, export proposals, and convert approved dark store plans into live outlets.',
    rlsProtected: true,
    apiProtected: true,
    isolationRequired: true,
  },
  {
    id: 'influencer_affiliate',
    name: 'Influencer & Affiliate Management System',
    department: 'marketing',
    submodules: [
      'Influencer Self-Service Portal',
      'Referral Link & QR Tracking',
      '6-Tier Commission Engine',
      'Deductions, Bonuses & Wallet Ledger',
      'Campaign Manager & Leaderboard',
      'Payout Approvals & Financial Liability',
      'Fraud Shield & Audit Exports',
    ],
    description: 'End-to-end affiliate attribution, multi-tier commission rules, wallet ledger, payout approvals, fraud review, and XLSX/CSV reporting.',
    rlsProtected: true,
    apiProtected: true,
    isolationRequired: true,
  },
  {
    id: 'system_settings',
    name: 'System Settings, Gateways & Backups',
    department: 'executive',
    submodules: ['Store Configuration', 'Payment Gateways', 'Branding & Theme', 'Play Store PWA/TWA', 'Backup & Restore'],
    description: 'Critical platform configuration, payment gateways, TWA Asset Links, and backups.',
    rlsProtected: true,
    apiProtected: true,
    isolationRequired: true,
  },
];

const buildFullSuperAdminMatrix = (): RolePermissionMatrix => {
  const matrix: RolePermissionMatrix = {};
  for (const mod of RBAC_MODULES) {
    matrix[mod.id] = [...ALL_ACTIONS];
  }
  return matrix;
};

const NOW_SEED = '2026-12-01T00:00:00.000Z';

export const DEFAULT_RBAC_ROLES: RbacRoleDefinition[] = [
  {
    id: 'super_admin',
    name: 'Super Admin',
    description: 'Full platform governance, RBAC administration, approvals, and security controls.',
    department: 'executive',
    allowedDepartments: [
      'executive', 'store', 'catalogue', 'warehouse', 'dispatch', 'finance', 'marketing', 'service', 'vendor', 'delivery', 'hr', 'customer',
    ],
    isSystem: true,
    isActive: true,
    permissions: buildFullSuperAdminMatrix(),
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
    createdBy: 'System',
  },
  {
    id: 'admin',
    name: 'Admin',
    description: 'Platform administrator with broad operational, HR, order, and inventory governance.',
    department: 'executive',
    allowedDepartments: ['executive', 'store', 'catalogue', 'warehouse', 'dispatch', 'marketing', 'service', 'delivery', 'hr'],
    isSystem: true,
    isActive: true,
    permissions: {
      admin_overview: ['view', 'export'],
      orders: ['view', 'create', 'edit', 'assign', 'accept', 'reject', 'process', 'approve', 'cancel', 'export', 'override', 'configure'],
      returns_refunds: ['view', 'edit', 'approve', 'reject', 'export'],
      inventory: ['view', 'create', 'edit', 'approve', 'export', 'override', 'configure'],
      warehouse_wms: ['view', 'assign', 'approve', 'export', 'override'],
      dispatch: ['view', 'assign', 'approve', 'export', 'override'],
      outlets: ['view', 'create', 'edit', 'configure'],
      hr_staff: ['view', 'create', 'edit', 'approve', 'reject', 'assign', 'export', 'manage'],
      users_governance: ['view', 'create', 'edit', 'assign', 'approve', 'reject'],
      rbac_security: ['view', 'create', 'edit', 'assign'],
      system_settings: ['view', 'configure'],
    },
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
    createdBy: 'System',
  },
  {
    id: 'order_management_team',
    name: 'Order Management Team',
    description: 'Centralized order monitoring, acceptance, re-routing, and exception coordination.',
    department: 'store',
    allowedDepartments: ['store', 'dispatch'],
    isSystem: true,
    isActive: true,
    permissions: {
      orders: ['view', 'edit', 'assign', 'accept', 'reject', 'process', 'cancel', 'export'],
      dispatch: ['view', 'assign'],
      inventory: ['view'],
      warehouse_wms: ['view'],
    },
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
    createdBy: 'System',
  },
  {
    id: 'store_supervisor',
    name: 'Store Supervisor',
    description: 'Store staff supervising floor operations, store inventory, orders, and counter POS sales (no WMS access).',
    department: 'store',
    allowedDepartments: ['store'],
    isSystem: true,
    isActive: true,
    permissions: {
      orders: ['view', 'accept', 'reject', 'assign', 'process', 'override'],
      inventory: ['view', 'edit'],
      pos: ['view', 'create'],
    },
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
    createdBy: 'System',
  },
  {
    id: 'store_packer',
    name: 'Store Packer',
    description: 'Store staff handling packing tasks, store inventory lookup, and order verification (no WMS access).',
    department: 'store',
    allowedDepartments: ['store'],
    isSystem: true,
    isActive: true,
    permissions: {
      orders: ['view'],
      inventory: ['view', 'edit'],
    },
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
    createdBy: 'System',
  },
  {
    id: 'store_counter_staff',
    name: 'Store Counter Staff',
    description: 'Store staff handling counter POS sales, store inventory updates, handover verification, and rider dispatch (no WMS access).',
    department: 'store',
    allowedDepartments: ['store'],
    isSystem: true,
    isActive: true,
    permissions: {
      orders: ['view', 'accept', 'reject', 'process'],
      inventory: ['view', 'edit'],
      pos: ['view', 'create'],
    },
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
    createdBy: 'System',
  },
  {
    id: 'warehouse_manager',
    name: 'Warehouse Manager',
    description: 'Warehouse manager overseeing manpower, picklists, and WMS operations. No POS access; staff salary managed by HR.',
    department: 'warehouse',
    allowedDepartments: ['warehouse'],
    isSystem: true,
    isActive: true,
    permissions: {
      warehouse_wms: ['view', 'create', 'edit', 'assign', 'approve', 'process', 'export', 'override', 'manage'],
      inventory: ['view', 'create', 'edit', 'approve', 'export', 'override'],
      orders: ['view'],
    },
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
    createdBy: 'System',
  },
  {
    id: 'warehouse_operator',
    name: 'Warehouse Manpower',
    description: 'Warehouse manpower executing picklists, putaway, and packing tasks under Warehouse Manager. No POS access; salary managed by HR.',
    department: 'warehouse',
    allowedDepartments: ['warehouse'],
    isSystem: true,
    isActive: true,
    permissions: {
      warehouse_wms: ['view', 'accept', 'process'],
      inventory: ['view'],
    },
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
    createdBy: 'System',
  },
  {
    id: 'relay_manager',
    name: 'Relay Manager',
    description: 'Manages inter-store relay routing, relay rider assignments, and consolidation SLA tracking.',
    department: 'dispatch',
    allowedDepartments: ['dispatch', 'store'],
    isSystem: true,
    isActive: true,
    permissions: {
      dispatch: ['view', 'create', 'edit', 'assign', 'approve', 'process', 'override', 'export'],
      orders: ['view', 'assign', 'process'],
    },
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
    createdBy: 'System',
  },
  {
    id: 'relay_rider',
    name: 'Relay Rider',
    description: 'Store-to-store relay courier isolated strictly to assigned relay tasks and package handovers.',
    department: 'delivery',
    allowedDepartments: ['delivery'],
    isSystem: true,
    isActive: true,
    permissions: {
      rider_portal: ['view', 'accept', 'reject', 'process'],
    },
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
    createdBy: 'System',
  },
  {
    id: 'delivery_manager',
    name: 'Delivery Manager',
    description: 'Manages last-mile rider fleet, final delivery assignments, and delivery SLA exceptions.',
    department: 'dispatch',
    allowedDepartments: ['dispatch', 'delivery'],
    isSystem: true,
    isActive: true,
    permissions: {
      dispatch: ['view', 'edit', 'assign', 'process', 'override', 'export'],
      orders: ['view', 'assign'],
      rider_portal: ['view', 'assign'],
    },
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
    createdBy: 'System',
  },
  {
    id: 'final_delivery_rider',
    name: 'Final Delivery Rider',
    description: 'Last-mile delivery courier isolated strictly to assigned customer-ready deliveries and OTP confirmation.',
    department: 'delivery',
    allowedDepartments: ['delivery'],
    isSystem: true,
    isActive: true,
    permissions: {
      rider_portal: ['view', 'accept', 'reject', 'process'],
    },
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
    createdBy: 'System',
  },
  {
    id: 'customer_support',
    name: 'Customer Support',
    description: 'Support desk for customer order lookup, issue triage, and cancellation requests.',
    department: 'marketing',
    allowedDepartments: ['marketing', 'store'],
    isSystem: true,
    isActive: true,
    permissions: {
      orders: ['view', 'cancel', 'export'],
      returns_refunds: ['view'],
      whatsapp_crm: ['view', 'create', 'edit'],
    },
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
    createdBy: 'System',
  },
  {
    id: 'finance_admin',
    name: 'Finance Admin',
    description: 'Finance department administrator: COD reconciliation, Dynamic QR approvals, store payouts, GST & finance staff requests.',
    department: 'finance',
    allowedDepartments: ['finance'],
    isSystem: true,
    isActive: true,
    permissions: {
      finance: ['view', 'create', 'edit', 'approve', 'reject', 'export', 'manage'],
      gst_taxation: ['view', 'create', 'edit', 'export', 'manage'],
      returns_refunds: ['view', 'approve', 'reject', 'export'],
      orders: ['view', 'approve', 'export'],
      business_expansion: ['view', 'edit', 'approve', 'reject', 'export'],
      influencer_affiliate: ['view', 'approve', 'reject', 'export', 'manage'],
      users_governance: ['view', 'create'], // Can submit finance staff requests (locked until Super Admin approves)
    },
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
    createdBy: 'System',
  },
  {
    id: 'finance_manager',
    name: 'Finance Manager',
    description: 'Senior finance controller for COD approvals, GST filings, expansion financial reviews, and payout ledgers.',
    department: 'finance',
    allowedDepartments: ['finance', 'executive'],
    isSystem: true,
    isActive: true,
    permissions: {
      finance: ['view', 'create', 'edit', 'approve', 'reject', 'process', 'refund', 'export', 'configure'],
      gst_taxation: ['view', 'export'],
      returns_refunds: ['view', 'approve', 'reject', 'refund'],
      orders: ['view', 'approve', 'export'],
      business_expansion: ['view', 'edit', 'approve', 'reject', 'export'],
      influencer_affiliate: ['view', 'approve', 'reject', 'export'],
    },
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
    createdBy: 'System',
  },
  {
    id: 'finance_staff',
    name: 'Finance Staff',
    description: 'Finance reconciliation desk executive for reviewing incoming COD deposits and tax reports.',
    department: 'finance',
    allowedDepartments: ['finance'],
    isSystem: true,
    isActive: true,
    permissions: {
      finance: ['view', 'approve', 'reject', 'export'],
      gst_taxation: ['view', 'export'],
      orders: ['view'],
    },
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
    createdBy: 'System',
  },
  {
    id: 'dispatch_manager',
    name: 'Dispatch Manager',
    description: 'Dispatch control head: rider assignment, Shiprocket AWB, fleet transfers, RTO decisions, and dispatch staff requests.',
    department: 'dispatch',
    allowedDepartments: ['dispatch'],
    isSystem: true,
    isActive: true,
    permissions: {
      dispatch: ['view', 'create', 'edit', 'approve', 'reject', 'assign', 'export', 'manage'],
      orders: ['view', 'edit', 'assign'],
      returns_refunds: ['view', 'approve', 'reject'],
      users_governance: ['view', 'create'], // Can request dispatch staff (locked until Super Admin approves)
    },
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
    createdBy: 'System',
  },
  {
    id: 'dispatch_staff',
    name: 'Dispatch Staff',
    description: 'Dispatch desk operator for packing handoff, rider assignment, and courier tracking.',
    department: 'dispatch',
    allowedDepartments: ['dispatch'],
    isSystem: true,
    isActive: true,
    permissions: {
      dispatch: ['view', 'create', 'edit', 'assign'],
      orders: ['view', 'edit', 'assign'],
    },
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
    createdBy: 'System',
  },
  {
    id: 'store_manager',
    name: 'Store Manager',
    description: 'Store staff managing assigned outlet orders, POS counter sales, store inventory, and TAT/SOP payouts (no WMS access).',
    department: 'store',
    allowedDepartments: ['store'],
    isSystem: true,
    isActive: true,
    permissions: {
      admin_overview: ['view'],
      orders: ['view', 'create', 'edit', 'approve', 'reject', 'assign', 'export'],
      returns_refunds: ['view', 'edit', 'approve', 'reject'],
      pos: ['view', 'create', 'edit', 'approve', 'manage'],
      catalogue: ['view', 'create', 'edit', 'import', 'export'],
      inventory: ['view', 'create', 'edit', 'manage', 'export'],
      dispatch: ['view', 'assign'],
      finance: ['view'], // Read-only store payout visibility, no global finance mutations
      marketing_studio: ['view'],
      whatsapp_crm: ['view', 'create', 'edit', 'assign', 'export', 'import', 'manage', 'publish'],
      fraud_risk: ['view'],
    },
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
    createdBy: 'System',
  },
  {
    id: 'outlet_owner',
    name: 'Store Owner',
    description: 'Store owner scoped to assigned outlet POS, store inventory, orders, and payout settlement after successful delivery per TAT & SOP (no WMS access).',
    department: 'store',
    allowedDepartments: ['store'],
    isSystem: true,
    isActive: true,
    permissions: {
      admin_overview: ['view'],
      orders: ['view', 'edit', 'approve', 'export'],
      returns_refunds: ['view', 'approve', 'reject'],
      pos: ['view', 'create', 'approve', 'manage'],
      catalogue: ['view', 'create', 'edit'],
      inventory: ['view', 'edit', 'manage'],
      finance: ['view', 'export'],
      fraud_risk: ['view'],
    },
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
    createdBy: 'System',
  },
  {
    id: 'franchise_manager',
    name: 'Franchise Operations Manager',
    description: 'Manages franchise outlet compliance, SOP/SLA tracking, franchise proposals, and branch onboarding.',
    department: 'store',
    allowedDepartments: ['store', 'executive'],
    isSystem: true,
    isActive: true,
    permissions: {
      admin_overview: ['view'],
      orders: ['view', 'export'],
      outlets: ['view', 'edit'],
      business_expansion: ['view', 'create', 'edit', 'export'],
      inventory: ['view'],
      fraud_risk: ['view'],
    },
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
    createdBy: 'System',
  },
  {
    id: 'business_expansion_manager',
    name: 'Business Expansion Manager',
    description: 'Plans new dark stores, space utilization, CAPEX budgets, opening inventory, manpower, and franchise proposals.',
    department: 'executive',
    allowedDepartments: ['executive'],
    isSystem: true,
    isActive: true,
    permissions: {
      business_expansion: ['view', 'create', 'edit', 'delete', 'export', 'import', 'manage'],
      outlets: ['view', 'create'],
      admin_overview: ['view'],
    },
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
    createdBy: 'System',
  },
  {
    id: 'operations_manager',
    name: 'Operations Manager',
    description: 'Oversees dark store layout planning, shift manpower sizing, opening inventory readiness, and operational workflows.',
    department: 'store',
    allowedDepartments: ['store', 'executive'],
    isSystem: true,
    isActive: true,
    permissions: {
      business_expansion: ['view', 'create', 'edit', 'export', 'import'],
      outlets: ['view'],
      admin_overview: ['view'],
    },
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
    createdBy: 'System',
  },
  {
    id: 'asset_manager',
    name: 'Asset Manager',
    description: 'Controls fixed asset planning, GST ITC eligibility, vendor schedules, and conversion into the live fixed asset register.',
    department: 'executive',
    allowedDepartments: ['executive'],
    isSystem: true,
    isActive: true,
    permissions: {
      business_expansion: ['view', 'create', 'edit', 'export', 'import'],
      outlets: ['view'],
    },
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
    createdBy: 'System',
  },
  {
    id: 'expansion_viewer',
    name: 'Business Expansion Viewer',
    description: 'Read-only stakeholder access to dark store expansion plans and approved proposals (internal margin data restricted).',
    department: 'executive',
    allowedDepartments: ['executive'],
    isSystem: true,
    isActive: true,
    permissions: {
      business_expansion: ['view'],
    },
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
    createdBy: 'System',
  },
  {
    id: 'pos_user',
    name: 'POS Counter User',
    description: 'Store counter sales only (0% admin commission). Cannot create products, edit prices, edit inventory manually, or access WMS.',
    department: 'store',
    allowedDepartments: ['store'],
    isSystem: true,
    isActive: true,
    permissions: {
      pos: ['view', 'create'],
    },
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
    createdBy: 'System',
  },
  {
    id: 'catalogue_manager',
    name: 'Catalogue Manager',
    description: 'Master catalog authority: create, edit, approve/reject listings, categories, and bundles (no inventory adjustment).',
    department: 'catalogue',
    allowedDepartments: ['catalogue'],
    isSystem: true,
    isActive: true,
    permissions: {
      catalogue: ['view', 'create', 'edit', 'delete', 'approve', 'reject', 'import', 'export', 'publish', 'manage'],
      admin_overview: ['view'],
    },
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
    createdBy: 'System',
  },
  {
    id: 'category_manager',
    name: 'Category Manager (Legacy Alias)',
    description: 'Deprecated alias for Catalogue Manager kept active for backward compatibility.',
    department: 'catalogue',
    allowedDepartments: ['catalogue'],
    isSystem: true,
    isActive: true,
    isDeprecated: true,
    canonicalRoleId: 'catalogue_manager',
    permissions: {
      catalogue: ['view', 'create', 'edit', 'delete', 'approve', 'reject', 'import', 'export', 'publish', 'manage'],
      admin_overview: ['view'],
    },
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
    createdBy: 'System',
  },
  {
    id: 'catalogue_staff',
    name: 'Catalogue Staff',
    description: 'Catalog data entry specialist for drafting products and bulk imports (cannot delete or approve).',
    department: 'catalogue',
    allowedDepartments: ['catalogue'],
    isSystem: true,
    isActive: true,
    permissions: {
      catalogue: ['view', 'create', 'edit', 'import', 'export'],
    },
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
    createdBy: 'System',
  },
  {
    id: 'inventory_manager',
    name: 'Inventory Manager',
    description: 'Manages warehouse inventory, stock levels, barcodes, and inter-facility transfers (no POS access).',
    department: 'warehouse',
    allowedDepartments: ['warehouse'],
    isSystem: true,
    isActive: true,
    permissions: {
      inventory: ['view', 'create', 'edit', 'approve', 'reject', 'export', 'import', 'manage'],
      warehouse_wms: ['view', 'create', 'edit', 'assign'],
      catalogue: ['view'],
    },
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
    createdBy: 'System',
  },
  {
    id: 'mother_hub_admin',
    name: 'Warehouse / HubOS Admin',
    description: 'Central Mother Hub & Warehouse FullfilmentOS administrator (strictly isolated from Finance transactions).',
    department: 'warehouse',
    allowedDepartments: ['warehouse'],
    isSystem: true,
    isActive: true,
    permissions: {
      warehouse_wms: ['view', 'create', 'edit', 'delete', 'approve', 'reject', 'assign', 'import', 'export', 'manage'],
      inventory: ['view', 'create', 'edit', 'approve', 'export'],
      dispatch: ['view', 'assign'],
    },
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
    createdBy: 'System',
  },
  {
    id: 'mother_hub_user',
    name: 'Warehouse / HubOS Operator',
    description: 'Warehouse floor operator for picklists, putaway, and inbound GRN scanning.',
    department: 'warehouse',
    allowedDepartments: ['warehouse'],
    isSystem: true,
    isActive: true,
    permissions: {
      warehouse_wms: ['view', 'create', 'edit'],
      inventory: ['view'],
    },
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
    createdBy: 'System',
  },
  {
    id: 'marketing_manager',
    name: 'StudioOS Marketing Head',
    description: 'Growth & StudioOS lead: MahaSale, festive campaigns, homepage builder, SEO, coupons, chatbot & executive chat.',
    department: 'marketing',
    allowedDepartments: ['marketing'],
    isSystem: true,
    isActive: true,
    permissions: {
      marketing_studio: ['view', 'create', 'edit', 'delete', 'approve', 'reject', 'publish', 'export', 'assign', 'manage'],
      whatsapp_crm: ['view', 'create', 'edit', 'publish', 'export', 'import'],
      influencer_affiliate: ['view', 'create', 'edit', 'assign', 'publish', 'export', 'manage'],
      admin_overview: ['view'],
      catalogue: ['view'],
    },
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
    createdBy: 'System',
  },
  {
    id: 'marketing_staff',
    name: 'StudioOS Marketing Staff',
    description: 'Marketing & customer support executive scoped by StudioOS permissions.',
    department: 'marketing',
    allowedDepartments: ['marketing'],
    isSystem: true,
    isActive: true,
    permissions: {
      marketing_studio: ['view', 'create', 'edit'],
      whatsapp_crm: ['view', 'create', 'edit'],
    },
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
    createdBy: 'System',
  },
  {
    id: 'crm_manager',
    name: 'WhatsApp CRM Manager',
    description: 'Manages WhatsApp CRM agents, inbox assignments, contacts, segments, campaigns, templates, automations, and reports.',
    department: 'marketing',
    allowedDepartments: ['marketing', 'store'],
    isSystem: true,
    isActive: true,
    permissions: {
      whatsapp_crm: ['view', 'create', 'edit', 'delete', 'assign', 'export', 'import', 'manage', 'publish'],
      orders: ['view'],
      catalogue: ['view'],
    },
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
    createdBy: 'System',
  },
  {
    id: 'crm_agent',
    name: 'WhatsApp CRM Agent',
    description: 'Handles assigned and unassigned WhatsApp inbox conversations, contacts, tasks, and read-only order status lookup (no payment/refund mutations).',
    department: 'marketing',
    allowedDepartments: ['marketing'],
    isSystem: true,
    isActive: true,
    permissions: {
      whatsapp_crm: ['view', 'create', 'edit'],
      orders: ['view'],
      catalogue: ['view'],
    },
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
    createdBy: 'System',
  },
  {
    id: 'crm_viewer',
    name: 'WhatsApp CRM Viewer',
    description: 'Read-only access to authorized WhatsApp CRM dashboards and campaign/engagement reports.',
    department: 'marketing',
    allowedDepartments: ['marketing'],
    isSystem: true,
    isActive: true,
    permissions: {
      whatsapp_crm: ['view'],
    },
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
    createdBy: 'System',
  },
  {
    id: 'influencer_manager',
    name: 'Influencer Manager',
    description: 'Manages assigned influencers, commission structures, deductions, promotional campaigns, fraud reviews, and payout approvals within limits.',
    department: 'marketing',
    allowedDepartments: ['marketing'],
    isSystem: true,
    isActive: true,
    permissions: {
      influencer_affiliate: ['view', 'create', 'edit', 'approve', 'reject', 'export', 'assign', 'publish', 'manage'],
      orders: ['view'],
      catalogue: ['view'],
    },
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
    createdBy: 'System',
  },
  {
    id: 'influencer',
    name: 'Influencer / Affiliate Partner',
    description: 'Self-isolated affiliate partner portal for generating referral links, tracking clicks and conversions, viewing wallet ledger, and requesting payouts.',
    department: 'marketing',
    allowedDepartments: ['marketing'],
    isSystem: true,
    isActive: true,
    permissions: {
      influencer_affiliate: ['view', 'create', 'edit', 'export'],
    },
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
    createdBy: 'System',
  },
  {
    id: 'delivery_staff',
    name: 'Delivery Partner (Rider)',
    description: 'Field courier isolated strictly to own assigned deliveries and own COD cash/Dynamic QR remittance.',
    department: 'delivery',
    allowedDepartments: ['delivery'],
    isSystem: true,
    isActive: true,
    permissions: {
      rider_portal: ['view', 'create', 'edit'],
    },
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
    createdBy: 'System',
  },
  {
    id: 'service_provider',
    name: 'Service Provider Store',
    description: 'Manages service offerings, customer bookings, quotations, and assigned service-man technicians.',
    department: 'service',
    allowedDepartments: ['service'],
    isSystem: true,
    isActive: true,
    permissions: {
      service_store: ['view', 'create', 'edit', 'approve', 'reject', 'assign', 'manage'],
    },
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
    createdBy: 'System',
  },
  {
    id: 'service_man',
    name: 'Field Service-Man',
    description: 'Field technician isolated strictly to assigned repair/installation jobs.',
    department: 'service',
    allowedDepartments: ['service'],
    isSystem: true,
    isActive: true,
    permissions: {
      service_store: ['view', 'edit'],
    },
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
    createdBy: 'System',
  },
  {
    id: 'b2b_dealer_admin',
    name: 'B2B Dealer Admin',
    description: 'Direct brand procurement dealer isolated to B2B purchase orders and supply settlements.',
    department: 'vendor',
    allowedDepartments: ['vendor'],
    isSystem: true,
    isActive: true,
    permissions: {
      vendor_portal: ['view', 'create', 'edit', 'approve', 'export', 'manage'],
    },
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
    createdBy: 'System',
  },
  {
    id: 'b2b_dealer_user',
    name: 'B2B Dealer Staff',
    description: 'B2B procurement assistant scoped to vendor purchase orders.',
    department: 'vendor',
    allowedDepartments: ['vendor'],
    isSystem: true,
    isActive: true,
    permissions: {
      vendor_portal: ['view', 'create'],
    },
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
    createdBy: 'System',
  },
  {
    id: 'vendor',
    name: 'External Vendor / Seller',
    description: 'External supplier strictly isolated to Vendor Portal; blocked from internal Admin, Finance & Warehouse dashboards.',
    department: 'vendor',
    allowedDepartments: ['vendor'],
    isSystem: true,
    isActive: true,
    permissions: {
      vendor_portal: ['view', 'create', 'edit', 'export'],
    },
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
    createdBy: 'System',
  },
  {
    id: 'supplier',
    name: 'Supplier (Legacy Alias)',
    description: 'Deprecated alias for External Vendor; strictly isolated to Vendor Portal.',
    department: 'vendor',
    allowedDepartments: ['vendor'],
    isSystem: true,
    isActive: true,
    isDeprecated: true,
    canonicalRoleId: 'vendor',
    permissions: {
      vendor_portal: ['view', 'create', 'edit'],
    },
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
    createdBy: 'System',
  },
  {
    id: 'hr_manager',
    name: 'HR Manager',
    description: 'Manages human resources, shift attendance, and warehouse staff salary & payroll processing.',
    department: 'hr',
    allowedDepartments: ['hr'],
    isSystem: true,
    isActive: true,
    permissions: {
      hr_staff: ['view', 'create', 'edit', 'approve', 'reject', 'export', 'manage'],
      users_governance: ['view', 'create'], // Can request onboarding accounts (Super Admin must approve)
    },
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
    createdBy: 'System',
  },
  {
    id: 'hr_staff',
    name: 'HR Staff',
    description: 'HR executive managing employee profiles, KYC verification, transfer requests, and warehouse staff salary records.',
    department: 'hr',
    allowedDepartments: ['hr'],
    isSystem: true,
    isActive: true,
    permissions: {
      hr_staff: ['view', 'create', 'edit', 'export'],
      users_governance: ['view'],
    },
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
    createdBy: 'System',
  },
  {
    id: 'customer',
    name: 'Registered Customer',
    description: 'Storefront buyer with zero operational or administrative dashboard permissions.',
    department: 'customer',
    allowedDepartments: ['customer'],
    isSystem: true,
    isActive: true,
    permissions: {},
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
    createdBy: 'System',
  },
];

/**
 * Map AdminDashboard tabs to their controlling RBAC module so navigation & direct tab access
 * are enforced dynamically from the centralized role matrix.
 */
export const ADMIN_TAB_TO_MODULE: Record<string, RbacModuleId> = {
  overview: 'admin_overview',
  sop_sla: 'admin_overview',
  cost_manage_engine: 'admin_overview',
  pos: 'pos',
  orders: 'orders',
  store_order_view_panel: 'orders',
  multistore_fulfilment: 'orders',
  audio_notifications: 'orders',
  counter_management: 'orders',
  returns_refunds: 'returns_refunds',
  products: 'catalogue',
  categories_master: 'catalogue',
  service_categories_master: 'catalogue',
  sku_bundles_suggestions: 'catalogue',
  categories_mgmt: 'catalogue',
  ai_assistant: 'catalogue',
  approvals_queue: 'catalogue',
  volumetric_calc: 'catalogue',
  inventory: 'inventory',
  stock_transfers: 'inventory',
  barcodes: 'inventory',
  wms_coco: 'warehouse_wms',
  supply_chain: 'warehouse_wms',
  express_delivery: 'dispatch',
  delivery: 'outlets',
  outlets: 'outlets',
  my_store: 'outlets',
  franchise: 'outlets',
  ownership_models: 'outlets',
  payouts: 'finance',
  gst_taxation: 'gst_taxation',
  maha_sale_campaigns: 'marketing_studio',
  promotional_pages: 'marketing_studio',
  bulk_discounts: 'marketing_studio',
  coupons_referrals: 'marketing_studio',
  campaigns: 'marketing_studio',
  studio_live_chat: 'marketing_studio',
  chatbot_ai: 'marketing_studio',
  seo_marketing: 'marketing_studio',
  homepage_builder: 'marketing_studio',
  marketing_staff: 'marketing_studio',
  service_store_hub: 'service_store',
  store_logins: 'users_governance',
  hr_onboarding_transfers: 'hr_staff',
  authenticator_qr: 'users_governance',
  rbac_security: 'rbac_security',
  fraud_shield: 'fraud_risk',
  payment_gateways: 'system_settings',
  branding: 'system_settings',
  pwa_twa_app: 'system_settings',
  backup_restore: 'system_settings',
  legal_compliance: 'legal_compliance',
  whatsapp_crm: 'whatsapp_crm',
  business_expansion: 'business_expansion',
  influencer_affiliate: 'influencer_affiliate',
  domain_routing: 'system_settings',
  settings: 'system_settings',
};

/**
 * Deterministic lightweight FNV-1a integrity hash for tamper-evident client/server audit log entries.
 */
export function computeAuditIntegrityHash(payload: string, prevHash = 'GENESIS'): string {
  let h1 = 0x811c9dc5;
  const input = `${prevHash}|${payload}`;
  for (let i = 0; i < input.length; i++) {
    h1 ^= input.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193);
  }
  return `AUD-${(h1 >>> 0).toString(16).padStart(8, '0').toUpperCase()}`;
}

/**
 * Returns active, non-expired, non-revoked temporary grants for a subject.
 */
export function getActiveTemporaryGrants(
  grants: RbacTemporaryGrant[] | undefined,
  nowMs: number = Date.now()
): RbacTemporaryGrant[] {
  if (!Array.isArray(grants) || grants.length === 0) return [];
  return grants.filter((g) => {
    if (g.revokedAt) return false;
    const expMs = Date.parse(g.expiresAt);
    return Number.isFinite(expMs) && expMs > nowMs;
  });
}

/**
 * Resolves all active RbacRoleDefinitions currently held by a subject (primary + additionalRoles).
 * Deactivated roles are automatically ignored!
 */
export function resolveEffectiveRoles(
  subject: RbacSubject,
  rolesRegistry: RbacRoleDefinition[]
): RbacRoleDefinition[] {
  const roleIds = new Set<string>();
  if (subject.role) roleIds.add(subject.role);
  if (Array.isArray(subject.additionalRoles)) {
    for (const r of subject.additionalRoles) {
      if (r && typeof r === 'string') roleIds.add(r);
    }
  }
  return rolesRegistry.filter((r) => roleIds.has(r.id) && r.isActive);
}

/**
 * Centralized DENY-BY-DEFAULT RBAC + Department + Resource Scope evaluator.
 * If permission is not explicitly granted by an active role or active temporary grant, access is DENIED.
 */
export function evaluateAccess(
  subject: RbacSubject | null | undefined,
  module: RbacModuleId,
  action: PermissionAction,
  rolesRegistry: RbacRoleDefinition[] = DEFAULT_RBAC_ROLES,
  resourceScope?: RbacResourceScope,
  nowMs: number = Date.now()
): RbacDecision {
  if (!subject || !subject.isAuthenticated) {
    return {
      allowed: false,
      reason: 'Authentication required. Unauthenticated access is denied by default.',
      matchedBy: 'denied',
      module,
      action,
    };
  }

  // Enforce active standing & mandatory Super Admin approval gate
  if (subject.isActive === false || (subject.accountStatus && subject.accountStatus !== 'active')) {
    return {
      allowed: false,
      reason: `Account is currently "${subject.accountStatus || 'inactive'}" and cannot perform "${module}.${action}".`,
      matchedBy: 'denied',
      module,
      action,
    };
  }

  if (
    subject.role !== 'customer' &&
    subject.role !== 'super_admin' &&
    subject.adminApprovalStatus &&
    subject.adminApprovalStatus !== 'approved'
  ) {
    return {
      allowed: false,
      reason: 'Account is pending Super Admin approval and locked by default.',
      matchedBy: 'denied',
      module,
      action,
    };
  }

  const effectiveRoles = resolveEffectiveRoles(subject, rolesRegistry);
  if (effectiveRoles.length === 0) {
    return {
      allowed: false,
      reason: `Role "${subject.role}" is inactive or unrecognized. Access denied by default.`,
      matchedBy: 'denied',
      module,
      action,
    };
  }

  // Super Admin bypasses department/branch scoping unless role itself was modified
  const superAdminRole = effectiveRoles.find((r) => r.id === 'super_admin');
  if (superAdminRole) {
    const saActions = superAdminRole.permissions[module] || [];
    if (saActions.includes(action)) {
      return {
        allowed: true,
        reason: 'Authorized via active Super Admin role.',
        matchedBy: 'super_admin',
        matchedRoleId: 'super_admin',
        module,
        action,
      };
    }
  }

  // Resource-level isolation checks (branch, warehouse, rider ownership, seller ownership)
  if (resourceScope) {
    // 1. Outlet / Branch restriction
    if (resourceScope.outletId) {
      const allowedOutlets =
        subject.allowedOutletIds && subject.allowedOutletIds.length > 0
          ? subject.allowedOutletIds
          : subject.outletId || subject.storeId
          ? [subject.outletId || subject.storeId || '']
          : [];
      const isBranchScopedRole = [
        'store_manager',
        'store_supervisor',
        'store_packer',
        'store_counter_staff',
        'outlet_owner',
        'pos_user',
      ].includes(subject.role);
      if (isBranchScopedRole && allowedOutlets.length > 0 && !allowedOutlets.includes(resourceScope.outletId)) {
        return {
          allowed: false,
          reason: `Branch isolation violation: user is restricted to outlet(s) [${allowedOutlets.join(', ')}] and cannot access "${resourceScope.outletId}".`,
          matchedBy: 'denied',
          module,
          action,
        };
      }
      if (subject.allowedOutletIds && subject.allowedOutletIds.length > 0 && !subject.allowedOutletIds.includes(resourceScope.outletId)) {
        return {
          allowed: false,
          reason: `Location scope violation: outlet "${resourceScope.outletId}" is outside user's assigned branches.`,
          matchedBy: 'denied',
          module,
          action,
        };
      }
    }

    // 2. Warehouse scope restriction
    if (
      resourceScope.warehouseId &&
      subject.allowedWarehouseIds &&
      subject.allowedWarehouseIds.length > 0 &&
      !subject.allowedWarehouseIds.includes(resourceScope.warehouseId)
    ) {
      return {
        allowed: false,
        reason: `Warehouse scope violation: warehouse "${resourceScope.warehouseId}" is not assigned to this user.`,
        matchedBy: 'denied',
        module,
        action,
      };
    }

    // 3. Rider cross-account COD/delivery isolation
    if (
      resourceScope.ownerRiderId &&
      ['delivery_staff', 'relay_rider', 'final_delivery_rider'].includes(subject.role)
    ) {
      if (!subject.linkedRiderId || subject.linkedRiderId !== resourceScope.ownerRiderId) {
        return {
          allowed: false,
          reason: 'Rider isolation violation: delivery partners cannot view or deposit another rider’s COD cash or orders.',
          matchedBy: 'denied',
          module,
          action,
        };
      }
    }

    // 4. Seller / Vendor cross-tenant isolation
    if (
      resourceScope.ownerSellerId &&
      ['vendor', 'supplier', 'b2b_dealer_admin', 'b2b_dealer_user', 'outlet_owner', 'store_manager'].includes(subject.role) &&
      subject.id !== resourceScope.ownerSellerId
    ) {
      return {
        allowed: false,
        reason: 'Seller isolation violation: vendors and sellers cannot access another seller’s private records.',
        matchedBy: 'denied',
        module,
        action,
      };
    }
  }

  // Department restriction check (explicitly assigned user allowedDepartments restricts role permissions)
  const moduleDef = RBAC_MODULES.find((m) => m.id === module);
  const activeTempGrants = getActiveTemporaryGrants(subject.temporaryGrants, nowMs);

  // Check active temporary grants first (can explicitly grant temporary cross-department access)
  for (const grant of activeTempGrants) {
    if (grant.module === module && grant.actions.includes(action)) {
      return {
        allowed: true,
        reason: `Authorized via active temporary permission grant (${grant.id}) expiring ${grant.expiresAt}.`,
        matchedBy: 'temporary_grant',
        matchedGrantId: grant.id,
        module,
        action,
      };
    }
  }

  // Enforce explicit user department allowlist if configured by Admin
  if (
    subject.allowedDepartments &&
    subject.allowedDepartments.length > 0 &&
    moduleDef &&
    !subject.allowedDepartments.includes(moduleDef.department)
  ) {
    return {
      allowed: false,
      reason: `Department isolation: user is restricted to [${subject.allowedDepartments.join(', ')}] and cannot access "${moduleDef.department}" module "${module}".`,
      matchedBy: 'denied',
      module,
      action,
    };
  }

  // Check assigned active roles (primary + additionalRoles)
  for (const roleDef of effectiveRoles) {
    const grantedActions = roleDef.permissions[module];
    if (Array.isArray(grantedActions) && grantedActions.includes(action)) {
      return {
        allowed: true,
        reason: `Authorized via role "${roleDef.name}" (${module}.${action}).`,
        matchedBy: 'role_permission',
        matchedRoleId: roleDef.id,
        module,
        action,
      };
    }
  }

  return {
    allowed: false,
    reason: `Access denied (deny-by-default): role "${subject.role}" lacks "${action}" permission on "${module}".`,
    matchedBy: 'denied',
    module,
    action,
  };
}

/**
 * Evaluates direct URL portal parameters (`?portal=...` or `?tab=...`) against the subject's permissions.
 */
export function evaluatePortalRouteAccess(
  subject: RbacSubject | null | undefined,
  portalParam: string,
  rolesRegistry: RbacRoleDefinition[] = DEFAULT_RBAC_ROLES
): { allowed: boolean; requiredModule: RbacModuleId; reason: string } {
  const normalized = portalParam.trim().toLowerCase();
  const portalToModule: Record<string, RbacModuleId> = {
    admin: 'admin_overview',
    finance: 'finance',
    dispatch: 'dispatch',
    wms: 'warehouse_wms',
    warehouse: 'warehouse_wms',
    pos: 'pos',
    rider: 'rider_portal',
    delivery: 'rider_portal',
    vendor: 'vendor_portal',
    supplier: 'vendor_portal',
    studio: 'marketing_studio',
    marketing: 'marketing_studio',
    catalogue: 'catalogue',
    service: 'service_store',
    hr: 'hr_staff',
    security: 'rbac_security',
    rbac: 'rbac_security',
    settings: 'system_settings',
  };

  const requiredModule = portalToModule[normalized] || ADMIN_TAB_TO_MODULE[normalized] || 'admin_overview';
  const decision = evaluateAccess(subject, requiredModule, 'view', rolesRegistry);
  return {
    allowed: decision.allowed,
    requiredModule,
    reason: decision.reason,
  };
}

/**
 * Deterministic Security Health Report computed strictly from live users, roles, grants & audit logs.
 */
export function computeSecurityHealthReport(params: {
  accounts: Array<{
    id: string;
    name: string;
    email: string;
    role: string;
    additionalRoles?: string[];
    isActive?: boolean;
    accountStatus?: string;
    adminApprovalStatus?: string;
    temporaryGrants?: RbacTemporaryGrant[];
  }>;
  roles: RbacRoleDefinition[];
  auditLogs: RbacAuditLogEntry[];
  nowMs?: number;
}): RbacSecurityHealthReport {
  const nowMs = params.nowMs ?? Date.now();
  const { accounts, roles, auditLogs } = params;

  const activeUsers = accounts.filter(
    (a) => a.isActive !== false && (!a.accountStatus || a.accountStatus === 'active')
  ).length;
  const inactiveUsers = accounts.length - activeUsers;
  const pendingApprovalUsers = accounts.filter(
    (a) => a.adminApprovalStatus === 'pending_admin_approval'
  ).length;

  const activeRoles = roles.filter((r) => r.isActive).length;
  const deprecatedRoles = roles.filter((r) => r.isDeprecated).length;

  let totalPermissionsGranted = 0;
  for (const role of roles) {
    for (const actions of Object.values(role.permissions)) {
      if (Array.isArray(actions)) totalPermissionsGranted += actions.length;
    }
  }

  const excessivePrivilegeUsers: RbacSecurityHealthReport['excessivePrivilegeUsers'] = [];
  const conflicts: RbacPermissionConflict[] = [];

  // Check active Super Admin count (must always have >= 1)
  const activeSuperAdmins = accounts.filter(
    (a) => a.role === 'super_admin' && a.isActive !== false
  );
  if (activeSuperAdmins.length === 0) {
    conflicts.push({
      id: 'conf-no-super-admin',
      severity: 'high',
      classification: 'CORRECT',
      title: 'No Active Super Admin Account',
      detail: 'At least one active Super Admin account must exist to prevent governance lockout.',
      affectedTarget: 'super_admin',
    });
  }

  // Inspect each non-super_admin role for dangerous department cross-over conflicts
  for (const role of roles) {
    if (role.id === 'super_admin' || !role.isActive) continue;

    if (
      (role.department === 'finance' && (role.permissions.warehouse_wms?.length || 0) > 0) ||
      (role.department === 'warehouse' && (role.permissions.finance?.length || 0) > 0)
    ) {
      conflicts.push({
        id: `conf-dept-cross-${role.id}`,
        severity: 'high',
        classification: 'ISOLATE',
        title: `Cross-Department Separation Conflict on "${role.name}"`,
        detail: 'Finance and Warehouse modules must stay isolated unless granted via time-bound temporary permission.',
        affectedTarget: role.id,
      });
    }

    if (
      role.department === 'dispatch' &&
      (role.permissions.finance?.some((a) => ['create', 'edit', 'delete', 'approve'].includes(a)) || false)
    ) {
      conflicts.push({
        id: `conf-dispatch-fin-${role.id}`,
        severity: 'high',
        classification: 'ISOLATE',
        title: `Dispatch Role "${role.name}" Has Finance Mutation Rights`,
        detail: 'Dispatch users must not modify or approve finance records.',
        affectedTarget: role.id,
      });
    }

    if (
      role.department === 'delivery' &&
      (role.permissions.finance?.includes('approve') || role.permissions.system_settings?.length)
    ) {
      conflicts.push({
        id: `conf-rider-esc-${role.id}`,
        severity: 'high',
        classification: 'CORRECT',
        title: `Delivery Partner Role "${role.name}" Has Elevated Permissions`,
        detail: 'Riders must be restricted exclusively to their own Delivery Portal & COD deposits.',
        affectedTarget: role.id,
      });
    }

    if (
      role.department === 'hr' &&
      (role.permissions.finance?.length || 0) > 0
    ) {
      conflicts.push({
        id: `conf-hr-fin-${role.id}`,
        severity: 'medium',
        classification: 'ISOLATE',
        title: `HR Role "${role.name}" Has Finance Access`,
        detail: 'HR roles should not access financial administration without an explicit temporary grant.',
        affectedTarget: role.id,
      });
    }

    if (
      role.id !== 'super_admin' &&
      (role.permissions.system_settings?.includes('configure') ||
        role.permissions.rbac_security?.includes('manage'))
    ) {
      conflicts.push({
        id: `conf-non-admin-cfg-${role.id}`,
        severity: 'high',
        classification: 'CORRECT',
        title: `Non-Admin Role "${role.name}" Can Modify System/RBAC Configuration`,
        detail: 'System configuration and RBAC management must remain restricted to Super Admin.',
        affectedTarget: role.id,
      });
    }
  }

  // Inspect accounts for excessive privileges, deprecated roles, or stale expired grants
  for (const acc of accounts) {
    if (acc.role === 'super_admin') continue;
    const subjectRoles = roles.filter(
      (r) => (r.id === acc.role || acc.additionalRoles?.includes(r.id)) && r.isActive
    );
    const modSet = new Set<RbacModuleId>();
    let hasCriticalConfig = false;
    for (const r of subjectRoles) {
      for (const [m, acts] of Object.entries(r.permissions)) {
        if (Array.isArray(acts) && acts.length > 0) {
          modSet.add(m as RbacModuleId);
          if ((m === 'system_settings' && acts.includes('configure')) || (m === 'rbac_security' && acts.includes('manage'))) {
            hasCriticalConfig = true;
          }
        }
      }
    }
    const activeGrants = getActiveTemporaryGrants(acc.temporaryGrants, nowMs);
    for (const g of activeGrants) {
      modSet.add(g.module);
    }

    if (hasCriticalConfig || modSet.size >= 11) {
      excessivePrivilegeUsers.push({
        userId: acc.id,
        name: acc.name,
        email: acc.email,
        role: acc.role,
        reason: hasCriticalConfig
          ? 'Holds system configuration or RBAC management privileges outside Super Admin'
          : `Holds access across ${modSet.size} modules (review least-privilege scope)`,
        moduleCount: modSet.size,
      });
    }

    const assignedDeprecated = subjectRoles.find((r) => r.isDeprecated);
    if (assignedDeprecated) {
      conflicts.push({
        id: `conf-dep-${acc.id}`,
        severity: 'low',
        classification: 'REMOVE',
        title: `Account "${acc.name}" Uses Deprecated Role Alias (${assignedDeprecated.id})`,
        detail: `Migrate account to canonical role "${assignedDeprecated.canonicalRoleId || 'catalogue_manager'}" when convenient.`,
        affectedTarget: acc.email,
      });
    }

    const expiredUnrevoked = (acc.temporaryGrants || []).filter(
      (g) => !g.revokedAt && Date.parse(g.expiresAt) <= nowMs
    );
    if (expiredUnrevoked.length > 0) {
      conflicts.push({
        id: `conf-exp-grant-${acc.id}`,
        severity: 'low',
        classification: 'CORRECT',
        title: `${expiredUnrevoked.length} Expired Temporary Grant(s) on ${acc.name}`,
        detail: 'Expired grants are automatically blocked by the RBAC evaluator; archive or revoke to keep records clean.',
        affectedTarget: acc.email,
      });
    }
  }

  const unprotectedModules = RBAC_MODULES.filter((m) => !m.rlsProtected || !m.apiProtected).map((m) => m.id);
  const rlsCount = RBAC_MODULES.filter((m) => m.rlsProtected).length;
  const apiCount = RBAC_MODULES.filter((m) => m.apiProtected).length;
  const rlsPolicyCoveragePct = Math.round((rlsCount / RBAC_MODULES.length) * 100);
  const apiPolicyCoveragePct = Math.round((apiCount / RBAC_MODULES.length) * 100);

  const oneDayAgo = nowMs - 24 * 60 * 60 * 1000;
  const totalUnauthorizedAttempts = auditLogs.filter(
    (l) => l.status === 'denied' || l.eventType === 'unauthorized_access' || l.eventType === 'auth_denied'
  ).length;
  const unauthorizedAttempts24h = auditLogs.filter(
    (l) =>
      (l.status === 'denied' || l.eventType === 'unauthorized_access' || l.eventType === 'auth_denied') &&
      Date.parse(l.timestamp) >= oneDayAgo
  ).length;

  // Compute deterministic Security Health Score (starts at 100, deducts strictly for real detected issues)
  let score = 100;
  const highConflicts = conflicts.filter((c) => c.severity === 'high').length;
  const medConflicts = conflicts.filter((c) => c.severity === 'medium').length;
  const lowConflicts = conflicts.filter((c) => c.severity === 'low').length;

  score -= highConflicts * 15;
  score -= medConflicts * 8;
  score -= Math.min(lowConflicts * 2, 10);
  score -= excessivePrivilegeUsers.length * 8;
  score -= unprotectedModules.length * 10;
  score -= Math.min(Math.floor(unauthorizedAttempts24h / 5) * 2, 10);
  score = Math.max(0, Math.min(100, score));

  const grade: RbacSecurityHealthReport['grade'] =
    score >= 90 ? 'A' : score >= 80 ? 'B' : score >= 70 ? 'C' : score >= 55 ? 'D' : 'F';

  return {
    healthScore: score,
    grade,
    totalUsers: accounts.length,
    activeUsers,
    inactiveUsers,
    pendingApprovalUsers,
    totalRoles: roles.length,
    activeRoles,
    deprecatedRoles,
    totalPermissionsGranted,
    excessivePrivilegeUsers,
    unauthorizedAttempts24h,
    totalUnauthorizedAttempts,
    unprotectedModules,
    rlsPolicyCoveragePct,
    apiPolicyCoveragePct,
    conflicts,
    computedAt: new Date(nowMs).toISOString(),
  };
}
