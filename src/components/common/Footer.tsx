import React, { useEffect, useState } from 'react';
import { useStore } from '../../context/StoreContext';
import { getWhatsAppClickToChatUrl } from '../../utils/whatsapp';
import { fetchPublicComplianceProfile } from '../../services/complianceService';
import type { BusinessComplianceProfile } from '../../types/compliance';

export const Footer: React.FC = () => {
  const {
    settings,
    openPolicyModal,
    setActiveModal,
    brandingSettings,
    isAuthenticated,
    currentRole,
    isOperationalView,
    setIsPartnerPortalOpen,
  } = useStore();
  const [complianceProfile, setComplianceProfile] = useState<BusinessComplianceProfile | null>(null);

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
    `Hello ${brandingSettings.brandName}, I need assistance with an order or product inquiry.`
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

  return (
    <footer className="bg-slate-50 text-slate-600 text-sm mt-12 border-t border-slate-200 no-print w-full max-w-full overflow-hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
        {/* Brand */}
        <div className="space-y-3">
          <div className="flex items-center gap-2.5">
            {brandingSettings.logoUrl ? (
              <img
                src={brandingSettings.logoUrl}
                alt={brandingSettings.brandName}
                className="w-8 h-8 object-contain rounded-lg shrink-0 bg-white border border-slate-200 p-0.5"
              />
            ) : (
              <div className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center font-bold text-xs shrink-0">
                {brandInitials}
              </div>
            )}
            <span className="text-slate-900 font-bold text-base tracking-tight truncate">
              {brandingSettings.brandName}
            </span>
          </div>
          <div className="text-xs text-slate-500 space-y-1">
            <div>{displayLegalEntity}</div>
            {displayGstin && (
              <div className="font-mono text-slate-600">GSTIN: {displayGstin}</div>
            )}
          </div>
        </div>

        {/* Contact */}
        <div className="space-y-3">
          <h4 className="text-slate-900 font-semibold text-sm">Contact</h4>
          <div className="space-y-1.5 text-xs text-slate-600 leading-relaxed">
            <p>{displayAddress}</p>
            <div>
              <a
                href={`tel:${displaySupportPhone}`}
                className="hover:text-slate-900 transition-colors"
              >
                {displaySupportPhone}
              </a>
            </div>
            <div>
              <a
                href={`mailto:${displaySupportEmail}`}
                className="hover:text-slate-900 transition-colors break-all"
              >
                {displaySupportEmail}
              </a>
            </div>
            <div className="text-slate-500">
              {brandingSettings.businessHours || 'Mon - Sun: 10:00 AM - 09:30 PM'}
            </div>
          </div>
        </div>

        {/* Support & Policies */}
        <div className="space-y-3">
          <h4 className="text-slate-900 font-semibold text-sm">Support &amp; Policies</h4>
          <ul className="space-y-2 text-xs text-slate-600">
            <li>
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('open-customer-support-chat'))}
                className="hover:text-slate-900 transition-colors cursor-pointer text-left"
              >
                Chat Support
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
                onClick={() => openPolicyModal('about')}
                className="hover:text-slate-900 transition-colors cursor-pointer text-left"
              >
                About Us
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
                Warranty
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
            <li>
              <button
                type="button"
                onClick={() => openPolicyModal('terms')}
                className="hover:text-slate-900 transition-colors cursor-pointer text-left"
              >
                Terms &amp; Conditions
              </button>
            </li>
          </ul>
        </div>

        {/* Delivery Coverage */}
        <div className="space-y-3">
          <h4 className="text-slate-900 font-semibold text-sm">Delivery Areas</h4>
          <p className="text-xs text-slate-600 leading-relaxed font-mono">
            {pincodes.slice(0, 12).join(', ')}
            {pincodes.length > 12 ? ` +${pincodes.length - 12} more` : ''}
          </p>
        </div>
      </div>

      {/* Bottom Bar */}
      <div className="border-t border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <div>
            © {new Date().getFullYear()} {brandingSettings.brandName}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <a
              href={whatsappDirectUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-slate-900 transition-colors"
            >
              WhatsApp: +{settings.whatsappNumber}
            </a>
            <button
              type="button"
              onClick={() => {
                setIsPartnerPortalOpen(false);
                setActiveModal('operational_login');
              }}
              className="hover:text-slate-900 transition-colors cursor-pointer"
            >
              Staff Login
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
};
