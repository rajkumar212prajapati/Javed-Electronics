import React, { useEffect, useState } from 'react';
import {
  Truck,
  ShieldCheck,
  RotateCcw,
  CreditCard,
  Phone,
  Mail,
  Clock,
  MapPin,
  MessageCircle,
  ArrowUp,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { getWhatsAppClickToChatUrl } from '../../utils/whatsapp';
import { fetchPublicComplianceProfile } from '../../services/complianceService';
import { getVisibleSortedCategories } from '../../services/categoryCatalogService';
import type { BusinessComplianceProfile } from '../../types/compliance';

export const Footer: React.FC = () => {
  const {
    settings,
    categories,
    setSelectedCategory,
    setSelectedSubCategory,
    setFullScreenCategory,
    openPolicyModal,
    setActiveModal,
    brandingSettings,
    isAuthenticated,
    currentRole,
    isOperationalView,
    setIsPartnerPortalOpen,
  } = useStore();
  const [complianceProfile, setComplianceProfile] = useState<BusinessComplianceProfile | null>(null);
  const [logoLoadFailed, setLogoLoadFailed] = useState(false);

  useEffect(() => {
    setLogoLoadFailed(false);
  }, [brandingSettings.logoUrl]);

  useEffect(() => {
    let active = true;
    void fetchPublicComplianceProfile()
      .then((profile) => {
        if (active) setComplianceProfile(profile);
      })
      .catch(() => {
        // Fallback cleanly to configured store settings
      });
    const onProfileUpdated = (evt: Event) => {
      const detail = (evt as CustomEvent<BusinessComplianceProfile>).detail;
      if (active && detail) {
        setComplianceProfile(detail);
      }
    };
    window.addEventListener('jemart:compliance-profile-updated', onProfileUpdated);
    return () => {
      active = false;
      window.removeEventListener('jemart:compliance-profile-updated', onProfileUpdated);
    };
  }, []);

  if (isOperationalView && isAuthenticated && currentRole !== 'customer') {
    return null;
  }

  const whatsappDirectUrl = getWhatsAppClickToChatUrl(
    brandingSettings.supportWhatsApp || settings.whatsappNumber,
    `Hello ${brandingSettings.brandName}, I need help with an order.`
  );

  const brandInitials =
    brandingSettings.brandName
      .split(' ')
      .filter(Boolean)
      .map((w) => w[0])
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'JE';

  const displayLegalEntity =
    complianceProfile?.legalBusinessName?.trim() || brandingSettings.brandName || 'Javed Electronics';
  const displayAddress =
    complianceProfile?.registeredAddress?.trim() ||
    brandingSettings.businessAddress ||
    `${settings.address}, ${settings.city}, ${settings.state} - ${settings.pincode}`;
  const displaySupportEmail =
    complianceProfile?.supportEmail?.trim() || brandingSettings.supportEmail || settings.email;
  const displaySupportPhone =
    complianceProfile?.supportPhone?.trim() || brandingSettings.supportPhone || settings.phone;
  const displayGstin =
    complianceProfile?.gstin?.trim() || brandingSettings.gstin || settings.gstin;
  const pincodes = settings.serviceablePincodes || [];

  const footerCategories = getVisibleSortedCategories(categories).slice(0, 8);

  const handleOpenCategory = (categoryId: string) => {
    setSelectedCategory(categoryId);
    setSelectedSubCategory('all');
    setFullScreenCategory(categoryId);
  };

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <footer className="mt-14 bg-white text-slate-600 border-t border-slate-200 no-print w-full max-w-full overflow-hidden">
      {/* Everyday Service Promise Strip */}
      <div className="bg-slate-50 border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-700 shrink-0 shadow-xs">
              <Truck className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs sm:text-sm font-semibold text-slate-900">Fast Local Delivery</p>
              <p className="text-[11px] sm:text-xs text-slate-500">Same-day doorstep dispatch</p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-700 shrink-0 shadow-xs">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs sm:text-sm font-semibold text-slate-900">Genuine Products</p>
              <p className="text-[11px] sm:text-xs text-slate-500">Quality checked with GST bill</p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-700 shrink-0 shadow-xs">
              <RotateCcw className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs sm:text-sm font-semibold text-slate-900">Easy Returns</p>
              <p className="text-[11px] sm:text-xs text-slate-500">Hassle-free refund &amp; warranty</p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-700 shrink-0 shadow-xs">
              <CreditCard className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs sm:text-sm font-semibold text-slate-900">Flexible Payments</p>
              <p className="text-[11px] sm:text-xs text-slate-500">UPI, cards &amp; cash on delivery</p>
            </div>
          </div>
        </div>
      </div>

      {/* Main Grocery & All-in-One Footer Grid */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8 lg:gap-10">
        {/* Column 1: Brand & Contact */}
        <div className="lg:col-span-4 space-y-4">
          <div className="flex items-center gap-2.5">
            {brandingSettings.logoUrl && !logoLoadFailed ? (
              <img
                src={brandingSettings.logoUrl}
                alt={brandingSettings.brandName}
                referrerPolicy="no-referrer"
                onError={() => setLogoLoadFailed(true)}
                className="w-9 h-9 object-contain rounded-lg shrink-0 bg-white border border-slate-200 p-0.5 shadow-xs"
              />
            ) : (
              <div className="w-9 h-9 rounded-lg bg-slate-900 text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-xs">
                {brandInitials}
              </div>
            )}
            <div className="min-w-0">
              <span className="text-slate-900 font-bold text-base tracking-tight block truncate">
                {brandingSettings.brandName}
              </span>
              {brandingSettings.tagline && (
                <span className="text-[11px] text-slate-500 block truncate">
                  {brandingSettings.tagline}
                </span>
              )}
            </div>
          </div>

          <div className="space-y-2 text-xs text-slate-600 leading-relaxed">
            <div className="flex items-start gap-2">
              <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
              <span>{displayAddress}</span>
            </div>
            <div className="flex items-center gap-2">
              <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <a
                href={`tel:${displaySupportPhone}`}
                className="hover:text-slate-900 transition-colors font-medium"
              >
                {displaySupportPhone}
              </a>
            </div>
            <div className="flex items-center gap-2">
              <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <a
                href={`mailto:${displaySupportEmail}`}
                className="hover:text-slate-900 transition-colors break-all"
              >
                {displaySupportEmail}
              </a>
            </div>
            <div className="flex items-center gap-2 text-slate-500">
              <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>{brandingSettings.businessHours || 'Mon - Sun: 08:00 AM - 10:00 PM'}</span>
            </div>
          </div>

          <div className="pt-1 text-[11px] text-slate-500 space-y-0.5">
            <div>{displayLegalEntity}</div>
            {displayGstin && (
              <div className="font-mono text-slate-600">GSTIN: {displayGstin}</div>
            )}
          </div>
        </div>

        {/* Column 2: Categories */}
        <div className="lg:col-span-3 space-y-3">
          <h4 className="text-slate-900 font-semibold text-sm">Categories</h4>
          <ul className="space-y-2 text-xs text-slate-600">
            {footerCategories.map((cat) => (
              <li key={cat.id}>
                <button
                  type="button"
                  onClick={() => handleOpenCategory(cat.id)}
                  className="hover:text-slate-900 transition-colors cursor-pointer text-left"
                >
                  {cat.name}
                </button>
              </li>
            ))}
          </ul>
        </div>

        {/* Column 3: Useful Links */}
        <div className="lg:col-span-3 space-y-3">
          <h4 className="text-slate-900 font-semibold text-sm">Useful Links</h4>
          <ul className="grid grid-cols-1 gap-2 text-xs text-slate-600">
            <li>
              <button
                type="button"
                onClick={() => openPolicyModal('about')}
                className="hover:text-slate-900 transition-colors cursor-pointer text-left"
              >
                About Us
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => setActiveModal('help_support')}
                className="hover:text-slate-900 transition-colors cursor-pointer text-left"
              >
                Help &amp; Feedback
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('open-customer-support-chat'))}
                className="hover:text-slate-900 transition-colors cursor-pointer text-left"
              >
                Customer Support Chat
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => openPolicyModal('shipping')}
                className="hover:text-slate-900 transition-colors cursor-pointer text-left"
              >
                Shipping &amp; Delivery
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => openPolicyModal('returns')}
                className="hover:text-slate-900 transition-colors cursor-pointer text-left"
              >
                Returns &amp; Refunds
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => openPolicyModal('warranty')}
                className="hover:text-slate-900 transition-colors cursor-pointer text-left"
              >
                Warranty Policy
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => openPolicyModal('privacy')}
                className="hover:text-slate-900 transition-colors cursor-pointer text-left"
              >
                Privacy Policy
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => openPolicyModal('terms')}
                className="hover:text-slate-900 transition-colors cursor-pointer text-left"
              >
                Terms &amp; Conditions
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => openPolicyModal('cookie')}
                className="hover:text-slate-900 transition-colors cursor-pointer text-left"
              >
                Cookie Policy
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('open-cookie-preferences'))}
                className="hover:text-slate-900 transition-colors cursor-pointer text-left"
              >
                Cookie Preferences
              </button>
            </li>
          </ul>
        </div>

        {/* Column 4: Delivery Coverage & Quick Help */}
        <div className="lg:col-span-2 space-y-5">
          <div className="space-y-2.5">
            <h4 className="text-slate-900 font-semibold text-sm">Delivery Areas</h4>
            <div className="flex flex-wrap gap-1.5">
              {pincodes.slice(0, 8).map((pin) => (
                <span
                  key={pin}
                  className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-[11px] font-mono text-slate-700"
                >
                  {pin}
                </span>
              ))}
              {pincodes.length > 8 && (
                <span className="px-2 py-0.5 text-[11px] text-slate-500">
                  +{pincodes.length - 8} more
                </span>
              )}
            </div>
          </div>

          <div className="space-y-2.5">
            <h4 className="text-slate-900 font-semibold text-sm">Accepted Payments</h4>
            <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold text-slate-700">
              <span className="px-2 py-1 rounded bg-slate-50 border border-slate-200">UPI</span>
              <span className="px-2 py-1 rounded bg-slate-50 border border-slate-200">Cards</span>
              <span className="px-2 py-1 rounded bg-slate-50 border border-slate-200">Net Banking</span>
              <span className="px-2 py-1 rounded bg-slate-50 border border-slate-200">COD</span>
            </div>
          </div>

          <a
            href={whatsappDirectUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold clickable-shadow"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>WhatsApp Help</span>
          </a>
        </div>
      </div>

      {/* Bottom Legal & Utility Bar */}
      <div className="bg-slate-50 border-t border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <div className="text-center sm:text-left">
            © {new Date().getFullYear()} {brandingSettings.brandName}. All rights reserved.
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setIsPartnerPortalOpen(false);
                setActiveModal('operational_login');
              }}
              className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 font-medium cursor-pointer clickable-shadow"
            >
              Staff Login
            </button>

            <button
              type="button"
              onClick={scrollToTop}
              aria-label="Back to top"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 font-medium cursor-pointer clickable-shadow"
            >
              <ArrowUp className="w-3.5 h-3.5" />
              <span>Top</span>
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
};
