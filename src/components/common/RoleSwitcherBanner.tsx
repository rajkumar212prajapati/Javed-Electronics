import React from 'react';
import { useStore } from '../../context/StoreContext';
import { Role } from '../../types';
import { ShieldCheck, Store, Bike, User, ArrowRightLeft, Scan, Boxes, Flame, Wrench, Truck, Landmark, Megaphone, UserCheck } from 'lucide-react';

export const RoleSwitcherBanner: React.FC = () => {
  const { currentRole, setCurrentRole, isAuthenticated, currentUser, setActiveModal, activeOutlet } = useStore();

  // Strictly show multi-role preview switcher only for Super Admin accounts.
  // Store Managers and Riders only see their own dedicated portals.
  if (!isAuthenticated || currentUser.role !== 'super_admin') {
    return null;
  }

  const roles: {
    role: Role;
    label: string;
    shortLabel: string;
    icon: React.ReactNode;
    desc: string;
    badgeColor: string;
  }[] = [
    {
      role: 'customer',
      label: 'Customer Storefront',
      shortLabel: 'Customer',
      icon: <User className="w-3.5 h-3.5 shrink-0" />,
      desc: 'Browse, Cart, Dynamic QR & WhatsApp Checkout',
      badgeColor: 'bg-blue-600 text-white shadow-xs',
    },
    {
      role: 'store_manager',
      label: 'Store Manager',
      shortLabel: 'Manager',
      icon: <Store className="w-3.5 h-3.5 shrink-0" />,
      desc: 'Process Orders, Packing, Stock Adjustments',
      badgeColor: 'bg-emerald-600 text-white shadow-xs',
    },
    {
      role: 'super_admin',
      label: 'Super Admin',
      shortLabel: 'Admin',
      icon: <ShieldCheck className="w-3.5 h-3.5 shrink-0" />,
      desc: 'Financials, Margins, Valuation, Settings',
      badgeColor: 'bg-indigo-600 text-white shadow-xs ring-1 ring-white/30',
    },
    {
      role: 'marketing_manager',
      label: 'StudioOS',
      shortLabel: 'StudioOS',
      icon: <Flame className="w-3.5 h-3.5 shrink-0" />,
      desc: 'StudioOS: MahaSale, Campaigns, SEO, Branding, Bulk Discounts, Coupons & Customer Executive Chat',
      badgeColor: 'bg-rose-600 text-white shadow-xs',
    },
    {
      role: 'category_manager',
      label: 'Catalogue Manager',
      shortLabel: 'Catalogue',
      icon: <Boxes className="w-3.5 h-3.5 shrink-0" />,
      desc: 'Create & Edit Products, Approve/Reject Store Submissions (No Inventory Adjust)',
      badgeColor: 'bg-purple-600 text-white shadow-xs',
    },
    {
      role: 'mother_hub_admin',
      label: 'HubOS Admin',
      shortLabel: 'HubOS',
      icon: <Boxes className="w-3.5 h-3.5 shrink-0" />,
      desc: 'Central HubOS Logistics, FBA Inbound & Auto GRN, Pallet Racks & Dispatch',
      badgeColor: 'bg-amber-600 text-white shadow-xs',
    },
    {
      role: 'b2b_dealer_admin',
      label: 'B2B Dealer Admin',
      shortLabel: 'B2B Dealer',
      icon: <Boxes className="w-3.5 h-3.5 shrink-0" />,
      desc: 'Direct Brand Procurement, Purchase Orders & Settlements',
      badgeColor: 'bg-violet-600 text-white shadow-xs',
    },
    {
      role: 'dispatch_manager',
      label: 'Dispatch Mgmt',
      shortLabel: 'Dispatch',
      icon: <Truck className="w-3.5 h-3.5 shrink-0" />,
      desc: 'Dedicated Dispatch Management Dashboard: Order Dispatch, Rider Fleet & RTO Desk',
      badgeColor: 'bg-sky-600 text-white shadow-xs',
    },
    {
      role: 'finance_admin',
      label: 'Finance Desk',
      shortLabel: 'Finance',
      icon: <Landmark className="w-3.5 h-3.5 shrink-0" />,
      desc: 'Dedicated Finance Dashboard: Live Dynamic QR COD Popups, Reconciliation, Payouts & GST',
      badgeColor: 'bg-emerald-700 text-white shadow-xs',
    },
    {
      role: 'delivery_staff',
      label: 'Delivery Partner',
      shortLabel: 'Rider',
      icon: <Bike className="w-3.5 h-3.5 shrink-0" />,
      desc: 'Assigned Orders, COD Collection & Proof',
      badgeColor: 'bg-teal-600 text-white shadow-xs',
    },
    {
      role: 'service_provider',
      label: 'Service Provider',
      shortLabel: 'Service',
      icon: <Wrench className="w-3.5 h-3.5 shrink-0" />,
      desc: 'List Services, Manage Service Requests, Quotations & Service-Man Staff',
      badgeColor: 'bg-sky-600 text-white shadow-xs',
    },
    {
      role: 'service_man',
      label: 'Service-Man',
      shortLabel: 'Srv-Man',
      icon: <Wrench className="w-3.5 h-3.5 shrink-0" />,
      desc: 'Field Technician Portal: Accept Jobs, Call Customer, Quote, Service & Collect Payment',
      badgeColor: 'bg-cyan-600 text-white shadow-xs',
    },
    {
      role: 'influencer_manager',
      label: 'Affiliate Mgr',
      shortLabel: 'Aff Mgr',
      icon: <UserCheck className="w-3.5 h-3.5 shrink-0" />,
      desc: 'Influencer Manager Portal: Manage Influencers, Commissions, Campaigns, Fraud & Payout Approvals',
      badgeColor: 'bg-emerald-700 text-white shadow-xs',
    },
    {
      role: 'influencer',
      label: 'Influencer',
      shortLabel: 'Influencer',
      icon: <Megaphone className="w-3.5 h-3.5 shrink-0" />,
      desc: 'Influencer Partner Dashboard: Referral Links, Clicks, Conversions, Wallet & Withdrawals',
      badgeColor: 'bg-teal-700 text-white shadow-xs',
    },
  ];

  return (
    <aside aria-label="Role preview switcher" className="bg-[#0A110E] text-[#B8C5BF] text-xs border-b border-white/[0.08] no-print w-full max-w-full overflow-hidden box-border">
      <div className="w-full px-3 sm:px-5 py-1.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 min-w-0 box-border">
        <div className="flex items-center gap-1.5 shrink-0 text-[#7D928A]">
          <ArrowRightLeft className="w-3.5 h-3.5 shrink-0" />
          <span className="font-medium text-[11px] whitespace-nowrap">
            Portal preview
          </span>
        </div>

        {/* Clean restrained role tabs without rainbow highlights */}
        <div className="w-full sm:w-auto flex items-center gap-1 overflow-x-auto scrollbar-none pb-0.5 sm:pb-0 min-w-0 max-w-full">
          {roles.map((r) => {
            const isActive = currentRole === r.role;
            return (
              <button
                key={r.role}
                type="button"
                onClick={() => setCurrentRole(r.role)}
                title={r.desc}
                className={`shrink-0 flex items-center justify-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-[#16362B] text-white'
                    : 'text-[#8FA39B] hover:bg-white/[0.05] hover:text-white'
                }`}
              >
                {r.icon}
                <span className="sm:hidden">{r.shortLabel}</span>
                <span className="hidden sm:inline">{r.label}</span>
              </button>
            );
          })}

          {/* Quick POS & FullfilmentOS triggers in matching subtle style */}
          {(currentRole === 'super_admin' || currentRole === 'store_manager') && (
            <>
              <span className="h-3.5 w-px bg-white/[0.1] mx-1 shrink-0" />
              <button
                type="button"
                onClick={() => setActiveModal('pos_terminal')}
                className="shrink-0 flex items-center justify-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium text-[#B8C5BF] hover:bg-white/[0.06] hover:text-white border border-white/[0.1] transition-colors cursor-pointer whitespace-nowrap"
                title="Open Store POS Counter Terminal"
              >
                <Scan className="w-3.5 h-3.5" />
                <span>POS</span>
              </button>

              {(currentRole === 'super_admin' || activeOutlet?.ownershipModel === 'COCO') && (
                <button
                  type="button"
                  onClick={() => setActiveModal('wms_station')}
                  className="shrink-0 flex items-center justify-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium text-[#B8C5BF] hover:bg-white/[0.06] hover:text-white border border-white/[0.1] transition-colors cursor-pointer whitespace-nowrap"
                  title="Open FullfilmentOS"
                >
                  <Boxes className="w-3.5 h-3.5" />
                  <span>FullfilmentOS</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </aside>
  );
};
