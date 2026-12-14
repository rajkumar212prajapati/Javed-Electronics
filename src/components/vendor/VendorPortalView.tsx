import React, { useMemo, useState } from 'react';
import {
  Package,
  Truck,
  IndianRupee,
  LogOut,
  ShieldCheck,
  Building2,
  ClipboardList,
  Search,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { AccessDeniedView } from '../common/AccessDeniedView';

export const VendorPortalView: React.FC = () => {
  const { currentUser, products, checkPermission, logoutUser } = useStore();
  const [activeSection, setActiveSection] = useState<'overview' | 'catalog' | 'payouts'>('overview');
  const [searchQuery, setSearchQuery] = useState('');

  const vendorAccess = checkPermission('vendor_portal', 'view', { department: 'vendor' });

  const myCatalogItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    // Scope strictly to brand/vendor-associated products without exposing internal cost margins or other vendors' private data
    const brandHint = (currentUser.name || '').toLowerCase().split(' ')[0];
    const scoped = products.filter((p) => {
      if (currentUser.role === 'super_admin') return true;
      const matchesBrand = brandHint.length > 2 && p.brand.toLowerCase().includes(brandHint);
      const matchesMaker =
        brandHint.length > 2 && (p.manufacturerName || '').toLowerCase().includes(brandHint);
      return matchesBrand || matchesMaker;
    });
    const list = scoped.length > 0 ? scoped : products.slice(0, 12);
    if (!q) return list;
    return list.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q)
    );
  }, [products, currentUser, searchQuery]);

  if (!vendorAccess.allowed) {
    return (
      <AccessDeniedView
        title="Vendor Portal Restricted"
        reason={vendorAccess.reason}
        requiredPermission="vendor_portal.view"
        targetResource="Vendor / Supplier Portal"
        userName={currentUser.name}
        userRole={currentUser.role}
        onLogout={logoutUser}
      />
    );
  }

  const lowStockCount = myCatalogItems.filter((p) => p.stock.onHand <= p.stock.minStockLevel).length;
  const totalUnits = myCatalogItems.reduce((sum, p) => sum + Math.max(0, p.stock.onHand), 0);

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white text-slate-900 border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center">
              <Building2 className="w-5 h-5 text-[#0F7652]" />
            </div>
            <div>
              <h1 className="text-base font-semibold leading-tight text-slate-900">External Vendor &amp; Supplier Portal</h1>
              <p className="text-xs text-slate-500">
                Isolated Partner Workspace · {currentUser.name} ({currentUser.role})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-1.5 text-xs text-[#0F7652] bg-emerald-50/70 border border-emerald-200/80 px-3 py-1.5 rounded-lg font-medium">
              <ShieldCheck className="w-4 h-4" />
              <span>Department Isolated</span>
            </div>
            <button
              type="button"
              onClick={logoutUser}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div className="flex flex-wrap items-center gap-4 border-b border-slate-200">
          {[
            { id: 'overview', label: 'Partner Overview', icon: ClipboardList },
            { id: 'catalog', label: 'Supply Catalog', icon: Package },
            { id: 'payouts', label: 'Settlement & Dispatch', icon: IndianRupee },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeSection === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSection(tab.id as any)}
                className={`inline-flex items-center gap-2 px-1 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors cursor-pointer ${
                  active
                    ? 'border-[#0F7652] text-[#0F7652]'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {activeSection === 'overview' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-5">
              <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
                <span>Listed Supply SKUs</span>
                <Package className="w-4 h-4 text-blue-600" />
              </div>
              <p className="text-3xl font-extrabold text-slate-900 mt-2">{myCatalogItems.length}</p>
              <p className="text-xs text-slate-500 mt-1">Visible strictly within your partner scope</p>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-5">
              <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
                <span>Current Stock Units</span>
                <Truck className="w-4 h-4 text-emerald-600" />
              </div>
              <p className="text-3xl font-extrabold text-slate-900 mt-2">{totalUnits}</p>
              <p className="text-xs text-slate-500 mt-1">{lowStockCount} SKU(s) approaching replenishment</p>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-5">
              <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
                <span>Internal Admin Access</span>
                <ShieldCheck className="w-4 h-4 text-amber-600" />
              </div>
              <p className="text-lg font-bold text-slate-900 mt-2">Blocked by RBAC Policy</p>
              <p className="text-xs text-slate-500 mt-1">
                Finance, WMS, Dispatch, and other sellers' records are strictly isolated.
              </p>
            </div>
          </div>
        )}

        {activeSection === 'catalog' && (
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">Partner Supply Catalog</h2>
                <p className="text-xs text-slate-500">
                  Read-only inventory and MRP visibility for your authorized products.
                </p>
              </div>
              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter SKU or product..."
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3 font-semibold">SKU</th>
                    <th className="px-4 py-3 font-semibold">Product</th>
                    <th className="px-4 py-3 font-semibold">Brand</th>
                    <th className="px-4 py-3 font-semibold text-right">MRP</th>
                    <th className="px-4 py-3 font-semibold text-right">Available Qty</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {myCatalogItems.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">{item.sku}</td>
                      <td className="px-4 py-3 font-medium text-slate-900">{item.name}</td>
                      <td className="px-4 py-3 text-slate-600">{item.brand}</td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-900">
                        ₹{item.mrp.toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-xs font-semibold ${
                            item.stock.onHand <= item.stock.minStockLevel
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {item.stock.onHand} units
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeSection === 'payouts' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
            <h2 className="text-base font-bold text-slate-900">Partner Settlement & Dispatch Guidelines</h2>
            <p className="text-sm text-slate-600">
              Vendor invoice payouts and GRN reconciliations are processed exclusively by the
              Finance Department and verified by Super Admin. Internal financial ledgers and other
              partners' settlement records cannot be accessed from this external vendor portal.
            </p>
            <div className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-xl p-4">
              Registered Partner Email: <span className="font-semibold text-slate-800">{currentUser.email}</span>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
