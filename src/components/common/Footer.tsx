import React, { useEffect, useState } from 'react';
import { useStore } from '../../context/StoreContext';
import { getWhatsAppClickToChatUrl } from '../../utils/whatsapp';
import { fetchPublicComplianceProfile } from '../../services/complianceService';
import type { BusinessComplianceProfile } from '../../types/compliance';
import {
  MapPin,
  Phone,
  Mail,
  Clock,
  ShieldCheck,
  Truck,
  RotateCcw,
  CreditCard,
  MessageCircle,
  Sparkles,
  Cookie,
  Headphones,
} from 'lucide-react';

export const Footer: React.FC = () => {
  const { settings, openPolicyModal, setActiveModal, brandingSettings, isAuthenticated, currentRole, isOperationalView, setIsPartnerPortalOpen } = useStore();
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
    return () => {
      active = false;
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

  return (
    <footer
      className="text-white text-sm mt-10 sm:mt-14 border-t border-pink-300/40 no-print w-full max-w-full overflow-hidden"
      style={{
        background: 'linear-gradient(180deg, #ff2d55 0%, #e11d48 55%, #be123c 100%)',
      }}
    >
      {/* Compact Service Assurance Strip */}
      <div className="border-b border-white/20 bg-white/10">
        <div className="max-w-7xl mx-auto px-4 py-3.5 grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs font-semibold text-white">
          <div className="flex items-center gap-2">
            <Truck className="w-4 h-4 text-[#fde047] shrink-0" />
            <span>Same-Day Local Dispatch</span>
          </div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#fde047] shrink-0" />
            <span>Official GST Invoice</span>
          </div>
          <div className="flex items-center gap-2">
            <RotateCcw className="w-4 h-4 text-[#fde047] shrink-0" />
            <span>Easy Returns &amp; Warranty</span>
          </div>
          <div className="flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-[#fde047] shrink-0" />
            <span>UPI &amp; Cash on Delivery</span>
          </div>
        </div>
      </div>

      {/* Main Footer Links & Info */}
      <div className="max-w-7xl mx-auto px-4 py-8 sm:py-12 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-6 sm:gap-8">
        {/* Brand Column */}
        <div className="space-y-3">
          <div className="flex items-center gap-2.5">
            {brandingSettings.logoUrl ? (
              <img
                src={brandingSettings.logoUrl}
                alt={brandingSettings.brandName}
                className="w-8 h-8 object-contain rounded-xl shrink-0 bg-white p-0.5 border border-white/40"
              />
            ) : (
              <div className="w-8 h-8 rounded-xl bg-[#fde047] text-slate-950 flex items-center justify-center font-black text-sm sm:text-base shrink-0 shadow-xs">
                {brandInitials}
              </div>
            )}
            <span className="text-white font-extrabold text-sm sm:text-base tracking-tight truncate">
              {brandingSettings.brandName.toUpperCase()}
            </span>
          </div>
          <p className="text-xs text-pink-50/95 leading-relaxed">
            {brandingSettings.footerAbout ||
              'Serving Nalasopara, Vasai, Virar & Palghar (Mumbai MMR) with smartphones, audio, smart TVs, home appliances, and local repair services.'}
          </p>
          <div className="pt-1 text-xs text-pink-100 space-y-1">
            <div>
              <span className="font-bold text-white">Legal Entity:</span>{' '}
              <span className="text-pink-50">{displayLegalEntity}</span>
            </div>
            <div>
              <span className="font-bold text-white">GSTIN:</span>{' '}
              <span className="font-mono bg-black/15 px-2 py-0.5 rounded border border-white/20 text-white">
                {displayGstin || 'Pending Verification'}
              </span>
            </div>
          </div>
        </div>

        {/* Visit & Contact Details */}
        <div className="space-y-2.5 sm:space-y-3">
          <h4 className="text-white font-extrabold text-xs sm:text-sm tracking-wide">
            Store Address &amp; Hours
          </h4>
          <ul className="space-y-2.5 text-xs text-pink-50">
            <li className="flex items-start gap-2.5">
              <MapPin className="w-4 h-4 text-[#fde047] shrink-0 mt-0.5" />
              <span className="leading-snug">{displayAddress}</span>
            </li>
            <li className="flex items-center gap-2.5">
              <Phone className="w-4 h-4 text-[#fde047] shrink-0" />
              <a
                href={`tel:${displaySupportPhone}`}
                className="hover:text-[#fde047] transition-colors font-medium"
              >
                {displaySupportPhone}
              </a>
            </li>
            <li className="flex items-center gap-2.5">
              <Mail className="w-4 h-4 text-[#fde047] shrink-0" />
              <a
                href={`mailto:${displaySupportEmail}`}
                className="hover:text-[#fde047] transition-colors truncate font-medium"
              >
                {displaySupportEmail}
              </a>
            </li>
            <li className="flex items-center gap-2.5 text-white font-medium">
              <Clock className="w-4 h-4 text-[#fde047] shrink-0" />
              <span>{brandingSettings.businessHours || 'Mon - Sun: 10:00 AM - 09:30 PM'}</span>
            </li>
          </ul>
        </div>

        {/* Quick Policy Links */}
        <div className="space-y-2.5 sm:space-y-3">
          <h4 className="text-white font-extrabold text-xs sm:text-sm tracking-wide">
            Legal, Privacy &amp; Policies
          </h4>
          <ul className="space-y-2 text-xs text-pink-50">
            <li>
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('open-customer-support-chat'))}
                className="text-[#fde047] hover:text-amber-200 font-extrabold transition-colors cursor-pointer text-left flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Chat with Customer Support</span>
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => setActiveModal('help_support')}
                className="text-[#fde047] hover:text-white hover:underline font-extrabold transition-colors cursor-pointer text-left flex items-center gap-1.5"
              >
                <Headphones className="w-3.5 h-3.5 shrink-0" />
                <span>Help, Support &amp; Suggestions Form</span>
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => openPolicyModal('about')}
                className="hover:text-white hover:underline transition-colors cursor-pointer text-left"
              >
                About &amp; Business Disclosures
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => openPolicyModal('shipping')}
                className="hover:text-white hover:underline transition-colors cursor-pointer text-left"
              >
                Shipping &amp; Local Delivery Policy
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => openPolicyModal('returns')}
                className="hover:text-white hover:underline transition-colors cursor-pointer text-left"
              >
                Returns, Refunds &amp; Cancellation Policy
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => openPolicyModal('warranty')}
                className="hover:text-white hover:underline transition-colors cursor-pointer text-left"
              >
                Brand Warranty &amp; Service Warranty
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => openPolicyModal('privacy')}
                className="hover:text-white hover:underline transition-colors cursor-pointer text-left"
              >
                Privacy and Policy
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => openPolicyModal('cookie')}
                className="hover:text-white hover:underline transition-colors cursor-pointer text-left"
              >
                Cookie Policy
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('open-cookie-preferences'))}
                className="hover:text-[#fde047] hover:underline transition-colors cursor-pointer text-left inline-flex items-center gap-1.5 font-semibold"
              >
                <Cookie className="w-3.5 h-3.5" />
                <span>Manage Cookie Preferences</span>
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => openPolicyModal('terms')}
                className="hover:text-white hover:underline transition-colors cursor-pointer text-left"
              >
                Terms &amp; Conditions of Sale
              </button>
            </li>
          </ul>
        </div>

        {/* Serviceable PIN codes */}
        <div className="space-y-3">
          <div className="space-y-2">
            <h4 className="text-white font-extrabold text-xs sm:text-sm tracking-wide">
              Delivery Coverage (Nalasopara &amp; Mumbai MMR)
            </h4>
            <p className="text-xs text-pink-50">Serviceable PIN codes:</p>
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              {settings.serviceablePincodes.slice(0, 8).map((pin) => (
                <span
                  key={pin}
                  className="px-2.5 py-1 bg-white/15 border border-white/30 text-white font-bold rounded-lg font-mono shadow-2xs"
                >
                  {pin}
                </span>
              ))}
              <span className="text-pink-100 text-xs self-center font-semibold">+ more</span>
            </div>
          </div>
        </div>
      </div>

      {/* Operational Login Entry */}
      <div className="border-t border-white/20 bg-black/15 py-3 px-4">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-white">Partner &amp; Operations Portal</span>
          <button
            type="button"
            onClick={() => {
              setIsPartnerPortalOpen(false);
              setActiveModal('operational_login');
            }}
            className="px-3.5 py-1.5 rounded-lg bg-[#fde047] hover:bg-amber-300 text-slate-950 text-xs font-bold transition-colors cursor-pointer shrink-0"
          >
            Operational Login
          </button>
        </div>
      </div>

      {/* Copyright & Disclaimer */}
      <div className="border-t border-white/20 bg-black/15 py-5 sm:py-6 px-4">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2.5 text-xs text-pink-50 text-center sm:text-left">
          <div className="font-medium">
            © 2008-{new Date().getFullYear()} {brandingSettings.brandName}. All rights reserved.
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3 text-[11px] sm:text-xs">
            <span>Prices inclusive of GST</span>
            <span>·</span>
            <a
              href={whatsappDirectUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#fde047] hover:text-white font-bold flex items-center gap-1 transition-colors"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>WhatsApp: +{settings.whatsappNumber}</span>
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
};
